import { useClientReady } from "../hooks/useClientReady";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppAvailability } from "../components/AppAvailability";
import { AppScreen, UnansweredFilter } from "../components/AppScreen";
import { Brand } from "../components/Brand";
import { HeroLight } from "../components/HeroLight";
import { InteractiveQuestion } from "../components/InteractiveQuestion";
import { TrackArt } from "../components/TrackArt";
import { Reveal, useReveal } from "../hooks/useReveal";
import { useScrollProgress } from "../hooks/useScrollProgress";
import demoCatalog from "../generated/demoQuestions.json";
import { publicTrackPages } from "../publicTrackPages.js";

const publicLegal = __PATTERNLY_PUBLIC_LEGAL__;

const tracks = [
  { id: "coding-interview-dsa-problem-solving", name: "Coding Interview: DSA & Problem Solving", focus: "Find an approach to unfamiliar coding problems.", demoLabel: "Coding Interview", demoAction: "Try a coding question", demoNote: "This Coding Interview example uses one Free practice question. It does not save your progress or schedule reviews." },
  { id: "backend-system-design-interview", name: "Backend System Design Interview", focus: "Design reliable systems and explain your choices." },
  { id: "object-oriented-design-interview", name: "Object-Oriented Design Interview", focus: "Turn requirements into clear, flexible object designs." },
  { id: "frontend-system-design-interview", name: "Frontend System Design Interview", focus: "Plan interfaces that stay fast as they grow." },
  { id: "google-cloud-associate-cloud-engineer", name: "Google Cloud Associate Cloud Engineer", focus: "Practice running and managing Google Cloud services.", legalNote: "Independent study content. Not affiliated with or endorsed by Google." },
  { id: "aws-certified-solutions-architect-associate", name: "AWS Certified Solutions Architect - Associate", focus: "Choose AWS services for real-world needs.", legalNote: "Independent study content. Not affiliated with or endorsed by Amazon Web Services.", demoLabel: "AWS certification", demoAction: "Try an AWS question", demoNote: "This AWS certification example uses one Free practice question. It does not save your progress or schedule reviews." },
  { id: "microsoft-azure-administrator-associate-az-104", name: "Microsoft Azure Administrator Associate AZ-104", focus: "Practice setting up and troubleshooting Azure.", legalNote: "Independent study content. Not affiliated with or endorsed by Microsoft." },
  { id: "microsoft-azure-ai-fundamentals-ai-901", name: "Microsoft Azure AI Fundamentals AI-901", focus: "Learn AI concepts and when to use Azure AI services.", legalNote: "Independent study content. Not affiliated with or endorsed by Microsoft." },
  { id: "claude-certified-architect-professional-certification", name: "Claude Certified Architect – Professional", focus: "Independent practice for designing and operating production Claude systems, from solution architecture and evaluation to governance and delivery.", legalNote: "Independent study content. Not affiliated with or endorsed by Anthropic." },
];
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
  { title: "Answer.", text: "Choose the option that makes the most sense to you." },
  { title: "See why.", text: "Read feedback that connects the answer to the idea behind it." },
  { title: "Try again.", text: "Return to the question with a clearer understanding." },
];

const phaseAt = (enter, start) => enter >= start ? "playing" : enter > 0 ? "waiting" : "still";

