/**
 * Single source of truth for career experiences, side projects, academic
 * milestones, music ensembles, and research threads.
 *
 * Each entry keeps canonical header fields once and provides level-of-detail
 * variants (`home`, `resume`, `experience`, `detail`) plus `careerTags` for
 * filtering and organizing across pages.
 */

export const CAREER_TABS = [
  { id: "all", label: "All" },
  { id: "fde", label: "Forward Deployed Eng" },
  { id: "ai-ml", label: "AI & ML" },
  { id: "data", label: "Data & Analytics" },
  { id: "research", label: "Research" },
  { id: "consulting", label: "Strategy & Consulting" },
  { id: "leadership", label: "Leadership & Teaching" },
];

const VARIANT_FALLBACK_ORDER = ["detail", "experience", "resume", "home"];

export function renderRichText(html = "", base = "/") {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return String(html).replace(/\{\{base\}\}/g, normalizedBase);
}

export function resolveVariant(entry, level = "experience") {
  const variants = entry?.variants ?? {};
  if (variants[level]) return variants[level];
  const startIdx = Math.max(0, VARIANT_FALLBACK_ORDER.indexOf(level));
  for (let i = startIdx; i < VARIANT_FALLBACK_ORDER.length; i += 1) {
    const candidate = variants[VARIANT_FALLBACK_ORDER[i]];
    if (candidate) return candidate;
  }
  for (const key of VARIANT_FALLBACK_ORDER) {
    if (variants[key]) return variants[key];
  }
  return {};
}

