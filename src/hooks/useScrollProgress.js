import { useEffect, useRef } from "react";

const clamp = (value) => Math.min(1, Math.max(0, value));

// Writes --enter (the element's top travelling up through the viewport) and reports how far a
// taller-than-viewport element has been scrolled through. Without JS or with reduced motion the
// CSS fallback values, which describe the finished state, stay in place and nothing is reported.
export function useScrollProgress(onThrough) {
  const ref = useRef(null);
  const callback = useRef(onThrough);
  callback.current = onThrough;

  useEffect(() => {
    const element = ref.current;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!motion.matches) { element.style.removeProperty("--enter"); return; }
      const { top, height } = element.getBoundingClientRect();
      const enter = clamp(1 - top / window.innerHeight);
      element.style.setProperty("--enter", enter.toFixed(4));
      callback.current?.(clamp(-top / Math.max(1, height - window.innerHeight)), enter);
    };
    const schedule = () => { frame ||= requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, []);

  return ref;
}
