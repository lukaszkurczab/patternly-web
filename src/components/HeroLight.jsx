import { useEffect, useRef } from "react";

const vertex = "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }";

// Four nested arches, one per answer. Each has a hard inner edge and a grainy falloff outwards.
const fragment = `
precision highp float;
uniform vec2 size; uniform float scale, time, enter, open; uniform vec2 pointer; uniform vec4 lit; uniform vec3 tint; uniform float tinted;
float hash(vec2 v) { vec3 q = fract(vec3(v.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  float narrow = smoothstep(1100., 420., size.x);
  float halfWidth = mix(min(size.x * .315, 500.), size.x * .47, narrow) + open * 170.;
  float gap = mix(min(size.x * .098, 170.), 46., narrow) * (1. + open * .5);
  vec2 q = vec2(at.x - size.x * .5 - pointer.x * 14., at.y - mix(104., 84., narrow) + pointer.y * 8.);
  float radius = mix(300., 150., narrow);
  vec2 corner = vec2(abs(q.x) - halfWidth + radius, radius - q.y);
  float d = length(max(corner, 0.)) + min(max(corner.x, corner.y), 0.) - radius;
  float band = d / gap;
  float index = floor(band);
  if (band < 0. || index > 3.) { gl_FragColor = vec4(0.); return; }
  float t = fract(band);
  float along = clamp(at.y / size.y, 0., 1.);
  float grain = hash(floor(gl_FragCoord.xy / max(1., scale * .75)));
  float drift = .5 + .5 * sin(time * .55 - index * 1.25 + along * 3.4 + q.x / size.x * 2.4);
  float body = pow(1. - t, 1.25 + drift * .9) * smoothstep(0., 1.4 / gap, t);
  body *= .72 + grain * .56;
  float selected = index < .5 ? lit.x : index < 1.5 ? lit.y : index < 2.5 ? lit.z : lit.w;
  float grown = smoothstep(0., .35, enter * 1.9 - index * .16 - (1. - along) * .8);
  float edge = smoothstep(1., .5, along) * mix(.5, 1., smoothstep(0., .28, along));
  float power = body * grown * edge * (.74 + drift * .34 + selected * .85) * (1. - index * .1);
  vec3 deep = mix(vec3(.10, .16, .95), vec3(.27, .12, .92), index / 3.);
  vec3 hot = mix(vec3(.20, .95, .76), tint, tinted);
  vec3 color = mix(mix(deep, tint * .8, tinted * .65), hot, smoothstep(.4, .98, power + selected * .14));
  float alpha = clamp(power * 1.15, 0., 1.);
  gl_FragColor = vec4(color * alpha, alpha);
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

const clamp = (value) => Math.min(1, Math.max(0, value));

const unanswered = { current: { index: -1, state: "neutral" } };

// `signal.current` is { index, state } from the practice question. Without WebGL the CSS glow
// behind the canvas stays; with reduced motion a single finished frame is drawn.
export function HeroLight({ signal = unanswered }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true });
    const program = gl && createProgram(gl);
    if (!program) return undefined;
    canvas.parentElement.dataset.live = "";
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const uniform = Object.fromEntries(["size", "scale", "time", "enter", "open", "pointer", "lit", "tint", "tinted"].map((name) => [name, gl.getUniformLocation(program, name)]));

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lit = [0, 0, 0, 0];
    const pointer = [0, 0];
    const aim = [0, 0];
    let tint = [.2, .95, .76];
    let tinted = 0;
    let start;
    let frame = 0;

    const draw = (now, top) => {
      start ??= now;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
      const seconds = (now - start) / 1000;
      const { index, state } = signal.current;
      if (state === "resolved") tint = [.2, 1, .62];
      if (state === "focused") tint = [1, .42, .3];
      tinted += ((state === "neutral" ? 0 : 1) - tinted) * .07;
      lit.forEach((value, slot) => { lit[slot] = value + ((state === "resolved" || slot === index ? 1 : 0) - value) * .1; });
      pointer.forEach((value, axis) => { pointer[axis] = value + (aim[axis] - value) * .05; });
      gl.uniform2f(uniform.size, width, height);
      gl.uniform1f(uniform.scale, scale);
      gl.uniform1f(uniform.time, reduced.matches ? 2 : seconds);
      gl.uniform1f(uniform.enter, reduced.matches ? 1 : 1 - (1 - clamp((seconds - .25) / 2.2)) ** 3);
      gl.uniform1f(uniform.open, reduced.matches ? 0 : clamp(-top / 700));
      gl.uniform2f(uniform.pointer, pointer[0], pointer[1]);
      gl.uniform4f(uniform.lit, ...lit);
      gl.uniform3f(uniform.tint, ...tint);
      gl.uniform1f(uniform.tinted, tinted);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now) => {
      const { top, bottom } = canvas.getBoundingClientRect();
      if (reduced.matches || (bottom > 0 && top < window.innerHeight)) draw(now, top);
      frame = reduced.matches ? 0 : requestAnimationFrame(loop);
    };
    const restart = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(loop); };
    const follow = (event) => {
      if (event.pointerType !== "mouse") return;
      aim[0] = event.clientX / window.innerWidth * 2 - 1;
      aim[1] = event.clientY / window.innerHeight * 2 - 1;
    };
    restart();
    window.addEventListener("resize", restart);
    window.addEventListener("pointermove", follow, { passive: true });
    reduced.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", restart);
      window.removeEventListener("pointermove", follow);
      reduced.removeEventListener("change", restart);
    };
  }, [signal]);

  return <div className="hero-light" aria-hidden="true"><canvas ref={ref} /></div>;
}