export const experiences = [
  {
    id: "shields",
    role: "Forward Deployed Engineer",
    org: "Shields Health Solutions",
    orgUrl: "https://www.shieldsrx.com/",
    date: "Nov 2026 – Present",
    location: "Seattle, WA (Remote)",
    icon: "shield",
    current: true,
    pages: ["home", "experience", "resume"],
    careerTags: ["fde", "ai-ml", "data"],
    keywords: [
      "Shields Health Solutions",
      "forward deployed engineer",
      "HIPAA",
      "PHI",
      "340B",
      "PHI tokenization",
      "PHI redaction",
      "P&L aggregation",
      "adversarial review",
      "Power Automate",
      "Copilot Studio",
      "Microsoft Graph",
      "SharePoint",
      "EHR",
    ],
    variants: {
      home: {
        bullets: [
          {
            lead: "Reversible PHI gateway & P&L pipeline:",
            html: "Built a local-first PHI detection and tokenization engine so we can safely send messy CSVs from ~80 partner hospitals to LLMs for schema inference and P&amp;L aggregation.",
          },
        ],
      },
      resume: {
        bullets: [
          {
            lead: "Reversible PHI gateway & P&L pipeline:",
            html: "Architected an autonomous P&amp;L aggregator across ~80 partner hospitals backed by a local-first, reversible PHI tokenization engine for HIPAA-compliant LLM schema inference.",
          },
          {
            lead: "Enterprise workflow automation:",
            html: "Shipped Python, SQL, Power Automate, Copilot Studio, and Microsoft Graph tools with pre-release adversarial security reviews and day-one ROI tracking.",
          },
        ],
      },
      experience: {
        bullets: [
          {
            lead: "Reversible PHI gateway & P&L pipeline:",
            html: "Architecting an autonomous P&amp;L aggregator across ~80 partner hospitals with wildly different CSV schemas, backed by a local-first, reversible PHI tokenization engine for safe LLM schema inference.",
          },
          {
            lead: "Production workflows & adversarial review:",
            html: "Ship Python, SQL, API, Power Automate, Copilot Studio, and Microsoft Graph tools — including automated interview superday scheduling — with pre-release security reviews and day-one ROI metrics.",
          },
        ],
      },
    },
  },
  {
    id: "dassault",
    role: "Forward Deployed Software Engineer",
    org: "Dassault Systèmes",
    orgUrl: "https://www.3ds.com/",
    date: "Jul 2024 – Nov 2026",
    location: "Seattle, WA",
    icon: "aerospace",
    current: false,
    pages: ["home", "experience", "resume"],
    careerTags: ["fde", "data", "ai-ml"],
    keywords: [
      "Dassault Systemes",
      "ITAR",
      "3DEXPERIENCE Platform",
      "CATIA",
      "CATIA Magic",
      "Cameo Systems Modeler",
      "NETVIBES",
      "Boeing",
      "Lockheed Martin",
      "NVIDIA",
      "Ford",
      "Eaton",
      "Parker Hannifin",
      "humanoid robotics",
      "CI/CD automation",
    ],
    variants: {
      home: {
        bullets: [
          {
            lead: "Enterprise delivery:",
            html: "Embedded with Boeing, Lockheed Martin, NVIDIA, Ford, Eaton, and Parker Hannifin to turn vague problems into shipped 0-to-1 software.",
          },
          {
            lead: "License platform (Lockheed Martin):",
            html: "Built a platform tracking 200,000+ licenses, then generalized the architecture for rollout across other enterprise clients.",
          },
          {
            lead: "ITAR data migration (Parker Hannifin):",
            html: "Served as ITAR compliance POC while migrating 3M+ CATParts/CATProducts records with strict referential integrity.",
          },
          {
            lead: "Validation & CI/CD (NVIDIA):",
            html: "Co-designed SysML validation plugins that cut a 2M-part model check from 6 hours weekly to 5 minutes daily, plus Python CI/CD automation that cut deployment errors by 70%.",
          },
          {
            lead: "0-to-1 prototypes:",
            html: "Built a bill-of-materials semantic graph tool for Eaton, partnered with Ford on part-reuse analytics, and won a company-wide pitch competition for a Humanoid Robotics strategy.",
          },
        ],
      },
      resume: {
        bullets: [
          {
            lead: "Enterprise 0-to-1 delivery:",
            html: "Embedded with Boeing, Lockheed Martin, NVIDIA, Ford, Eaton, and Parker Hannifin to scope ambiguous engineering workflows and ship production software.",
          },
          {
            lead: "Scale & compliance:",
            html: "Built a 200,000+ license analytics platform (Lockheed Martin) and led ITAR-compliant migration of 3M+ CATIA records (Parker Hannifin) with full referential integrity.",
          },
          {
            lead: "Validation & CI/CD:",
            html: "Co-designed SysML validation plugins cutting 2M-part model checks from 6h/week to 5m/day (NVIDIA), and automated Python CI/CD pipelines reducing deployment errors by 70%.",
          },
        ],
      },
      experience: {
        bullets: [
          {
            lead: "Embedded 0-to-1 delivery:",
            html: "Partnered directly with Boeing, Lockheed Martin, NVIDIA, Ford, Eaton, and Parker Hannifin to scope ambiguous operational problems and ship production tools.",
          },
          {
            lead: "License platform (Lockheed Martin):",
            html: "Built a 0-to-1 platform tracking 200,000+ licenses, then generalized the architecture for other enterprise clients.",
          },
          {
            lead: "ITAR data migration (Parker Hannifin):",
            html: "Acted as designated ITAR compliance POC while migrating 3M+ CATParts/CATProducts records with full referential integrity.",
          },
          {
            lead: "SysML validation (NVIDIA):",
            html: "Co-designed CATIA Magic / Cameo Systems Modeler plugins that cut validation on a 2M-part model from 6 hours weekly to 5 minutes automated daily.",
          },
          {
            lead: "CI/CD automation:",
            html: "Automated Python model-publishing pipelines with built-in testing and alerts, cutting deployment errors by 70% and saving ~10 hours/week.",
          },
          {
            lead: "Prototypes & strategy:",
            html: "Built a bill-of-materials semantic graph comparison tool for Eaton, led a NETVIBES part-reuse effort with Ford, and won a company-wide pitch competition for Humanoid Robotics integration.",
          },
        ],
      },
    },
  },
  {
    id: "keck",
    role: "ML Research Assistant",
    org: "W.M. Keck Science Center",
    orgUrl: "https://www.kecksci.claremont.edu/default.asp",
    date: "Dec 2021 – Aug 2023",
    location: "Claremont, CA",
    metaNote: "Part-time through the school year, full-time in summer 2023",
    icon: "lab",
    current: false,
    pages: ["home", "experience", "resume"],
    careerTags: ["ai-ml", "research", "data"],
    keywords: [
      "W.M. Keck Science Center",
      "ML research assistant",
      "reinforcement learning benchmarking",
      "evaluation harness",
      "Hexxed",
      "Math of Neuroscience",
    ],
    variants: {
      home: {
        bullets: [
          {
            lead: "RL vs. human benchmarking:",
            html: "Built an evaluation harness comparing reinforcement-learning agents against 10,000+ human players, surfacing systematic differences in exploration, persistence, and learning curves.",
          },
          {
            lead: "Publication:",
            html: 'Presented findings at the <a href="https://www.neuromonster.org/nm2023" target="_blank" rel="noopener">International Symposium on the Mathematics of Neuroscience</a> in Rhodes, Greece.',
          },
        ],
      },
      resume: {
        bullets: [
          {
            lead: "RL evaluation harness:",
            html: "Engineered a benchmarking harness comparing RL agents (TD-Q, Dyna-Q, SARSA) against 10,000+ human players (2.5M+ actions) across a 44-state MDP.",
          },
          {
            lead: "Publication:",
            html: "Isolated non-linear 'insight leap' signatures in human trajectories; presented findings at the International Symposium on the Mathematics of Neuroscience (Rhodes, Greece).",
          },
        ],
      },
      experience: {
        showMetaNote: true,
        bullets: [
          {
            lead: "Evaluation harness:",
            html: "Built an evaluation harness comparing reinforcement-learning agents against 10,000+ human players, surfacing systematic differences in exploration, persistence, and learning curves.",
          },
          {
            lead: "Human insight signatures:",
            html: 'Characterized a "leapy" signature in human learning trajectories — non-linear jumps consistent with sudden insight — absent from incremental, gradient-based agent learning.',
          },
          {
            lead: "Publication:",
            html: 'Presented findings at the <a href="https://www.neuromonster.org/nm2023" target="_blank" rel="noopener">International Symposium on the Mathematics of Neuroscience</a> in Rhodes, Greece.',
          },
        ],
      },
    },
  },
  {
    id: "modern-venture-partners",
    role: "Data Analyst Intern",
    org: "Modern Venture Partners",
    orgUrl: "https://www.mvp-vc.com/",
    date: "Nov 2022 – Jun 2023",
    location: "Menlo Park, CA",
    icon: "chart",
    current: false,
    pages: ["experience", "resume"],
    careerTags: ["data", "ai-ml"],
    keywords: [
      "Modern Venture Partners",
      "venture capital",
      "PyTorch RNN",
      "funding forecasting",
      "SQL ETL",
      "PCA",
    ],
    variants: {
      resume: {
        bullets: [
          {
            lead: "Venture forecasting & ETL:",
            html: "Trained a PyTorch RNN forecasting funding trends across 2,000+ startups and built SQL ETL + PCA pipelines over 900,000+ records from Crunchbase, CB Insights, and PitchBook.",
          },
        ],
      },
      experience: {
        bullets: [
          {
            lead: "Funding forecasting:",
            html: "Built and trained a PyTorch RNN forecasting funding trends across 2,000+ startups; presented findings directly to firm partners to inform investment strategy.",
          },
          {
            lead: "SQL ETL & PCA:",
            html: "Engineered SQL workflows processing 900,000+ investment records aggregated from Crunchbase, CB Insights, and PitchBook under inconsistent schemas, applying PCA and statistical analysis to surface portfolio signals.",
          },
        ],
      },
    },
  },
  {
    id: "level-goals",
    role: "Data Analyst Intern",
    org: "Level Goals",
    orgUrl: "https://www.levelgoals.com/",
    date: "May – Aug 2022",
    location: "Seattle, WA",
    icon: "fintech",
    current: false,
    pages: ["experience", "resume"],
    careerTags: ["data", "ai-ml"],
    keywords: [
      "Level Goals",
      "fintech",
      "credit risk modeling",
      "alternative credit scoring",
      "Metabase",
      "Retool",
      "KPI",
    ],
    variants: {
      resume: {
        bullets: [
          {
            lead: "Credit risk & executive KPIs:",
            html: "Built a behavioral credit-risk model for underserved borrowers and shipped 8 Metabase/Retool dashboards tracking acquisition, A/B tests, and repayment KPIs.",
          },
        ],
      },
      experience: {
        bullets: [
          {
            lead: "Alternative credit risk:",
            html: "Developed a credit-score-free risk model using behavioral signals — income consistency, gig-employment history — to assess default likelihood for underserved borrowers.",
          },
          {
            lead: "Executive dashboards:",
            html: "Built 8 dashboards in Metabase and Retool covering acquisition, A/B test results, and loan-repayment KPIs, presented directly to leadership and VC stakeholders.",
          },
        ],
      },
    },
  },
  {
    id: "pomona-ta",
    role: "Teaching Assistant",
    org: "Pomona College Computer Science Department",
    orgUrl: "https://www.pomona.edu/",
    date: "2022 – 2024",
    location: "Claremont, CA",
    icon: "graduation",
    current: false,
    pages: ["experience", "resume"],
    careerTags: ["leadership", "research"],
    keywords: [
      "Pomona College",
      "teaching assistant",
      "linear algebra",
      "neural network dynamics",
    ],
    variants: {
      resume: {
        bullets: [
          {
            lead: "Coursework mentorship:",
            html: "Mentored 30+ students across linear algebra and neural network dynamics through office hours and small-group instruction.",
          },
        ],
      },
      experience: {
        bullets: [
          {
            lead: "Coursework mentorship:",
            html: "Supported 30+ students across linear algebra and neural network dynamics, translating abstract mathematical material into intuitive models through office hours and small-group instruction.",
          },
        ],
      },
    },
  },
  {
    id: "graphite-group",
    role: "Graphite Group",
    org: "Graphite Group",
    orgUrl: "https://www.graphitegroup.co/",
    date: "2020 – 2022",
    location: "Claremont Colleges",
    icon: "briefcase",
    current: false,
    slug: "graphite-group",
    detailPath: "experience/graphite-group/",
    pages: ["experience", "resume"],
    careerTags: ["consulting", "data"],
    keywords: [
      "Graphite Group",
      "consulting",
      "student-run consulting firm",
      "Claremont Colleges",
      "BeReal",
      "Celo",
      "financial forecasting",
      "strategy practice",
    ],
    variants: {
      resume: {
        bullets: [
          {
            lead: "Strategy & analytics consulting:",
            html: "Delivered growth marketing (BeReal), financial forecasting, and fintech launch (Celo) engagements across a 5C student-run consulting firm.",
          },
        ],
      },
      experience: {
        bullets: [
          {
            lead: "Client engagements:",
            html: "Consulting projects spanning growth marketing, real estate finance, and fintech across a student-run firm serving the five Claremont Colleges.",
          },
        ],
      },
      detail: {
        pageTitle: "Graphite Group — Rahul Jain",
        description: "Experience building data and analytics solutions at Graphite Group.",
        lede: "Student-run consulting firm across the Claremont Colleges · 2020–2022",
        introHtml:
          "Graphite Group is a student-run consulting firm spanning the five Claremont Colleges, split between a <strong>strategy practice</strong> (market entry, positioning, pricing) and a <strong>digital practice</strong> (software, data, product design). My engagements ranged more widely than most of what's on this site — which was kind of the point of doing it.",
        subEntries: [
          {
            titleHtml:
              '<a href="https://bereal.com/" target="_blank" rel="noopener">BeReal</a> user-acquisition campaign',
            descHtml:
              "Ran a <strong>growth campaign</strong> signing up new users across the Claremont Colleges.",
          },
          {
            titleHtml: "Luxury resort acquisition — financial forecast",
            descHtml:
              "Built a <strong>financial forecast</strong> evaluating the acquisition of a luxury resort in Eastern Washington.",
          },
          {
            titleHtml: "Celo mobile money launch",
            descHtml:
              'Supported the launch of <a href="https://celo.org/" target="_blank" rel="noopener">Celo</a>-based <strong>mobile money transfers</strong> for small-business transactions in developing markets.',
          },
          {
            titleHtml: "Luxury pet-breeding facility — operations consulting",
            descHtml:
              "Diagnosed where team synergy was breaking down and where money was being lost, through <strong>financial forecasting and staff interviews</strong>.",
          },
        ],
      },
    },
  },
  {
    id: "rlcie-bd-manager",
    role: "Business Development On-Campus Manager",
    org: "RLCIE",
    orgFull: "Randall Lewis Center for Innovation & Entrepreneurship (RLCIE)",
    orgUrl: "https://www.cmc.edu/rlcie",
    date: "2020 – 2022",
    location: "Claremont McKenna College",
    icon: "spark",
    current: false,
    slug: "rlcie-bd-manager",
    detailPath: "experience/rlcie-bd-manager/",
    pages: ["experience", "resume"],
    careerTags: ["leadership", "consulting"],
    keywords: [
      "RLCIE",
      "Randall Lewis Center for Innovation and Entrepreneurship",
      "business development",
      "student entrepreneurship",
      "The Hive",
      "Pomona Ventures",
      "Kravis Labs",
    ],
    variants: {
      resume: {
        bullets: [
          {
            lead: "Campus entrepreneurship:",
            html: "Served as one of five 5C campus leads for RLCIE, recruiting a student consulting team and partnering with The Hive, Pomona Ventures, and Kravis Labs.",
          },
        ],
      },
      experience: {
        bullets: [
          {
            lead: "Campus entrepreneurship:",
            html: "One of five campus leads connecting student founders to the RLCIE network across the Claremont Colleges.",
          },
        ],
      },
      detail: {
        pageTitle: "RLCIE Business Development Manager — Rahul Jain",
        description: "Experience in business development and strategy at RLCIE.",
        ledeHtml:
          '<a href="https://www.cmc.edu/rlcie" target="_blank" rel="noopener">Randall Lewis Center for Innovation &amp; Entrepreneurship (RLCIE)</a>, Claremont McKenna College &middot; 2020&ndash;2022',
        introHtml:
          "One of five campus leads — one per Claremont college — on the RLCIE leadership team. The role was essentially <strong>business development for student entrepreneurship</strong>: I served as the student liaison between RLCIE and the entrepreneurial community on my campus, which meant a few concrete things.",
        bullets: [
          "Identifying startups and student entrepreneurs on campus, often before they had any formal visibility.",
          "Promoting RLCIE events, resources, and the RLCIE marketplace to that community.",
          "Evaluating what founders actually needed and connecting them to people in the RLCIE network — on campus or off — who could help.",
          "Recruiting and leading a small team of students to build up specific knowledge of how startups function, so we could meaningfully consult with founders rather than just refer them elsewhere.",
          "Building partnership opportunities between RLCIE and other entrepreneurship-focused groups across the 5Cs, like The Hive, Pomona Ventures, and Kravis Labs.",
        ],
        closingHtml:
          "It was a role built on the same skill as everything on this page: <strong>figuring out what a person actually needs</strong>, then finding or building the connection that gets them there.",
      },
    },
  },
];

