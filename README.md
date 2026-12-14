# UM Pathfinder

Helps University of Montana students explore courses from any college that fit their majors, interests, minors, certificates and career goals.

## Run it

```bash
node server.js
```

Run this from the project folder, then open http://localhost:5600. You need Node 18 or newer. There are no packages to install.

The server starts from the catalog copy saved in `data/catalog.json`. It re-checks catalog.umt.edu whenever that copy is more than 7 days old (you can change this with `CATALOG_MAX_AGE_DAYS`). Students can also click **Check catalog for updates**, which can run at most once an hour.

## Hosting: GitHub Pages + Render

The web page and the catalog server are hosted separately:

| Part | Host | Address |
|---|---|---|
| Web page (`public/`) | GitHub Pages, published by `.github/workflows/pages.yml` | https://michaelcassens.github.io/InterestDiscovery/ |
| Catalog API (`server.js`) | Render free web service, set up by `render.yaml` | https://um-pathfinder.onrender.com |

- `public/config.js` tells the page where the API is. If your Render service gets a different address, change it there.
- The server only accepts requests from the pages listed in `ALLOWED_ORIGINS`, which is set in `render.yaml`.
- Every Monday, `.github/workflows/refresh-catalog.yml` re-reads the catalog and commits a fresh `data/catalog.json`.
- Render is connected to this GitHub repo and redeploys automatically on every commit to `main`, including the weekly catalog commit. The server doesn't depend on redeploys for fresh data: when its copy is more than 7 days old, it keeps serving that copy and re-reads catalog.umt.edu in the background.
- Render's free plan puts the server to sleep after 15 minutes without visitors. The first visitor after that waits about a minute, and the page shows a "waking up" message while they wait.

**Updating from the parent `Claude Code Projects` folder:** the weekly job commits to GitHub, so pull its changes in before you push yours:

```bash
git subtree pull --prefix=um_pathfinder origin main -m "Merge catalog updates"
```
```bash
git subtree push --prefix=um_pathfinder origin main
```

## How it works

| Piece | What it does |
|---|---|
| `catalog.js` | Crawls every subject on `/courses/` and every undergraduate program page under `/colleges-schools-programs/`. It reads each course's title, credits, description, prerequisites, Gen Ed attributes and terms offered, plus each program's requirement groups and total credits. It saves them to `data/catalog.json`. |
| `server.js` | Serves the app and the cached catalog, and refreshes the cache in the background. |
| `public/app.js` | Does all matching in the browser, so no student data leaves the device. |
| `public/transcript.js` | Reads an unofficial transcript (PDF, saved web page, text, or pasted text) in the browser and finds each course's subject and number, title, grade and credits. It sorts courses into UM, in progress, and other schools (transfer, AP, dual credit). PDFs are read with pdf.js, which loads from cdnjs only when a student picks a PDF. The transcript itself is never uploaded or stored. |
| `public/plandoc.js` | Turns a student's plan into a Word document (.docx, made in the browser with the `docx` library, which loads from jsDelivr only when someone downloads) or a print view for Print → Save as PDF. Both use real headings, lists and table header rows, and set the document title and language, for WCAG 2.1 AA. The JSON "backup file" remains only for loading a plan back into Pathfinder. |
| `public/knowledge.js` | Holds the hand-written layer: skill areas, learning outcomes, careers, hybrid "combination" roles, interest synonyms and the case for interdisciplinary study. **Faculty and advisors should edit this file.** |

### Suggestion score

- **Interest match:** interests are matched against course titles and descriptions. Rare words count more than common ones, and synonyms are included. Courses that match more than one interest get a bonus.
- **Course history:** the courses a student has taken are compared with the rest of the catalog by text similarity. The app also flags "next step" courses, meaning courses whose prerequisites the student has just met.
- **Fit:** a course gets a boost if it counts toward one of the student's programs, adds to a minor or certificate they've already started, or is a **possible substitution**. A possible substitution is a course from another department that closely resembles an elective group in their major. Students are always told to confirm these with an advisor.
- **Prerequisites:** each prerequisite is checked against the courses the student entered. Requirements like "consent of instructor" or "junior standing" are marked "needs a check" because the app can't verify them.

### Graduate study mode

**Graduate study** (top of the page) compares a student's undergraduate background with UM's graduate programs. There are 138 programs, read from the catalog's `/graduate/` section: master's, doctoral, specialist and graduate certificates. Each program gets a fit label and a "What would it take?" panel. The evidence is labelled by source:

| Source | What it supplies |
|---|---|
| **Catalog (firm)** | Required courses, credits and structure (thesis or non-thesis, culminating work), and undergraduate prerequisites listed by the program's *required* courses. Prerequisites of optional electives are ignored. |
| **Estimate** | The closest UM undergraduate major is found by subject overlap with the program. The student's own major wins when it's close enough. Its 100–300-level core, counted in requirement slots ("complete four of"), shows which foundations the student has and lacks. Broad-area overlap from the `knowledge.js` areas also counts, which is how psychology → counseling is recognized even though no PSYX course is a COUN course. |
| **General** | How applying usually works, and field-change advice (`graduate.fieldChange` in `knowledge.js`), with links to UM's Graduate School. |

