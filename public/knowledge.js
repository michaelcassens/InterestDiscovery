// Curated knowledge layer: maps catalog subjects/keywords to skill domains,
// learning outcomes and career pathways. Edit freely — this is the part
// advisors and faculty are expected to tune for UM.
window.KNOWLEDGE = {
  domains: [
    { id: 'computing', name: 'Computing & Software', subjects: ['CSCI', 'CAPP', 'ITS', 'EELE'],
      keywords: ['programming', 'software', 'algorithm', 'code', 'coding', 'computer', 'network', 'database', 'python', 'java', 'web'],
      outcomes: ['Decompose problems into algorithms and working code', 'Design, test and debug software systems', 'Reason about data structures, efficiency and security'],
      careers: ['Software Developer', 'Web Developer', 'IT Support Specialist', 'Systems Administrator', 'QA / Test Engineer'] },
    { id: 'data', name: 'Data, Math & Analytics', subjects: ['STAT', 'M', 'DST', 'BMIS', 'MIS'],
      keywords: ['data', 'statistics', 'statistical', 'analytics', 'model', 'modeling', 'regression', 'probability', 'machine learning', 'quantitative', 'visualization'],
      outcomes: ['Collect, clean and analyze data to answer questions', 'Build and critique statistical and mathematical models', 'Communicate quantitative findings to non-specialists'],
      careers: ['Data Analyst', 'Business Intelligence Analyst', 'Research Assistant', 'Statistician', 'Actuarial Analyst'] },
    { id: 'cyber', name: 'Cybersecurity', subjects: ['BMIS'],
      keywords: ['security', 'cyber', 'cybersecurity', 'privacy', 'forensics', 'encryption', 'threat'],
      outcomes: ['Assess risk and apply security controls', 'Understand privacy, policy and ethics of information systems'],
      careers: ['Security Analyst', 'SOC Analyst', 'GRC / Compliance Analyst', 'Digital Forensics Technician'] },
    { id: 'media', name: 'Games, Media & Interactive Design', subjects: ['MART', 'GDSN', 'FILM', 'ARTZ', 'ARTH'],
      keywords: ['game', 'games', 'interactive', 'animation', '3d', 'film', 'video', 'design', 'digital', 'media', 'graphic', 'photography', 'sound', 'virtual reality', 'esports'],
      outcomes: ['Iterate on creative work through critique and playtesting', 'Produce digital media with professional tools', 'Apply design principles to user experience and storytelling'],
      careers: ['Game Designer', 'UX / UI Designer', '3D Artist / Animator', 'Video Producer', 'Graphic Designer', 'Technical Artist'] },
    { id: 'arts', name: 'Performing & Fine Arts', subjects: ['MUSI', 'MUSE', 'THTR', 'DANC', 'ARTZ'],
      keywords: ['music', 'theatre', 'theater', 'dance', 'performance', 'studio', 'ceramics', 'painting', 'composition', 'acting'],
      outcomes: ['Develop a disciplined creative practice', 'Collaborate in ensembles and productions', 'Interpret and critique artistic work in context'],
      careers: ['Performing Artist', 'Arts Administrator', 'Teaching Artist', 'Production / Stage Manager', 'Arts Program Coordinator'] },
    { id: 'comm', name: 'Communication, Journalism & Writing', subjects: ['JRNL', 'COMX', 'WRIT', 'CRWR', 'LIT'],
      keywords: ['writing', 'journalism', 'communication', 'rhetoric', 'storytelling', 'narrative', 'public relations', 'social media', 'reporting', 'editing', 'literature', 'podcast'],
      outcomes: ['Write clearly for different audiences and media', 'Research, verify and report information ethically', 'Persuade and present to diverse groups'],
      careers: ['Content Strategist', 'Communications Specialist', 'Reporter / Editor', 'Public Relations Specialist', 'Technical Writer', 'Social Media Manager'] },
    { id: 'business', name: 'Business, Entrepreneurship & Management', subjects: ['BMGT', 'BMKT', 'BFIN', 'ACTG', 'BGEN', 'ECNS'],
      keywords: ['business', 'management', 'marketing', 'finance', 'accounting', 'entrepreneurship', 'startup', 'economics', 'leadership', 'supply chain', 'nonprofit'],
      outcomes: ['Analyze markets, budgets and organizational decisions', 'Lead teams and manage projects', 'Develop and pitch a venture or initiative'],
      careers: ['Project Manager', 'Marketing Coordinator', 'Financial Analyst', 'Operations Analyst', 'Entrepreneur / Founder', 'Product Manager'] },
    { id: 'environment', name: 'Environment, Conservation & Earth Systems', subjects: ['ENST', 'FORS', 'NRSM', 'WILD', 'ERTH', 'GEO', 'GPHY', 'BIOE', 'PTRM', 'ENSC'],
      keywords: ['climate', 'environment', 'environmental', 'ecology', 'wildlife', 'forest', 'conservation', 'water', 'sustainability', 'gis', 'geography', 'fire', 'land', 'natural resource', 'recreation'],
      outcomes: ['Apply field and lab methods to ecological questions', 'Analyze spatial data and landscapes (GIS)', 'Weigh science, policy and community values in resource decisions'],
      careers: ['Environmental Scientist', 'Wildlife / Fisheries Biologist', 'GIS Technician', 'Forester', 'Park Ranger', 'Sustainability Coordinator'] },
    { id: 'life', name: 'Life & Physical Sciences', subjects: ['BIOB', 'BIOM', 'BIOH', 'BIOO', 'BCH', 'CHMY', 'PHSX', 'ASTR', 'NEUR'],
      keywords: ['biology', 'chemistry', 'physics', 'cell', 'genetics', 'molecular', 'microbiology', 'neuroscience', 'laboratory', 'astronomy'],
      outcomes: ['Design experiments and interpret results', 'Use lab techniques safely and reproducibly', 'Explain natural phenomena with scientific models'],
      careers: ['Lab Technician', 'Research Associate', 'Quality Control Chemist', 'Science Educator', 'Clinical Research Coordinator'] },
    { id: 'health', name: 'Health, Wellness & Human Performance', subjects: ['PUBH', 'HTH', 'HHP', 'KIN', 'NUTR', 'NRSG', 'PHAR', 'ATEP', 'CSD', 'SLP', 'OT', 'PT', 'AHMS'],
      keywords: ['health', 'wellness', 'nutrition', 'exercise', 'kinesiology', 'public health', 'disease', 'medical', 'clinical', 'mental health', 'physiology', 'nursing'],
      outcomes: ['Apply evidence to promote individual and community health', 'Understand human physiology and behavior change', 'Navigate health systems, ethics and equity'],
      careers: ['Health Educator', 'Community Health Worker', 'Exercise Physiologist', 'Public Health Analyst', 'Patient Navigator', 'Wellness Coordinator'] },
    { id: 'mind', name: 'Psychology & Human Behavior', subjects: ['PSYX', 'COUN', 'NEUR'],
      keywords: ['psychology', 'behavior', 'cognition', 'cognitive', 'mental', 'emotion', 'perception', 'learning', 'development', 'motivation'],
      outcomes: ['Explain behavior using psychological theory and evidence', 'Conduct and evaluate human-subjects research', 'Apply insights about motivation, learning and perception'],
      careers: ['Behavioral Health Technician', 'UX Researcher', 'Case Manager', 'Human Resources Specialist', 'Research Assistant'] },
    { id: 'society', name: 'Society, Policy, Law & Justice', subjects: ['SOCI', 'PSCI', 'PUAD', 'LAW', 'CJUS', 'SW', 'WGSS', 'ANTY', 'NASX', 'HSTR', 'AAST'],
      keywords: ['policy', 'law', 'justice', 'government', 'politics', 'society', 'social', 'culture', 'community', 'indigenous', 'native', 'history', 'equity', 'gender', 'race', 'rights'],
      outcomes: ['Analyze institutions, power and policy', 'Research communities and cultures respectfully', 'Build arguments from historical and social evidence'],
      careers: ['Policy Analyst', 'Legislative Aide', 'Paralegal', 'Community Organizer', 'Social Services Specialist', 'Tribal Program Coordinator'] },
    { id: 'ethics', name: 'Ethics & Philosophy', subjects: ['PHL'],
      keywords: ['ethics', 'ethical', 'philosophy', 'moral', 'logic', 'values', 'justice'],
      outcomes: ['Construct and evaluate arguments', 'Reason through ethical dilemmas in professional contexts'],
      careers: ['Ethics & Compliance Specialist', 'Policy Researcher', 'Law School Candidate'] },
    { id: 'global', name: 'Languages & Global Perspectives', subjects: ['SPNS', 'FRCH', 'GRMN', 'CHIN', 'JPNS', 'RUSS', 'ITLN', 'LATN', 'GRK', 'ARAB', 'WLC', 'LING', 'CLAS', 'IRSH'],
      keywords: ['language', 'spanish', 'french', 'german', 'japanese', 'chinese', 'global', 'international', 'translation', 'linguistics', 'intercultural'],
      outcomes: ['Communicate across languages and cultures', 'Analyze how language shapes meaning and identity'],
      careers: ['Translator / Interpreter', 'International Program Coordinator', 'Localization Specialist', 'Foreign Service / NGO roles'] },
    { id: 'education', name: 'Education & Learning', subjects: ['EDU', 'EDEC', 'EDSP', 'EDLD', 'C&I'],
      keywords: ['teaching', 'education', 'learning', 'curriculum', 'classroom', 'literacy', 'instruction', 'children', 'youth'],
      outcomes: ['Design learning experiences for diverse learners', 'Assess learning and adapt instruction'],
      careers: ['Teacher', 'Instructional Designer', 'Youth Program Coordinator', 'Corporate Trainer', 'Education Outreach Specialist'] }
  ],

  // Hybrid roles that emerge when two domains are combined.
  combos: [
    { a: 'data', b: 'environment', roles: ['Environmental Data Analyst', 'GIS Analyst', 'Climate Data Scientist'], why: 'Agencies and NGOs need people who can both understand ecosystems and wrangle the data that describes them.' },
    { a: 'computing', b: 'media', roles: ['Game Programmer', 'Technical Artist', 'Creative Technologist', 'XR Developer'], why: 'Studios hire people who can bridge art pipelines and engineering.' },
    { a: 'data', b: 'health', roles: ['Health Data Analyst', 'Epidemiology Technician', 'Clinical Informatics Specialist'], why: 'Health systems run on data; analysts who understand care settings are scarce.' },
    { a: 'business', b: 'media', roles: ['Digital Marketing Specialist', 'Producer', 'Esports / Entertainment Manager'], why: 'Creative industries need people who understand both the work and the money.' },
    { a: 'comm', b: 'environment', roles: ['Science Communicator', 'Environmental Journalist', 'Outreach Coordinator'], why: 'Science only changes policy when someone can explain it well.' },
    { a: 'comm', b: 'computing', roles: ['Technical Writer', 'Developer Advocate', 'Content Designer'], why: 'Tech teams consistently struggle to explain what they build.' },
    { a: 'society', b: 'environment', roles: ['Natural Resource Policy Analyst', 'Tribal Natural Resources Specialist', 'Land Use Planner'], why: 'Resource decisions in Montana are as much about people and sovereignty as science.' },
    { a: 'mind', b: 'media', roles: ['UX Researcher', 'Game User Researcher', 'Learning Experience Designer'], why: 'Understanding how people think is the core of good interaction design.' },
    { a: 'mind', b: 'computing', roles: ['UX Engineer', 'Human-Computer Interaction Researcher', 'AI Product Analyst'], why: 'Software that works for people needs builders who understand people.' },
    { a: 'ethics', b: 'computing', roles: ['Responsible AI Analyst', 'Trust & Safety Specialist', 'Tech Policy Analyst'], why: 'AI and data products now require ethical review as a job function.' },
    { a: 'business', b: 'environment', roles: ['Sustainability Analyst', 'ESG Coordinator', 'Outdoor Industry Manager'], why: 'Montana\'s outdoor and recreation economy rewards resource literacy plus business skills.' },
    { a: 'health', b: 'society', roles: ['Public Health Policy Analyst', 'Rural Health Program Manager', 'Health Equity Specialist'], why: 'Rural and Tribal health outcomes depend on policy and community knowledge.' },
    { a: 'education', b: 'media', roles: ['Instructional Designer', 'Educational Game Designer', 'E-learning Developer'], why: 'Learning increasingly happens through designed digital experiences.' },
    { a: 'education', b: 'computing', roles: ['CS Teacher', 'EdTech Developer', 'Learning Engineer'], why: 'There is a national shortage of educators who can teach computing.' },
    { a: 'global', b: 'business', roles: ['International Business Analyst', 'Localization Project Manager', 'Export Coordinator'], why: 'Language skills turn a business degree into a global one.' },
    { a: 'global', b: 'health', roles: ['Medical Interpreter', 'Global Health Program Officer'], why: 'Bilingual health workers are in high demand across the West.' },
    { a: 'cyber', b: 'society', roles: ['Cyber Policy Analyst', 'Privacy Analyst', 'Digital Forensics Investigator'], why: 'Security is now a legal and policy issue as much as a technical one.' },
    { a: 'data', b: 'business', roles: ['Business Analyst', 'Marketing Analyst', 'Financial Data Analyst'], why: 'Nearly every business role now expects data fluency.' },
    { a: 'data', b: 'society', roles: ['Policy Data Analyst', 'Survey Researcher', 'Civic Technologist'], why: 'Evidence-based policy needs people who can read both data and context.' },
    { a: 'life', b: 'data', roles: ['Bioinformatics Technician', 'Research Data Specialist'], why: 'Modern biology produces more data than biologists can analyze alone.' },
    { a: 'arts', b: 'business', roles: ['Arts Administrator', 'Venue / Festival Manager', 'Creative Entrepreneur'], why: 'Arts organizations need leaders who can run them sustainably.' },
    { a: 'arts', b: 'health', roles: ['Expressive / Dance Therapy pathway', 'Arts in Health Coordinator'], why: 'Arts-based interventions are a growing part of health and wellness care.' }
  ],

  // Interest expansions so "games" also finds "interactive", "play", etc.
  synonyms: {
    games: ['game', 'gaming', 'play', 'interactive', 'esports'],
    climate: ['climate', 'carbon', 'atmosphere', 'warming', 'energy'],
    ai: ['artificial intelligence', 'machine learning', 'neural', 'intelligent'],
    'artificial intelligence': ['machine learning', 'neural'],
    data: ['data', 'statistics', 'analytics', 'database'],
    storytelling: ['narrative', 'story', 'writing', 'film', 'documentary'],
    health: ['health', 'wellness', 'medical', 'disease'],
    indigenous: ['native', 'tribal', 'indigenous', 'american indian'],
    music: ['music', 'sound', 'audio', 'composition'],
    business: ['business', 'management', 'entrepreneurship', 'marketing'],
    outdoors: ['recreation', 'wilderness', 'parks', 'outdoor'],
    wildlife: ['wildlife', 'animal', 'fish', 'ecology'],
    design: ['design', 'visual', 'graphic', 'user experience'],
    teaching: ['teaching', 'education', 'learning', 'pedagogy'],
    justice: ['justice', 'rights', 'equity', 'law'],
    film: ['film', 'video', 'cinema', 'documentary']
  },

  whyInterdisciplinary: [
    { h: 'Real problems don’t respect department lines', p: 'Wildfire, rural health, misinformation and AI all require science, policy, communication and ethics at the same time. Courses outside your major give you the vocabulary to work on those teams.' },
    { h: 'Employers hire for combinations', p: 'Career-readiness surveys (e.g., NACE) consistently rank communication, teamwork, critical thinking and technology fluency at the top — skills built by crossing disciplines, not by repeating one.' },
    { h: 'It makes your story distinct', p: 'Hundreds of graduates share your major. Far fewer share your major plus a certificate in GIS, a minor in Native American Studies, or a set of design courses. The combination is your differentiator.' },
    { h: 'It’s often free in credits', p: 'Gen Ed requirements and major electives already reserve space for courses outside your department. Choosing them intentionally can add up to a minor or certificate without extending time to degree.' },
    { h: 'It builds transfer and adaptability', p: 'Learning how a different field asks questions trains you to learn new fields later — the most durable skill in a changing job market.' }
  ],

  // Graduate study: general guidance shown when a program would be a field change.
  // Advisors and graduate coordinators: edit freely.
  graduate: {
    fieldChange: [
      'Programs expect foundations, not a second bachelor’s degree. Ask which specific courses they want to see before you start.',
      'Many people bridge with a few courses first: as undergraduate electives, as a non-degree student, or through a graduate certificate.',
      'Some programs admit students who still owe a prerequisite or two and let them finish in the first semester. Ask whether this program does.',
      'Expect the first semester to be harder than usual. Graduate courses assume the field’s vocabulary and methods, so budget extra time.',
      'Your first field is an asset. In your statement of purpose, explain what the combination lets you do that others can’t.',
    ],
    // UM Graduate School policy (catalog.umt.edu/graduate/school-policies/, policies B3, C2, C4, D3, E3).
    // Check this against the current policy page each year.
    policy: {
      url: 'https://catalog.umt.edu/graduate/school-policies/',
      // Years to finish all degree requirements, counting transfer and non-degree credits.
      // Older courses "must be recertified for currency of knowledge".
      timeLimit: {
        masters: { years: 5, note: '6 years in the College of Education', match: /\/graduate\/education\//, matchYears: 6 },
        certificate: { years: 5, note: '6 years in the College of Education', match: /\/graduate\/education\//, matchYears: 6 },
        doctoral: { years: 7, note: '10 years for Educational Leadership and Teaching & Learning', match: /educational-leadership|teaching-learning/, matchYears: 10 },
      },
      // Graduate credits from elsewhere (or earlier) that can count toward a UM degree.
      transferMax: [
        { match: /creative writing/i, text: 'up to 16 graduate credits' },
        { match: /m\.f\.a/i, text: 'up to 30 graduate credits (the policy’s limit for the M.F.A. in Fine Arts)' },
        { match: /social work|m\.?s\.?w/i, text: 'up to 30 graduate social work credits from a CSWE-accredited school' },
        { type: 'masters', text: 'up to 9 graduate credits, after a semester of satisfactory work at UM' },
        { type: 'doctoral', text: 'up to half of the program’s required credits' },
      ],
      transferRules: 'Only courses taken for graduate credit, with a grade of B or better (not pass/fail), and not thesis or research credits. Undergraduate and post-baccalaureate credits don’t transfer in.',
      // Accelerated master's: undergraduates can start graduate courses (usually after 105 credits)
      // and count a limited number (usually up to 9) toward both degrees.
      accelerated: [/athletic training/i, /natural resource journalism/i, /^linguistics m\.a/i, /neuroscience m\.s/i, /environmental philosophy/i,
        /political science m\.a/i, /chemistry m\.s/i, /computer science m\.s/i, /pharmaceutical sciences.*pharmd/i, /public administration.*wildlife/i, /master of public health/i],
    },
    // General guidance, not UM policy: UM has no university-wide age limit on undergraduate
    // prerequisites, but programs often expect key ones to be recent. Advisors: adjust.
    recency: {
      askAfter: 10,                 // years: ask the program whether these still count
      stricterAreas: ['data', 'computing', 'life', 'health', 'cyber'],
      stricterAskAfter: 7,          // fields where knowledge dates faster, or programs commonly set limits
      text: 'UM has no campus-wide age limit on undergraduate prerequisites, but programs set their own. Many, especially in the sciences, math and statistics, computing and health, expect key prerequisites from roughly the last 5 to 10 years, and may ask you to retake a course or show recent work.',
    },
  },

  // Subject codes other colleges commonly use, and the UM subjects that cover the same
  // material. Used only to SUGGEST equivalents for transfer courses (e.g. ENGL 101 → WRIT 101);
  // students confirm every match, and the Registrar makes official transfer decisions.
  // Advisors: add or correct entries here.
  transferSubjects: {
    ENGL: ['WRIT', 'LIT', 'CRWR'], ENG: ['WRIT', 'LIT', 'CRWR'], ENC: ['WRIT'], COMP: ['WRIT'], WRT: ['WRIT'], WR: ['WRIT'],
    MATH: ['M', 'STAT'], MAT: ['M', 'STAT'], MTH: ['M', 'STAT'], STA: ['STAT'],
    PSY: ['PSYX'], PSYC: ['PSYX'], PSYCH: ['PSYX'], SOC: ['SOCI'], ANTH: ['ANTY'], ANT: ['ANTY'],
    BIO: ['BIOB', 'BIOH', 'BIOE', 'BIOM', 'BIOO'], BIOL: ['BIOB', 'BIOH', 'BIOE', 'BIOM', 'BIOO'], BSC: ['BIOB', 'BIOH'],
    CHEM: ['CHMY'], CHM: ['CHMY'], PHYS: ['PHSX'], PHY: ['PHSX'], ASTRO: ['ASTR'], AST: ['ASTR'],
    GEOL: ['GEO', 'ERTH'], GLY: ['GEO'], GEOG: ['GPHY'], GEO: ['GEO', 'GPHY'], ENVS: ['ENST', 'ENSC'], ENV: ['ENST', 'ENSC'],
    HIST: ['HSTA', 'HSTR'], HIS: ['HSTA', 'HSTR'], HST: ['HSTA', 'HSTR'], AMH: ['HSTA'], WOH: ['HSTR'],
    POLS: ['PSCI'], POL: ['PSCI'], POLI: ['PSCI'], PSC: ['PSCI'], GOVT: ['PSCI'], GOV: ['PSCI'],
    ECON: ['ECNS'], ECO: ['ECNS'], PHIL: ['PHL'], PHI: ['PHL'], REL: ['PHL', 'CLAS'], RELS: ['PHL', 'CLAS'],
    COMM: ['COMX'], COM: ['COMX'], SPCH: ['COMX'], SPC: ['COMX'], JOUR: ['JRNL'], JOU: ['JRNL'],
    CS: ['CSCI'], CSC: ['CSCI'], CIS: ['CSCI', 'BMIS', 'CAPP'], CPSC: ['CSCI'], COSC: ['CSCI'], IT: ['ITS', 'CAPP'],
    ACCT: ['ACTG'], ACC: ['ACTG'], BUS: ['BGEN', 'BMGT'], BUSN: ['BGEN', 'BMGT'], MGMT: ['BMGT'], MKTG: ['BMKT'], FIN: ['BFIN'],
    ART: ['ARTZ', 'ARTH'], ARTS: ['ARTZ', 'ARTH'], MUS: ['MUSI'], MUSC: ['MUSI'], MU: ['MUSI'], THEA: ['THTR'], THE: ['THTR'], DRAM: ['THTR'],
    DAN: ['DANC'], DANCE: ['DANC'], FLM: ['FILM', 'MAR'],
    SPAN: ['SPNS'], SPA: ['SPNS'], FREN: ['FRCH'], FRE: ['FRCH'], GER: ['GRMN'], GERM: ['GRMN'], JPN: ['JPNS'], JAPN: ['JPNS'], CHI: ['CHIN'], CHN: ['CHIN'],
    CJ: ['CJUS'], CRJ: ['CJUS'], CRIM: ['CJUS', 'SOCI'], EDUC: ['EDU'], ED: ['EDU'], NURS: ['NRSG'], NUR: ['NRSG'],
    HLTH: ['HTH', 'CHTH'], PE: ['HHP', 'KIN', 'ACT'], PHED: ['HHP', 'KIN'], KINE: ['KIN'], NUT: ['NUTR'], FN: ['NUTR'],
    NAS: ['NASX'], AIS: ['NASX'], WGS: ['WGSS'], WMST: ['WGSS'], LING: ['LING'], FOR: ['FORS'],
    // Older UM subject codes, from before UM adopted Montana's common course numbers.
    ENEX: ['WRIT'], LS: ['GH', 'PHL', 'CLAS'], HC: ['HONR'], BIOC: ['BCH'], 'H PE': ['HHP', 'ACT', 'KIN'], HPE: ['HHP', 'ACT', 'KIN'],
    'C&I': ['EDU', 'EDEC', 'EDSP'],   // (MATH, CHEM, CS, PSYC, GERM … are listed above)
  }
};