export const projects = [
  {
    id: "woodshed",
    title: "Woodshed",
    date: "Winter 2026",
    url: "https://woodshed-195c.onrender.com",
    careerTags: ["ai-ml", "data", "leadership"],
    keywords: [
      "Woodshed",
      "ear training",
      "music theory app",
      "FastAPI",
      "Node.js",
      "Circle of Fifths",
      "seventh chords",
      "Jazz 1460",
    ],
    tags: [
      { label: "Python", variant: "data" },
      { label: "FastAPI", variant: "data" },
      { label: "Music Theory", variant: "music" },
      { label: "Ear Training", variant: "music" },
    ],
    variants: {
      home: {
        html: 'An adaptive ear-training quiz app for seventh-chord note naming, built around a Python engine that\'s the single source of truth for chord logic, served via FastAPI to a Node.js web GUI. Includes a Circle-of-Fifths key selector, adaptive prompt sampling weighted toward weaker key/quality pairs, and <strong>Jazz 1460 iReal chart integration</strong> for song-specific practice. Live at <a href="https://woodshed-195c.onrender.com" target="_blank" rel="noopener">woodshed-195c.onrender.com</a>.',
      },
      resume: {
        html: "Adaptive ear-training web app using a Python chord-logic engine, FastAPI backend, Node.js UI, and Jazz 1460 iReal chart integration.",
      },
      experience: {
        html: 'an adaptive ear-training quiz for seventh-chord note naming: a Python engine (single source of truth for chord logic) served via FastAPI to a Node.js web GUI, with a Circle-of-Fifths key selector and Jazz 1460 iReal chart integration for song-specific practice. Live at <a href="https://woodshed-195c.onrender.com" target="_blank" rel="noopener">woodshed-195c.onrender.com</a>.',
      },
    },
  },
  {
    id: "mizen",
    title: "Mizen",
    date: "Winter 2025",
    url: "https://mizen.recipes",
    careerTags: ["ai-ml", "data", "fde"],
    keywords: ["Mizen", "RAG", "LLM", "JSON-LD", "Llama 3.3", "recipe extraction"],
    tags: [
      { label: "RAG", variant: "ai" },
      { label: "LLM", variant: "ai" },
      { label: "JSON-LD", variant: "data" },
      { label: "Llama 3.3", variant: "ai" },
    ],
    variants: {
      home: {
        html: 'A dual-layer retrieval-augmented generation pipeline — JSON-LD schema enforcement backed by a Llama 3.3-70B fallback — that extracts and normalizes structured recipe data from <strong>1,000+ live web sources</strong>. In production at <a href="https://mizen.recipes" target="_blank" rel="noopener">mizen.recipes</a>.',
      },
      resume: {
        html: "Production dual-layer RAG pipeline (JSON-LD + Llama 3.3-70B fallback) extracting structured recipe data from 1,000+ live web sources.",
      },
      experience: {
        html: 'a dual-layer retrieval-augmented generation pipeline (JSON-LD schema enforcement, Llama 3.3-70B fallback) extracting structured recipe data from 1,000+ live sources. In production at <a href="https://mizen.recipes" target="_blank" rel="noopener">mizen.recipes</a>.',
      },
    },
  },
  {
    id: "medley-vox",
    title: "Medley Vox",
    date: "Fall 2023",
    url: null,
    careerTags: ["ai-ml", "research"],
    keywords: ["Medley Vox", "RNN", "speaker diarization", "SpeechBrain", "x-vector"],
    tags: [
      { label: "RNN", variant: "ai" },
      { label: "Speaker Diarization", variant: "ai" },
      { label: "SpeechBrain", variant: "ai" },
    ],
    variants: {
      home: {
        html: "Multi-singer detection and speaker diarization: an RNN model identifying overlapping vocal identities using 512-dimensional SpeechBrain x-vector embeddings, <strong>outperforming two established benchmarks</strong> on held-out test data.",
      },
      resume: {
        html: "RNN multi-singer detection and speaker diarization model using 512D SpeechBrain x-vectors, outperforming two established benchmarks.",
      },
      experience: {
        html: "an RNN for multi-singer detection and speaker diarization using 512D SpeechBrain x-vector embeddings, outperforming two established benchmarks.",
      },
    },
  },
];

