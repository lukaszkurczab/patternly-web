import { useClientReady } from "../hooks/useClientReady";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppAvailability } from "../components/AppAvailability";
import { AppScreen, UnansweredFilter } from "../components/AppScreen";
import { Brand } from "../components/Brand";
import { HeroLight } from "../components/HeroLight";
import { InteractiveQuestion } from "../components/InteractiveQuestion";
import { TrackArt } from "../components/TrackArt";
import { Reveal } from "../hooks/useReveal";
import { useScrollProgress } from "../hooks/useScrollProgress";
import demoCatalog from "../generated/demoQuestions.json";
import { publicTrackPages } from "../publicTrackPages.js";

const publicLegal = __PATTERNLY_PUBLIC_LEGAL__;

const tracks = [
  { id: "coding-interview-dsa-problem-solving", field: "interview", short: "Coding", name: "Coding Interview: DSA & Problem Solving", focus: "Find an approach to unfamiliar coding problems.", demoLabel: "Coding Interview", demoAction: "Try a coding question", demoNote: "This Coding Interview example uses one Free practice question. It does not save your progress or schedule reviews." },
  { id: "backend-system-design-interview", field: "interview", short: "Backend system design", name: "Backend System Design Interview", focus: "Design reliable systems and explain your choices." },
  { id: "object-oriented-design-interview", field: "interview", short: "Object-oriented design", name: "Object-Oriented Design Interview", focus: "Turn requirements into clear, flexible object designs." },
  { id: "frontend-system-design-interview", field: "interview", short: "Frontend system design", name: "Frontend System Design Interview", focus: "Plan interfaces that stay fast as they grow." },
  { id: "google-cloud-associate-cloud-engineer", short: "Google Cloud Engineer", field: "cloud", name: "Google Cloud Associate Cloud Engineer", focus: "Practice running and managing Google Cloud services.", legalNote: "Independent study content. Not affiliated with or endorsed by Google." },
  { id: "aws-certified-solutions-architect-associate", short: "AWS Solutions Architect", field: "cloud", name: "AWS Certified Solutions Architect - Associate", focus: "Choose AWS services for real-world needs.", legalNote: "Independent study content. Not affiliated with or endorsed by Amazon Web Services.", demoLabel: "AWS certification", demoAction: "Try an AWS question", demoNote: "This AWS certification example uses one Free practice question. It does not save your progress or schedule reviews." },
  { id: "microsoft-azure-administrator-associate-az-104", short: "Azure Administrator AZ-104", field: "cloud", name: "Microsoft Azure Administrator Associate AZ-104", focus: "Practice setting up and troubleshooting Azure.", legalNote: "Independent study content. Not affiliated with or endorsed by Microsoft." },
  { id: "microsoft-azure-ai-fundamentals-ai-901", short: "Azure AI Fundamentals AI-901", field: "ai", name: "Microsoft Azure AI Fundamentals AI-901", focus: "Learn AI concepts and when to use Azure AI services.", legalNote: "Independent study content. Not affiliated with or endorsed by Microsoft." },
  { id: "claude-certified-architect-professional-certification", short: "Claude Certified Architect", field: "ai", name: "Claude Certified Architect – Professional", focus: "Design and operate production Claude systems.", legalNote: "Independent study content. Not affiliated with or endorsed by Anthropic." },
];
const trackFields = [["interview", "Interviews"], ["cloud", "Cloud certifications"], ["ai", "AI certifications"]];
const demosByTrackId = new Map(demoCatalog.demos.map((demo) => [demo.provenance.trackId, demo]));

