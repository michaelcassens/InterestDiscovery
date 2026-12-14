/* UM Pathfinder — client app. All matching runs in the browser against the
   catalog snapshot served by server.js (refreshed from catalog.umt.edu). */
(() => {
'use strict';
const K = window.KNOWLEDGE;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STORE = 'umPathfinder.v1';

// ---------------- state ----------------
const blank = () => ({ programs: [], interests: [], taken: [], transfer: [], planned: [], location: 'Montana', filters: {}, catalog: 'current', mode: 'ug', gradPlan: [], cinfo: {}, gradYear: '' });
let S = blank();
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* storage unavailable */ }
function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* ignore */ } }

let D = null;               // catalog: courses always come from the current catalog
// Programs (requirements) come from the student's catalog year ("catalog of record").
let PROGRAMS = [], CURRENT_PROGRAMS = [], YEARS = [], REQ_YEAR = { id: 'current', label: '' };
const yearCache = new Map();
const byCode = new Map(), byBase = new Map(), progById = new Map();
const courseToProgs = new Map();   // base code -> [{prog, group}]
let IDF = new Map(), VEC = new Map();
const GRADC = new Map();      // graduate courses (500+), by code
let GRAD = [];                // graduate programs (current catalog)
let shown = 30;

// ---------------- text utils ----------------
const STOP = new Set(('a an and are as at be by for from has have in into is it its of on or that the their this to was were will with ' +
  'offered autumn spring summer prereq prereqs coreq credit credits course courses student students consent instr instructor level standing ' +
  'introduction introduces include includes including topic topics study studies emphasis also may using use used through other well basic ' +
  'such how what who which these those both each one two three not only can must required requires missoula college campus mountain ' +
  'semester year years major majors equivalent grade minimum permission department focus provides overview various').split(' '));