export const academicEntries = [
  {
    id: "neuromatch",
    title: "Neuromatch Academy — NeuroAI",
    url: "https://neuroai.neuromatch.io/",
    date: "July 2026",
    careerTags: ["ai-ml", "research"],
    descHtml:
      "Two-week full-time intensive on computational principles of learning and generalization shared across neuroscience, cognitive science, and machine learning — task structure, model architectures, and learning rules.",
  },
  {
    id: "pomona-ba",
    title: "B.A. Computer Science",
    org: "Pomona College",
    orgUrl: "https://www.pomona.edu/",
    badge: "Degree",
    date: "May 2024",
    metaLine: "Claremont, CA · Cumulative GPA 3.7, Data Science GPA 3.9",
    careerTags: ["ai-ml", "data", "research"],
    descHtml:
      "Coursework: Machine Learning, Data Mining, Applied Algorithms, Statistics, Linear Algebra, Neural Network Dynamics.",
  },
  {
    id: "rlcie-fellow",
    title: "RLCIE Fellow",
    org: "Randall Lewis Center for Innovation & Entrepreneurship",
    orgUrl: "https://www.cmc.edu/rlcie/programs/fellows-program",
    date: "May 2024",
    metaLine: "Claremont McKenna College",
    careerTags: ["leadership", "consulting"],
    descHtml:
      "A cross-registration designation open to students across the Claremont Colleges who engage substantially with RLCIE's experiential entrepreneurship programs. Earned by completing the program's academic coursework requirement, using my senior thesis to satisfy the capstone requirement, and completing the required entrepreneurship workshops.",
  },
  {
    id: "ait-budapest",
    title: "Study Abroad",
    org: "Aquincum Institute of Technology",
    orgUrl: "https://www.ait-budapest.com/",
    date: "Spring 2023",
    metaLine: "Budapest, Hungary",
    careerTags: ["ai-ml", "data"],
    descHtml: "Deep Learning and Data Science coursework.",
  },
  {
    id: "bellevue-hs",
    title: "Bellevue High School",
    url: "https://bsd405.org/schools/bellevue-high-school/",
    badge: "Degree",
    date: "June 2020",
    metaLine: "Bellevue, WA",
    careerTags: ["leadership"],
    descHtml: null,
  },
];