function Header() {
  const ready = useClientReady();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuToggleRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuToggleRef.current?.focus();
    };

    document.addEventListener("keydown", handleKeyDown);
    menuRef.current?.querySelector("a")?.focus();
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="site-header site-header-floating">
      <div className="header-inner">
        <Brand />
        <nav className="main-nav" aria-label="Main navigation">
          <div className="navigation-links">
            <a href="#product">Overview</a>
            <a href="#method">How it works</a>
            <a href="#tracks">Tracks</a><a href="#help">Help</a>
          </div>
          <button
            disabled={!ready}
            aria-controls="compact-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            className={`nav-menu-toggle ${menuOpen ? "is-open" : ""}`.trim()}
            onClick={() => setMenuOpen((open) => !open)}
            ref={menuToggleRef}
            type="button"
          >
            <span className="nav-menu-toggle-label">Menu</span>
            <span className="nav-menu-toggle-icon" aria-hidden="true">{menuOpen ? "−" : "+"}</span>
          </button>
          <a className="button button-small button-light nav-action" href="#session" onClick={closeMenu}>Try a question</a>
          <div ref={menuRef} className={`compact-navigation ${menuOpen ? "is-open" : ""}`.trim()} id="compact-navigation">
            <a href="#product" onClick={closeMenu}>Overview</a>
            <a href="#method" onClick={closeMenu}>How it works</a>
            <a href="#tracks" onClick={closeMenu}>Tracks</a><a href="#help" onClick={closeMenu}>Help</a>
          </div>
        </nav>
      </div>
      <noscript><nav className="no-script-nav" aria-label="Page sections"><a href="#product">Overview</a><a href="#method">How it works</a><a href="#tracks">Tracks</a><a href="#help">Help</a></nav></noscript>
    </header>
  );
}

const demoTracks = tracks.filter((track) => demosByTrackId.has(track.id));

function Hero({ selectedTrack, question, titleRef, onSelectTrack, ready }) {
  const light = useRef({ index: -1, state: "neutral" });
  const stage = useScrollProgress();
  return (
    <section className="hero" id="product" aria-labelledby="hero-title">
      <HeroLight signal={light} />
      <Reveal className="hero-copy section-shell">
        <h1 id="hero-title"><span>Build confidence</span> <span>through practice.</span></h1>
        <p className="hero-description">Practice for technical interviews and cloud certifications, one clear question at a time.</p>
        <div className="hero-actions">
          <a className="button button-light" href="#session">Try a question</a>
          <a className="button button-quiet" href="#tracks">See all nine tracks</a>
        </div>
        <AppAvailability className="hero-note" />
      </Reveal>
      <div className="hero-stage section-shell" ref={stage}>
        <Reveal className="hero-practice"><InteractiveQuestion key={`${selectedTrack.id}:${question.provenance.questionId}`} demo={question} progressNote={selectedTrack.demoNote} signal={light} titleRef={titleRef} trackLabel={selectedTrack.demoLabel} /></Reveal>
      </div>
      <div className="demo-switch" role="group" aria-label="Example question">
        {demoTracks.map((track) => <button aria-pressed={track.id === selectedTrack.id} disabled={!ready} key={track.id} onClick={() => onSelectTrack(track.id)} type="button">{track.demoLabel}</button>)}
      </div>
    </section>
  );
}

const methodSteps = [
  { title: "Choose a topic.", text: "Browse tracks and topics. Access depends on the topic and mode you select." },
  { title: "Answer.", text: "Choose the option that makes the most sense to you." },
  { title: "See why.", text: "Read feedback that connects the answer to the idea behind it." },
  { title: "Come back.", text: "The app keeps your learning history. This website demo does not save progress or schedule reviews." },
];
// Each screen starts to move at its own step; the question stays for two of them.
const methodScreens = [
  { screen: "topics", from: 0, alt: "Coding Interview practice screen with an active topic, practice modes and a Premium label on Coding Mock Interview." },
  { screen: "practice", from: 1, alt: "Practice question with the correct answer highlighted and its explanation below." },
  { screen: "today", from: 3, alt: "Today screen for Coding Interview showing ten answers recorded this week on a fictional profile." },
];

const phaseAt = (enter, start) => enter >= start ? "playing" : enter > 0 ? "waiting" : "still";

// The phone turns a little towards a mouse pointer.
function turnToPointer(event) {
  if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--turn-y", `${(((event.clientX - box.left) / box.width - .5) * 22).toFixed(1)}deg`);
  event.currentTarget.style.setProperty("--turn-x", `${(((event.clientY - box.top) / box.height - .5) * -12).toFixed(1)}deg`);
}
function turnBack(event) {
  event.currentTarget.style.removeProperty("--turn-y");
  event.currentTarget.style.removeProperty("--turn-x");
}