function stem(w) {
  if (w.length > 4) {
    if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.endsWith('ing') && w.length > 6) return w.slice(0, -3);
    if (w.endsWith('ed') && w.length > 5) return w.slice(0, -2);
    if (w.endsWith('es') && /(ss|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
    if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  }
  return w;
}
function tokens(s) { return (s.toLowerCase().match(/[a-z][a-z0-9+#]+/g) || []).filter(w => !STOP.has(w)).map(stem); }
const normCode = c => String(c).toUpperCase().replace(/\s+/g, ' ').replace(/^([A-Z]{1,5})\s?(\d{3}[A-Z]{0,2})$/, '$1 $2').trim();
const baseOf = c => { const m = normCode(c).match(/^([A-Z]{1,5}) ?(\d{3})/); return m ? `${m[1]} ${m[2]}` : normCode(c); };
const credNum = c => parseFloat((c && c.credits) || '3') || 3;
const typeBadge = p => new RegExp(p.type === 'major' ? 'B\\.|A\\.|Bachelor|Associate' : p.type, 'i').test(p.name) ? '' : ` <span class="badge b-plain">${typeLabel(p.type)}</span>`;
// Type word to show after a program name, unless the name already says it ("... Certificate").
const typeNote = p => new RegExp(p.type, 'i').test(p.name) ? '' : typeLabel(p.type);
const typeLabel = t => ({ major: 'Major', minor: 'Minor', certificate: 'Certificate', licensure: 'Licensure' }[t] || t);

// ---------------- catalog indexing ----------------
function index() {
  const df = new Map();
  GRADC.clear();
  for (const c of D.courses) {
    if (c.level >= 500) { GRADC.set(c.code, c); continue; }   // graduate courses: kept apart from suggestions
    byCode.set(c.code, c);
    if (!byBase.has(c.base)) byBase.set(c.base, c);
    c._title = tokens(c.title); c._desc = tokens(c.desc);
    c._lc = (c.title + ' ' + c.desc).toLowerCase();
    for (const t of new Set([...c._title, ...c._desc])) df.set(t, (df.get(t) || 0) + 1);
  }
  const N = byCode.size;
  for (const [t, n] of df) IDF.set(t, Math.log(N / n));
  const vecOf = c => {
    const v = new Map();
    for (const t of c._title) v.set(t, (v.get(t) || 0) + 2);
    for (const t of c._desc) v.set(t, (v.get(t) || 0) + 1);
    let norm = 0;
    for (const [t, f] of v) { const w = (1 + Math.log(f)) * (IDF.get(t) || 0); v.set(t, w); norm += w * w; }
    VEC.set(c.code, { v, norm: Math.sqrt(norm) || 1 });
  };
  for (const c of byCode.values()) vecOf(c);
  for (const c of GRADC.values()) {   // same word weights, so graduate and undergraduate courses compare fairly
    c._title = tokens(c.title); c._desc = tokens(c.desc); c._lc = (c.title + ' ' + c.desc).toLowerCase();
    vecOf(c);
  }
  UMSUBJ = new Set(D.courses.map(c => c.subject));
  indexPrograms(D.programs);
  indexGrad();
}
// A program's key is its short name (the last part of its catalog address), which stays the same
// across catalog years even when UM reorganizes colleges. A name used twice also keeps its folder.
function indexPrograms(list) {
  progById.clear(); courseToProgs.clear();
  const n = new Map();
  for (const p of list) { p._path = p._path || p.id; const k = p._path.split('/').pop(); n.set(k, (n.get(k) || 0) + 1); }
  PROGRAMS = list;
  for (const p of list) {
    const parts = p._path.split('/');
    p.id = n.get(parts[parts.length - 1]) > 1 ? parts.slice(-2).join('/') : parts[parts.length - 1];
    progById.set(p.id, p);
    p._codes = new Set();
    p.groups.forEach((g, gi) => g.courses.forEach(x => [x.code, ...x.or].forEach(code => {
      const b = baseOf(code); p._codes.add(b);
      if (!courseToProgs.has(b)) courseToProgs.set(b, []);
      courseToProgs.get(b).push({ prog: p, group: g, gi });
    })));
    p._hours = parseFloat(p.totalHours) || null;
  }
}
function addVec(acc, code, w) {
  const e = VEC.get(code); if (!e) return;
  for (const [t, x] of e.v) acc.set(t, (acc.get(t) || 0) + x * w / e.norm);
}
function cosine(code, acc, accNorm) {
  const e = VEC.get(code); if (!e || !accNorm) return 0;
  let dot = 0;
  for (const [t, x] of e.v) { const y = acc.get(t); if (y) dot += x * y; }
  return dot / (e.norm * accNorm);
}
const vnorm = acc => Math.sqrt([...acc.values()].reduce((s, x) => s + x * x, 0));

// ---------------- profile helpers ----------------
// Courses that count as taken: UM courses, plus transfer courses the student matched to a UM equivalent.
const takenCodes = () => [...S.taken, ...S.transfer.filter(t => t.equiv).map(t => t.equiv)];
const takenBases = () => new Set(takenCodes().map(baseOf));
const plannedBases = () => new Set(S.planned.map(baseOf));
// A saved program id may be an older full path ("college/dept/ba-x") or a short key ("ba-x").
const resolveProg = id => progById.get(id) || progById.get(id.split('/').slice(-2).join('/')) || progById.get(id.split('/').pop());
const myProgs = () => S.programs.map(resolveProg).filter(Boolean);
function homeSubjects() {
  const counts = new Map();
  for (const p of myProgs().filter(p => p.type === 'major')) for (const b of p._codes) { const s = b.split(' ')[0]; counts.set(s, (counts.get(s) || 0) + 1); }
  return new Set([...counts].filter(([, n]) => n >= 3).map(([s]) => s));
}
function findCourse(code) { const n = normCode(code); return byCode.get(n) || byBase.get(baseOf(n)); }

// ---------------- prerequisite evaluation ----------------
const CODE_RE = /\b([A-Z]{1,5})\s?(\d{3})[A-Z]{0,2}\b/g;
function prereqStatus(c, done) {
  if (!c.prereq) return { state: 'none' };
  const clauses = c.prereq.split(/;|\band\b(?![^(]*\))/i).map(s => s.trim().replace(/^[,.\s]+|[,.\s]+$/g, '')).filter(Boolean);
  const missing = [], manual = [];
  for (const cl of clauses) {
    const codes = [...cl.matchAll(CODE_RE)].map(m => `${m[1]} ${m[2]}`);
    if (!codes.length) { manual.push(cl); continue; }
    if (!codes.some(x => done.has(x))) missing.push(cl);
  }
  if (missing.length) return { state: 'missing', missing, text: c.prereq };
  if (manual.length) return { state: 'check', manual, text: c.prereq };
  return { state: 'met', text: c.prereq };
}

// ---------------- interest matching ----------------
function expandInterests(list) {
  const out = [];
  for (const raw of list) {
    const i = raw.toLowerCase().trim(); if (!i) continue;
    const syn = K.synonyms[i] || K.synonyms[i.replace(/s$/, '')] || [];
    out.push({ label: raw, phrases: [...new Set([i, ...syn])] });
  }
  return out;
}
function interestScore(c, exp) {
  let score = 0; const hits = [];
  for (const it of exp) {
    let best = 0;
    for (const ph of it.phrases) {
      let s = 0;
      if (ph.includes(' ')) { if (c._lc.includes(ph)) s = 3 + (c.title.toLowerCase().includes(ph) ? 4 : 0); }
      else {
        const t = stem(ph), idf = Math.min(IDF.get(t) || 0, 6);
        if (!idf) continue;
        const inT = c._title.includes(t) ? 1 : 0, inD = Math.min(c._desc.filter(x => x === t).length, 3);
        s = idf * (3 * inT + inD) / 2;
      }
      if (ph !== it.phrases[0]) s *= 0.7;  // synonyms count a bit less
      best = Math.max(best, s);
    }
    if (best > 0) { score += best; hits.push(it.label); }
  }
  // breadth bonus: matching several interests at once is the point
  if (hits.length > 1) score *= 1 + 0.25 * (hits.length - 1);
  return { score, hits };
}

// ---------------- recommendation engine ----------------
function recommend() {
  const done = takenBases(), plan = plannedBases();
  const progs = myProgs(), home = homeSubjects();
  const q = $('q').value.trim();
  const exp = expandInterests(q ? [q] : S.interests);
  // history vector from what the student has taken (and planned)
  const hist = new Map();
  takenCodes().forEach(x => { const c = findCourse(x); c && addVec(hist, c.code, 1); });
  S.planned.forEach(x => { const c = findCourse(x); c && addVec(hist, c.code, 0.5); });
  const hn = vnorm(hist);
  // elective groups in the student's majors, as vectors (for substitution ideas)
  const electiveGroups = [];
  for (const p of progs.filter(p => p.type === 'major')) for (const g of p.groups) {
    if (/all of the following|complete the following|required/i.test(g.rule) || g.courses.length < 3) continue;
    const acc = new Map(); const subj = new Set();
    g.courses.forEach(x => { const c = findCourse(x.code); if (c) { addVec(acc, c.code, 1); subj.add(c.subject); } });
    electiveGroups.push({ p, g, acc, norm: vnorm(acc), subj });
  }
  const f = S.filters;
  const out = [];
  for (const c of byCode.values()) {
    if (done.has(c.base) || c.level < 100 || c.level >= 500) continue;
    if (f.level === 'lower' && c.level >= 300) continue;
    if (f.level === 'upper' && c.level < 300) continue;
    if (f.genEd && !c.genEd.length) continue;
    const outside = !home.has(c.subject);
    if (f.outside && !outside) continue;
    const ints = exp.length ? interestScore(c, exp) : { score: 0, hits: [] };
    if (q && !ints.score) continue;
    const histSim = hn ? cosine(c.code, hist, hn) : 0;
    const pre = prereqStatus(c, done);
    if (f.prereq && pre.state === 'missing') continue;
    const nextAfter = pre.state !== 'missing' && c.prereq ? [...c.prereq.matchAll(CODE_RE)].map(m => `${m[1]} ${m[2]}`).filter(b => done.has(b)) : [];
    // Where it counts
    const links = (courseToProgs.get(c.base) || []);
    const inMine = links.filter(l => S.programs.includes(l.prog.id));
    const feeds = links.filter(l => !S.programs.includes(l.prog.id) && l.prog.type !== 'major');
    if (f.feeds && !inMine.length && !feeds.length && !c.genEd.length) continue;
    // Substitution idea: not listed in the group, but strongly resembles it, from another subject
    let sub = null;
    if (!inMine.length && (ints.score > 0 || histSim > 0.05)) {
      for (const eg of electiveGroups) {
        if (eg.subj.has(c.subject)) continue;
        const sim = cosine(c.code, eg.acc, eg.norm);
        if (sim > 0.2 && (!sub || sim > sub.sim)) sub = { sim, p: eg.p, g: eg.g };
      }
    }
    const progressFeeds = feeds.filter(l => [...l.prog._codes].some(b => done.has(b) || plan.has(b)));
    let score = ints.score + histSim * 10 + (nextAfter.length ? 2 : 0) + (inMine.length ? 1.5 : 0) +
      (progressFeeds.length ? 1.2 : 0) + (sub ? 1 : 0) + (pre.state === 'met' ? 0.4 : 0) - (pre.state === 'missing' ? 1.5 : 0) +
      (outside && exp.length ? 0.3 : 0);
    if (!exp.length && !hn) score = (c.genEd.length ? 1 : 0) + (c.level < 200 ? 0.5 : 0) + (inMine.length ? 1.5 : 0);
    if (exp.length && !ints.score && histSim < 0.08 && !nextAfter.length) continue;
    if (score <= 0.3) continue;
    out.push({ c, score, ints, histSim, pre, nextAfter, inMine, feeds, progressFeeds, sub, outside });
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

// ---------------- rendering: suggestions ----------------
function badge(text, cls) { return `<li class="badge ${cls}">${esc(text)}</li>`; }
// Short label for the card; the full prerequisite text goes in "More details".
function preBadge(pre) {
  if (pre.state === 'none') return badge('No prerequisites', 'b-green');
  if (pre.state === 'met') return badge('Prerequisites met', 'b-green');
  if (pre.state === 'check') return badge('Check prerequisites', 'b-amber');
  const codes = [...new Set(pre.missing.flatMap(cl => [...cl.matchAll(CODE_RE)].map(m => `${m[1]} ${m[2]}`)))];
  return badge(codes.length && codes.length <= 2 ? `Take ${codes.join(' or ')} first` : 'Prerequisite needed first', 'b-red');
}
// A short preview of what the course is about: skip rule sentences ("Restricted to…",
// "Prereq…", "Offered…") and keep sentences until about 80–220 characters.
const RULE_SENT = /^(restricted|open (only )?to|prereq|coreq|offered|same as|cross-?listed|level:|credit|repeatable|may be repeated|students (must|may)|this course (is|may) (restricted|open|repeated)|requires|recommended|consent|graded)/i;
function shortDesc(d) {
  // Drop "Prereq., M 115 or STAT 216." clauses first (their periods confuse sentence splitting).
  const body = d.replace(/\b(?:Prereq|Coreq)[a-z]*\.?,?:?\s*[^.]*\.?/gi, ' ').replace(/\s+/g, ' ').trim() || d;
  const sents = body.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [body];
  let out = '';
  for (const s of sents.map(x => x.trim()).filter(x => /^[A-Z0-9"“(]/.test(x) && !RULE_SENT.test(x))) {
    if (out && (out + ' ' + s).length > 220) break;
    out = out ? out + ' ' + s : s;
    if (out.length >= 80) break;
  }
  if (!out) out = body;
  return out.length > 240 ? out.slice(0, 220).replace(/\s+\S*$/, '') + '…' : out;
}
function updateFilterCount() {
  const f = S.filters, n = ['outside', 'prereq', 'genEd', 'feeds'].filter(k => f[k]).length + (f.level && f.level !== 'all' ? 1 : 0);
  $('filterCount').textContent = n ? ` (${n} on)` : '';
}
function renderSuggestions() {
  const list = recommend();
  const hasInput = S.interests.length || S.taken.length || S.transfer.length || $('q').value.trim();
  $('suggestLead').innerHTML = hasInput
    ? 'Courses from across UM that match your interests and build on what you’ve taken. The best fits are at the top.' +
      (S.planned.length ? '' : ' <strong>Tip:</strong> click “Save to plan” on any course you like, then open the other tabs to see what it counts toward.')
    : 'These are introductory Gen Ed courses that are good for exploring. For suggestions picked for you, tell Pathfinder a little about yourself. ' +
      '<button type="button" class="btn-small" data-wizard="1">Answer 3 quick questions</button>';
  $('resultCount').textContent = `${list.length.toLocaleString()} matching courses from ${byCode.size.toLocaleString()} in the catalog`;
  updateFilterCount();
  const plan = plannedBases();
  $('results').innerHTML = list.slice(0, shown).map(r => {
    const c = r.c;
    // Why it fits: one short line.
    const why = [];
    if (r.ints.hits.length) why.push(`matches <strong>${r.ints.hits.map(esc).join(', ')}</strong>`);
    if (r.nextAfter.length) why.push(`a next step after ${r.nextAfter.map(esc).join(', ')}`);
    else if (r.histSim > 0.12) why.push('builds on courses you’ve taken');
    const fs = [...new Map((r.progressFeeds.length ? r.progressFeeds : r.feeds).map(l => [l.prog.id, l.prog])).values()];
    // At most three labels on the card: prerequisites, the most useful "counts toward", Gen Ed.
    const b = [preBadge(r.pre)];
    if (r.inMine.length) b.push(badge(`Counts toward your ${r.inMine[0].prog.name}`, 'b-green'));
    else if (r.sub) b.push(badge('Possible substitution: ask your advisor', 'b-amber'));
    else if (fs.length) b.push(badge(`Counts toward ${fs[0].name}${fs.length > 1 ? ` + ${fs.length - 1} more` : ''}`, 'b-blue'));
    if (c.genEd.length) b.push(badge('Gen Ed: ' + c.genEd.join(', '), 'b-plain'));
    // Everything else goes in "More details".
    const more = [];
    r.inMine.forEach(l => more.push(`Counts toward <strong>${esc(l.prog.name)}</strong> (${esc(l.group.section)}).`));
    if (r.sub) more.push(`Possible substitution in <strong>${esc(r.sub.p.name)}</strong> (${esc(r.sub.g.section)}): it closely resembles courses in that group. Ask your advisor whether it can count.`);
    if (fs.length) more.push(`Also counts toward ${fs.length === 1 ? 'this minor or certificate' : `these ${fs.length} minors and certificates`}: ${fs.slice(0, 8).map(p => esc(p.name)).join('; ')}${fs.length > 8 ? '…' : ''}`.replace(/([^.…])$/, '$1.'));
    if (!r.inMine.length && !fs.length && !c.genEd.length) more.push('A free elective that adds breadth to your experience.');
    if (r.outside) more.push(`Taught outside your major’s department, by ${esc(c.subjectName)}.`);
    if (r.pre.text) more.push(`Prerequisites, as written in the catalog: ${esc(r.pre.text)}`);
    const inPlan = plan.has(c.base);
    const shortD = shortDesc(c.desc);
    return `<li class="card">
      <h3><span class="code">${esc(c.code)}</span> ${esc(c.title)}</h3>
      <p class="meta">${esc(c.subjectName)} · ${esc(c.credits || '?')} credits${c.offered ? ' · ' + esc(c.offered) : ''}</p>
      ${why.length ? `<p class="why"><span class="why-label">Why it fits:</span> ${why.join(', ')}</p>` : ''}
      <p class="desc">${esc(shortD)}</p>
      <ul class="badges" aria-label="Key facts about ${esc(c.code)}">${b.join('')}</ul>
      <details class="more">
        <summary>More details<span class="sr-only"> about ${esc(c.code)}</span></summary>
        ${shortD !== c.desc ? `<p class="desc">${esc(c.desc)}</p>` : ''}
        ${more.length ? `<ul class="more-list">${more.map(m => `<li>${m}</li>`).join('')}</ul>` : ''}
        <p><a href="${esc(c.url)}" target="_blank" rel="noopener">See ${esc(c.code)} in the official catalog<span class="sr-only"> (opens in new tab)</span></a></p>
      </details>
      <div class="card-actions">
        <button type="button" data-plan="${esc(c.code)}" aria-pressed="${inPlan}">${inPlan ? 'In my plan ✓' : 'Save to plan'}</button>
        <button type="button" class="btn-ghost" data-took="${esc(c.code)}">I’ve taken this</button>
      </div></li>`;
  }).join('') || '<li class="empty">No courses match. Try turning off a filter under “Narrow the list”, or add a broader interest.</li>';
  $('moreBtn').hidden = list.length <= shown;
}

// Empty tab: say what will appear here, and offer a button to the setup step that fills it.
function emptyState(text, actions) {
  return `<div class="empty"><p>${esc(text)}</p><div class="empty-actions">${actions.map(([n, label]) => `<button type="button" data-wizard="${n}">${esc(label)}</button>`).join('')}</div></div>`;
}

// ---------------- rendering: requirements ----------------
function statusFor(codes, done, plan) {
  const bs = codes.map(baseOf);
  if (bs.some(b => done.has(b))) return '<span class="st st-done">✓ Taken</span>';
  if (bs.some(b => plan.has(b))) return '<span class="st st-plan">◐ Planned</span>';
  return '<span class="st st-no">○ Not yet</span>';
}
// Programs the student chose that don't exist in their catalog year.
function missingPrograms() {
  return S.programs.filter(id => !resolveProg(id)).map(id => {
    const k = id.split('/').pop(), p = CURRENT_PROGRAMS.find(x => x.id === k || x.id.endsWith('/' + k));
    return p ? p.name : k.replace(/-/g, ' ');
  });
}
// "Requirements from the 2023–2024 catalog" note at the top of My degree.
function yearNote() {
  const miss = missingPrograms();
  const which = REQ_YEAR.id === 'current' ? ' (the current catalog)' : ', your catalog year';
  let html = `<p class="year-note">Requirements from the <strong>${esc(REQ_YEAR.label)}</strong>${which}. ` +
    '<button type="button" class="btn-link" data-goyear="1">Change catalog year</button></p>';
  if (miss.length) html += `<p class="year-note year-warn">${miss.map(esc).join(', ')} ${miss.length === 1 ? 'isn’t' : 'aren’t'} in the ${esc(REQ_YEAR.label)}. ` +
    'It may have had a different name that year: add it again from the list, or choose a different catalog year.</p>';
  return html;
}
function renderReqs() {
  const done = takenBases(), plan = plannedBases();
  const progs = myProgs();
  if (!progs.length && S.programs.length) { $('reqs').innerHTML = yearNote(); return; }
  if (!progs.length) { $('reqs').innerHTML = emptyState('Add your major, minor or certificate, and its requirements from the official catalog will show up here, with the courses you’ve finished checked off.', [[1, 'Add what I study']]); return; }
  $('reqs').innerHTML = yearNote() + progs.map(p => {
    const all = [...p._codes]; const d = all.filter(b => done.has(b)).length;
    let section = '';
    const groups = p.groups.map(g => {
      const head = g.section !== section ? `<h4>${esc(section = g.section)}</h4>` : '';
      const got = g.courses.filter(x => [x.code, ...x.or].some(k => done.has(baseOf(k)))).length;
      return `${head}<p class="rule">${esc(g.rule)}${g.credits ? ` (${esc(g.credits)} credits)` : ''} — ${got} of ${g.courses.length} listed taken</p>
        <ul class="req-list">${g.courses.map(x => {
          const c = findCourse(x.code);
          return `<li>${statusFor([x.code, ...x.or], done, plan)} ${esc(x.code)}${x.or.length ? ' or ' + x.or.map(esc).join(' or ') : ''} — ${esc(x.title || c?.title || '')}</li>`;
        }).join('')}</ul>`;
    }).join('');
    return `<article class="prog"><h3>${esc(p.name)}${typeBadge(p)}</h3>
      <p class="meta">${p.totalHours ? `${esc(p.totalHours)} total credits · ` : ''}${d} of ${all.length} listed courses taken · <a href="${esc(p.url)}" target="_blank" rel="noopener">Official requirements<span class="sr-only"> for ${esc(p.name)} (opens in new tab)</span></a></p>
      ${p.overview ? `<p class="desc">${esc(p.overview.slice(0, 500))}${p.overview.length > 500 ? '…' : ''}</p>` : ''}
      ${groups}</article>`;
  }).join('');
}

// ---------------- rendering: minors & certificates ----------------
// Minors and certificates ranked by how close the student is (shared by the tab and the plan document).
function minorRows() {
  const done = takenBases(), plan = plannedBases();
  const exp = expandInterests(S.interests);
  const rows = [];
  for (const p of PROGRAMS) {
    if (p.type === 'major' || S.programs.includes(p.id)) continue;
    const codes = [...p._codes];
    const d = codes.filter(b => done.has(b)), pl = codes.filter(b => plan.has(b) && !done.has(b));
    const credits = [...d, ...pl].reduce((s, b) => s + credNum(byBase.get(b)), 0);
    let fit = 0; const fitHits = new Set();
    if (exp.length) for (const b of codes) { const c = byBase.get(b); if (!c) continue; const r = interestScore(c, exp); fit += Math.min(r.score, 6); r.hits.forEach(h => fitHits.add(h)); }
    fit = codes.length ? fit / Math.sqrt(codes.length) : 0;
    // Courses listed in many programs (WRIT 101, M 115…) say little about fit.
    const spec = b => 1 / Math.max(1, Math.log2((courseToProgs.get(b) || []).length));
    const score = d.reduce((s, b) => s + 3 * spec(b), 0) + pl.reduce((s, b) => s + 2 * spec(b), 0) + fit;
    if (score <= 0.5) continue;
    rows.push({ p, d, pl, credits, fit, fitHits: [...fitHits], score });
  }
  rows.sort((a, b) => b.score - a.score);
  for (const r of rows) {
    r.pct = r.p._hours ? Math.min(100, Math.round(100 * r.credits / r.p._hours)) : null;
    r.remaining = [...r.p._codes].filter(b => !done.has(b) && !plan.has(b)).map(b => byBase.get(b)).filter(Boolean);
    if (exp.length) r.remaining.sort((a, b) => interestScore(b, exp).score - interestScore(a, exp).score);
  }
  return rows;
}
function renderMinors() {
  const rows = minorRows();
  if (!rows.length) { $('minors').innerHTML = emptyState('Many students are closer to a minor or certificate than they think. Add your interests or the courses you’ve taken, and Pathfinder will show which ones you’re building toward.', [[2, 'Add my interests'], [3, 'Add courses I’ve taken']]); return; }
  $('minors').innerHTML = rows.slice(0, 15).map(r => {
    const p = r.p, pct = r.pct, remaining = r.remaining;
    return `<article class="prog"><h3>${esc(p.name)}${typeBadge(p)}</h3>
      <p class="meta">${r.d.length} taken · ${r.pl.length} planned${p.totalHours ? ` · about ${r.credits} of ${esc(p.totalHours)} credits` : ''}${r.fitHits.length ? ` · fits your interest in ${r.fitHits.map(esc).join(', ')}` : ''}</p>
      ${pct !== null ? `<div class="meter" role="img" aria-label="About ${pct}% of credits complete or planned"><span style="width:${pct}%"></span></div>` : ''}
      ${r.d.length ? `<p class="rule">Already counts: ${r.d.map(esc).join(', ')}</p>` : ''}
      <p class="rule">Courses to look at next: ${remaining.slice(0, 6).map(c => `${esc(c.code)} ${esc(c.title)}`).join(' · ') || '—'}</p>
      <a href="${esc(p.url)}" target="_blank" rel="noopener">See the official ${esc(p.name)} requirements<span class="sr-only"> (opens in new tab)</span></a></article>`;
  }).join('');
}

// ---------------- rendering: careers ----------------
function domainProfile() {
  const scores = new Map(K.domains.map(d => [d.id, 0]));
  const sources = new Map(K.domains.map(d => [d.id, new Set()]));
  const consider = [...takenCodes().map(c => [c, 1]), ...S.planned.map(c => [c, 0.7])];
  for (const p of myProgs()) for (const b of p._codes) consider.push([b, p.type === 'major' ? 0.25 : 0.4]);
  for (const [code, w] of consider) {
    const c = findCourse(code); if (!c) continue;
    for (const d of K.domains) {
      let s = d.subjects.includes(c.subject) ? 2 : 0;
      s += d.keywords.filter(k => c._lc.includes(k)).length * 0.5;
      if (s) { scores.set(d.id, scores.get(d.id) + s * w * credNum(c) / 3); if (w >= 0.7) sources.get(d.id).add(c.code); }
    }
  }
  for (const i of S.interests.map(x => x.toLowerCase())) for (const d of K.domains) {
    if (d.keywords.some(k => k.includes(i) || i.includes(k)) || d.name.toLowerCase().includes(i)) scores.set(d.id, scores.get(d.id) + 4);
  }
  const max = Math.max(...scores.values(), 1);
  return K.domains.map(d => ({ d, score: scores.get(d.id), pct: Math.round(100 * scores.get(d.id) / max), src: [...sources.get(d.id)] }))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score);
}
function jobLinks(role) {
  const loc = (S.location || '').trim(); const q = encodeURIComponent(role); const l = encodeURIComponent(loc);
  // Signed-in LinkedIn redirects to its newer search page and drops the location setting, so the
  // place also goes into the search text ("… in Seattle, WA"), which that page reads as a location filter.
  const liQ = encodeURIComponent(!loc ? role : /^remote$/i.test(loc) ? `remote ${role}` : `${role} in ${loc}`);
  return `<div class="links"><span class="links-lbl">Jobs ${loc ? `near <strong>${esc(loc)}</strong>` : '<strong>anywhere</strong>'}:</span>
    <a href="https://www.linkedin.com/jobs/search/?keywords=${liQ}${loc ? '&location=' + l : ''}" target="_blank" rel="noopener">LinkedIn jobs<span class="sr-only"> for ${esc(role)} (opens in new tab)</span></a>
    <a href="https://www.indeed.com/jobs?q=${q}${loc ? '&l=' + l : ''}" target="_blank" rel="noopener">Indeed<span class="sr-only"> listings for ${esc(role)} (opens in new tab)</span></a>
    <a href="https://www.usajobs.gov/Search/Results?k=${q}${loc ? '&l=' + l : ''}" target="_blank" rel="noopener">USAJOBS<span class="sr-only"> for ${esc(role)} (opens in new tab)</span></a>
    <span class="links-sep" aria-hidden="true">|</span>
    <a href="https://www.onetonline.org/find/quick?s=${q}" target="_blank" rel="noopener">O*NET skills &amp; pay<span class="sr-only"> for ${esc(role)} (opens in new tab)</span></a>
  </div>`;
}
function renderCareers() {
  // The location form lives just above the job links; park it while the panel is rebuilt.
  $('locHome').append($('locForm'));
  const prof = domainProfile();
  if (!prof.length) { $('careers').innerHTML = emptyState('Tell Pathfinder what you study or what you’re curious about. It will show the skills you’re building, the careers they lead to, and links to live job listings.', [[1, 'Get started']]); return; }
  const top = prof.slice(0, 4); const ids = new Set(top.map(x => x.d.id));
  const combos = K.combos.filter(c => ids.has(c.a) && ids.has(c.b));
  $('careers').innerHTML = `
    <h3>Your skill profile</h3>
    ${top.map(x => `<div class="dom"><div class="dom-head"><span>${esc(x.d.name)}</span><span>${x.pct}% of your strongest area</span></div>
      <div class="meter" aria-hidden="true"><span style="width:${x.pct}%"></span></div>
      ${x.src.length ? `<p class="rule">From: ${x.src.slice(0, 8).map(esc).join(', ')}</p>` : '<p class="rule">From your interests and program choices</p>'}</div>`).join('')}
    <div id="locSlot" class="loc-slot"></div>
    <div class="cols">
      <div><h3>Learning outcomes you're developing</h3><ul>${top.flatMap(x => x.d.outcomes.map(o => `<li>${esc(o)} <span class="k">(${esc(x.d.name)})</span></li>`)).join('')}</ul></div>
      <div><h3>${combos.length ? 'Hybrid roles your combination opens' : 'Combine areas to open hybrid roles'}</h3>
        ${combos.length ? combos.map(c => `<div class="role"><h4>${c.roles.map(esc).join(' · ')}</h4><p class="rule">${esc(c.why)}</p>${jobLinks(c.roles[0])}</div>`).join('')
          : '<p class="rule">Your strongest areas don’t yet pair into a recognized hybrid. Try a course from a different area in “Course ideas”.</p>'}
      </div>
    </div>
    <h3>Roles to explore in each area</h3>
    ${top.slice(0, 3).map(x => `<h4>${esc(x.d.name)}</h4>${x.d.careers.slice(0, 4).map(r => `<div class="role"><h4>${esc(r)}</h4>${jobLinks(r)}</div>`).join('')}`).join('')}
    <p class="hint">Job links open live searches on each site. LinkedIn may ask you to sign in. Also search UM’s Handshake through the Career Development office. O*NET (U.S. Dept. of Labor) lists the skills, education and typical pay for each role so you can compare against your coursework.</p>`;
  $('locSlot').append($('locForm'));
}

// ---------------- rendering: why ----------------
function renderWhy() {
  const prof = domainProfile().slice(0, 3);
  const majors = myProgs().filter(p => p.type === 'major').map(p => p.name);
  let personal = '';
  const names = prof.map(x => `<strong>${esc(x.d.name)}</strong>`);
  const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  if (prof.length >= 2) personal = `<div class="callout"><h3>Your path so far</h3><p>Your coursework and interests draw on ${list}${majors.length ? `, alongside your ${majors.map(esc).join(' and ')} program` : ''}. That combination lets you describe yourself to employers and graduate programs as someone who can work between fields — e.g. ${esc((K.combos.find(c => prof.some(x => x.d.id === c.a) && prof.some(x => x.d.id === c.b)) || { roles: ['a team member who translates between specialists'] }).roles[0])}.</p></div>`;
  $('whyPersonal').innerHTML = personal;
  $('why').innerHTML = K.whyInterdisciplinary.map(w => `<div class="why-item"><h3>${esc(w.h)}</h3><p>${esc(w.p)}</p></div>`).join('') +
    `<div class="why-item"><h3>How to talk about it</h3><p>On a résumé or in an interview, name the combination and the problem it lets you solve: “I paired my ${esc(majors[0] || 'major')} with coursework in ${esc(prof[1]?.d.name || 'another field')} so I can ${esc((prof[1]?.d.outcomes[0] || 'bring a second perspective to my team').toLowerCase())}.”</p></div>`;
}

// ---------------- profile UI ----------------
function chip(label, key, kind, extra) {
  return `<li><span>${esc(label)}${extra ? ` <span class="k">${esc(extra)}</span>` : ''}</span><button type="button" data-remove="${kind}" data-key="${esc(key)}" aria-label="Remove ${esc(label)}">×</button></li>`;
}
function renderProfile() {
  $('progChips').innerHTML = myProgs().map(p => chip(p.name, p.id, 'programs', typeNote(p))).join('');
  $('intChips').innerHTML = S.interests.map(i => chip(i, i, 'interests')).join('');
  $('takenChips').innerHTML = S.taken.map(c => chip(c, c, 'taken', (findCourse(c) || GRADC.get(c))?.title)).join('');
  $('planChips').innerHTML = S.planned.map(c => chip(c, c, 'planned', findCourse(c)?.title)).join('');
  $('planEmpty').hidden = S.planned.length > 0;
  $('xferList').innerHTML = S.transfer.map(t => `<li><div class="xfer-main"><strong>${esc(t.code || 'No course number')}</strong> ${esc(t.title)}` +
    ` <span class="k">${esc(t.school)}</span></div><div class="xfer-eq ${t.equiv ? 'has' : ''}">${t.equiv ? `Counts as <strong>${esc(t.equiv)}</strong> ${esc(findCourse(t.equiv)?.title || '')}` : 'No direct UM equivalent'}</div>` +
    `<button type="button" class="xfer-x" data-remove="transfer" data-key="${esc(t.id)}" aria-label="Remove ${esc(t.code || t.title)}">×</button></li>`).join('');
  $('xferEmpty').hidden = S.transfer.length > 0; $('xferMatchBtn').hidden = !S.transfer.length;
  $('intIdeas').innerHTML = IDEAS.filter(i => !S.interests.includes(i)).slice(0, 10).map(i => `<button type="button" data-idea="${esc(i)}">+ ${esc(i)}</button>`).join('');
  renderWizard();
}
const IDEAS = ['climate', 'games', 'data', 'storytelling', 'health', 'indigenous', 'music', 'business', 'wildlife', 'AI', 'justice', 'design',
  'teaching', 'outdoors', 'film', 'psychology', 'writing', 'art', 'law', 'science', 'sports', 'travel', 'helping people', 'technology'];
function renderAll() {
  save(); renderProfile();
  if (!D) return;           // catalog still loading; the rest renders once it arrives
  renderSuggestions(); renderReqs(); renderMinors(); renderCareers(); renderWhy(); renderGrad();
}
const wizardOpen = () => !$('wizard').hidden;
function say(msg) { $(wizardOpen() ? 'wMsg' : 'profileMsg').textContent = msg; }
const notReady = () => D ? false : (say('The course catalog is still loading. Try again in a moment.'), true);

// Several programs can match what a student types ("biology" → 10+). Then show them as
// buttons to choose from instead of silently picking the first.
const pickBox = inp => $(inp.id === 'wProg' ? 'wProgPick' : 'progPick');
function addProgramId(id, inp) {
  const p = progById.get(id); if (!p) return;
  if (!S.programs.includes(p.id)) S.programs.push(p.id);
  if (inp) { inp.value = ''; pickBox(inp).innerHTML = ''; }
  say(`Added ${p.name}`.replace(/([^.])$/, '$1.')); renderAll();
}
function addProgram(inp = $('progInput')) {
  const raw = inp.value.trim(), v = raw.toLowerCase(); if (!v || notReady()) return;
  const exact = PROGRAMS.find(p => `${p.name} (${typeLabel(p.type)})`.toLowerCase() === v) || PROGRAMS.find(p => p.name.toLowerCase() === v);
  if (exact) return addProgramId(exact.id, inp);
  const words = v.split(/\s+/);
  const matches = PROGRAMS.filter(p => words.every(w => p.name.toLowerCase().includes(w)) && !S.programs.includes(p.id))
    .sort((a, b) => (a.type === 'major' ? 0 : 1) - (b.type === 'major' ? 0 : 1) || a.name.localeCompare(b.name));
  if (matches.length === 1) return addProgramId(matches[0].id, inp);
  if (!matches.length) { pickBox(inp).innerHTML = ''; return say(`No program matches “${raw}”. Try fewer letters, like “bio” or “art”.`); }
  const box = pickBox(inp);
  box.innerHTML = `<p class="pick-q">${matches.length} programs match “${esc(raw)}”. Which one?</p><div class="pick-list">` +
    matches.slice(0, 12).map(p => `<button type="button" class="btn-ghost" data-addprog="${esc(p.id)}" data-for="${inp.id}">${esc(p.name)} <span class="k">${typeNote(p)}</span></button>`).join('') +
    `</div>${matches.length > 12 ? `<p class="hint">Showing 12 of ${matches.length}. Type more of the name to narrow it down.</p>` : ''}`;
  say(`${matches.length} programs match. Choose one from the buttons below the box.`);
  box.querySelector('button').focus();
}
function addInterest(v, inp = $('intInput')) {
  v = (v ?? inp.value).trim(); if (!v) return;
  v.split(/,\s*/).forEach(x => x && !S.interests.includes(x) && S.interests.push(x));
  inp.value = ''; shown = 30; say(`Added “${v}”.`); renderAll();
}
function toggleInterest(v) {
  if (S.interests.includes(v)) { S.interests = S.interests.filter(x => x !== v); say(`Removed “${v}”.`); renderAll(); }
  else addInterest(v);
}
// Add one UM course to "taken" (no message, no re-render). Returns true if new.
function pushTaken(code, info) {
  const c = findCourse(code) || GRADC.get(normCode(code)); const k = c ? c.code : normCode(code);
  // When it was taken, and the grade (from a transcript): used for graduate time limits.
  if (info && (info.term || info.grade)) (S.cinfo || (S.cinfo = {}))[baseOf(k)] = { term: info.term || '', grade: info.grade || '' };
  S.planned = S.planned.filter(t => baseOf(t) !== baseOf(k));
  if (S.taken.some(t => baseOf(t) === baseOf(k))) return false;
  S.taken.push(k); return true;
}
function addTaken(raw) {
  if (notReady()) return;
  const codes = [...String(raw).toUpperCase().matchAll(/\b([A-Z]{1,5})\s?(\d{3,4}[A-Z]{0,2})\b/g)].map(m => `${m[1]} ${m[2]}`);
  let added = 0; const unknown = [], other = [];
  for (const code of codes) {
    // A subject UM doesn't use (e.g. "ENG 101") is a course from another school.
    if (!UMSUBJ.has(code.split(' ')[0])) {
      if (!S.transfer.some(t => t.code === code)) { S.transfer.push({ id: `${code}|Another school`, code, title: '', credits: null, grade: null, school: 'Another school', term: '', equiv: '' }); other.push(code); }
      continue;
    }
    if (!findCourse(code)) unknown.push(code);
    if (pushTaken(code)) added++;
  }
  say(!codes.length ? 'Enter a course code like CSCI 135.' :
    (added || !other.length ? `Added ${added} course${added === 1 ? '' : 's'}.` : '') +
    (unknown.length ? ` Not in the current catalog (kept anyway): ${unknown.join(', ')}.` : '') +
    (other.length ? `${added ? ' ' : ''}${other.join(', ')} ${other.length === 1 ? 'isn’t a UM course, so it went' : 'aren’t UM courses, so they went'} to “Transfer & other courses”, where you can choose a UM equivalent.` : ''));
  renderAll();
}

// ---------------- transcripts & transfer courses ----------------
let UMSUBJ = new Set();
// Graduate courses count as known UM courses too (someone may have started a graduate program).
const txCtx = { isUMSubject: s => UMSUBJ.has(s), findCourse: c => findCourse(c) || GRADC.get(normCode(c)) || GRADC.get(baseOf(normCode(c))) };
const TITLE_STOP = new Set(['intro', 'principle', 'fundamental', 'foundation', 'survey', 'advanced', 'general', 'seminar', 'special', 'elementary', 'intermediate', 'applied', 'concept', 'issue', 'lab', 'laboratory', 'ii', 'iii', 'iv', 'ap', 'clep', 'ib', 'dual', 'exam', 'credit']);
// Abbreviations common on transcripts (titles are cut to ~30 characters).
const ABBR = { comp: 'computer', sci: 'science', prog: 'programming', lang: 'language', lit: 'literature', germ: 'german', amer: 'american',
  chem: 'chemistry', bio: 'biology', biol: 'biology', hlth: 'health', ed: 'education', educ: 'education', mgmt: 'management', mktg: 'marketing',
  tech: 'technology', wrtn: 'written', writ: 'writing', express: 'expression', hist: 'history', psych: 'psychology', assem: 'assembly',
  arch: 'architecture', dev: 'development', env: 'environmental', envir: 'environmental', phys: 'physics', math: 'mathematics', stat: 'statistics',
  stats: 'statistics', econ: 'economics', soc: 'sociology', anth: 'anthropology', engl: 'english', govt: 'government', pol: 'political',
  int: 'international', intl: 'international', org: 'organic', gen: 'general', calc: 'calculus', alg: 'algebra', geog: 'geography', comm: 'communication',
  info: 'information', sys: 'systems', mgt: 'management', acct: 'accounting', fin: 'finance', bus: 'business', lab: 'laboratory', anat: 'anatomy',
  physiol: 'physiology', micro: 'microbiology', theo: 'theory', crit: 'critical', cult: 'culture', civ: 'civilization', pract: 'practice' };
// Words a transcript uses where UM's titles use another (adds the UM word, keeps the original).
const SYN = { composition: 'writing', expository: 'writing', rhetoric: 'writing', chorale: 'choir', chorus: 'choir', choral: 'choir' };
const expand = t => String(t || '').replace(/[A-Za-z]+/g, w => { const k = w.toLowerCase(), a = ABBR[k] || w; return SYN[k] ? `${a} ${SYN[k]}` : a; });
function titleVector(title) {
  const v = new Map(); for (const t of tokens(expand(title))) if (!TITLE_STOP.has(t)) v.set(t, (v.get(t) || 0) + (IDF.get(t) || 0));
  // A synonym weighs as much as the word it stands in for ("writing" is common, "composition" is not).
  for (const w of String(title || '').toLowerCase().match(/[a-z]+/g) || []) if (SYN[w]) { const o = v.get(stem(w)) || 0, k = stem(SYN[w]); if (o > (v.get(k) || 0)) v.set(k, o); }
  return { v, norm: Math.sqrt([...v.values()].reduce((a, x) => a + x * x, 0)) || 0 };
}
const cosTV = (a, b) => { if (!a.norm || !b.norm) return 0; let d = 0; for (const [t, x] of a.v) { const y = b.v.get(t); if (y) d += x * y; } return d / (a.norm * b.norm); };
let TITLE_VECS = null;   // catalog title vectors, built on first use
const catTV = c => { if (!TITLE_VECS) TITLE_VECS = new Map(); if (!TITLE_VECS.has(c.code)) TITLE_VECS.set(c.code, titleVector(c.title)); return TITLE_VECS.get(c.code); };
// Sequence number at the end of a title ("Calculus II" → 2), and whether it's a lab.
const numeral = t => { const m = String(t || '').trim().match(/\b(I{1,3}|IV|[1-4])\s*(?:lab(?:oratory)?)?$/i); return m ? ({ I: 1, II: 2, III: 3, IV: 4 }[m[1].toUpperCase()] || +m[1]) : 0; };
const isLab = t => /\blab(oratory)?\b/i.test(expand(t));
// Do two titles describe the same kind of course (both labs or neither; same I/II/III)?
const compatible = (a, b) => isLab(a) === isLab(b) && (!numeral(a) || !numeral(b) || numeral(a) === numeral(b));
const levelOf = num => { const n = parseInt(num, 10); return n >= 1000 ? Math.floor(n / 1000) * 100 : Math.floor(n / 100) * 100; };
function titleSim(tv, title) { return cosTV(tv, titleVector(title)); }

// Likely UM equivalents for a course from another school, or an older UM course number:
//  1. the same subject and number at UM (Montana's public colleges share course numbers);
//  2. the same number in a related UM subject (ENGL 101 → WRIT 101; see knowledge.js);
//  3. UM courses with similar titles at a similar level, favoring related subjects.
function suggestEquiv(item) {
  const cm = (item.code || '').match(/^(.+) (\S+)$/), subj = cm ? cm[1] : '', num = cm ? cm[2] : '';   // "H PE 146" → "H PE", "146"
  const same = subj && UMSUBJ.has(subj) ? findCourse(item.code) : null;
  const related = [...((K.transferSubjects || {})[subj] || []), ...(UMSUBJ.has(subj) ? [subj] : [])];
  const relatedSame = num ? related.map(r => findCourse(`${r} ${num}`)).filter(c => c && (!same || c.base !== same.base)) : [];
  // No course number (AP, CLEP, dual credit): assume an introductory, 100-level course.
  const tv = titleVector(item.title), lvl = num ? levelOf(num) : 100, similar = [];
  const n0 = numeral(item.title), lab0 = isLab(item.title);
  if (tv.norm) {
    const skip = new Set([same, ...relatedSame].filter(Boolean).map(c => c.base));
    for (const c of byCode.values()) {
      if (c.level >= 500 || skip.has(c.base)) continue;
      const t = cosTV(tv, catTV(c));
      if (t < 0.15) continue;
      const e = VEC.get(c.code); let dot = 0;
      for (const [k, x] of tv.v) { const y = e.v.get(k); if (y) dot += x * y; }
      let sim = 0.75 * t + 0.25 * (dot / (tv.norm * e.norm));
      const d = Math.abs(Math.floor(c.level / 100) * 100 - lvl); sim *= d === 0 ? 1 : d === 100 ? 0.6 : 0.25;
      const rel = related.includes(c.subject); if (rel) sim *= 2;
      const n1 = numeral(c.title); if (n0 && n1) sim *= n0 === n1 ? 1.3 : 0.6;
      else if (!n0 && n1 > 1) sim *= 0.9;   // no number on the transcript: the first course in a sequence is likelier
      if (lab0 !== isLab(c.title)) sim *= 0.5;
      if (sim > 0.2) similar.push({ c, sim, t, rel, lvlMatch: d === 0 });
    }
    similar.sort((x, y) => y.sim - x.sim);
  }
  // Pre-select only when confident.
  let pre = '';
  if (same && (!tv.norm || (titleSim(tv, same.title) > 0.15 && compatible(item.title, same.title)))) pre = same.code;
  // Old UM numbers rarely line up with today's, so for those a same-number match needs strong title agreement too.
  else if (!same && relatedSame.length === 1 && titleSim(tv, relatedSame[0].title) >= (item.group === 'older' ? 0.75 : 0.4) && compatible(item.title, relatedSame[0].title)) pre = relatedSame[0].code;
  else if (!same && similar[0] && similar[0].rel && similar[0].lvlMatch && similar[0].t >= (tv.v.size > 1 ? 0.75 : 0.95) && compatible(item.title, similar[0].c.title) &&
    !(similar[1] && similar[1].sim > similar[0].sim * 0.85)) pre = similar[0].c.code;
  return { same, relatedSame, similar: similar.slice(0, 3).map(x => x.c), pre };
}

const OLDER = 'UM, older course number';
const isMatch = g => g === 'transfer' || g === 'older';   // groups that get a UM-equivalent picker
let TX = null;   // review dialog state: { mode: 'add' | 'edit', rows, opener }
function openReview(items, mode = 'add') {
  const have = takenBases();
  TX = { mode, opener: document.activeElement, rows: items.map((it, i) => {
    const r = { ...it, i, group: it.group || 'transfer' };
    // A UM course that isn't in today's catalog: an older or renumbered course to match.
    if (r.group === 'um' && !r.known && mode === 'add') { r.group = 'older'; r.school = OLDER; }
    if (isMatch(r.group)) {
      r.sugg = suggestEquiv(r);
      r.equiv = it.equiv !== undefined ? it.equiv : r.sugg.pre;
      r.extra = r.equiv && ![r.sugg.same?.code, ...r.sugg.relatedSame.map(c => c.code), ...r.sugg.similar.map(c => c.code)].includes(r.equiv) ? findCourse(r.equiv) : null;
      r.already = mode === 'add' && S.transfer.some(t => t.id === `${r.code || r.title}|${r.school}`);
    } else r.already = have.has(baseOf(r.code));
    r.include = mode === 'edit' || (!r.noCredit && !r.already && !r.graduate);
    return r;
  }) };
  renderReview();
  $('txDialog').showModal();
}
function eqLabel(r) {
  if (!r.equiv) return 'No direct UM equivalent';
  const c = findCourse(r.equiv); return `${r.equiv}${c ? ' ' + c.title : ''}`;
}
function renderReview() {
  const R = TX.rows, by = g => R.filter(r => r.group === g);
  const um = by('um'), pr = by('progress'), tr = by('transfer'), od = by('older');
  const edit = TX.mode === 'edit';
  $('txTitle').textContent = edit ? 'Match your transfer courses' : 'Review the courses we found';
  $('txSummary').innerHTML = edit
    ? 'For each course, choose the UM course it equals, or leave it as “no direct equivalent”.'
    : `Found <strong>${R.length}</strong> course${R.length === 1 ? '' : 's'}: ${um.length + od.length} from UM${od.length ? ` (${od.length} with older course numbers)` : ''}, ${pr.length} in progress, ${tr.length} from other schools. ` +
      'Nothing is added until you click the button at the bottom.';
  const meta = r => [r.group === 'transfer' && r.school ? esc(r.school) : '', r.graduate ? 'Graduate course' : '', r.grade ? `Grade ${esc(r.grade)}` : '', r.credits != null ? `${r.credits} credits` : '', r.term ? esc(r.term) : ''].filter(Boolean).join(' · ');
  const check = r => edit ? '' : `<input type="checkbox" data-txi="${r.i}" ${r.include ? 'checked' : ''}> `;
  const notes = r => [
    r.already ? '<span class="tx-note">Already in your profile</span>' : '',
    r.noCredit ? `<span class="tx-note tx-warn">Grade ${esc(r.grade)} usually earns no credit, so it starts unchecked</span>` : '',
    r.graduate && !r.noCredit && TX.mode !== 'edit' ? '<span class="tx-note">Graduate-level, so it starts unchecked</span>' : '',
    !isMatch(r.group) && !r.known ? '<span class="tx-note tx-warn">Not in the current UM catalog (it may have been renumbered)</span>' : '',
  ].join('');
  const simpleRow = r => `<li class="tx-row"><label>${check(r)}<strong>${esc(r.code)}</strong> ${esc(r.title)}</label>
    <div class="tx-meta">${meta(r)}</div>${notes(r)}</li>`;
  const xferRow = r => {
    const seen = new Set();
    const tag = c => r.sugg.same && c.code === r.sugg.same.code ? ' <span class="k">· same number</span>' : r.sugg.relatedSame.some(x => x.code === c.code) ? ' <span class="k">· same number, related subject</span>' : '';
    const btns = [r.sugg.same, ...r.sugg.relatedSame, ...r.sugg.similar, r.extra].filter(c => c && !seen.has(c.code) && seen.add(c.code)).map(c =>
      `<button type="button" class="eq-opt" data-eqi="${r.i}" data-code="${esc(c.code)}" aria-pressed="${r.equiv === c.code}">${esc(c.code)} <span class="k">${esc(c.title)}</span>${tag(c)}</button>`).join('');
    return `<li class="tx-row tx-xfer"><label>${check(r)}<strong>${esc(r.code || 'No course number')}</strong> ${esc(r.title)}</label>
      <div class="tx-meta">${meta(r)}</div>${notes(r)}
      <div class="eq" role="group" aria-label="UM equivalent for ${esc(r.code || r.title)}">
        <p class="eq-now">Counts at UM as: <strong id="eqnow-${r.i}">${esc(eqLabel(r))}</strong></p>
        <div class="eq-choices">${btns}<button type="button" class="eq-opt" data-eqi="${r.i}" data-code="" aria-pressed="${!r.equiv}">No direct equivalent</button></div>
        <label class="sr-only" for="eq-${r.i}">Search all UM courses for an equivalent to ${esc(r.code || r.title)}</label>
        <input id="eq-${r.i}" class="eq-search" autocomplete="off" placeholder="Or search all UM courses…">
      </div></li>`;
  };
  const section = (title, hint, rows, fn) => rows.length ? `<section class="tx-group"><h3>${title} <span class="k">(${rows.length})</span></h3>${hint ? `<p class="hint">${hint}</p>` : ''}<ul class="tx-list">${rows.map(fn).join('')}</ul></section>` : '';
  $('txBody').innerHTML =
    section('UM courses', 'Uncheck any you don’t want added.', um, simpleRow) +
    section('In progress', 'Courses you’re taking now. Pathfinder counts them as taken so it can suggest what comes next.', pr, simpleRow) +
    section('Older UM course numbers',
      'UM has renumbered many courses since these were taken. Pick today’s equivalent, or leave “No direct equivalent”.' + (edit ? '' : ` Pathfinder pre-selected ${od.filter(r => r.equiv).length} of ${od.length} where the match was clear, so check them.`), od, xferRow) +
    section(edit ? 'Transfer &amp; other courses' : 'From other schools',
      'Pick the UM course each one equals. “Same number” means UM uses the same course number; Montana’s public colleges share course numbers. If nothing fits, choose “No direct equivalent”. The Registrar makes the official decision.', tr, xferRow);
  // A search box for any UM course, on each transfer row.
  [...od, ...tr].forEach(r => attachCombo($(`eq-${r.i}`), { label: 'Matching UM courses', source: courseMatchesAll,
    onPick: it => { r.equiv = it.id; $(`eq-${r.i}`).value = ''; updateEq(r); }, onEnter: () => {} }));
  $('txMsg').textContent = '';
  updateSaveLabel();
}
// Update one row's equivalent without re-rendering, so keyboard focus stays put.
function updateEq(r) {
  const box = document.querySelector(`.eq-opt[data-eqi="${r.i}"][data-code=""]`).parentElement;
  if (r.equiv && !box.querySelector(`[data-code="${CSS.escape(r.equiv)}"]`)) {   // a searched course: add it as a choice
    const c = findCourse(r.equiv), b = document.createElement('button');
    b.type = 'button'; b.className = 'eq-opt'; b.dataset.eqi = r.i; b.dataset.code = r.equiv;
    b.innerHTML = `${esc(r.equiv)} <span class="k">${esc(c ? c.title : '')}</span>`; box.prepend(b);
  }
  box.querySelectorAll('.eq-opt').forEach(b => b.setAttribute('aria-pressed', b.dataset.code === r.equiv));
  $(`eqnow-${r.i}`).textContent = eqLabel(r);
  $('txMsg').textContent = `${r.code || r.title}: ${r.equiv ? 'counts as ' + eqLabel(r) : 'no direct UM equivalent'}.`;
}
function updateSaveLabel() {
  const n = TX.rows.filter(r => r.include).length;
  $('txSave').textContent = TX.mode === 'edit' ? 'Save' : n ? `Add ${n} course${n === 1 ? '' : 's'}` : 'Add courses';
  $('txSave').disabled = TX.mode !== 'edit' && !n;
}
function courseMatchesAll(q) {
  const n = q.toUpperCase().replace(/\s/g, ''), words = q.toLowerCase().split(/\s+/).filter(Boolean); if (n.length < 2) return [];
  const out = [];
  for (const c of byCode.values()) {
    if (c.level >= 500) continue;
    const codeHit = c.code.replace(/\s/g, '').startsWith(n), titleHit = words.every(w => c.title.toLowerCase().includes(w));
    if (codeHit || titleHit) out.push({ c, rank: codeHit ? 0 : 1 });
  }
  return out.sort((a, b) => a.rank - b.rank || a.c.code.localeCompare(b.c.code, undefined, { numeric: true }))
    .slice(0, 10).map(({ c }) => ({ id: c.code, label: c.code, sub: c.title }));
}
function closeReview() {
  const opener = TX && TX.opener; if ($('txDialog').open) $('txDialog').close(); TX = null;
  if (opener && opener.isConnected) opener.focus();
}
function saveReview() {
  let um = 0, xf = 0; const edit = TX.mode === 'edit';
  for (const r of TX.rows) {
    if (edit) { const t = S.transfer.find(x => x.id === r.id); if (t) t.equiv = r.equiv; continue; }
    if (!r.include) continue;
    if (isMatch(r.group)) {
      const id = `${r.code || r.title}|${r.school}`, t = S.transfer.find(x => x.id === id);
      if (t) t.equiv = r.equiv;
      else { S.transfer.push({ id, code: r.code, title: r.title, credits: r.credits, grade: r.grade, school: r.school, term: r.term, equiv: r.equiv }); xf++; }
    } else if (pushTaken(r.code, r)) um++;
  }
  closeReview(); renderAll();
  say(edit ? 'Saved your UM equivalents.' : `Added ${um} UM course${um === 1 ? '' : 's'}${xf ? ` and ${xf} more to match (under “Transfer & other courses”)` : ''}.`);
}
// Text from a paste box: plain lists of UM courses are added straight away;
// anything with other-school courses, in-progress courses or no-credit grades opens the review.
function importText(text) {
  if (notReady()) return;
  const items = Transcript.parse(String(text).split(/\r?\n/), txCtx);
  if (!items.length) return say('No course codes found. Codes look like “WRIT 101”: a subject and a number.');
  if (items.every(i => i.group === 'um' && i.known && !i.noCredit)) { const n = items.filter(i => pushTaken(i.code, i)).length; say(`Added ${n} course${n === 1 ? '' : 's'}.`); renderAll(); return; }
  openReview(items);
}
async function importFile(input) {
  const file = input.files[0]; input.value = '';
  if (!file || notReady()) return;
  say(`Reading ${file.name}…`);
  try {
    const items = Transcript.parse(await Transcript.readFile(file), txCtx);
    if (!items.length) return say('No course codes found in that file. If it’s a scan or photo, open your transcript in a browser and use Print → Save as PDF, or copy its text and paste it.');
    say(`Found ${items.length} courses. Review them in the window that opened.`);
    openReview(items);
  } catch (e) { say(e.message || 'Could not read that file.'); }
}
function addOtherCourse() {
  const text = $('xferCode').value.trim(); if (!text || notReady()) return;
  const m = text.match(/^([A-Za-z]{1,5})\s?(\d{3,4}[A-Za-z]{0,2})\b\s*[-–:]?\s*(.*)$/);
  const item = { group: 'transfer', code: m ? `${m[1].toUpperCase()} ${m[2].toUpperCase()}` : '', title: m ? m[3] : text,
    school: $('xferSchool').value.trim() || 'Another school', credits: null, grade: null, term: '', known: false };
  $('xferCode').value = ''; $('xferSchool').value = '';
  openReview([item]);
}

// ---------------- suggestion dropdown (ARIA 1.2 combobox) ----------------
// Our own list instead of <datalist>, which doesn't show reliably (hidden
// containers, iPhone Safari) and can't be styled or announced consistently.
function attachCombo(input, { source, onPick, onEnter, label }) {
  const wrap = document.createElement('div'); wrap.className = 'combo';
  input.replaceWith(wrap); wrap.append(input);
  const list = document.createElement('ul');
  list.id = input.id + '-list'; list.className = 'combo-list'; list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label); list.hidden = true; wrap.append(list);
  Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': list.id }).forEach(([k, v]) => input.setAttribute(k, v));
  let items = [], active = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
  const highlight = i => {
    active = i;
    [...list.children].forEach((li, k) => li.setAttribute('aria-selected', k === i));
    if (i >= 0) { input.setAttribute('aria-activedescendant', list.children[i].id); list.children[i].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };
  const open = () => {
    items = D ? source(input.value.trim()) : [];
    if (!items.length) return close();
    list.innerHTML = items.map((it, k) => `<li role="option" id="${list.id}-${k}" aria-selected="false"><span class="opt-main">${esc(it.label)}</span>${it.sub ? ` <span class="opt-sub">${esc(it.sub)}</span>` : ''}</li>`).join('');
    list.hidden = false; input.setAttribute('aria-expanded', 'true'); active = -1;
  };
  const pick = i => { const it = items[i]; close(); onPick(it); };
  input.addEventListener('input', open);
  input.addEventListener('focus', () => { if (input.value.trim()) open(); });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('keydown', e => {
    const isOpen = !list.hidden;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!isOpen) open(); else highlight(Math.min(active + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp' && isOpen) { e.preventDefault(); highlight(Math.max(active - 1, 0)); }
    else if (e.key === 'Escape' && isOpen) { e.preventDefault(); close(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (isOpen && active >= 0) pick(active); else { close(); onEnter(); } }
  });
  list.addEventListener('mousedown', e => e.preventDefault());   // keep focus in the input
  list.addEventListener('click', e => { const li = e.target.closest('[role=option]'); if (li) pick([...list.children].indexOf(li)); });
}
function programMatches(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return [];
  return PROGRAMS.filter(p => !S.programs.includes(p.id) && words.every(w => p.name.toLowerCase().includes(w)))
    .sort((a, b) => (b.name.toLowerCase().startsWith(words[0]) - a.name.toLowerCase().startsWith(words[0])) ||
      ((a.type === 'major' ? 0 : 1) - (b.type === 'major' ? 0 : 1)) || a.name.localeCompare(b.name))
    .slice(0, 10).map(p => ({ id: p.id, label: p.name, sub: typeNote(p) }));
}
function courseMatches(q) {
  const n = q.toUpperCase().replace(/\s+/g, ' ').trim(); if (n.length < 2) return [];
  const compact = n.replace(/\s/g, ''), words = q.toLowerCase().split(/\s+/).filter(Boolean), done = takenBases(), out = [];
  for (const c of byCode.values()) {
    if (done.has(c.base) || c.level >= 500) continue;
    const codeHit = c.code.replace(/\s/g, '').startsWith(compact);
    const titleHit = words.every(w => c.title.toLowerCase().includes(w));
    if (codeHit || titleHit) out.push({ c, rank: codeHit ? 0 : 1 });
  }
  return out.sort((a, b) => a.rank - b.rank || a.c.code.localeCompare(b.c.code, undefined, { numeric: true }))
    .slice(0, 10).map(({ c }) => ({ id: c.code, label: c.code, sub: c.title }));
}
const comboFor = {
  program: inp => attachCombo(inp, { label: 'Matching programs', source: programMatches,
    onPick: it => { addProgramId(it.id, inp); inp.focus(); }, onEnter: () => addProgram(inp) }),
  course: inp => attachCombo(inp, { label: 'Matching courses', source: courseMatches,
    onPick: it => { addTaken(it.id); inp.value = ''; inp.focus(); }, onEnter: () => { addTaken(inp.value); inp.value = ''; } }),
};

// ---------------- guided setup ----------------
let wStep = 1;
const wHas = n => n === 3 ? S.taken.length + S.transfer.length > 0 : [S.programs, S.interests][n - 1].length > 0;
function renderWizard() {
  $('wProgChips').innerHTML = myProgs().map(p => chip(p.name, p.id, 'programs', typeNote(p))).join('');
  $('wIntChips').innerHTML = S.interests.map(i => chip(i, i, 'interests')).join('');
  $('wTakenChips').innerHTML = S.taken.map(c => chip(c, c, 'taken', (findCourse(c) || GRADC.get(c))?.title)).join('') +
    S.transfer.map(t => chip(t.code || t.title, t.id, 'transfer', t.equiv ? `other school · counts as ${t.equiv}` : 'other school · no UM equivalent')).join('');
  const ideas = [...new Set([...IDEAS, ...S.interests.filter(i => IDEAS.includes(i))])];
  $('wIdeas').innerHTML = ideas.map(i => `<button type="button" data-toggle="${esc(i)}" aria-pressed="${S.interests.includes(i)}">${esc(i)}</button>`).join('');
  const last = wStep === 3;
  $('wNext').textContent = wHas(wStep) ? (last ? 'Show my course ideas' : 'Next') : (last ? 'Skip and show my course ideas' : 'Skip this step');
}
function wGo(n, focus = true) {
  wStep = n;
  document.querySelectorAll('.wiz-step').forEach(s => { s.hidden = +s.dataset.step !== n; });
  document.querySelectorAll('#wizSteps li').forEach(li => {
    const k = +li.dataset.step;
    if (k === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    li.classList.toggle('done', k < n);
    li.querySelector('.num').textContent = k < n ? '✓' : k;
    let sr = li.querySelector('.sr-only'); if (!sr) { sr = document.createElement('span'); sr.className = 'sr-only'; li.append(sr); }
    sr.textContent = k < n ? ' (done)' : k === n ? ' (current step)' : '';
  });
  $('wBack').hidden = n === 1; $('wMsg').textContent = '';
  renderWizard();
  if (focus) document.querySelector(`.wiz-step[data-step="${n}"] h3`).focus();
}
function wizShow(n = 1, focus = true) {
  $('helpDialog').open && $('helpDialog').close();
  $('wizard').hidden = false; $('layout').hidden = true;
  window.scrollTo(0, 0); wGo(n, focus);
}
function wizFinish() {
  S.onboarded = true;
  $('wizard').hidden = true; $('layout').hidden = false;
  renderAll();
  selectTab($('tab-suggest')); window.scrollTo(0, 0); $('main').focus();
  const n = S.interests.length + S.taken.length + S.transfer.length + S.programs.length;
  say(n ? 'Your course ideas are ready. You can edit your answers on the left at any time.' : 'Explore freely. Add answers on the left whenever you like.');
}
$('wNext').onclick = () => wStep < 3 ? wGo(wStep + 1) : wizFinish();
$('wBack').onclick = () => wGo(wStep - 1);
$('wExit').onclick = wizFinish;
$('wProgAdd').onclick = () => addProgram($('wProg'));
comboFor.program($('wProg'));
$('wIntAdd').onclick = () => addInterest(undefined, $('wInt'));
$('wInt').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addInterest(undefined, $('wInt')); } };
$('wTakenAdd').onclick = () => { addTaken($('wTaken').value); $('wTaken').value = ''; };
comboFor.course($('wTaken'));
$('wPasteBtn').onclick = () => { importText($('wPaste').value); $('wPaste').value = ''; };
$('wizAgain').onclick = () => wizShow(1);
// Help dialog
$('helpBtn').onclick = () => $('helpDialog').showModal();
$('helpClose').onclick = () => $('helpDialog').close();
$('helpWizard').onclick = () => wizShow(1);

// ---------------- plan document ----------------
// Describe the student's plan as simple blocks; plandoc.js turns them into a Word file or a print view.
function planBlocks() {
  const done = takenBases(), B = [];
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const course = code => findCourse(code);
  const credits = c => (c && c.credits) || '';
  B.push({ t: 'h1', text: 'My UM Pathfinder plan' });
  B.push({ t: 'p', text: REQ_YEAR.id === 'current' ? `Made ${today} from the ${REQ_YEAR.label}.`
    : `Made ${today}. Requirements follow my catalog year, the ${REQ_YEAR.label}. Course details come from the current ${yearLabel(D.catalogYear)}.` });
  B.push({ t: 'p', parts: [{ text: 'This is a plan for exploring, not an official record. ', bold: true },
    { text: 'Your degree audit and your academic advisor have the final word on requirements, substitutions and transfer credit.' }] });

  // What I study and what I'm curious about
  B.push({ t: 'h2', text: 'What I study' });
  const progs = myProgs();
  if (progs.length) B.push({ t: 'list', items: progs.map(p => [{ text: p.name, bold: true }, { text: typeNote(p) ? ` (${typeNote(p)})` : '' }, { text: p.totalHours ? `, ${p.totalHours} credits` : '' }]) });
  else B.push({ t: 'p', text: 'Undecided, or not added yet.' });
  if (S.interests.length) { B.push({ t: 'h2', text: 'What I’m curious about' }); B.push({ t: 'p', text: S.interests.join(', ') }); }

  // Courses I plan to take
  B.push({ t: 'h2', text: 'Courses I plan to take' });
  if (S.planned.length) {
    const rows = S.planned.map(code => {
      const c = course(code), b = baseOf(code);
      const pre = c ? prereqStatus(c, done) : { state: 'none' };
      const preText = { none: 'None listed', met: 'Met', check: 'Check with the department', missing: 'Not yet met' }[pre.state];
      const links = courseToProgs.get(b) || [];
      const mine = [...new Set(links.filter(l => S.programs.includes(l.prog.id)).map(l => l.prog.name))];
      const other = [...new Set(links.filter(l => !S.programs.includes(l.prog.id) && l.prog.type !== 'major').map(l => l.prog.name))];
      const counts = [...mine.map(n => `My ${n}`), ...other.slice(0, 2)].concat(other.length > 2 ? [other.length === 3 ? '1 more minor or certificate' : `${other.length - 2} more minors and certificates`] : []);
      if (c && c.genEd.length) counts.push('Gen Ed: ' + c.genEd.join(', '));
      return [code, c ? c.title : '', credits(c), c && c.offered ? c.offered : 'Not listed', preText, counts.join('; ') || 'Elective'];
    });
    B.push({ t: 'table', caption: `${rows.length} course${rows.length === 1 ? '' : 's'} saved to my plan`, head: ['Course', 'Title', 'Credits', 'Offered', 'Prerequisites', 'Counts toward'], rows });
    const sum = S.planned.reduce((s, code) => s + credNum(course(code)), 0);
    B.push({ t: 'p', text: `About ${sum} credits in total.` });
  } else B.push({ t: 'p', text: 'No courses saved yet. Use “Save to plan” on any course idea.' });

  // Courses I've taken
  if (S.taken.length) {
    B.push({ t: 'h2', text: 'Courses I’ve taken' });
    B.push({ t: 'table', caption: `${S.taken.length} UM course${S.taken.length === 1 ? '' : 's'}`, head: ['Course', 'Title', 'Credits'],
      rows: S.taken.map(code => { const c = course(code); return [code, c ? c.title : 'Not in the current catalog', credits(c)]; }) });
  }
  if (S.transfer.length) {
    B.push({ t: 'h2', text: 'Transfer and other courses' });
    B.push({ t: 'table', caption: 'Courses from other schools, AP or dual credit, and older UM course numbers', head: ['Course', 'Title', 'From', 'Counts at UM as'],
      rows: S.transfer.map(t => [t.code || '(no number)', t.title, t.school, t.equiv ? `${t.equiv} ${course(t.equiv)?.title || ''}`.trim() : 'No direct equivalent']) });
    B.push({ t: 'p', text: 'These equivalents are my own choices. The Registrar decides official transfer credit.' });
  }

  // Progress in my programs
  if (progs.length) {
    B.push({ t: 'h2', text: 'Progress in my programs' });
    const plan = plannedBases();
    for (const p of progs) {
      const all = [...p._codes], d = all.filter(b => done.has(b)).length, pl = all.filter(b => plan.has(b) && !done.has(b)).length;
      B.push({ t: 'h3', text: p.name });
      B.push({ t: 'p', parts: [{ text: `${d} of ${all.length} listed courses taken, ${pl} planned. ` }, { text: 'Official requirements', url: p.url }] });
    }
  }

  // Minors and certificates
  const minors = minorRows().slice(0, 5);
  if (minors.length) {
    B.push({ t: 'h2', text: 'Minors and certificates I’m closest to' });
    for (const r of minors) {
      B.push({ t: 'h3', text: r.p.name + (typeNote(r.p) ? ` (${typeNote(r.p)})` : '') });
      const facts = [`${r.d.length} taken, ${r.pl.length} planned`];
      if (r.p.totalHours) facts.push(`about ${r.credits} of ${r.p.totalHours} credits`);
      if (r.fitHits.length) facts.push(`fits my interest in ${r.fitHits.join(', ')}`);
      B.push({ t: 'p', text: facts.join('; ') + '.' });
      if (r.remaining.length) B.push({ t: 'p', parts: [{ text: 'Courses to look at next: ', bold: true }, { text: r.remaining.slice(0, 5).map(c => `${c.code} ${c.title}`).join('; ') }] });
      B.push({ t: 'p', parts: [{ text: 'Official requirements', url: r.p.url }] });
    }
  }

  // Skills and careers
  const prof = domainProfile().slice(0, 3);
  if (prof.length) {
    B.push({ t: 'h2', text: 'Skills I’m building and careers they lead to' });
    for (const x of prof) {
      B.push({ t: 'h3', text: x.d.name });
      B.push({ t: 'list', items: x.d.outcomes.slice(0, 3) });
      B.push({ t: 'p', parts: [{ text: 'Roles to explore: ', bold: true }, { text: x.d.careers.slice(0, 4).join(', ') }] });
    }
    const ids = new Set(prof.map(x => x.d.id)), combos = K.combos.filter(c => ids.has(c.a) && ids.has(c.b));
    if (combos.length) { B.push({ t: 'h3', text: 'Roles that combine my areas' }); B.push({ t: 'list', items: combos.map(c => [{ text: c.roles.join(', '), bold: true }, { text: `: ${c.why}` }]) }); }
  }

  // Graduate programs saved in Graduate study mode
  const gps = (S.gradPlan || []).map(id => GRAD.find(p => p.id === id)).filter(Boolean);
  if (gps.length) {
    B.push({ t: 'h2', text: 'Graduate programs I’m considering' });
    B.push({ t: 'p', text: 'Fit and foundation courses are estimates from the catalog and my courses. Admission requirements come from each program.' });
    for (const gp of gps) {
      const a = gradAnalysis(gp), f = FIT[a.fit];
      B.push({ t: 'h3', text: `${gp.name} (${GRAD_TYPES[gp.type] || 'Graduate'}, ${gp.totalHours} credits)` });
      B.push({ t: 'p', parts: [{ text: `${f.label}. `, bold: true }, { text: f.text + (a.core ? ` The closest UM undergraduate major is ${a.core.major.name}; I have ${a.core.have.length} of about ${a.core.need} of its core courses.` : '') }] });
      const ov = a.overlap.flatMap(g => g.items);
      if (ov.length) B.push({ t: 'p', parts: [{ text: 'Where my courses overlap: ', bold: true }, { text: ov.slice(0, 12).join(', ') + (ov.length > 12 ? `, and ${ov.length - 12} more` : '') + '.' }] });
      if (a.old.length) B.push({ t: 'p', parts: [{ text: `Courses over ${a.olderThan} years old: `, bold: true }, { text: `${a.old.join(', ')}. Ask the program whether these still count.` }] });
      B.push({ t: 'table', caption: 'Estimated timeline', head: ['Stage', 'Time'], rows: gradTimeline(gp, a) });
      if (a.found.length) B.push({ t: 'p', parts: [{ text: 'Foundation courses to consider: ', bold: true }, { text: a.found.slice(0, 6).map(c => `${c.code} ${c.title}`).join('; ') + (a.found.length > 6 ? `; and ${a.found.length - 6} more` : '') }] });
      B.push({ t: 'p', parts: [{ text: 'Official requirements', url: gp.url }] });
    }
  }

  // Next steps
  B.push({ t: 'h2', text: 'Next steps' });
  B.push({ t: 'list', items: [
    'Bring this plan to my academic advisor and compare it with my degree audit.',
    ...(S.transfer.some(t => t.equiv) ? ['Ask the Registrar or my advisor to confirm the transfer and older-course equivalents.'] : []),
    'Check that each planned course is offered in the term I want, and register early.',
    'Talk with UM Career Development about the roles above, and search Handshake for internships.',
  ] });
  return B;
}
function planFileName(ext) { return `UM-Pathfinder-plan-${new Date().toISOString().slice(0, 10)}.${ext}`; }
async function downloadPlanDocx(btn) {
  if (notReady()) return;
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'Making your document…';
  try {
    const blob = await PlanDoc.toDocx(planBlocks(), { title: 'My UM Pathfinder plan', subject: 'Course plan', description: 'Course plan made with UM Pathfinder' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = planFileName('docx'); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    say('Your plan was downloaded as a Word document.');
  } catch (e) { say(e.message || 'Could not make the document.'); }
  finally { btn.disabled = false; btn.textContent = label; }
}
function printPlan() {
  if (notReady()) return;
  $('printDoc').innerHTML = PlanDoc.toHTML(planBlocks());
  const t = document.title; document.title = 'My UM Pathfinder plan';   // the default PDF file name
  window.print();
  document.title = t;
}

// ---------------- tabs ----------------
function selectTab(btn) {
  document.querySelectorAll('[role=tab]').forEach(t => { const on = t === btn; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $(t.getAttribute('aria-controls')).hidden = !on; });
}
$('tabs').addEventListener('click', e => { const t = e.target.closest('[role=tab]'); t && selectTab(t); });
$('tabs').addEventListener('keydown', e => {
  const tabs = [...document.querySelectorAll('[role=tab]')]; const i = tabs.indexOf(document.activeElement);
  let n = null;
  if (e.key === 'ArrowRight') n = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
  else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = tabs.length - 1;
  if (n !== null) { e.preventDefault(); tabs[n].focus(); selectTab(tabs[n]); }
});

// ---------------- events ----------------
$('progAdd').onclick = addProgram;
// Use statement bodies: an on* handler that returns false cancels the keystroke.
comboFor.program($('progInput'));
$('intAdd').onclick = () => addInterest();
$('intInput').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addInterest(); } };
$('takenAdd').onclick = () => { addTaken($('takenInput').value); $('takenInput').value = ''; };
comboFor.course($('takenInput'));
$('takenPasteBtn').onclick = () => { importText($('takenPaste').value); $('takenPaste').value = ''; };
// Transcript upload, transfer courses and the review dialog
$('txFile').onchange = e => importFile(e.target);
$('wTxFile').onchange = e => importFile(e.target);
$('xferAdd').onclick = addOtherCourse;
$('xferCode').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addOtherCourse(); } };
$('xferMatchBtn').onclick = () => openReview(S.transfer.map(t => ({ ...t, group: t.school === OLDER ? 'older' : 'transfer' })), 'edit');
$('txSave').onclick = saveReview;
$('txClose').onclick = $('txCancel').onclick = closeReview;
$('txDialog').addEventListener('close', () => { if (TX) closeReview(); });   // Escape key
$('txBody').addEventListener('change', e => { const i = e.target.dataset.txi; if (i !== undefined) { TX.rows[+i].include = e.target.checked; updateSaveLabel(); } });
$('txBody').addEventListener('click', e => { const b = e.target.closest('.eq-opt'); if (b) { const r = TX.rows[+b.dataset.eqi]; r.equiv = b.dataset.code; updateEq(r); } });
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.remove) {
    const k = t.dataset.remove; S[k] = S[k].filter(x => (x && x.id !== undefined ? x.id : x) !== t.dataset.key); say('Removed.'); renderAll();
    // The removed chip's button is gone; put focus somewhere sensible.
    if (wizardOpen()) $(['wProg', 'wInt', 'wTaken'][wStep - 1]).focus();
  }
  else if (t.dataset.addprog) { const inp = $(t.dataset.for); addProgramId(t.dataset.addprog, inp); inp.focus(); }
  else if (t.dataset.mode) setMode(t.dataset.mode);
  else if (t.dataset.gopen) toggleGrad(t.dataset.gopen, t.getAttribute('aria-expanded') !== 'true');
  else if (t.dataset.gplan) {
    const id = t.dataset.gplan, g = S.gradPlan || (S.gradPlan = []);
    S.gradPlan = g.includes(id) ? g.filter(x => x !== id) : [...g, id];
    const gp = GRAD.find(p => p.id === id);
    say(`${gp ? gp.name : 'Program'} ${S.gradPlan.includes(id) ? 'saved to' : 'removed from'} your plan.`); renderAll();
  }
  else if (t.dataset.goyear) { $('catYear').scrollIntoView({ block: 'center' }); $('catYear').focus(); }
  else if (t.dataset.wizard) wizShow(+t.dataset.wizard);
  else if (t.dataset.toggle) toggleInterest(t.dataset.toggle);
  else if (t.dataset.idea) addInterest(t.dataset.idea);
  else if (t.dataset.plan) {
    const code = t.dataset.plan, b = baseOf(code);
    S.planned = S.planned.some(x => baseOf(x) === b) ? S.planned.filter(x => baseOf(x) !== b) : [...S.planned, code];
    say(`${code} ${S.planned.some(x => baseOf(x) === b) ? 'saved to' : 'removed from'} your plan.`); renderAll();
  } else if (t.dataset.took) addTaken(t.dataset.took);
});
let qTimer; $('q').oninput = () => { clearTimeout(qTimer); qTimer = setTimeout(() => { shown = 30; renderSuggestions(); }, 250); };
[['fOutside', 'outside'], ['fPrereq', 'prereq'], ['fGenEd', 'genEd'], ['fFeeds', 'feeds']].forEach(([id, k]) => {
  $(id).checked = !!S.filters[k]; $(id).onchange = () => { S.filters[k] = $(id).checked; shown = 30; save(); renderSuggestions(); };
});
$('fLevel').value = S.filters.level || 'all';
// Keep the filter panel open when filters are already on, so they're never hidden.
updateFilterCount(); $('narrow').open = $('filterCount').textContent !== '';
$('fLevel').onchange = () => { S.filters.level = $('fLevel').value; save(); renderSuggestions(); };
$('moreBtn').onclick = () => { shown += 30; renderSuggestions(); };
let gqTimer; $('gq').oninput = () => { clearTimeout(gqTimer); gqTimer = setTimeout(() => { gShown = 15; renderGrad(); }, 250); };
$('gType').onchange = () => { gShown = 15; renderGrad(); };
$('gYear').value = S.gradYear || '';
$('gYear').oninput = e => {
  const v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v !== e.target.value) e.target.value = v;
  if (v.length === 4 || !v) { S.gradYear = v; if (!gradYearNum()) S.gradYear = ''; save(); renderGrad(); }
};
$('gMore').onclick = () => { gShown += 15; renderGrad(); };
// Job links change only when the student presses the button (or Enter), with a confirmation.
const locMsg = l => l ? `Job links now search ${l}.` : 'Job links now search everywhere.';
function syncLoc() { $('loc').value = S.location || ''; $('locStatus').textContent = locMsg((S.location || '').trim()); }
syncLoc();
$('locForm').onsubmit = e => {
  e.preventDefault();
  S.location = $('loc').value.trim(); $('loc').value = S.location;
  const had = document.activeElement;
  save(); renderCareers();
  if (had && had !== document.body) had.focus();   // moving the form drops focus; put it back
  // Show that something changed: count the updated searches and briefly highlight them.
  const n = document.querySelectorAll('#careers .links').length;
  $('locStatus').textContent = n ? `Updated ${n} job search${n === 1 ? '' : 'es'} below to ${S.location || 'anywhere'}.` : locMsg(S.location);
  document.querySelectorAll('#careers .links').forEach(el => el.classList.add('just-updated'));
};
$('resetBtn').onclick = () => { if (confirm('Clear your programs, interests and courses?')) { S = blank(); syncLoc(); applyCatalogYear('current').then(() => { renderAll(); wizShow(1); say('Cleared. Let’s start again.'); }); } };
$('docxBtn').onclick = e => downloadPlanDocx(e.currentTarget);
$('printBtn').onclick = printPlan;
// Backup file (JSON): only for loading the plan back into Pathfinder.
$('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify({ ...S, exportedAt: new Date().toISOString(), catalog: D.catalogYear }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = planFileName('json'); say('Backup saved. Use “Load a backup file” to open it in Pathfinder on any computer.'); a.click(); URL.revokeObjectURL(a.href);
};
$('importFile').onchange = async e => {
  try { const j = JSON.parse(await e.target.files[0].text()); S = Object.assign(blank(), j); syncLoc(); await applyCatalogYear(S.catalog || 'current'); renderAll(); say('Plan loaded.'); }
  catch { say('That file isn’t a Pathfinder plan.'); }
  e.target.value = '';
};

// ---------------- graduate study ----------------
// How a student's undergraduate background lines up with UM graduate programs, and a realistic
// picture of what getting there would take. Three kinds of evidence, labelled as such:
//   catalog  — the program's required courses, credits, and any prerequisites a course lists;
//   estimate — how much of the field's undergraduate core the student has (closest UM major);
//   general  — how graduate admissions usually work (knowledge.js), with links to UM's Graduate School.
const GRAD_TYPES = { masters: 'Master’s', doctoral: 'Doctoral', certificate: 'Graduate certificate', specialist: 'Specialist' };
const GRAD_LOAD = 9, GRAD_PART = 6, UG_LOAD = 12;   // credits per semester: full-time graduate, part-time graduate, undergraduate
const anyC = b => byBase.get(b) || GRADC.get(b);
const gradCourse = code => GRADC.get(normCode(code)) || findCourse(code);
function indexGrad() {
  GRAD = D.gradPrograms || [];
  for (const p of GRAD) {
    p.id = p.id.split('/').pop();
    p._codes = new Set();
    p.groups.forEach(g => g.courses.forEach(x => [x.code, ...x.or].forEach(c => p._codes.add(normCode(c)))));
    const nums = String(p.totalHours || '').match(/\d+(\.\d+)?/g) || [];
    p._hours = nums.length ? [parseFloat(nums[0]), parseFloat(nums[nums.length - 1])] : null;
    p._subjects = new Map();
    for (const c of p._codes) { const s = c.split(' ')[0]; p._subjects.set(s, (p._subjects.get(s) || 0) + 1); }
    p._vec = new Map();
    for (const c of p._codes) addVec(p._vec, normCode(c), 1);
    p._norm = vnorm(p._vec);
    p._culminating = [...new Set(p.groups.flatMap(g => [g.section, g.rule, ...g.courses.map(x => x.title || gradCourse(x.code)?.title || '')])
      .join(' ').match(/thesis|dissertation|professional paper|capstone|portfolio|internship|practicum|comprehensive exam/gi) || [])]
      .map(w => w.toLowerCase());
  }
}
// The student's background as one text vector (taken courses, transfer equivalents; planned counts half).
function backgroundVec() {
  const acc = new Map();
  takenCodes().forEach(x => { const c = findCourse(x); c && addVec(acc, c.code, 1); });
  S.planned.forEach(x => { const c = findCourse(x); c && addVec(acc, c.code, 0.5); });
  return { acc, norm: vnorm(acc) };
}
const hasBackground = () => takenCodes().length > 0 || myProgs().some(p => p.type === 'major');
// The UM undergraduate major closest to a graduate program: the one whose courses share the most
// subjects with the program. The student's own major wins if it's reasonably close.
function relatedMajor(gp) {
  const score = p => {
    const codes = [...new Set(p.groups.flatMap(g => g.courses.map(x => baseOf(x.code))))].filter(b => (courseToProgs.get(b) || []).length <= 25);
    if (codes.length < 4) return 0;
    return codes.filter(b => gp._subjects.has(b.split(' ')[0])).length / codes.length;
  };
  const own = myProgs().filter(p => p.type === 'major').map(p => ({ p, s: score(p) })).sort((a, b) => b.s - a.s)[0];
  if (own && own.s >= 0.25) return { major: own.p, own: true, core: coreOf(own.p) };
  let best = null;
  for (const p of CURRENT_PROGRAMS.filter(p => p.type === 'major')) { const s = score(p); if (s >= 0.15 && (!best || s > best.s)) best = { p, s }; }
  return best ? { major: best.p, own: false, core: coreOf(best.p) } : null;
}
// A major's core, counted in requirement slots: "all of the following" needs every course;
// "complete four of the following" needs four. Courses nearly every program lists are skipped.
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
function coreOf(p) {
  const groups = [];
  for (const g of p.groups) {
    // Foundations are the field's 100–300-level courses; 400-level courses are advanced work, not entry expectations.
    const items = [...new Set(g.courses.map(x => baseOf(x.code)))].filter(b => (courseToProgs.get(b) || []).length <= 25 && byBase.get(b) && byBase.get(b).level < 400);
    if (!items.length) continue;
    const m = g.rule.toLowerCase().match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b(?! credits?)/), cr = g.rule.match(/(\d+)\s*credits?/i);
    let need = /all of the following|complete the following|required/i.test(g.rule) ? items.length
      : m ? (NUMW[m[1]] || +m[1]) : cr ? Math.ceil(+cr[1] / 3) : Math.min(2, items.length);
    groups.push({ items, need: Math.min(need, items.length) });
  }
  return groups;
}
// Broad areas (knowledge.js) that a set of course codes belongs to, as shares that add up to 1.
function areaShares(codes) {
  const m = new Map(); let n = 0;
  for (const code of codes) {
    const s = String(code).split(' ')[0];
    for (const d of K.domains) if (d.subjects.includes(s)) { m.set(d.id, (m.get(d.id) || 0) + 1); n++; }
  }
  for (const [k, v] of m) m.set(k, v / (n || 1));
  return m;
}
// ---- When courses were taken ----
// Terms come from an uploaded transcript; otherwise the year the student finished their degree
// is a lower bound ("at least N years ago").
const SEASON = { winter: 0.05, spring: 0.35, summer: 0.6, autumn: 0.85, fall: 0.85 };
const nowYear = () => { const d = new Date(); return d.getFullYear() + d.getMonth() / 12; };
function termYear(term) { const m = String(term || '').match(/(winter|spring|summer|autumn|fall)?\s*((?:19|20)\d\d)/i); return m ? +m[2] + (m[1] ? SEASON[m[1].toLowerCase()] : 0.5) : null; }
const gradYearNum = () => { const y = parseInt(S.gradYear, 10); return y >= 1950 && y <= 2100 ? y : null; };
function courseWhen(base) {
  const info = (S.cinfo || {})[base];
  let t = info ? termYear(info.term) : null, label = info && info.term, grade = info && info.grade;
  if (t == null) { const x = S.transfer.find(x => x.equiv && baseOf(x.equiv) === base && x.term); if (x) { t = termYear(x.term); label = x.term; grade = x.grade; } }
  if (t != null) return { t, label, grade, exact: true, age: Math.max(0, nowYear() - t) };
  const gy = gradYearNum();
  if (gy) return { t: gy, label: gy > nowYear() ? `degree expected ${gy}` : `before ${gy + 1}`, grade, exact: false, age: Math.max(0, nowYear() - gy - 0.5) };
  return null;
}
const yrs = a => a < 1 ? 'under a year' : `${Math.floor(a)} year${Math.floor(a) === 1 ? '' : 's'}`;
const ageText = w => !w ? '' : w.exact ? `${w.label}, ${w.age < 1 ? 'this past year' : `${yrs(w.age)} ago`}` : w.t > nowYear() ? '' : `at least ${yrs(w.age)} ago`;
// UM Graduate School rules that apply to a program (knowledge.js → graduate.policy).
function gradPolicy(gp) {
  const P = K.graduate && K.graduate.policy; if (!P) return null;
  const tl = P.timeLimit[gp.type];
  const years = tl ? (tl.match && tl.match.test(gp.url) ? tl.matchYears : tl.years) : null;
  const tm = P.transferMax.find(r => r.match ? r.match.test(gp.name) : r.type === gp.type);
  return { years, tl, transfer: tm ? tm.text : null, accel: P.accelerated.some(re => re.test(gp.name)), url: P.url, rules: P.transferRules };
}
// Years after which it's worth asking whether an undergraduate course still counts (general guidance).
function recencyLimit(gp) {
  const R = K.graduate && K.graduate.recency; if (!R) return null;
  const top = [...areaShares([...gp._codes])].sort((a, b) => b[1] - a[1])[0];
  return top && R.stricterAreas.includes(top[0]) ? R.stricterAskAfter : R.askAfter;
}
const stillUndergrad = () => { const gy = gradYearNum(); return gy ? gy >= new Date().getFullYear() : null; };   // null: not known
const lowGrade = g => /^(B-|C|D|F|P|S|CR|NC|U|W)/i.test(String(g || '').trim());
function gradAnalysis(gp) {
  const done = takenBases(), plan = plannedBases(), bg = backgroundVec();
  const sim = bg.norm && gp._norm ? (() => { let d = 0; for (const [t, x] of gp._vec) { const y = bg.acc.get(t); if (y) d += x * y; } return d / (gp._norm * bg.norm); })() : 0;
  // Area overlap: how much the program's areas match the student's (courses taken plus their majors).
  const mine = [...takenCodes(), ...myProgs().filter(p => p.type === 'major').flatMap(p => [...p._codes])];
  const pa = areaShares([...gp._codes]), sa = areaShares(mine);
  let areaOverlap = 0; for (const [k, v] of pa) areaOverlap += Math.min(v, sa.get(k) || 0);
  const sharedAreas = [...pa.keys()].filter(k => (sa.get(k) || 0) >= 0.1).map(k => K.domains.find(d => d.id === k).name);
  const rel = relatedMajor(gp);
  let core = null, realHave = [];
  if (rel && rel.core.length) {
    let need = 0, have = 0; const haveList = [], missing = [];
    for (const g of rel.core) {
      const got = g.items.filter(b => done.has(b));
      need += g.need; have += Math.min(g.need, got.length); haveList.push(...got.slice(0, g.need));
      const short = g.need - Math.min(g.need, got.length);
      if (short > 0) missing.push(...g.items.filter(b => !done.has(b)).map(b => byBase.get(b)).sort((x, y) => x.level - y.level).slice(0, short).map(c => c.base));
    }
    const cr = list => list.reduce((s, b) => s + credNum(byBase.get(b)), 0);
    core = { major: rel.major, own: rel.own, need, have: haveList, missing, haveCr: cr(haveList), missCr: cr(missing), totalCr: cr(haveList) + cr(missing),
      coverage: need ? have / need : 0 };
    realHave = haveList;
    // The student's own degree: its core counts as done, even if they haven't entered every course.
    if (rel.own) Object.assign(core, { have: [...haveList, ...missing], missing: [], haveCr: core.totalCr, missCr: 0, coverage: 1 });
  }
  // Undergraduate prerequisites the catalog lists for this program's courses (firm).
  // Only courses everyone in the program must take: a prerequisite of an optional elective isn't a foundation.
  const listed = new Map(), met = new Map();
  const requiredCodes = gp.groups.filter(g => /all of the following|complete the following|required/i.test(g.rule) || g.courses.length <= 2)
    .flatMap(g => g.courses.map(x => normCode(x.code)));
  for (const code of new Set(requiredCodes)) {
    const c = gradCourse(code); if (!c || !c.prereq) continue;
    for (const m of c.prereq.matchAll(CODE_RE)) {
      const b = `${m[1]} ${m[2]}`;
      if (+m[2] >= 500 || !byBase.get(b)) continue;
      const into = done.has(b) ? met : listed;
      if (!into.has(b)) into.set(b, []);
      if (!into.get(b).includes(c.code)) into.get(b).push(c.code);
    }
  }
  // Where the student's courses overlap with this program, most direct evidence first.
  const progBases = new Set([...gp._codes].map(baseOf));
  const areaSubj = new Set(K.domains.filter(d => sharedAreas.includes(d.name)).flatMap(d => d.subjects));
  const used = new Set(), groupOf = (key, label, list) => { const items = [...new Set(list)].filter(b => !used.has(b) && anyC(b)); items.forEach(b => used.add(b)); return items.length ? { key, label, items } : null; };
  const doneList = [...done].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const overlap = [
    groupOf('direct', 'Courses this program lists that you’ve taken', doneList.filter(b => progBases.has(b))),
    groupOf('prereq', 'Listed prerequisites you’ve already met', [...met.keys()]),
    groupOf('core', rel ? `Core courses of ${rel.major.name} you’ve taken` : '', realHave),
    groupOf('subject', 'Your courses in the same subjects as this program', doneList.filter(b => gp._subjects.has(b.split(' ')[0]))),
    groupOf('area', 'Your courses in the same broad areas', doneList.filter(b => areaSubj.has(b.split(' ')[0]))),
  ].filter(Boolean);
  // How old those courses are.
  const olderThan = recencyLimit(gp), dated = [], old = [];
  // Graduate courses are judged by UM’s time limit below, not this general guidance.
  for (const b of overlap.flatMap(g => g.items).filter(b => anyC(b).level < 500)) { const w = courseWhen(b); if (w) { dated.push(b); if (w.age >= olderThan) old.push(b); } }
  // Graduate-level courses already taken in this program's subjects: they'd fall under UM's time limit.
  const pol = gradPolicy(gp);
  const prior = doneList.filter(b => anyC(b) && anyC(b).level >= 500 && (progBases.has(b) || gp._subjects.has(b.split(' ')[0])))
    .map(b => { const w = courseWhen(b); const until = w && w.exact && pol && pol.years ? w.t + pol.years : null;
      return { b, w, until, left: until != null ? until - nowYear() : null, low: w && lowGrade(w.grade) }; });
  // Fit, from the strongest evidence available.
  let fit = 'unknown';
  if (hasBackground()) {
    if ((core && core.coverage >= 0.6) || sim >= 0.35 || areaOverlap >= 0.6) fit = 'builds';
    else if ((core && core.coverage >= 0.25) || sim >= 0.15 || areaOverlap >= 0.25) fit = 'overlap';
    else fit = 'change';
  }
  // Foundations to consider: listed prerequisites first, then missing core, lower levels first.
  const found = [...new Set([...listed.keys(), ...(core && gp.type !== 'certificate' ? core.missing : [])])].map(b => byBase.get(b)).filter(Boolean)
    .sort((a, b) => (listed.has(b.base) - listed.has(a.base)) || a.level - b.level);
  const listedCr = [...listed.keys()].reduce((s, b) => s + credNum(byBase.get(b)), 0);
  // Graduate certificates are often designed for people from other fields: count only listed prerequisites.
  const coreCr = core && gp.type !== 'certificate' ? core.missCr : 0;
  const bridgeHi = Math.max(coreCr, listedCr);
  const bridgeLo = Math.min(bridgeHi, Math.max(listedCr, Math.round(coreCr * 0.3)));
  return { sim, areaOverlap, sharedAreas, core, listed, met, fit, found, bridgeLo, bridgeHi, planned: [...plan], coreTaken: realHave.length, overlap, dated, old, olderThan, pol, prior };
}
// Interest match for a graduate program: its name, plus its best-matching courses.
function gradInterest(gp, exp) {
  if (!exp.length) return { score: 0, hits: [] };
  const hits = new Set(); const scores = [];
  for (const code of gp._codes) { const c = gradCourse(code); if (!c || !c._lc) continue; const r = interestScore(c, exp); if (r.score) { scores.push(r.score); r.hits.forEach(h => hits.add(h)); } }
  const nameHit = exp.filter(it => it.phrases.some(ph => gp.name.toLowerCase().includes(ph)));
  nameHit.forEach(it => hits.add(it.label));
  scores.sort((a, b) => b - a);
  return { score: scores.slice(0, 3).reduce((s, x) => s + x, 0) + nameHit.length * 3, hits: [...hits] };
}
const FIT = {
  builds: { label: 'Builds on your background', cls: 'b-green', text: 'Your coursework covers much of what this field expects.' },
  overlap: { label: 'Some overlap', cls: 'b-blue', text: 'You have part of the background; expect some foundation courses.' },
  change: { label: 'A field change', cls: 'b-amber', text: 'Most of the expected background would be new to you. It’s doable, and it takes planning.' },
  unknown: { label: 'Add your background', cls: 'b-plain', text: 'Add your major or the courses you’ve taken to see how this fits.' },
};
const semesters = cr => Math.max(1, Math.ceil(cr / GRAD_LOAD));
const range = (a, b, unit) => a === b ? `${a} ${unit}${a === 1 ? '' : 's'}` : `${a}–${b} ${unit}s`;
function gradTimeline(gp, a) {
  const [lo, hi] = gp._hours || [0, 0];
  const rows = [];
  if (a.fit === 'unknown') rows.push(['Foundation courses', 'Add your undergraduate major or courses to estimate this.']);
  else if (a.bridgeHi > 0) rows.push(['Foundation courses (estimate)', `about ${a.bridgeLo === a.bridgeHi ? a.bridgeHi : `${a.bridgeLo}–${a.bridgeHi}`} credits: ${range(Math.max(1, Math.ceil(a.bridgeLo / UG_LOAD)), Math.max(1, Math.ceil(a.bridgeHi / UG_LOAD)), 'semester')} at ${UG_LOAD} credits a semester, or fewer alongside other work`]);
  else if (gp.type === 'certificate') rows.push(['Foundation courses', a.listed.size ? 'Only the listed prerequisites above.' : 'None listed in the catalog. Certificates are often open to people from other fields; confirm with the program.']);
  else if (a.fit === 'builds') rows.push(['Foundation courses', 'Probably few or none, based on your courses. Confirm with the program.']);
  else if (a.fit !== 'unknown') rows.push(['Foundation courses', 'Pathfinder can’t estimate this one from the catalog. Expect some if the field is new to you, and ask the program which courses it expects.']);
  if (lo) rows.push(['The program (catalog)', `${gp.totalHours} credits: about ${range(semesters(lo), semesters(hi), 'semester')} full time (${GRAD_LOAD} credits a semester), or ${range(Math.ceil(lo / GRAD_PART), Math.ceil(hi / GRAD_PART), 'semester')} part time (${GRAD_PART} credits)`]);
  if (a.pol && a.pol.years) rows.push(['Time limit (UM policy)', `Everything for the ${gp.type === 'certificate' ? 'certificate' : 'degree'}, including transferred and non-degree credits, must be finished within ${a.pol.years} years. Older courses must be recertified.`]);
  if (gp.type === 'doctoral') rows.push(['Research (general)', 'Doctoral programs add research, exams and a dissertation, so they usually take several years beyond the credits. Ask the program for its typical time to degree.']);
  rows.push(['Applying (general)', 'Most programs admit once or twice a year, with deadlines several months ahead. Start about a year before you’d like to begin.']);
  return rows;
}
function gradRows() {
  const q = $('gq').value.trim(), type = $('gType').value;
  const exp = expandInterests(q ? [q] : S.interests);
  const rows = [];
  for (const gp of GRAD) {
    if (type !== 'all' && gp.type !== type) continue;
    const ints = gradInterest(gp, exp);
    if (q && !ints.score && !gp.name.toLowerCase().includes(q.toLowerCase())) continue;
    const a = gradAnalysis(gp);
    const fitBonus = { builds: 3, overlap: 1.5, change: 0, unknown: 0 }[a.fit];
    // An interest match alone (a shared word) is weak evidence for a field change, so it counts for less.
    rows.push({ gp, a, ints, score: ints.score * (a.fit === 'change' ? 0.6 : 1) + a.sim * 20 + fitBonus });
  }
  return rows.sort((x, y) => y.score - x.score || x.gp.name.localeCompare(y.gp.name));
}
let gShown = 15;
const gOpen = new Set();   // program ids whose "What would it take?" panel is open
function renderGrad() {
  if (!D || $('gradView').hidden) return;
  // Re-rendering replaces the list: remember the focused control so it can be restored.
  const act = document.activeElement, inList = act && act.closest && act.closest('#gResults');
  const focusKey = inList ? { plan: act.dataset.plan, gplan: act.dataset.gplan, gopen: act.dataset.gopen, box: act.closest('.gdetail')?.id } : null;
  if (document.activeElement !== $('gYear')) $('gYear').value = S.gradYear || '';
  const rows = gradRows();
  const bgNote = hasBackground() ? '' : ' Add your undergraduate major and the courses you’ve taken on the left, or upload a transcript, to see how each program fits your background.';
  $('gCount').textContent = `${rows.length} graduate program${rows.length === 1 ? '' : 's'} at UM.${bgNote}`;
  const gplan = new Set(S.gradPlan || []);
  $('gResults').innerHTML = rows.slice(0, gShown).map(({ gp, a, ints }) => {
    const f = FIT[a.fit];
    const why = [];
    if (ints.hits.length) why.push(`matches <strong>${ints.hits.map(esc).join(', ')}</strong>`);
    if (a.core && a.core.have.length) why.push(`you have ${a.core.have.length} of about ${a.core.need} core courses in ${esc(a.core.major.name)}`);
    else if (a.sharedAreas.length) why.push(`same area as your studies: ${a.sharedAreas.map(esc).join(', ')}`);
    const ov = a.overlap.filter(g => g.key !== 'area').flatMap(g => g.items);
    if (ov.length) why.push(`overlaps on ${ov.slice(0, 4).map(b => `<strong>${esc(b)}</strong>`).join(', ')}${ov.length > 4 ? ` and ${ov.length - 4} more` : ''}`);
    const oldFlag = a.old.length && a.old.length >= a.dated.length / 2;
    const saved = gplan.has(gp.id);
    return `<li class="card gcard">
      <h3>${esc(gp.name)}</h3>
      <p class="meta">${esc(GRAD_TYPES[gp.type] || 'Graduate')} · ${esc(gp.totalHours || '?')} credits</p>
      ${why.length ? `<p class="why"><span class="why-label">Why it fits:</span> ${why.join('; ')}</p>` : ''}
      <ul class="badges" aria-label="Fit for ${esc(gp.name)}"><li class="badge ${f.cls}">${f.label}</li>${a.listed.size ? `<li class="badge b-amber">${a.listed.size} listed prerequisite${a.listed.size === 1 ? '' : 's'} to take</li>` : ''}${oldFlag ? `<li class="badge b-amber">Coursework over ${a.olderThan} years old: check</li>` : ''}</ul>
      <div class="card-actions">
        <button type="button" data-gopen="${esc(gp.id)}" aria-expanded="false" aria-controls="gd-${esc(gp.id)}">What would it take?</button>
        <button type="button" class="btn-ghost" data-gplan="${esc(gp.id)}" aria-pressed="${saved}">${saved ? 'In my plan ✓' : 'Save to my plan'}</button>
        <a href="${esc(gp.url)}" target="_blank" rel="noopener">Official requirements<span class="sr-only"> for ${esc(gp.name)} (opens in new tab)</span></a>
      </div>
      <div class="gdetail" id="gd-${esc(gp.id)}" hidden></div></li>`;
  }).join('') || '<li class="empty">No graduate programs match. Try a broader word, or set the type to “All”.</li>';
  $('gMore').hidden = rows.length <= gShown;
  for (const id of gOpen) toggleGrad(id, true);
  if (focusKey) {
    const scope = focusKey.box ? $(focusKey.box) : $('gResults');
    const sel = focusKey.plan ? `[data-plan="${CSS.escape(focusKey.plan)}"]` : focusKey.gplan ? `[data-gplan="${CSS.escape(focusKey.gplan)}"]` : focusKey.gopen ? `[data-gopen="${CSS.escape(focusKey.gopen)}"]` : null;
    const el = scope && sel && scope.querySelector(sel); if (el) el.focus();
  }
}
// Open or close a program's "What would it take?" panel (built when first opened).
function toggleGrad(id, open) {
  const btn = document.querySelector(`[data-gopen="${CSS.escape(id)}"]`), box = $(`gd-${id}`);
  if (!btn || !box) return;
  const gp = GRAD.find(p => p.id === id);
  if (open) { box.innerHTML = gradDetail(gp); box.hidden = false; gOpen.add(id); }
  else { box.hidden = true; gOpen.delete(id); }
  btn.setAttribute('aria-expanded', open);
  btn.textContent = open ? 'Hide details' : 'What would it take?';
}
function gradDetail(gp) {
  const a = gradAnalysis(gp), f = FIT[a.fit];
  const struct = gp.groups.slice(0, 6).map(g => `<li><strong>${esc(g.section)}</strong>: ${esc(g.rule)}${g.credits ? ` (${esc(g.credits)} credits)` : ''}</li>`).join('');
  const cert = GRAD.filter(c => c.type === 'certificate' && c !== gp && [...c._subjects.keys()].some(s => gp._subjects.has(s)))
    .sort((x, y) => (x._hours ? x._hours[0] : 99) - (y._hours ? y._hours[0] : 99))[0];
  const foundList = a.found.slice(0, 8).map(c => {
    const inPlan = plannedBases().has(c.base), firm = a.listed.has(c.base);
    return `<li><span><strong>${esc(c.code)}</strong> ${esc(c.title)} <span class="k">${esc(c.credits || '?')} cr${firm ? ` · listed prerequisite for ${a.listed.get(c.base).map(esc).join(', ')}` : ''}</span></span>
      <button type="button" class="btn-ghost btn-small" data-plan="${esc(c.code)}" aria-pressed="${inPlan}">${inPlan ? 'In my plan ✓' : 'Save to plan'}</button></li>`;
  }).join('');
  const fitText = a.core
    ? a.core.own ? `Your degree, <strong>${esc(a.core.major.name)}</strong>, is the UM undergraduate major closest to this program, so you have the field’s foundations.` + (a.sharedAreas.length ? ` Shared areas: ${a.sharedAreas.map(esc).join(', ')}.` : '')
    : `The closest UM undergraduate major, <strong>${esc(a.core.major.name)}</strong>, has about ${a.core.need} core courses (about ${a.core.totalCr} credits). You have ${a.core.have.length} of them${a.core.haveCr ? ` (about ${a.core.haveCr} credits)` : ''}.` + (a.sharedAreas.length ? ` This program is in an area you’ve studied: ${a.sharedAreas.map(esc).join(', ')}.` : '')
    : 'No single UM undergraduate major lines up closely with this program, so Pathfinder can’t estimate a core to compare against.' + (a.sharedAreas.length ? ` It is in an area you’ve studied (${a.sharedAreas.map(esc).join(', ')}), which is why it isn’t rated a field change.` : '');
  const steps = [
    a.found.length ? 'Take foundation courses before you apply: as electives if you’re still an undergraduate, or later as a non-degree or post-baccalaureate student. Save the ones above to your plan.' : '',
    'Email the program’s graduate coordinator. Ask which background courses they expect, whether any can be finished in your first semester, and what the application needs. Admission requirements aren’t in the catalog.',
    gp.type === 'doctoral' || gp._culminating.some(w => /thesis|dissertation/.test(w)) ? 'Read faculty research pages and contact one or two faculty whose work fits yours. Research programs often admit through a faculty advisor.' : '',
    cert ? `Consider the <strong>${esc(cert.name)}</strong> (${esc(cert.totalHours)} credits) as a lower-commitment way to start; ask whether its courses can count toward the degree later.` : '',
    'Ask about teaching or research assistantships, which can cover tuition and pay a stipend in many programs.',
  ].filter(Boolean);
  // Where it overlaps: each course with when it was taken, and a flag if it's old for this field.
  const oldSet = new Set(a.old);
  const courseLi = b => { const c = anyC(b), w = courseWhen(b), at = ageText(w);
    const extra = a.met.has(b) ? `prerequisite for ${a.met.get(b).map(esc).join(', ')}` : '';
    return `<li><strong>${esc(c.code)}</strong> ${esc(c.title)}<span class="k">${[extra, at ? esc(at) : ''].filter(Boolean).map(x => ` · ${x}`).join('')}</span>${oldSet.has(b) ? ` <span class="badge b-amber">Over ${a.olderThan} years: check</span>` : ''}${a.prior.some(p => p.b === b && p.left != null && p.left <= 0) ? ` <span class="badge b-amber">Past UM’s ${a.pol.years}-year limit</span>` : ''}</li>`; };
  const ovHtml = a.fit === 'unknown' ? '' : a.overlap.length
    ? `<dl class="goverlap">${a.overlap.map(g => `<dt>${esc(g.label)}</dt><dd><ul>${g.items.slice(0, 10).map(courseLi).join('')}${g.items.length > 10 ? `<li class="k">…and ${g.items.length - 10} more</li>` : ''}</ul></dd>`).join('')}</dl>`
      + (a.core && a.core.own && a.core.missing.length === 0 && a.core.have.length > a.coreTaken ? `<p class="hint">Your degree in ${esc(a.core.major.name)} also counts for the core courses you haven’t entered.</p>` : '')
    : `<p>${takenCodes().length ? 'None of the courses you’ve entered are in this program’s subjects or areas.' : 'The fit comes from your major’s requirements. Add the courses you’ve taken, or upload a transcript, to see exactly where you overlap.'}</p>`;
  // Course dates and UM time limits.
  const dates = [];
  if (a.fit !== 'unknown') {
    if (!a.dated.length && a.overlap.length) dates.push('Pathfinder doesn’t know when you took these courses. Upload a transcript, or enter the year you finished your bachelor’s above, to check whether any are old enough to matter.');
    if (a.old.length) dates.push(`<strong>${a.old.length} of your overlapping course${a.old.length === 1 ? ' is' : 's are'} over ${a.olderThan} years old</strong> (${a.old.slice(0, 5).map(b => esc(anyC(b).code)).join(', ')}${a.old.length > 5 ? '…' : ''}). ${esc(K.graduate.recency.text)} Ask the program whether these still count. <span class="k">(general guidance)</span>`);
    const gy = gradYearNum();
    if (a.core && a.core.own && gy && nowYear() - gy >= a.olderThan) dates.push(`Your bachelor’s is from ${gy}. Programs that expect recent preparation may ask for a refresher course or evidence of recent work in the field, such as a job, research or a recent class. <span class="k">(general guidance)</span>`);
    else if (!a.old.length && a.dated.length) dates.push(`Your overlapping courses are all within ${a.olderThan} years, so their age is unlikely to be an issue. Programs set their own rules, so confirm with them. <span class="k">(general guidance)</span>`);
  }
  for (const p of a.prior) {
    const c = anyC(p.b);
    if (p.low) dates.push(`<strong>${esc(c.code)}</strong> (grade ${esc(p.w.grade)}): graduate credit only transfers with a B or better, so this course wouldn’t count. <span class="k">(UM policy)</span>`);
    else if (p.until == null) dates.push(`<strong>${esc(c.code)}</strong> is a graduate course. It could count only within ${a.pol && a.pol.years ? `the ${a.pol.years}-year` : 'UM’s'} time limit; upload a transcript so Pathfinder can check its date. <span class="k">(UM policy)</span>`);
    else if (p.left <= 0) dates.push(`<strong>${esc(c.code)}</strong> (${esc(p.w.label)}) is older than the ${a.pol.years}-year time limit. It would need to be recertified for currency of knowledge, or retaken, to count. <span class="k">(UM policy)</span>`);
    else dates.push(`<strong>${esc(c.code)}</strong> (${esc(p.w.label)}) could count if you finish this ${gp.type === 'certificate' ? 'certificate' : 'degree'} within the ${a.pol.years}-year limit, by about ${Math.floor(p.until)}: about ${yrs(p.left)} from now. Ask the program whether it applies. <span class="k">(UM policy)</span>`);
  }
  // (The time limit itself is in the timeline table above.)
  if (a.pol && a.pol.transfer) dates.push(`Graduate credits from another school or an earlier program: ${esc(a.pol.transfer)}. ${esc(a.pol.rules)} <span class="k">(UM policy)</span>`);
  if (a.pol && a.pol.accel && stillUndergrad() !== false) dates.push(`<strong>Accelerated master’s.</strong> ${stillUndergrad() ? 'As a UM undergraduate' : 'If you’re still a UM undergraduate'}, you may be able to start graduate courses in your fourth year (usually after 105 credits) and count a limited number, usually up to 9 credits, toward both degrees. Ask the program. <span class="k">(UM policy)</span>`);
  const datesHtml = dates.length ? `<h4>Course dates and time limits</h4><ul class="gdates">${dates.map(d => `<li>${d}</li>`).join('')}</ul>
    <p class="hint"><a href="${esc(a.pol ? a.pol.url : 'https://catalog.umt.edu/graduate/school-policies/')}" target="_blank" rel="noopener">UM Graduate School policies<span class="sr-only"> (opens in new tab)</span></a></p>` : '';
  return `<h4>How it fits your background <span class="badge ${f.cls}">${f.label}</span></h4>
    <p>${f.text} ${a.fit !== 'unknown' ? fitText : ''}</p>
    ${a.fit !== 'unknown' ? `<h4>Where your background overlaps</h4>${ovHtml}` : ''}
    <h4>The program <span class="k">(from the catalog)</span></h4>
    <ul class="gstruct">${struct}</ul>
    ${gp._culminating.length ? `<p>Includes: ${gp._culminating.map(esc).join(', ')}.</p>` : ''}
    <h4>Foundations you may need</h4>
    ${foundList && a.fit !== 'unknown' ? `<p class="hint">Courses marked “listed prerequisite” are named in the catalog. The rest are the closest major’s core courses you haven’t taken: an estimate of what the field assumes you know.</p><ul class="gfound">${foundList}</ul>${a.found.length > 8 ? `<p class="hint">…and ${a.found.length - 8} more.</p>` : ''}`
      : `<p>${a.fit === 'unknown' ? 'Add your courses to see this.' : 'Pathfinder doesn’t see foundation gaps from your courses. Programs can still have specific expectations, so confirm with them.'}</p>`}
    <h4>A realistic timeline</h4>
    <table class="gtime"><caption class="sr-only">Estimated time for ${esc(gp.name)}</caption><thead><tr><th scope="col">Stage</th><th scope="col">Time</th></tr></thead>
      <tbody>${gradTimeline(gp, a).map(([s, t]) => `<tr><th scope="row">${esc(s)}</th><td>${esc(t)}</td></tr>`).join('')}</tbody></table>
    ${datesHtml}
    ${a.fit === 'change' ? `<div class="callout"><h5>Changing fields: what to expect</h5><ul>${(K.graduate?.fieldChange || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
    <h4>What you can do now</h4>
    <ol class="gsteps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <p class="hint">Estimates come from the catalog’s course lists and your profile. They aren’t admission decisions. <a href="https://www.umt.edu/grad/explore/default.php" target="_blank" rel="noopener">UM Graduate School: explore programs<span class="sr-only"> (opens in new tab)</span></a> · <a href="https://www.umt.edu/grad/apply/default.php" target="_blank" rel="noopener">How to apply<span class="sr-only"> (opens in new tab)</span></a></p>`;
}
function setMode(mode) {
  S.mode = mode; save();
  const grad = mode === 'grad';
  // Switching from the guided setup: close it so the chosen view is visible.
  if (wizardOpen() && D) { S.onboarded = true; $('wizard').hidden = true; $('layout').hidden = false; }
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  $('tabs').hidden = grad;
  document.querySelectorAll('[role=tabpanel]').forEach(p => { if (grad) p.hidden = true; });
  if (!grad) selectTab(document.querySelector('[role=tab][aria-selected=true]') || $('tab-suggest'));
  $('gradView').hidden = !grad;
  $('catYearBox').hidden = grad;   // graduate programs come from the current catalog
  $('progLbl').textContent = grad ? '1. Your undergraduate degree' : '1. What you study';
  $('progInputLbl').textContent = grad ? 'Add your undergraduate major (UM or similar)' : 'Add a major, minor or certificate';
  if (grad) { gShown = 15; renderGrad(); }
}

// ---------------- catalog year (catalog of record) ----------------
// "2023 - 2024 University of Montana Academic Catalog" → "2023–2024 catalog"
const yearLabel = t => { const m = String(t || '').match(/(\d{4})\s*[-–]\s*(\d{4})/); return m ? `${m[1]}–${m[2]} catalog` : 'current catalog'; };
// Switch requirements to a catalog year. Courses stay from the current catalog.
async function applyCatalogYear(id, quiet) {
  let list = CURRENT_PROGRAMS, label = D.catalogYear;
  if (id !== 'current') {
    try {
      if (!yearCache.has(id)) {
        const r = await fetch(API + '/api/programs?year=' + encodeURIComponent(id));
        if (!r.ok) throw new Error('not available');
        yearCache.set(id, await r.json());
      }
      ({ programs: list, catalogYear: label } = yearCache.get(id));
    } catch {
      id = 'current';
      if (!quiet) say('That catalog year couldn’t be loaded, so Pathfinder is using the current catalog.');
    }
  }
  S.catalog = id; REQ_YEAR = { id, label: yearLabel(label) };
  indexPrograms(list);
  S.programs = [...new Set(S.programs.map(x => resolveProg(x)?.id || x))];   // keep ones missing this year
  save(); syncYearSelects();
}
function syncYearSelects() {
  const opts = YEARS.map(y => `<option value="${esc(y.id)}">${esc(yearLabel(y.label))}${y.id === 'current' ? ' (current)' : ''}</option>`).join('');
  for (const id of ['catYear', 'wCatYear']) { const el = $(id); if (el.options.length !== YEARS.length) el.innerHTML = opts; el.value = S.catalog || 'current'; }
}
async function onYearChange(e) {
  if (notReady()) return;
  await applyCatalogYear(e.target.value);
  renderAll();
  say(`Requirements now follow the ${REQ_YEAR.label}.`);
}
$('catYear').onchange = onYearChange;
$('wCatYear').onchange = onYearChange;

// ---------------- catalog loading / refresh ----------------
// API base: '' when the page is served by server.js itself; the Render URL when
// the page is hosted on GitHub Pages (set in config.js).
const API = (window.PATHFINDER_API || '').replace(/\/+$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function status() {
  let s = null;
  // Free cloud servers sleep when idle; keep trying while it wakes up (~1 min).
  for (let i = 0; !s; i++) {
    try { const r = await fetch(API + '/api/status'); if (r.ok) s = await r.json(); } catch { /* still waking */ }
    if (!s) {
      if (i > 60) throw new Error('the catalog server is not responding. Try again in a few minutes.');
      $('catStatus').textContent = 'Waking up the catalog server — this can take up to a minute…';
      await sleep(3000);
    }
  }
  if (s.crawl.running) $('catStatus').textContent = `Updating from catalog.umt.edu: ${s.crawl.phase} (${s.crawl.done}/${s.crawl.total})`;
  else if (s.fetchedAt) $('catStatus').textContent = `${s.catalogYear || 'UM Catalog'} · ${s.courses.toLocaleString()} courses, ${s.programs} programs · checked ${new Date(s.fetchedAt).toLocaleDateString()}`;
  return s;
}
$('refreshBtn').onclick = async () => {
  const r = await fetch(API + '/api/refresh', { method: 'POST' }).then(x => x.json()).catch(() => ({}));
  if (!r.started) { $('catStatus').textContent = r.message || 'Could not start an update right now.'; return; }
  $('refreshBtn').disabled = true;
  const poll = setInterval(async () => { const s = await status(); if (!s.crawl.running) { clearInterval(poll); $('refreshBtn').disabled = false; await load(); } }, 2000);
};
async function load() {
  let s = await status();
  while (!s.fetchedAt) { await sleep(2500); s = await status(); }
  D = await (await fetch(API + '/api/catalog')).json();
  byCode.clear(); byBase.clear(); progById.clear(); courseToProgs.clear(); IDF = new Map(); VEC = new Map();
  index();
  CURRENT_PROGRAMS = D.programs;
  try { YEARS = (await (await fetch(API + '/api/catalogs')).json()).years; } catch { YEARS = []; }
  if (!YEARS.length) YEARS = [{ id: 'current', label: D.catalogYear }];
  await applyCatalogYear(S.catalog || 'current', true);
  setMode(S.mode === 'grad' ? 'grad' : 'ug');
  await status();
  renderAll();
}
// First visit (nothing entered yet): start with the guided setup.
renderProfile();
if (!S.onboarded && !S.programs.length && !S.interests.length && !S.taken.length && !S.transfer.length) wizShow(1, false);
load().catch(err => { $('catStatus').textContent = 'Could not load the catalog: ' + err.message; });
})();