export const musicEntries = [
  {
    id: "maple-leaves",
    title: "The Maple Leaves",
    date: "Winter 2025",
    careerTags: ["music"],
    descHtml:
      'Tenor saxophonist in this five-piece combo through the <a href="https://www.seattlejazzacademy.com/teachers/conner-helms" target="_blank" rel="noopener">Seattle Jazz Academy</a>, led by Conner Helms.',
  },
  {
    id: "reading-days",
    title: "Reading Days",
    date: "Spring 2024",
    careerTags: ["music", "leadership"],
    descHtml:
      "Bandleader for this jazz quintet, merging artistic direction with the logistical management of running a band — bookings, rehearsals, and keeping five people's schedules aligned.",
  },
  {
    id: "seattle-jazzed",
    title: "Seattle JazzED",
    url: "https://www.seattlejazzed.org/",
    date: "2018–2020",
    careerTags: ["music", "leadership"],
    descHtml:
      '"Jazz Ambassador," mentoring middle-school students and leading daily sectionals to build technical musicianship — my first experience leading and teaching musicians rather than just playing alongside them.',
  },
  {
    id: "bhs-jazz",
    title: "Bellevue High School Jazz Ensemble I & Wind Ensemble",
    date: "2016–2020",
    careerTags: ["music", "leadership"],
    descHtml:
      "<strong>Lead tenor saxophonist and section leader</strong> across both ensembles, managing rehearsal schedules and driving unity across the group.",
  },
];