Fit labels:

- **Builds on your background:** core coverage at least 60%, text similarity at least 0.35, or area overlap at least 60%.
- **Some overlap:** at least 25% coverage, 0.15 similarity, or 25% area overlap.
- **A field change:** anything below that.
- **Add your background:** shown when the student hasn't entered a major or courses. Pathfinder doesn't guess.

The timeline shows foundation credits as a range: from the listed prerequisites (or 30% of the missing core) up to the whole missing core, at 12 undergraduate credits a semester. The program itself is timed at 9 graduate credits a semester full-time and 6 part-time. Doctoral programs add a note that research and the dissertation take longer than the credits suggest. For graduate certificates, only listed prerequisites count, since many are designed for people from other fields.

**Where it overlaps.** Each panel lists the student's courses behind the fit, most direct first: courses the program itself lists, listed prerequisites already met, core courses of the closest major, then courses in the program's subjects and in its broad areas. The card summarizes the first few ("overlaps on PSYX 100, PSYX 230 and 3 more").

**Course dates and time limits.** Terms and grades are kept from uploaded or pasted transcripts (`S.cinfo`). Without a transcript, the "Year you finished your bachelor's" box gives a lower bound ("at least 13 years ago"). Two kinds of rule, labelled separately:

- **UM policy** (`graduate.policy` in `knowledge.js`, from [Graduate School policies](https://catalog.umt.edu/graduate/school-policies/) B3, C2, C4, D3, E3). Graduate time limits are 5 years for master's and certificates (6 in the College of Education), and 7 for doctoral degrees (10 for Educational Leadership and Teaching & Learning); older courses must be recertified. Graduate courses a student already took are checked against the limit and the B-or-better rule. The panel also shows transfer caps (9 credits for master's, half for doctoral, with the M.F.A. and M.S.W. exceptions) and the accelerated master's programs open to UM undergraduates. Check these against the policy page each year.
- **General guidance** (`graduate.recency`). UM has no campus-wide age limit on undergraduate prerequisites, so courses older than 10 years (7 in data, computing, life sciences, health and cybersecurity) are flagged with a prompt to ask the program.

**Limits:** the catalog has no admission requirements. Only about 8% of graduate courses state prerequisites, so foundation lists are partly estimates, and the panel says so. Students are told to confirm with the program's graduate coordinator.

### Catalog years (catalog of record)

Students follow the requirements of the catalog they're under, usually the year they started. They choose it in **What you study** (or in the guided setup):

- **Program requirements** (My degree, minors, certificates) come from the chosen year.
- **Courses** (descriptions, prerequisites, suggestions) always come from the current catalog, because those are the courses offered now.
- Past catalogs from **2022–23 on** are crawled once, since archived catalogs don't change, and saved compressed in `data/archive/` (about 0.5 MB each). When UM archives a new year, add it to `KNOWN_ARCHIVES` in `catalog.js` and run:

  ```bash
  node catalog.js --archive 2026-2027
  ```
- Programs are matched across years by their short name in the catalog address (e.g. `bs-wildlife-biology-terrestrial`), because UM sometimes reorganizes colleges and the full address changes. If a student's program doesn't exist in their catalog year, Pathfinder says so instead of dropping it.
- Catalogs before 2022–23 are in a different system (Coursedog) and as PDFs. They aren't supported, and students are told to ask their advisor.

### Transcripts and transfer courses

- Students review every course before it's added. Courses with grades that usually earn no credit (F, W, NC and similar) start unchecked.
- Courses from other schools go under **Transfer & other courses**. Students match each one to a UM equivalent or leave it as "no direct equivalent". Pathfinder suggests matches in this order:
  1. the same course number at UM, since Montana's public colleges share common course numbers;
  2. the same number in a related UM subject (for example ENGL 101 → WRIT 101), using the `transferSubjects` table in `knowledge.js`;
  3. UM courses with similar titles at a similar level.
- A transfer course with a UM equivalent counts like that UM course for prerequisites, requirements, minors and careers.
- The Registrar decides official transfer credit, and the app says so wherever students choose equivalents.

## Known limits

- Requirement rules such as "choose 2 of" are shown but not fully enforced, so progress numbers are approximate. The degree audit is still the official record.
- The catalog doesn't publish program learning outcomes, so the outcomes shown come from `knowledge.js`.
- Transcript reading was tested on a real UM unofficial transcript PDF from Banner (85 courses, including AP credit, repeats and courses from the 1990s) and on sample transcripts. UM courses that aren't in today's catalog are listed as **older UM course numbers**, so students can match them to current courses. Pathfinder only pre-selects a match when the titles clearly agree. Scanned images can't be read, because there's no OCR.
- Job links open live searches on LinkedIn, Indeed, USAJOBS and O*NET. The app does not scrape LinkedIn, because that breaks LinkedIn's terms and requires a login.