function MethodSection() {
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState("still");
  const ref = useScrollProgress((through, enter) => {
    setStep(Math.min(3, Math.floor(through * 4)));
    setPhase(phaseAt(enter, .75));
  });
  return (
    <section className="method" id="method" aria-labelledby="method-title" data-step={step}>
      <div className="method-scroll" ref={ref}><div className="method-stage" onPointerLeave={turnBack} onPointerMove={turnToPointer}>
        <div className="method-inner">
          <h2 id="method-title">Learn from the answer.</h2>
          <div className="method-steps">
            {methodSteps.map(({ title, text }, index) => <article className="method-step" data-active={index === step || undefined} key={title}><h3>{title}</h3><div><p>{text}</p></div></article>)}
          </div>
          <div className="method-model">
            <UnansweredFilter />
            <div className="method-phone">
              {methodScreens.map(({ screen, from, alt }) => <AppScreen alt={alt} key={screen} phase={phase === "playing" && step < from ? "waiting" : phase} screen={screen} />)}
            </div>
          </div>
        </div>
      </div></div>
      <p className="app-preview-note">Actual screens from the iOS development version, using a fictional profile and demonstration practice history. Premium access is enabled locally; no purchase is shown.</p>
    </section>
  );
}

// Beside the list one track always stays open; stacked on small screens it may be folded away.
// Four topics per track, named as in the app (patternly/src/domain/tracks/trackTopicNames.ts).
const trackTopics = {
  "coding-interview-dsa-problem-solving": [
    ["Complexity and constraints", "Input size, time and space cost, and what they rule out."],
    ["Two pointers and sliding window", "Scanning arrays and strings without repeated work."],
    ["Tree and graph traversal", "Choosing a search order and tracking visited nodes."],
    ["Dynamic programming", "States, transitions, and reusing earlier answers."],
  ],
  "backend-system-design-interview": [
    ["Requirements and capacity", "Scope, quality targets, load estimates, and a first split of the system."],
    ["Data models and storage", "Choosing a data store, indexing, and transaction boundaries."],
    ["Caching and read scaling", "Caches, read replicas, search indexes, and content delivery."],
    ["Reliability and disaster recovery", "Fault isolation, resilience patterns, and recovery planning."],
  ],
  "object-oriented-design-interview": [
    ["Requirements and domain model", "Use cases, domain vocabulary, and what the model covers."],
    ["Objects and responsibilities", "Encapsulation and the invariants each object protects."],
    ["Interfaces and polymorphism", "Substitutable implementations and designing for extension."],
    ["Behavior, state, and events", "State changes, commands, events, and multi-step workflows."],
  ],
  "frontend-system-design-interview": [
    ["Requirements and decomposition", "User journeys, constraints, and splitting the frontend into parts."],
    ["Components and state ownership", "Component architecture, design systems, and where state lives."],
    ["Data fetching and client caching", "API integration, client caches, and keeping data consistent."],
    ["Performance and Web Vitals", "Responsiveness, resource loading, and Core Web Vitals."],
  ],
  "google-cloud-associate-cloud-engineer": [
    ["Organizations, projects, and policies", "Resource hierarchy, Organization Policy, services, and quotas."],
    ["Choosing a compute platform", "Compute Engine, GKE, or Cloud Run, and when GPUs or TPUs fit."],
    ["VPC design and hybrid connectivity", "Shared VPC, Cloud NAT, Cloud VPN, and Cloud Interconnect."],
    ["IAM roles and policies", "Predefined and custom roles, and policy inheritance."],
  ],
  "aws-certified-solutions-architect-associate": [
    ["Secure architecture foundations", "Least privilege, guardrails, and encryption across AWS services."],
    ["High availability and failover", "Fault isolation, failover design, and service quotas."],
    ["Database performance", "Access patterns, caching, and read replicas."],
    ["Compute cost optimization", "Purchasing options, Spot Instances, and rightsizing."],
  ],
  "microsoft-azure-administrator-associate-az-104": [
    ["Governance, RBAC, and Azure Policy", "Role assignments, policies, and cost control for Azure resources."],
    ["Virtual machines and deployment", "Deploying resources and keeping virtual machines resilient."],
    ["Virtual networks", "Addressing, peering, routing, and DNS."],
    ["Monitoring, backup, and recovery", "Azure Monitor, Azure Backup, and Azure Site Recovery."],
  ],
  "microsoft-azure-ai-fundamentals-ai-901": [
    ["Responsible AI and model basics", "Responsible AI principles, model foundations, and deployment choices."],
    ["AI workloads and their limits", "Recognizing AI workload types and what each can and cannot do."],
    ["Generative AI apps in Foundry", "Apps, agents, prompts, and client interaction in Microsoft Foundry."],
    ["Vision and image generation", "Computer vision, image generation, and Content Understanding."],
  ],
  "claude-certified-architect-professional-certification": [
    ["Solution design and architecture", "Turn business constraints into defensible Claude solution architectures."],
    ["Integration", "Connect Claude safely to enterprise tools, data, and retrieval systems."],
    ["Evaluation, testing, and optimization", "Evaluate behavior, diagnose failures, and optimize the solution."],
    ["Governance, safety, and risk", "Apply governance, safety controls, and risk management across the solution."],
  ],
};

