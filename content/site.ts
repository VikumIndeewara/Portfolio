/**
 * Single source of all site copy, links, projects and skills.
 * Edit text here; components read from this file.
 * Items marked `// TODO: replace` are placeholders.
 */

export type SectionId = "about" | "projects" | "skills" | "contact";

export interface NavLink {
  label: string;
  id: SectionId;
}

export interface Cta {
  label: string;
  href: string;
}

export interface Hero {
  role: string;
  tagline: string;
  primaryCta: Cta;
  secondaryCta: Cta;
}

export interface QuickFact {
  label: string;
  value: string;
}

export interface Headshot {
  src: string;
  alt: string;
}

export interface About {
  heading: string;
  paragraphs: string[];
  facts: QuickFact[];
  headshot: Headshot | null;
}

export type ProjectMotif = "network" | "chart" | "camera";

export type ProjectLinkKind = "github" | "demo" | "gallery";

export interface ProjectLink {
  kind: ProjectLinkKind;
  label: string;
  href: string;
}

export interface Thumbnail {
  src: string;
  alt: string;
}

export interface Project {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  links: ProjectLink[];
  thumbnail: Thumbnail | null;
  /** Used to render a generated SVG placeholder when no thumbnail exists. */
  motif: ProjectMotif;
}

export interface SkillGroup {
  name: string;
  skills: string[];
}

/** Copy for a section whose content lives elsewhere (e.g. a list). */
export interface SectionCopy {
  heading: string;
}

export interface ContactLinkLabels {
  linkedin: string;
  github: string;
  cv: string;
}

export interface Contact {
  /** Short label shown in the index line ("04 / Contact"). */
  heading: string;
  /** Large display heading; an accent full stop is appended. */
  title: string;
  invitation: string;
  linkLabels: ContactLinkLabels;
}

export interface Footer {
  builtWith: string;
  backToTop: string;
}

/** Screen-reader-only and decorative labels used by components. */
export interface A11yLabels {
  primaryNav: string;
  openMenu: string;
  closeMenu: string;
  heroRegion: string;
  scrollTo: (sectionLabel: string) => string;
  /** Small caption on the About portrait placeholder (decorative). */
  portraitCaption: string;
  monogram: (name: string) => string;
  emailLink: (name: string, email: string) => string;
  profileLink: (name: string, network: string) => string;
  cvLink: (visibleLabel: string, name: string) => string;
  projectTags: string;
  projectLink: (linkLabel: string, projectTitle: string) => string;
  newTabSuffix: string;
}

export interface Site {
  name: string;
  title: string;
  description: string;
  email: string;
  linkedin: string;
  github: string;
  /** Path to a CV PDF in /public (e.g. "/cv.pdf"), or null to hide the link. */
  cvUrl: string | null;
  nav: NavLink[];
  hero: Hero;
  about: About;
  projectsSection: SectionCopy;
  projects: Project[];
  skillsSection: SectionCopy;
  skills: SkillGroup[];
  contact: Contact;
  footer: Footer;
  a11y: A11yLabels;
}

const name = "Your Name"; // TODO: replace

export const site: Site = {
  name,
  title: `${name} — Statistics & OR Portfolio`,
  description:
    "Portfolio of a Statistics & Operations Research student at the University of Peradeniya, building data, optimisation and ML tools.",
  email: "you@example.com", // TODO: replace
  linkedin: "https://www.linkedin.com/in/your-handle", // TODO: replace
  github: "https://github.com/your-handle", // TODO: replace
  cvUrl: null, // TODO: replace with "/cv.pdf" once a CV is added to /public

  nav: [
    { label: "About", id: "about" },
    { label: "Projects", id: "projects" },
    { label: "Skills", id: "skills" },
    { label: "Contact", id: "contact" },
  ],

  hero: {
    // TODO: replace
    role: "Statistics & Operations Research student · builds data and ML tools",
    // TODO: replace
    tagline:
      "I like turning messy questions into models, and models into tools people can actually use.",
    primaryCta: { label: "View projects", href: "#projects" },
    secondaryCta: { label: "Get in touch", href: "#contact" },
  },

  about: {
    heading: "About",
    // TODO: replace
    paragraphs: [
      "I study Statistics and Operations Research at the University of Peradeniya, where I work with probability, statistical modelling and optimisation.",
      "Outside the syllabus I'm interested in optimisation problems with real constraints, applied machine learning (especially retrieval-augmented generation), and building small tools that make data easier to work with.",
      "I also spend time behind a camera with the university media club, which keeps me thinking about how to communicate ideas clearly.",
    ],
    facts: [
      { label: "Degree", value: "BSc, Statistics & Operations Research" }, // TODO: replace
      { label: "Location", value: "Sri Lanka" }, // TODO: replace if needed
      { label: "Currently exploring", value: "Retrieval-augmented generation" }, // TODO: replace
    ],
    headshot: null, // TODO: replace with { src: "/images/headshot.jpg", alt: "..." }
  },

  projectsSection: { heading: "Selected projects" },

  projects: [
    {
      slug: "rag-lecture-notes",
      title: "RAG chatbot over lecture notes",
      // TODO: replace
      summary:
        "Question-answering over course material using retrieval-augmented generation.",
      tags: ["Python", "LLMs", "Embeddings", "Vector search"], // TODO: replace
      links: [], // TODO: add repo / demo links if public
      thumbnail: null,
      motif: "network",
    },
    {
      slug: "goal-programming-manufacturer",
      title: "Goal programming model for a manufacturer",
      // TODO: replace
      summary:
        "A multi-objective optimisation model for production planning.",
      tags: ["Operations Research", "Goal programming", "LP solver"], // TODO: replace
      links: [], // TODO: add repo link if public
      thumbnail: null,
      motif: "chart",
    },
    {
      slug: "perabeats-media",
      title: "Perabeats media club",
      // TODO: replace
      summary:
        "Video and photo production for the university media club.",
      tags: ["Video editing", "Photography", "Creative direction"], // TODO: replace
      links: [], // TODO: add gallery / channel link if public
      thumbnail: null,
      motif: "camera",
    },
  ],

  skillsSection: { heading: "Skills & tools" },

  skills: [
    {
      name: "Statistics & Analysis",
      skills: ["R", "Python", "Statistical modelling"],
    },
    {
      name: "Optimisation / OR",
      skills: ["Linear programming", "Goal programming", "Solvers"],
    },
    { name: "ML & AI", skills: ["RAG", "Embeddings"] },
    { name: "Web", skills: ["Next.js", "TypeScript", "Tailwind CSS"] },
    { name: "Media", skills: ["Video editing", "Photography"] },
  ],

  contact: {
    heading: "Contact",
    title: "Let's talk",
    invitation: "Open to internships and collaborations", // TODO: replace
    linkLabels: { linkedin: "LinkedIn", github: "GitHub", cv: "Download CV" },
  },

  footer: {
    builtWith: "Built with Next.js",
    backToTop: "Back to top",
  },

  a11y: {
    primaryNav: "Primary",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    heroRegion: "Introduction",
    scrollTo: (sectionLabel) => `Scroll to ${sectionLabel}`,
    portraitCaption: "fig. 01 — portrait",
    monogram: (name) => `${name} monogram`,
    emailLink: (name, email) => `Email ${name} at ${email}`,
    profileLink: (name, network) => `${name} on ${network}`,
    cvLink: (visibleLabel, name) => `${visibleLabel} (PDF) of ${name}`,
    projectTags: "Tags",
    projectLink: (linkLabel, projectTitle) => `${linkLabel}: ${projectTitle}`,
    newTabSuffix: "(opens in a new tab)",
  },
};