export const researchEntries = [
  {
    id: "computational-foundations",
    title: "Computational Foundations of Human Thought",
    role: "Independent Working Paper",
    date: "Since Dec 2024",
    careerTags: ["research", "ai-ml"],
    linkHref: "{{base}}writing/computational-foundations-of-human-thought/",
    linkLabel: "Read the abstract and sources",
    blurbHtml:
      'An ongoing literature synthesis proposing a two-level framework for expert cognition: stable, high-confidence "world-level" beliefs about how a domain works, coordinated with fast-updating "interaction-level" models of the current situation. The working claim is that the gap between human and machine learning may come down to what\'s being optimized for — instance-level prediction versus concept-level restructuring — drawing on work spanning cognitive science, reinforcement learning, neuroscience, and linguistics.',
  },
  {
    id: "allen-institute",
    anchor: "allen-institute",
    title: "Research: Allen Institute (Mihalas Lab)",
    titleHtml:
      'Research: <a href="https://alleninstitute.org/person/stefan-mihalas" target="_blank" rel="noopener">Allen Institute (Mihalas Lab)</a>',
    role: "Research Collaborator",
    date: "Jul 2026 – Present",
    careerTags: ["research", "ai-ml"],
    blurbHtml:
      "Continuing the same thread from Hexxed and my senior thesis, now on the mechanistic side: I'm contributing to a computational framework unifying biologically-inspired predictive neural networks with attention-based memory mechanisms, studying how networks encode and retrieve working memory over time. Specifically, I'm looking at how heterogeneous per-synapse learning rates — different parts of a network learning at different speeds, closer to how biological synapses work — change what a network retains and prioritizes from recent experience, and whether that gets a model any closer to the flexibility biological memory shows. The theoretical predictions have been validated across <strong>16 complex sequential decision-making tasks</strong>, and a paper is in preparation.",
  },
  {
    id: "hexxed",
    anchor: "hexxed",
    title: "Senior Thesis & Hexxed",
    role: "Senior Thesis",
    date: "April 2024",
    careerTags: ["research", "ai-ml", "data"],
    introHtml:
      "My senior thesis, <em>Evaluating Reinforcement Learning Agents in Hexxed Game Using Neuro-Nav Toolkit</em> asks whether reinforcement-learning agents can serve as a meaningful baseline for understanding how humans solve genuinely hard problems. Hexxed — a mobile strategy game built in-house at the W.M. Keck Science Center — is structurally a version of the <strong>Knapsack Problem, a classic NP-hard optimization task</strong>. Using data from <strong>10,000+ players and 2.5 million+ in-game actions</strong>, three consistent patterns emerged in how humans approached it:",
    findings: [
      {
        term: "Picky",
        def: "Players relied on a narrow, preferred set of strategies rather than exploring the full space of options — a simplification that speeds up decisions but can miss better solutions.",
      },
      {
        term: "Sticky",
        def: "Players kept repeating a strategy well past the point of diminishing returns — and, counter to the obvious assumption, that persistence wasn't a sign of poor performance. Players who stuck with a strategy on their first attempts were more likely to beat the level quickly; the less successful players were the ones more willing to abandon a strategy and explore.",
      },
      {
        term: "Leaps of insight",
        def: "Players occasionally jumped from a low-reward strategy straight to a high-reward one with no gradual ramp — a discontinuity that doesn't show up in agents that update incrementally.",
      },
    ],
    bodyParagraphs: [
      'To compare this against machine learning, I represented Hexxed as a 44-state Markov Decision Process using the open-source <a href="https://github.com/awjuliani/neuro-nav" target="_blank" rel="noopener">Neuro-Nav Toolkit</a>, then ran three classic reinforcement-learning algorithms against it — TD-Q, Dyna-Q, and SARSA — each representing a different family of learning strategy (pure trial-and-error, model-based simulation, and on-policy learning, respectively). Dyna-Q, which builds and simulates from an internal model of the environment, <strong>came closest to human performance</strong> — plausibly because it\'s the most structurally similar to how humans seem to build and test mental models. But none of the three reproduced the sudden leaps of insight or the immediate coupling between early persistence and success that showed up in the human data — evidence that whatever humans are doing to solve a task like this <strong>isn\'t just a faster version of the same optimization process</strong>.',
      'I presented these findings at the <a href="https://www.neuromonster.org/nm2023" target="_blank" rel="noopener">International Symposium on the Mathematics of Neuroscience</a> in Rhodes, Greece, and again at the <a href="https://consciousness.arizona.edu/science-consciousness-conference" target="_blank" rel="noopener">Science of Consciousness Conference</a>.',
    ],
    pdfHref: "{{base}}files/hexxed-senior-thesis-excerpt.pdf",
    pdfLabel: "Read an excerpt of the thesis (PDF)",
  },
  {
    id: "ai-thought-partners",
    title: "On AI Thought Partners",
    careerTags: ["research", "ai-ml"],
    linkHref: "{{base}}writing/ai-thought-partners/",
    linkLabel: 'Read the full essay: "AI Thought Partners"',
    blurbHtml:
      'All of this feeds into how I think about AI product design. If people learn through <strong>productive struggle</strong> — narrowing their own options, testing bad ideas, occasionally leaping to insight — then an AI system that removes all friction from a task doesn\'t just save time, it can short-circuit the process that builds real understanding. I\'m interested in how AI "thought partners" can be designed to collaborate with users in a way that sharpens judgment rather than substituting for it, drawing on the <a href="https://doi.org/10.3758/BF03193814" target="_blank" rel="noopener">Ash &amp; Wiley impasse-restructuring mechanism</a> and recent work connecting productive struggle to durable learning (Collins et al., 2024, <em>Nature Human Behaviour</em>). The same question sits underneath a much more mundane project like Mizen: even a recipe-extraction pipeline is an engineering answer to a version of the same problem — how do you retrieve the right knowledge from a noisy source and represent it usefully downstream, the way a person does almost without thinking.',
  },
];

