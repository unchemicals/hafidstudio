export type ThemeMode = "sunset" | "night";

export interface ProjectMedia {
  type: "image" | "video";
  src: string;
  alt: string;
  poster?: string;
}

export interface ProjectItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: "robotics" | "ocean-ai" | "web-ai" | "iot";
  categoryLabel: string;
  role: string;
  organization: string;
  period: string;
  badge?: string;
  featured?: boolean;
  summary: string;
  highlights: string[];
  metrics: { label: string; value: string }[];
  techStack: string[];
  links?: {
    github?: string;
    live?: string;
  };
  /**
   * Drop your image or video into /public/projects/ and fill this field later.
   * When omitted, the UI displays a themed technical blueprint placeholder slot.
   */
  media?: ProjectMedia;
  mediaSlotHint: string;
  blueprintVariant: "rov" | "ocean-cooling" | "ai-web" | "iot-plant";
}

export interface ExperienceItem {
  id: string;
  organization: string;
  location: string;
  role: string;
  period: string;
  track: "engineering" | "leadership";
  featured?: boolean;
  highlights: string[];
}

export interface EducationItem {
  institution: string;
  location: string;
  degree: string;
  period: string;
  highlights: string[];
}

export interface AwardItem {
  title: string;
  event: string;
  year: string;
  type: "award" | "certification";
}

export interface SkillGroup {
  title: string;
  items: string[];
}

export const PROFILE = {
  fullName: "Hafid Musolih",
  firstName: "Hafid",
  role: "Robotics & AI Engineering Undergraduate",
  institution: "Universitas Airlangga",
  teamRole: "Senior Programmer at Team MARVIC",
  location: "Surabaya, Indonesia",
  email: "hafidmusolih@gmail.com",
  website: "https://hafidstudio.vercel.app",
  status: "Open to Robotics, ROV & AI Research Collaborations",
  bio: "Robotics and AI Engineering undergraduate at Universitas Airlangga and Senior Programmer at Team MARVIC (Juara Harapan 2 & Best Design, KKI 2026). Experienced in robotics control systems, flight controller and sensor-actuator integration with ROS, Ground Control Station (GCS) development, and OpenCV computer vision. Currently focused on hands-on ROV and AI/ML/DL research while staying actively involved in campus leadership.",
  heroSubtitle:
    "Robotics & AI Engineering at Universitas Airlangga — building underwater ROVs, ocean-scale AI systems, and intelligent interfaces.",
  socials: {
    github: "https://github.com/unchemicals",
    linkedin: "https://www.linkedin.com/in/hafidmusolih",
    email: "mailto:hafidmusolih@gmail.com",
    instagram: "https://instagram.com/obvhfdd/",
    x: "https://x.com/unchemicals",
  },
  quickStats: [
    { value: "KKI 2026", label: "Best Design & 5th Place (ROV)" },
    { value: "KIM 2025", label: "Gold Medal · 1st Place GFT" },
    { value: "BSI Scholar", label: "Prestasi Unggulan Awardee" },
    { value: "ELPT 557", label: "English Proficiency · UNAIR" },
  ],
} as const;