const keepOpenBesideList = (event) => {
  if (event.currentTarget.parentElement.open && window.matchMedia("(min-width: 961px)").matches) event.preventDefault();
};

// Tracks without their own sample open the closest one.
const sampleByField = { interview: tracks[0].id, cloud: "aws-certified-solutions-architect-associate", ai: "aws-certified-solutions-architect-associate" };

function TrackCard({ track, selected, onSelectTrack, ready }) {
  const guide = publicTrackPages.find((page) => page.trackId === track.id);
  const demo = demosByTrackId.has(track.id);
  // A new key draws the art afresh, so it plays every time the track opens.
  const [openings, setOpenings] = useState(0);
  return (
    <details className="track-card" data-track-id={track.id} data-field={track.field} name="track" open={track === tracks[0]} onToggle={(event) => { if (event.currentTarget.open) setOpenings((count) => count + 1); }}>
      <summary onClick={keepOpenBesideList}>{track.short}</summary>
      <div className="track-panel" id={track.id}>
        <div className="track-stage"><TrackArt key={openings} trackId={track.id} /></div>
        <div className="track-head">
          <h4>{track.name}</h4>
          <p>{track.focus}</p>
        </div>
        <ul className="track-topics">
          {trackTopics[track.id].map(([title, detail]) => <li key={title}><strong>{title}</strong><span>{detail}</span></li>)}
        </ul>
        <div className="track-actions">
          <button disabled={!ready} aria-pressed={demo ? selected : undefined} className="track-demo-button" onClick={() => onSelectTrack(demo ? track.id : sampleByField[track.field])} type="button">{track.demoAction ?? "See how a question works"}</button>
          <a className="track-guide-link" href={guide.path}>{track.field === "interview" ? "How to prepare for the interview" : "How to prepare for the exam"}</a>
        </div>
        <p className="track-legal-note">{track.legalNote ?? "Independent study content for interview practice."}</p>
      </div>
    </details>
  );
}

function TracksSection({ selectedTrackId, onSelectTrack, ready }) {
  return (
    <section className="tracks-section" id="tracks" aria-labelledby="tracks-title">
      <div className="section-shell">
        <Reveal className="section-intro">
          <h2 id="tracks-title">What are you preparing for?</h2>
          <p>Pick your interview or exam to see what you will practice.</p>
        </Reveal>
        <Reveal className="track-atlas">
          {trackFields.map(([field, label]) => <div className="track-field" key={field}>
            <h3>{label}</h3>
            {tracks.filter((track) => track.field === field).map((track) => <TrackCard key={track.id} track={track} selected={selectedTrackId === track.id} onSelectTrack={onSelectTrack} ready={ready} />)}
          </div>)}
        </Reveal>
      </div>
    </section>
  );
}