export const publications = [
  "Jain, R., et al. Working paper unifying predictive neural networks and attention-based memory mechanisms, Allen Institute (Mihalas Lab), in preparation.",
  'Jain, R., Agarwal, G., and Osborn, J. <a href="{{base}}files/hexxed-senior-thesis-excerpt.pdf" target="_blank" rel="noopener">"Evaluating Reinforcement Learning Agents in Hexxed Game Using Neuro-Nav Toolkit."</a> Pomona College Senior Thesis, April 2024.',
  'Jain, R. "Leaps of Insight in Humans Learning a Complex Skill." <a href="https://consciousness.arizona.edu/science-consciousness-conference" target="_blank" rel="noopener">The Science of Consciousness Conference</a>, April 2024.',
  'Jain, R. "You Got Hexxed: Persistence during Complex Skill Learning." <a href="https://www.neuromonster.org/nm2023" target="_blank" rel="noopener"><em>International Symposium on the Mathematics of Neuroscience</em></a>, Rhodes, Greece, 2023.',
];

export function getExperiences({ page = null, tag = null, detailLevel = "experience" } = {}) {
  return experiences
    .filter((entry) => {
      if (page && !entry.pages?.includes(page)) return false;
      if (tag && tag !== "all" && !entry.careerTags?.includes(tag)) return false;
      return true;
    })
    .map((entry) => ({
      ...entry,
      resolved: resolveVariant(entry, detailLevel),
    }));
}

export function getProjects({ tag = null, detailLevel = "experience" } = {}) {
  return projects
    .filter((project) => {
      if (tag && tag !== "all" && !project.careerTags?.includes(tag)) return false;
      return true;
    })
    .map((project) => ({
      ...project,
      resolved: resolveVariant(project, detailLevel),
    }));
}

export function getExperienceBySlug(slug) {
  return experiences.find((entry) => entry.slug === slug) ?? null;
}
