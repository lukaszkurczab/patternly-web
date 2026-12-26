import { AppAvailability } from "./AppAvailability";
import { useClientReady } from "../hooks/useClientReady";
import { useState } from "react";

export function InteractiveQuestion({ demo, trackLabel, progressNote, titleRef }) {
  const ready = useClientReady();
  const question = demo.question;
  const options = question.interaction.options;
  const correctOptionId = question.answer.optionId;
  const [selected, setSelected] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const isCorrect = submitted && selected === correctOptionId;
  const state = !submitted ? "neutral" : isCorrect ? "resolved" : "focused";
  const feedbackMessage = isCorrect
      ? question.feedback.reason
      : question.feedback.messages.find((message) => message.kind === "wrong_option" && message.targetId === selected)?.text;

  const reset = () => {
    setSelected(null);
    setSubmitted(false);
    setDetailsOpen(false);
  };

  // Fine pointers tilt the row of answers and drag a light across their edges.
  const moveLight = (event) => {
    if (event.pointerType !== "mouse") return;
    const stage = event.currentTarget;
    const box = stage.getBoundingClientRect();
    stage.style.setProperty("--tilt-x", ((event.clientX - box.left) / box.width * 2 - 1).toFixed(3));
    stage.style.setProperty("--tilt-y", ((event.clientY - box.top) / box.height * 2 - 1).toFixed(3));
    for (const label of stage.querySelectorAll("label")) {
      const face = label.getBoundingClientRect();
      label.style.setProperty("--light-x", `${Math.round(event.clientX - face.left)}px`);
      label.style.setProperty("--light-y", `${Math.round(event.clientY - face.top)}px`);
    }
  };
  const restLight = (event) => {
    event.currentTarget.style.removeProperty("--tilt-x");
    event.currentTarget.style.removeProperty("--tilt-y");
  };

  return (
    <section className="practice-panel" id="session" aria-labelledby="session-title" data-state={state}>
      <div className="practice-topbar"><span>{trackLabel}</span><span>No timer</span></div>
      <div className="practice-question">
        <h2 id="session-title" ref={titleRef} tabIndex={-1}>{question.prompt}</h2>
      </div>
      <noscript><p className="practice-note">Enable JavaScript to answer this practice question.</p></noscript>
      <div className="practice-options" role="radiogroup" aria-labelledby="session-title" data-answered={submitted || undefined} data-chosen={selected !== null || undefined} onPointerMove={moveLight} onPointerLeave={restLight}>
        {options.map((option, index) => {
          const inputId = `session-answer-${option.optionId}`;
          const isSelected = selected === option.optionId;
          return (
            <div className="practice-option" key={option.optionId} data-state={isSelected ? "selected" : undefined} data-result={submitted && isSelected ? (isCorrect ? "correct" : "wrong") : undefined} style={{ "--n": index }}>
              <input disabled={!ready} checked={isSelected} className="choice-input" id={inputId} name="session-answer" onChange={() => { setSelected(option.optionId); setSubmitted(false); setDetailsOpen(false); }} type="radio" value={option.optionId} />
              <label htmlFor={inputId}><span>{String.fromCharCode(65 + index)}</span><strong>{option.text}</strong><i aria-hidden="true" />{submitted && isSelected ? <svg className="practice-mark" viewBox="0 0 32 32" aria-hidden="true"><path pathLength="1" d={isCorrect ? "M7 17l6 6L25 9" : "M9 9l14 14M23 9L9 23"} /></svg> : null}</label>
            </div>
          );
        })}
      </div>
      {submitted && <div className="practice-feedback" aria-live="polite">
        <p className="question-label">Reason</p>
        <p>{feedbackMessage}</p>
        <button className="details-button" type="button" aria-controls={detailsOpen ? "session-details" : undefined} aria-expanded={detailsOpen} onClick={() => setDetailsOpen((open) => !open)}>
          See the key idea <span aria-hidden="true">{detailsOpen ? "−" : "+"}</span>
        </button>
        {detailsOpen && <div className="details-copy" id="session-details">{demo.detailsParagraphs.map((paragraph, index) => <p key={`${question.questionId}:detail:${index}`}>{paragraph}</p>)}</div>}
      </div>}
      <div className="practice-actions">
        <button className="button button-primary" disabled={!ready || (!submitted && selected === null)} type="button" onClick={() => {
          if (submitted) reset();
          else { setSubmitted(true); setDetailsOpen(false); }
        }}>
          {submitted ? "Try again" : "Check answer"}
        </button>
        {submitted && <span className="practice-status" aria-live="polite">{isCorrect ? "Correct, well done" : "Not quite, take another look"}</span>}
        <p className="practice-note">{progressNote}</p>
      </div>
      {submitted && <AppAvailability className="practice-note" />}
    </section>
  );
}