export const PROJECTS: ProjectItem[] = [
  {
    id: "martle-rov",
    slug: "martle-rov",
    title: "MARTLE",
    subtitle: "Semi-Autonomous Tethered ROV — Kontes Kapal Indonesia 2026",
    category: "robotics",
    categoryLabel: "Underwater Robotics",
    role: "Control & System Integration Programmer",
    organization: "Team MARVIC · Universitas Airlangga",
    period: "2026",
    badge: "Juara Harapan 2 & Best Design · KKI 2026",
    featured: true,
    summary:
      "Integrated the Pixhawk 4 flight controller (ArduSub), onboard Raspberry Pi 5 running Dockerized ROS Noetic & MAVROS, and custom Ground Control Station (GCS) for Team MARVIC's competition underwater ROV.",
    highlights: [
      "Integrated Pixhawk 4 (ArduSub) with Raspberry Pi 5 running Dockerized ROS Noetic & MAVROS for 6-thruster propulsion, 2-servo gripper actuation, depth & IMU telemetry, and signal-loss safety failsafes.",
      "Built the unified Ground Control Station (GCS) combining manual gamepad piloting, depth hold, live dual-camera streaming, and real-time 3D ROV trajectory estimation from thruster commands, IMU heading, and depth sensor — without requiring a DVL.",
      "Engineered the early OpenCV computer vision pipeline with camera calibration to decode QR codes, estimate target distance, and locate payload drop holes relative to QR markers on transparent underwater targets at 30 FPS.",
    ],
    metrics: [
      { label: "Actuation", value: "6-Thruster · 2-Servo" },
      { label: "Vision Pipeline", value: "30 FPS OpenCV" },
      { label: "Localization", value: "3D DVL-Free Est." },
    ],
    techStack: [
      "ROS Noetic",
      "MAVROS",
      "Pixhawk 4 / ArduSub",
      "Raspberry Pi 5",
      "Docker",
      "OpenCV",
      "Python",
      "C++",
      "GCS",
    ],
    links: {
      github: "https://github.com/unchemicals",
    },
    mediaSlotHint: "Media slot · ROV footage / GCS demo",
    blueprintVariant: "rov",
  },
  {
    id: "oseatrix",
    slug: "oseatrix",
    title: "OSEATRIX",
    subtitle: "Deep Ocean Water Cooling for AI Data Centers",
    category: "ocean-ai",
    categoryLabel: "Ocean Tech & AI Infra",
    role: "Team Leader & First Author (KIM 2025) · Concept & System Architecture (Net Zero Tech 2026)",
    organization: "Universitas Airlangga · Net Zero Tech Taiwan",
    period: "2025 – 2026",
    badge: "Gold Medal (1st Place) · KIM UNAIR 2025",
    featured: true,
    summary:
      "A coastal circular cooling architecture combining Direct-to-Chip liquid cooling, multi-effect desalination (LT-MED), and deep seawater cooling (SWAC) to drastically cut AI data center power and water consumption.",
    highlights: [
      "Designed a coastal circular cooling system targeting PUE ~1.075 and 87% lower cooling power on a 10 MW AI data center pilot, winning the Gold Medal (1st Place) in Gagasan Futuristik Tertulis (GFT) at KIM Universitas Airlangga 2025.",
      "Adapted and extended the architecture for the 2026 Net Zero Tech International Contest (Taiwan), modeling a 10 MW coastal AI facility that lowers Water Usage Effectiveness (WUE) to 0.008–0.037 L/kWh.",
      "Coupled waste heat recovery with LT-MED desalination to generate 1,400–2,400 m³/day of net freshwater alongside sustainable AI compute cooling.",
    ],
    metrics: [
      { label: "Target PUE", value: "~1.075 (-87% power)" },
      { label: "Target WUE", value: "0.008–0.037 L/kWh" },
      { label: "Net Freshwater", value: "1,400–2,400 m³/day" },
    ],
    techStack: [
      "SWAC Deep Seawater",
      "Direct-to-Chip Cooling",
      "LT-MED Desalination",
      "10 MW AI Data Center",
      "Thermal Modeling",
      "Net Zero Architecture",
    ],
    mediaSlotHint: "Media slot · Cooling schematic / pitch",
    blueprintVariant: "ocean-cooling",
  },
  {
    id: "ai-portfolio",
    slug: "ai-portfolio",
    title: "Portfolio Website with AI Chatbot",
    subtitle: "Interactive Personal Site Powered by LLM Integration",
    category: "web-ai",
    categoryLabel: "Web & LLM Engineering",
    role: "Full-Stack Developer",
    organization: "Personal Project · hafidstudio.vercel.app",
    period: "Jul 2025 – Present",
    badge: "Live Interactive Architecture",
    featured: false,
    summary:
      "Built and deployed an interactive personal portfolio on Vercel combining atmospheric generative shaders with a structured knowledge base and LLM chatbot interface so visitors can explore projects conversationally.",
    highlights: [
      "Engineered a responsive Next.js App Router portfolio featuring a real-time Sunset/Night dithered ocean canvas, interactive scroll transitions, and a command-first conversational interface.",
      "Designed a server-side API route architecture connecting to Google Gemini API with structured personal & technical portfolio data.",
    ],
    metrics: [
      { label: "Framework", value: "Next.js 15 + React 19" },
      { label: "Visual Engine", value: "Bayer Dither Canvas" },
      { label: "Deployment", value: "Vercel Edge" },
    ],
    techStack: [
      "Next.js",
      "TypeScript",
      "Tailwind CSS",
      "Gemini API",
      "Canvas 2D",
      "Vercel",
    ],
    links: {
      github: "https://github.com/unchemicals/personal-website-hafid",
      live: "https://hafidstudio.vercel.app",
    },
    mediaSlotHint: "Media slot · Live interface walkthrough",
    blueprintVariant: "ai-web",
  },
  {
    id: "smart-plant-watering",
    slug: "smart-plant-watering",
    title: "Smart Plant Watering System",
    subtitle: "Automated IoT Agriculture Prototype",
    category: "iot",
    categoryLabel: "Embedded & IoT",
    role: "Project Lead & System Designer",
    organization: "SMAN 1 Ajibarang · P5 Engineering & Technology",
    period: "June 2024",
    badge: "1st Place · P5 Engineering & Tech",
    featured: false,
    summary:
      "Built an automated IoT plant watering prototype using an ESP8266 microcontroller and soil moisture sensing with real-time remote telemetry and manual override via Blynk.",
    highlights: [
      "Designed closed-loop soil moisture sensing and automated pump actuation around ESP8266 microcontroller architecture.",
      "Integrated remote telemetry dashboards and manual watering override through Blynk mobile interface, winning 1st Place in the P5 Engineering & Technology competition.",
    ],
    metrics: [
      { label: "Controller", value: "ESP8266 Wi-Fi MCU" },
      { label: "Control", value: "Auto + Blynk Remote" },
      { label: "Result", value: "1st Place Winner" },
    ],
    techStack: [
      "ESP8266",
      "C++ / Arduino",
      "Soil Moisture Sensor",
      "Blynk IoT",
      "Embedded Systems",
    ],
    mediaSlotHint: "Media slot · Hardware prototype demo",
    blueprintVariant: "iot-plant",
  },
];

