// One small diagram per track. Every drawing is complete at rest; styles.css plays it each
// time its track is opened.
const range = (count) => Array.from({ length: count }, (_, index) => index);

const drawings = {
  // Two pointers closing a window over an array.
  "coding-interview-dsa-problem-solving": <>
    <rect className="art-window art-soft" x="82" y="64" width="156" height="56" rx="8" />
    {[2, 7, 1, 8, 3, 5, 9, 4].map((value, index) => <g className="art-cell" style={{ "--n": index }} key={index}>
      <rect className="art-line" x={8 + index * 39} y="72" width="31" height="40" rx="5" />
      <text x={23.5 + index * 39} y="98" textAnchor="middle">{value}</text>
    </g>)}
    <path className="art-accent art-pointer-l" d="M101.5 130l9 14h-18z" />
    <path className="art-accent art-pointer-r" d="M218.5 130l9 14h-18z" />
  </>,
  // Requests spread over services, then settle in storage.
  "backend-system-design-interview": <>
    {["M62 100h44V40h36", "M106 100h36", "M106 100v60h36", "M206 40h36v60", "M206 100h50", "M206 160h36v-60"].map((d) => <path className="art-line art-draw" pathLength="1" d={d} key={d} />)}
    <rect className="art-fill art-cell" style={{ "--n": 0 }} x="14" y="80" width="48" height="40" rx="8" />
    {range(3).map((index) => <g className="art-cell" style={{ "--n": index + 2 }} key={index}><rect className="art-fill art-service" style={{ "--n": index }} x="142" y={22 + index * 60} width="64" height="36" rx="8" /></g>)}
    <g className="art-cell" style={{ "--n": 6 }}><path className="art-fill" d="M256 78c0-14 50-14 50 0v44c0 14-50 14-50 0z" /><path className="art-line" d="M256 78c0 14 50 14 50 0" /></g>
    {range(3).map((index) => <circle className="art-accent art-packet" style={{ "--n": index, "--dy": `${(index - 1) * 60}px` }} key={index} cx="62" cy="100" r="6" />)}
  </>,
  // An abstract type and the classes that fulfil it.
  "object-oriented-design-interview": <>
    <path className="art-line art-draw" pathLength="1" d="M160 78v24H70v26" /><path className="art-line art-draw" pathLength="1" d="M160 78v50" /><path className="art-line art-draw" pathLength="1" d="M160 102h90v26" />
    <g className="art-abstract"><rect className="art-soft art-dash" x="106" y="18" width="108" height="60" rx="8" /><path className="art-line" d="M106 40h108M122 58h56" /></g>
    {range(3).map((index) => <g className="art-class" style={{ "--n": index }} key={index}><rect className={index === 1 ? "art-accent" : "art-fill"} x={32 + index * 90} y="128" width="76" height="52" rx="8" /><path className="art-ink" d={`M${32 + index * 90} 146h76M${44 + index * 90} 163h38`} /></g>)}
  </>,
  // A page filling in, most important region first.
  "frontend-system-design-interview": <>
    <rect className="art-line" x="30" y="14" width="260" height="172" rx="12" /><path className="art-line" d="M30 40h260" />
    <circle className="art-accent" cx="46" cy="27" r="4" /><circle className="art-soft" cx="60" cy="27" r="4" /><circle className="art-soft" cx="74" cy="27" r="4" />
    {[[44, 54, 150, 70], [206, 54, 70, 32], [206, 92, 70, 32], [44, 136, 70, 36], [125, 136, 70, 36], [206, 136, 70, 36]].map(([x, y, width, height], index) => <g key={index}>
      <rect className="art-soft" x={x} y={y} width={width} height={height} rx="6" />
      <rect className={`${index === 0 ? "art-accent" : "art-fill"} art-load`} style={{ "--n": index }} x={x} y={y} width={width} height={height} rx="6" />
    </g>)}
  </>,
  // A group of instances growing under load.
  "google-cloud-associate-cloud-engineer": <>
    <path className="art-line art-draw" pathLength="1" d="M24 168C80 168 96 150 130 110S210 34 296 30" />
    {range(4).map((column) => range(column + 1).map((row) => <rect className={`${row === column ? "art-accent" : "art-fill"} art-instance`} style={{ "--n": column + row * .4 }} key={`${column}-${row}`} x={42 + column * 64} y={154 - row * 34} width="44" height="26" rx="6" />))}
  </>,
  // Three zones; one goes dark and the others carry on.
  "aws-certified-solutions-architect-associate": <>
    {["M160 34v32", "M160 48H56v18", "M160 48h104v18"].map((d) => <path className="art-line art-draw" pathLength="1" d={d} key={d} />)}<rect className="art-accent art-cell" style={{ "--n": 0 }} x="136" y="10" width="48" height="24" rx="7" />
    {range(3).map((index) => <g className={index === 1 ? "art-cell art-zone-down" : "art-cell"} style={{ "--n": 2 + index * 2 }} key={index}>
      <rect className="art-soft art-dash" x={14 + index * 104} y="66" width="84" height="120" rx="10" />
      <rect className="art-fill art-zone-node" x={30 + index * 104} y="82" width="52" height="34" rx="7" />
      <path className="art-fill art-zone-node" d={`M${32 + index * 104} 136c0-9 48-9 48 0v28c0 9-48 9-48 0z`} />
    </g>)}
    <path className="art-line art-replica" d="M80 150h56M184 150h56" />
  </>,
  // Switches being set, one policy after another.
  "microsoft-azure-administrator-associate-az-104": range(4).map((index) => <g className="art-cell" style={{ "--n": index * 2 }} key={index}>
    <rect className="art-soft" x="30" y={16 + index * 44} width="260" height="34" rx="9" />
    <path className="art-line" d={`M46 ${33 + index * 44}h${[92, 128, 74, 110][index]}`} />
    <rect className="art-fill" x="234" y={23 + index * 44} width="42" height="20" rx="10" />
    <g className="art-switch" style={{ "--n": index }}><rect className="art-accent art-switch-on" x="234" y={23 + index * 44} width="42" height="20" rx="10" /><circle className="art-knob" cx="266" cy={33 + index * 44} r="7" /></g>
  </g>),
  // Points sorted by a boundary.
  "microsoft-azure-ai-fundamentals-ai-901": <>
    <path className="art-line" d="M30 14v162h266" />
    <path className="art-line art-draw art-boundary" pathLength="1" d="M52 164C110 150 150 120 176 92S240 34 290 26" />
    {[[62, 118], [84, 76], [112, 100], [98, 42], [142, 58], [176, 36], [132, 86]].map(([x, y], index) => <circle className="art-accent art-point" style={{ "--n": index }} key={x} cx={x} cy={y} r="7" />)}
    {[[150, 152], [196, 128], [214, 158], [238, 96], [262, 134], [276, 74], [182, 162]].map(([x, y], index) => <rect className="art-fill art-point" style={{ "--n": index + .5 }} key={x} x={x - 7} y={y - 7} width="14" height="14" rx="3" />)}
  </>,
  // Design, build, evaluate, release: a loop with a gate.
  "claude-certified-architect-professional-certification": <>
    <ellipse className="art-line art-draw" pathLength="1" cx="160" cy="100" rx="112" ry="66" />
    <g className="art-orbit"><circle className="art-accent" cx="160" cy="34" r="9" /></g>
    {[[160, 34], [272, 100], [160, 166], [48, 100]].map(([x, y], index) => <g className="art-cell" style={{ "--n": index * 2 }} key={index}><rect className={`${index === 2 ? "art-accent" : "art-fill"} art-station`} style={{ "--n": index }} x={x - 30} y={y - 19} width="60" height="38" rx="9" /></g>)}
    <path className="art-ink art-draw" pathLength="1" d="M149 166l8 8 15-16" />
    {["M150 34h20", "M262 100h20", "M38 100h20"].map((d) => <path className="art-line art-draw" pathLength="1" d={d} key={d} />)}
  </>,
};

export function TrackArt({ trackId }) {
  return <svg className="track-art" viewBox="0 0 320 200" aria-hidden="true" focusable="false">{drawings[trackId]}</svg>;
}
