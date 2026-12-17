import type { Store } from "./store";
import type { Project, Entry, Task } from "./model";
export type Drag = { p?: Project; t?: Task; e?: Entry };
const drags = new WeakMap<Store, Drag>();
export function drag(el: HTMLElement, s: Store, d: Drag) {
  const handle = el.createSpan({
    cls: "emos-handle",
    text: "⠿",
    attr: { title: "Drag to move", "aria-hidden": "true" },
  });
  el.prepend(handle);
  el.draggable = true;
  el.ondragstart = (ev) => {
    drags.set(s, d);
    ev.dataTransfer?.setData("text/plain", d.p?.title ?? d.e?.text ?? "");
  };
  el.ondragend = () => {
    drags.delete(s);
    el.ownerDocument
      .querySelectorAll(".emos-target,.emos-above,.emos-below")
      .forEach((x) => x.removeClass("emos-target", "emos-above", "emos-below"));
  };
}
export function drop(
  el: HTMLElement,
  s: Store,
  accept: (d: Drag) => boolean,
  fn: (d: Drag, below: boolean) => void,
  atCard = false,
) {
  const over = (ev: DragEvent) => {
    const d = drags.get(s);
    if (!d || !accept(d)) return;
    const scroll = el.closest<HTMLElement>(".emos-scroll");
    if (scroll && ev.type === "dragover") {
      const r = scroll.getBoundingClientRect();
      const delta = (pos: number, min: number, max: number) =>
        pos < min + 42 ? -25 : pos > max - 42 ? 25 : 0;
      scroll.scrollBy(
        delta(ev.clientX, r.left, r.right),
        delta(ev.clientY, r.top, r.bottom),
      );
    }
    ev.preventDefault();
    ev.stopPropagation();
    const below =
      ev.clientY > el.getBoundingClientRect().top + el.offsetHeight / 2;
    el.removeClass("emos-above", "emos-below");
    el.addClass(atCard ? (below ? "emos-below" : "emos-above") : "emos-target");
    return { d, below };
  };
  el.ondragover = over;
  el.ondragleave = () =>
    el.removeClass("emos-above", "emos-below", "emos-target");
  el.ondrop = (ev) => {
    const target = over(ev);
    el.removeClass("emos-above", "emos-below", "emos-target");
    if (target) {
      drags.delete(s);
      fn(target.d, target.below);
    }
  };
}
