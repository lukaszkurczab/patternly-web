// Fine pointers drag a light along the edges of every face inside the hovered element.
export const pointerLight = (faces) => (event) => {
  if (event.pointerType !== "mouse") return;
  for (const face of event.currentTarget.querySelectorAll(faces)) {
    const box = face.getBoundingClientRect();
    face.style.setProperty("--light-x", `${Math.round(event.clientX - box.left)}px`);
    face.style.setProperty("--light-y", `${Math.round(event.clientY - box.top)}px`);
  }
};
