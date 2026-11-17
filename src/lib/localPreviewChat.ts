import { AWARDS, EDUCATION, EXPERIENCES, PROFILE, PROJECTS, SKILL_GROUPS } from "@/data/portfolio";

export interface PreviewChatReply {
  text: string;
  relatedProjectId?: string;
  ctaLabel?: string;
}

/**
 * Structured local responder used for immediate UI/UX interaction while the
 * live LLM API integration is being prepared in the next phase.
 */
export function getLocalPreviewReply(
  rawQuery: string,
  scope: "all" | "robotics" | "ocean-ai" | "experience"
): PreviewChatReply {
  const q = rawQuery.toLowerCase().trim();

  if (
    q.includes("martle") ||
    q.includes("rov") ||
    q.includes("marvic") ||
    q.includes("kki") ||
    q.includes("pixhawk") ||
    q.includes("ros") ||
    q.includes("underwater")
  ) {
    const p = PROJECTS[0];
    return {
      text: `**${p.title}** is Team MARVIC's semi-autonomous tethered underwater ROV for Kontes Kapal Indonesia (KKI) 2026 — where we won **Juara Harapan 2 (5th Place) & Best Design**.\n\nAs Control & System Integration Programmer, I:\n• Integrated **Pixhawk 4 (ArduSub)** with a **Raspberry Pi 5** running Dockerized **ROS Noetic + MAVROS** (6 thrusters, 2-servo gripper, depth/IMU sensors, and signal-loss failsafes).\n• Built a unified **Ground Control Station (GCS)** featuring dual camera feeds, gamepad piloting, depth hold, and **real-time 3D DVL-free trajectory estimation**.\n• Developed a **30 FPS OpenCV** pipeline to decode underwater QR codes and locate transparent payload drop holes.`,
      relatedProjectId: p.id,
      ctaLabel: "Open MARTLE Breakdown",
    };
  }

  if (
    q.includes("oseatrix") ||
    q.includes("cooling") ||
    q.includes("data center") ||
    q.includes("ocean") ||
    q.includes("swac") ||
    q.includes("kim") ||
    q.includes("net zero") ||
    q.includes("taiwan")
  ) {
    const p = PROJECTS[1];
    return {
      text: `**${p.title}** is our **Deep Ocean Water Cooling** architecture for coastal AI data centers — awarded **Gold Medal (1st Place)** at KIM Universitas Airlangga 2025 and adapted for the **2026 Net Zero Tech International Contest (Taiwan)**.\n\nKey engineering numbers on a **10 MW pilot**:\n• Combines **Direct-to-Chip liquid cooling**, **LT-MED desalination**, and **Deep Seawater Cooling (SWAC)**.\n• Targets **PUE ~1.075** (~87% lower cooling power) and **WUE 0.008–0.037 L/kWh**.\n• Produces **1,400–2,400 m³/day** of net freshwater as a circular byproduct.`,
      relatedProjectId: p.id,
      ctaLabel: "Open OSEATRIX Breakdown",
    };
  }

  if (
    q.includes("plant") ||
    q.includes("watering") ||
    q.includes("esp8266") ||
    q.includes("iot") ||
    q.includes("blynk") ||
    q.includes("p5")
  ) {
    const p = PROJECTS[3];
    return {
      text: `**${p.title}** was an automated IoT agriculture prototype I led at SMAN 1 Ajibarang (**1st Place, P5 Engineering & Technology**).\n\nIt pairs an **ESP8266** microcontroller and soil moisture sensors with automated pump actuation plus remote monitoring & manual control via **Blynk**.`,
      relatedProjectId: p.id,
      ctaLabel: "Inspect IoT Project",
    };
  }

  if (
    q.includes("website") ||
    q.includes("chatbot") ||
    q.includes("this site") ||
    q.includes("portfolio") ||
    q.includes("build")
  ) {
    const p = PROJECTS[2];
    return {
      text: `This portfolio pairs a custom **Bayer-dithered Sunset/Night ocean canvas** with a command-first conversational interface and an obsidian showcase below the horizon.\n\nRight now you're chatting with the **local structured portfolio preview** while we finalize the UI/UX — next phase will plug in the upgraded streaming Gemini LLM backend.`,
      relatedProjectId: p.id,
      ctaLabel: "Explore Full Portfolio",
    };
  }

  if (
    q.includes("skill") ||
    q.includes("stack") ||
    q.includes("tech") ||
    q.includes("tool") ||
    q.includes("language") ||
    q.includes("python") ||
    q.includes("c++")
  ) {
    return {
      text: `Here's my core engineering stack:\n• **${SKILL_GROUPS[0].title}**: ${SKILL_GROUPS[0].items.join(", ")}\n• **${SKILL_GROUPS[1].title}**: ${SKILL_GROUPS[1].items.join(", ")}\n• **${SKILL_GROUPS[2].title}**: ${SKILL_GROUPS[2].items.join(", ")}`,
      ctaLabel: "View Skills & Arsenal",
    };
  }

  if (
    q.includes("award") ||
    q.includes("achievement") ||
    q.includes("scholarship") ||
    q.includes("bsi") ||
    q.includes("leader") ||
    q.includes("experience") ||
    q.includes("unair") ||
    q.includes("education")
  ) {
    const topAwards = AWARDS.slice(0, 3)
      .map((a) => `• **${a.title}** — ${a.event} (${a.year})`)
      .join("\n");
    return {
      text: `I'm pursuing a **${EDUCATION[0].degree}** at **${EDUCATION[0].institution}** (${EDUCATION[0].period}).\n\nHighlights:\n${topAwards}\n\nOutside robotics at **Team MARVIC** (Senior Programmer), I serve as **Head of Coordinator** for the BSI Scholarship Prestasi Unggulan UNAIR community and have coordinated leadership & technical programs including LKMM Pra-TD FTMM and Airlangga Metafuture.`,
      ctaLabel: "See Experience Timeline",
    };
  }

  if (
    q.includes("contact") ||
    q.includes("email") ||
    q.includes("github") ||
    q.includes("linkedin") ||
    q.includes("hire") ||
    q.includes("reach")
  ) {
    return {
      text: `You can reach me directly at **${PROFILE.email}**, browse code on **github.com/unchemicals**, or connect on **linkedin.com/in/hafidmusolih**.\n\nI'm based in **${PROFILE.location}** and always open to robotics, ROV, and AI/ML collaborations.`,
      ctaLabel: "Jump to Contact",
    };
  }

  if (scope === "robotics") {
    return {
      text: `In **Robotics**, my main focus is **Team MARVIC** at Universitas Airlangga — specifically the **MARTLE** tethered underwater ROV (Pixhawk 4 / ArduSub, Dockerized ROS Noetic, MAVROS, 3D DVL-free trajectory estimation, and 30 FPS OpenCV QR targeting). Scroll down or click below to dive into the full technical showcase.`,
      relatedProjectId: "martle-rov",
      ctaLabel: "Dive into MARTLE",
    };
  }

  if (scope === "ocean-ai") {
    return {
      text: `On the **Ocean & AI Infrastructure** side, I led **OSEATRIX** — a deep seawater circular cooling + desalination system for 10 MW AI data centers (Gold Medal at KIM UNAIR 2025, adapted for Net Zero Tech Taiwan 2026).`,
      relatedProjectId: "oseatrix",
      ctaLabel: "Dive into OSEATRIX",
    };
  }

  if (scope === "experience") {
    return {
      text: `Across **${EXPERIENCES.length} roles**, my work bridges hands-on engineering (**Senior Programmer at Team MARVIC**) and campus leadership (**Head of Coordinator at BSI Scholarship UNAIR**, **LKMM Pra-TD FTMM**, **Airlangga Metafuture**). Dive below for the full timeline.`,
      ctaLabel: "Open Experience Section",
    };
  }

  return {
    text: `Hey! I'm **${PROFILE.fullName}** — ${PROFILE.role} at **${PROFILE.institution}** and **${PROFILE.teamRole}**.\n\nAsk me about **MARTLE (Underwater ROV)**, **OSEATRIX (Deep Ocean AI Cooling)**, my **ROS / OpenCV / AI stack**, or **awards & leadership** — or scroll down to **Go Beyond Further** into the full portfolio.`,
    ctaLabel: "Dive into Portfolio",
  };
}