// The phones turn a little towards a mouse pointer.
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
    setStep(Math.min(2, Math.floor(through * 3)));
    setPhase(phaseAt(enter, .75));
  });
  return (
    <section className="method" id="method" aria-labelledby="method-title" data-step={step} ref={ref}>
      <div className="method-stage" onPointerLeave={turnBack} onPointerMove={turnToPointer}>
        <div className="method-inner">
          <h2 id="method-title">Learn from the answer.</h2>
          <div className="method-steps">
            {methodSteps.map(({ title, text }, index) => <article className="method-step" data-active={index === step || undefined} key={title}><h3>{title}</h3><div><p>{text}</p></div></article>)}
          </div>
          <div className="method-model" aria-hidden="true">
            <div className="method-phone">
              <AppScreen phase={phase} screen="practice" />
              <AppScreen phase={phase === "playing" && step < 2 ? "waiting" : phase} screen="today" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrackCard({ track, selected, onSelectTrack, ready }) {
  const ref = useReveal();
  const guide = publicTrackPages.find((page) => page.trackId === track.id);
  return (
    <article className="track-card" id={track.id} data-track-id={track.id} ref={ref}>
      <TrackArt trackId={track.id} />
      <div className="track-copy">
        <h3>{track.name}</h3>
        <p>{track.focus}</p>
        {track.legalNote ? <p className="track-legal-note">{track.legalNote}</p> : null}
        {guide || demosByTrackId.has(track.id) ? <div className="track-actions">
          {demosByTrackId.has(track.id) ? <button disabled={!ready} aria-pressed={selected} className="track-demo-button" onClick={() => onSelectTrack(track.id)} type="button">{track.demoAction}</button> : null}
          {guide ? <a className="track-guide-link" href={guide.path}>Read the practice guide</a> : null}
        </div> : null}
      </div>
    </article>
  );
}

function TracksSection({ selectedTrackId, onSelectTrack, ready }) {
  return (
    <section className="tracks-section" id="tracks" aria-labelledby="tracks-title">
      <div className="section-shell">
        <Reveal className="section-intro">
          <h2 id="tracks-title">What are you preparing for?</h2>
          <p>Explore nine learning tracks for coding interviews, system design, cloud and AI certifications.</p>
        </Reveal>
        <Reveal className="track-atlas">
          {tracks.map((track) => <TrackCard key={track.id} track={track} selected={selectedTrackId === track.id} onSelectTrack={onSelectTrack} ready={ready} />)}
        </Reveal>
      </div>
    </section>
  );
}

function AppPreview({ screen, label, alt, children }) {
  const [phase, setPhase] = useState("still");
  const ref = useScrollProgress((_, enter) => setPhase(phaseAt(enter, .3)));
  return (
    <figure onPointerLeave={turnBack} onPointerMove={turnToPointer} ref={ref}>
      <a href={`/app-preview/${screen}-ios.png`} aria-label={label}><AppScreen alt={alt} phase={phase} screen={screen} /></a>
      <figcaption>{children}</figcaption>
    </figure>
  );
}

function AppSection() {
  const previews = useScrollProgress();
  return (
    <section className="app-section section-shell" id="app" aria-labelledby="app-title">
      <Reveal className="section-intro">
        <h2 id="app-title">A place to return to your practice.</h2>
        <p>For people preparing for technical interviews or studying cloud and AI concepts. Choose a topic, work through questions and explanations, and revisit your learning history.</p>
      </Reveal>
      <UnansweredFilter />
      <div className="app-previews" ref={previews}>
        <AppPreview screen="topics" label="View the topic and practice modes screen at full size" alt="Coding Interview practice screen with an active topic, practice modes and a Premium label on Coding Mock Interview.">
          <h3>Choose a focus</h3><p>Browse tracks and topics in Practice. Access depends on the topic and mode you select.</p>
        </AppPreview>
        <AppPreview screen="practice" label="View the practice screen at full size" alt="Practice question with the correct answer highlighted and its explanation below.">
          <h3>Understand the reasoning</h3><p>Work through practice questions and read feedback. Use explanations to examine the choices, not just memorise an answer.</p>
        </AppPreview>
        <AppPreview screen="today" label="View the Today screen at full size" alt="Today screen for Coding Interview showing ten answers recorded this week on a fictional profile.">
          <h3>Return to your work</h3><p>The app keeps learning history and a Progress view. This website demo does not save progress or schedule reviews.</p>
        </AppPreview>
      </div>
      <p className="app-preview-note">Actual screens from the iOS development version, using a fictional profile and demonstration practice history. Premium access is enabled locally; no purchase is shown.</p>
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
      <div className="footer-inner"><p className="footer-tagline">Practice. Understand. Try again.</p><nav className="footer-explore" aria-label="Page sections"><a href="#product">Overview</a><a href="#method">How it works</a><a href="#tracks">Tracks</a><a href="#help">Help</a></nav></div>
      <div className="footer-meta"><p>Patternly is an independent learning tool. It is not an official certification provider or a guarantee of exam outcomes.</p><p>Seller: {publicLegal.publicProfile.operator.legalName.en}. Purchases are not available on this site.</p><nav aria-label="Legal and support"><a href={publicLegal.publicLinks.privacyUrl}>Privacy</a><a href={publicLegal.publicLinks.termsUrl}>Terms</a><a href={publicLegal.publicLinks.supportUrl}>Support</a></nav></div>
      <div className="footer-slabs" aria-hidden="true">{["A", "B", "C", "D"].map((letter) => <span key={letter}>{letter}</span>)}</div>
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
      <main id="main-content" tabIndex={-1}><Hero selectedTrack={selectedTrack} question={selectedQuestion} titleRef={questionTitleRef} onSelectTrack={selectTrack} ready={ready} /><MethodSection /><AppSection /><TracksSection ready={ready} selectedTrackId={selectedTrackId} onSelectTrack={selectTrack} /><HelpSection /></main>
      <Footer />
    </>
  );
}