export const EXPERIENCES: ExperienceItem[] = [
  {
    id: "marvic",
    organization: "Mare Victor (MARVIC) — Universitas Airlangga Robotics Team",
    location: "Universitas Airlangga",
    role: "Senior Programmer (Sep 2026 – Present) · Junior Programmer (Nov 2025 – Sep 2026)",
    period: "Nov 2025 – Present",
    track: "engineering",
    featured: true,
    highlights: [
      "Integrated Pixhawk 4 flight controller (ArduSub) with Raspberry Pi 5 running Dockerized ROS Noetic & MAVROS — covering 6-thruster & 2-servo gripper control, depth/IMU sensors, calibration tools, and signal-loss failsafes.",
      "Developed the Ground Control Station (GCS) bridge & live telemetry system uniting joystick controls, dual camera feeds, depth readings, and a real-time 3D DVL-free ROV trajectory map.",
      "Built the 30 FPS OpenCV computer vision pipeline with camera calibration for QR decoding, distance estimation, and underwater payload hole localization.",
    ],
  },
  {
    id: "bsi-scholarship",
    organization: "BSI Scholarship Prestasi Unggulan Universitas Airlangga",
    location: "Universitas Airlangga",
    role: "Head of Coordinator",
    period: "Oct 2025 – Present",
    track: "leadership",
    featured: true,
    highlights: [
      "Main liaison between BSI Maslahat and Universitas Airlangga awardees for official programs, reporting, and events.",
      "Managed and audited scholarship fund disbursement documents with 100% data accuracy and on-time processing.",
      "Led the Wisata Yatim program (BSI Region Surabaya, Dec 2025), coordinating 13 volunteers to accompany 100+ orphans to Jatim Park 1.",
    ],
  },
  {
    id: "lkmm-ftmm",
    organization: "LKMM Pra-TD FTMM 2026",
    location: "Universitas Airlangga",
    role: "Coordinator of Assignments Division",
    period: "Jun 2026 – Sep 2026",
    track: "leadership",
    highlights: [
      "Led the assignments division preparing incoming FTMM freshmen for student leadership & management training (TD, TM, TL).",
      "Designed critical-thinking and time-management exercises including the \"168 Hours\" simulation game.",
    ],
  },
  {
    id: "colab-ftmm",
    organization: "COLAB FTMM 2026 (Faculty Open House)",
    location: "Universitas Airlangga",
    role: "Field Coordinator Staff",
    period: "Jun 2026 – Sep 2026",
    track: "leadership",
    highlights: [
      "Directed on-site flow and mobilization for visiting high school students across East Java during the faculty open house.",
    ],
  },
  {
    id: "rotation-2026",
    organization: "ROTATION 2026 (Robotics & AI Student Orientation)",
    location: "Universitas Airlangga",
    role: "Event Division Staff",
    period: "Jun 2026 – Aug 2026",
    track: "leadership",
    highlights: [
      "Coordinated participant mobilization, main sessions, and interactive games for incoming Robotics & AI Engineering students.",
    ],
  },
  {
    id: "airlangga-metafuture",
    organization: "Airlangga Metafuture 2025",
    location: "Universitas Airlangga",
    role: "Event Division Staff",
    period: "Oct 2025 – Nov 2025",
    track: "leadership",
    highlights: [
      "Recruited speakers for Data Analyst and AI workshops, prepared technical workshop assignments, and managed MC scripts.",
    ],
  },
  {
    id: "smana-smk",
    organization: "SMANA Masuk Kampus (SMK) 9.0",
    location: "SMAN 1 Ajibarang",
    role: "Event Division Staff",
    period: "Jan 2026 – Feb 2026",
    track: "leadership",
    highlights: [
      "Designed an integrated 2-day campus orientation schedule, facilitated classes, and supervised daily event operations.",
    ],
  },
  {
    id: "mpk-reorg",
    organization: "Majelis Perwakilan Kelas (MPK) & Reorganisasi MPK",
    location: "SMAN 1 Ajibarang",
    role: "Head of Committee (Reorg 2024/2025) · Aspiration Division Staff (2023–2024)",
    period: "Aug 2023 – Nov 2024",
    track: "leadership",
    highlights: [
      "Led recruitment campaign increasing applicant registrations by 33% YoY as Head of Committee.",
      "Analyzed student feedback contributing to 70% of student aspirations realized within one year, and hosted a school podcast.",
    ],
  },
];