function HelpSection() {
  return (
    <section className="help-section" id="help" aria-labelledby="help-title"><div className="section-shell">
      <h2 id="help-title">Questions about Patternly</h2>
      <div className="help-questions">
        <details><summary>Can I download the app?</summary><AppAvailability /></details>
        <details><summary>What can I try here?</summary><p>Choose the Coding Interview or AWS example, answer one question and read its feedback and key idea. You can reset the example or switch tracks. This is a small sample, not a full course or an assessment of exam readiness.</p></details>
        <details><summary>What is Free, and what requires Premium?</summary><p>In the current app, each track includes one complete Free topic, including Design Interview. Remaining topics, certification exam simulations and Coding and Design Interview simulations require Premium access.</p><p>Premium is intended to cover Premium content across tracks through one subscription. Purchases are not available yet. The website demo is free and does not sell subscriptions.</p></details>
        <details><summary>Do I need an account?</summary><p>No account is needed for this demo. In the app, you can begin Free learning as a guest. Premium purchases require an account when they become available.</p></details>
        <details><summary>Who is responsible, and how can I report a problem?</summary><p>Patternly is operated by {publicLegal.publicProfile.operator.legalName.en}. Its learning material is independent of certification providers. It does not guarantee exam results or replace official exam guidance.</p><p>For a question or content issue, include the track and question title, and describe what seems wrong. Do not send passwords or recovery codes.</p><p><a href={`mailto:${encodeURIComponent(publicLegal.publicProfile.operator.email.en)}`}>Email the Patternly operator</a> · <a href={publicLegal.publicLinks.supportUrl}>Support information</a></p></details>
      </div>
    </div></section>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <HeroLight />
      <div className="footer-closing section-shell">
        <p className="footer-tagline"><span>Practice. Understand.</span> <span>Try again.</span></p>
        <a className="button button-light" href="#session">Try a question</a>
      </div>
      <div className="footer-base section-shell">
        <div className="footer-links">
          <Brand />
          <nav aria-label="Page sections"><a href="#product">Overview</a><a href="#method">How it works</a><a href="#tracks">Tracks</a><a href="#help">Help</a></nav>
          <nav aria-label="Legal and support"><a href={publicLegal.publicLinks.privacyUrl}>Privacy</a><a href={publicLegal.publicLinks.termsUrl}>Terms</a><a href={publicLegal.publicLinks.supportUrl}>Support</a></nav>
        </div>
        <div className="footer-meta"><p>Patternly is an independent learning tool. It is not an official certification provider or a guarantee of exam outcomes.</p><p>Seller: {publicLegal.publicProfile.operator.legalName.en}. Purchases are not available on this site.</p></div>
      </div>
    </footer>
  );
}

export function PublicPage() {
  const ready = useClientReady();
  const [selectedTrackId, setSelectedTrackId] = useState("coding-interview-dsa-problem-solving");
  const questionTitleRef = useRef(null);
  const previousTrackId = useRef(selectedTrackId);
  const selectedTrack = tracks.find((track) => track.id === selectedTrackId);
  const selectedQuestion = demosByTrackId.get(selectedTrackId);

  const selectTrack = (trackId) => {
    if (trackId !== selectedTrackId) {
      setSelectedTrackId(trackId);
      return;
    }
    document.getElementById("session")?.scrollIntoView({ block: "start" });
    questionTitleRef.current?.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    if (previousTrackId.current === selectedTrackId) return;
    previousTrackId.current = selectedTrackId;
    document.getElementById("session")?.scrollIntoView({ block: "start" });
    questionTitleRef.current?.focus({ preventScroll: true });
  }, [selectedTrackId]);

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header />
      <main id="main-content" tabIndex={-1}><Hero selectedTrack={selectedTrack} question={selectedQuestion} titleRef={questionTitleRef} onSelectTrack={selectTrack} ready={ready} /><MethodSection /><TracksSection ready={ready} selectedTrackId={selectedTrackId} onSelectTrack={selectTrack} /><HelpSection /></main>
      <Footer />
    </>
  );
}
