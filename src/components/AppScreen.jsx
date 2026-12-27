// Regions of the real screenshots that move on their own: [name, left, top, width, height, what is
// behind it], in pixels of the 1206 × 2622 image. Every piece shows the screenshot itself.
const app = "#081328", card = "#0e1b31";
const pieces = {
  topics: [["card", 60, 762, 1086, 627, app], ["press", 122, 1020, 961, 150, card], ["row", 60, 1545, 1086, 217, app], ["row", 60, 1762, 1086, 217, app], ["row", 60, 1979, 1086, 238, app]],
  practice: [["row", 60, 687, 1086, 177, app], ["row", 60, 900, 1086, 238, app], ["answer", 60, 1174, 1086, 373, app], ["row", 60, 1583, 1086, 238, app], ["reason", 60, 1857, 1086, 276, app], ["next", 0, 2133, 1206, 300, app]],
  today: [["card", 60, 564, 1086, 726, app], ["press", 122, 897, 961, 150, card], ["card", 60, 1344, 1086, 714, app], ["row", 60, 2190, 1086, 105, app]],
};
const taps = { topics: "press", practice: "answer", today: "press" };
const share = (value, whole) => `${(value / whole) * 100}%`;

// phase: "still" is the plain screenshot, "waiting" holds the pieces before their entry, "playing" runs it.
export function AppScreen({ screen, alt = "", phase = "still" }) {
  const src = `/app-preview/${screen}-ios.png`;
  return (
    <span className="app-screen" data-phase={phase} data-screen={screen}>
      <img src={src} alt={alt} width="1206" height="2622" loading="lazy" decoding="async" />
      {phase !== "still" && pieces[screen].map(([name, left, top, width, height, behind], index) => {
        const crop = { backgroundImage: `url(${src})`, backgroundPosition: `${(left / (1206 - width || 1)) * 100}% ${(top / (2622 - height)) * 100}%`, backgroundSize: `${share(1206, width)} auto` };
        return (
          <span aria-hidden="true" className="screen-piece" data-piece={name} key={top} style={{ "--order": index, color: behind, height: share(height, 2622), left: share(left, 1206), top: share(top, 2622), width: share(width, 1206) }}>
            <span style={crop} />
            {name === "answer" && <span className="answer-correct" style={crop} />}
            {name === taps[screen] && <i className="screen-tap" />}
          </span>
        );
      })}
    </span>
  );
}

// Turns the green of a correct answer back into the colours of an unanswered one.
export function UnansweredFilter() {
  return <svg aria-hidden="true" height="0" style={{ position: "absolute" }} width="0"><filter id="unanswered" colorInterpolationFilters="sRGB"><feColorMatrix values=".806 -.059 .279 0 -.032 .529 -.089 .584 0 -.022 .358 -.063 .67 0 .044 0 0 0 1 0" /></filter></svg>;
}