export const EDUCATION: EducationItem[] = [
  {
    institution: "Universitas Airlangga",
    location: "Surabaya, East Java",
    degree: "B.Eng. in Robotics and Artificial Intelligence Engineering",
    period: "Aug 2025 – Present",
    highlights: [
      "BSI Scholarship Prestasi Unggulan Awardee (2025 – Present)",
      "Gold Medal (1st Place), Gagasan Futuristik Tertulis (GFT), KIM 2025",
    ],
  },
  {
    institution: "SMAN 1 Ajibarang",
    location: "Banyumas, Central Java",
    degree: "Social Science and Humanity",
    period: "Jul 2022 – Jun 2025",
    highlights: [
      "Graduated with 90.68/100 average score",
      "1st Place, P5 Engineering & Technology Theme",
    ],
  },
];

export const AWARDS: AwardItem[] = [
  {
    title: "Juara Harapan 2 (5th Place) & Best Design — ROV Category",
    event: "Kontes Kapal Indonesia (KKI) · Team MARVIC",
    year: "2026",
    type: "award",
  },
  {
    title: "Gold Medal (1st Place) — Gagasan Futuristik Tertulis (GFT)",
    event: "Kompetisi Ilmiah Mahasiswa (KIM) Universitas Airlangga",
    year: "2025",
    type: "award",
  },
  {
    title: "BSI Scholarship Prestasi Unggulan Awardee",
    event: "BSI Maslahat · Universitas Airlangga",
    year: "2025 – Present",
    type: "award",
  },
  {
    title: "ELPT — Score 557 (Proficient)",
    event: "Language and Multicultural Center, Universitas Airlangga",
    year: "2025",
    type: "certification",
  },
  {
    title: "Aspiration Commission Staff Certification",
    event: "SMAN 1 Ajibarang (MPK 2023/2024)",
    year: "2024",
    type: "certification",
  },
];

export const SKILL_GROUPS: SkillGroup[] = [
  {
    title: "Programming & Robotics",
    items: [
      "Python",
      "C++",
      "Bash",
      "ROS (Noetic)",
      "MAVROS",
      "Pixhawk 4 / ArduSub",
      "Ground Control Station (GCS)",
      "Gazebo",
      "MoveIt",
      "Raspberry Pi 5",
    ],
  },
  {
    title: "Computer Vision, AI & Tools",
    items: [
      "OpenCV",
      "YOLO",
      "Docker",
      "Linux",
      "Git",
      "Blynk",
      "Next.js / TypeScript",
    ],
  },
  {
    title: "Languages",
    items: ["Indonesian (Native)", "English (Proficient — ELPT 557)"],
  },
];

export const PROMPT_SUGGESTIONS = [
  "Tell me about the MARTLE underwater ROV",
  "How does OSEATRIX cool AI data centers?",
  "What robotics & AI stack do you work with?",
  "Summarize your awards & leadership at UNAIR",
] as const;
