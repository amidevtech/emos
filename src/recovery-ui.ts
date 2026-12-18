import { ask, btn, dialog, open } from "./forms";
import {
  containsTransfer,
  delta,
  confirmExisting,
  removeMarker,
} from "./recovery";
import type { Store } from "./store";

export function comparison(el: HTMLElement, current: string, expected: string) {
  const diff = delta(current, expected);
  if (!diff.removed && !diff.inserted) {
    el.createDiv({ text: "The files match." });
    return;
  }
  const line = current.slice(0, diff.start).split("\n").length;
  el.createDiv({ text: "Difference starting on line " + line });
  for (const [label, text] of [
    ["Current", diff.removed],
    ["Expected", diff.inserted],
  ] as const) {
    el.createEl("strong", { text: label });
    el.createEl("pre", { text: text || "(empty)" });
  }
}
export function recoveryBanner(s: Store, area: HTMLElement) {
  for (const marker of s.orphanMarkers) {
    const warn = area.createDiv("emos-warn");
    warn.createDiv({
      text: "Inbox contains a transfer from another session. Check the original entry and destination before retrying.",
    });
    btn(warn, "Open inbox", () => open(s, s.c.inbox));
    btn(warn, "Remove marker", () =>
      s.action(async () => {
        if (
          await ask(
            s.app,
            "Remove only the recovery marker? The entry and destination will stay unchanged.",
          )
        )
          await s.changeInbox((raw) => removeMarker(raw, marker));
      }),
    );
  }
  const pending = s.data.pending;
  if (!pending) return;
  const warn = area.createDiv("emos-warn");
  warn.createDiv({ text: "Needs review · " + pending.writes[0]?.path });
  btn(warn, "Resume", () => s.action(() => s.resume()));
  btn(warn, "Compare", () =>
    s.action(async () => {
      const m = dialog(s.app, "Review pending changes");
      const el = m.contentEl;
      if (pending.source) {
        const e = pending.source;
        btn(el, "Open inbox", () => open(s, s.c.inbox));
        comparison(el, s.items.find((x) => x.id === e.id)?.text ?? "", e.text);
      }
      for (const w of pending.writes) {
        const current = await s.read(w.path);
        btn(el, w.path, () => open(s, w.path));
        comparison(el, current ?? "", w.after);
        if (
          pending.writes.length === 1 &&
          current &&
          containsTransfer(pending, current)
        ) {
          btn(el, "Accept existing result", () =>
            s.action(async () => {
              if (
                s.data.pending === pending &&
                (await ask(
                  s.app,
                  "Keep the current destination and remove the unchanged source entry?",
                ))
              ) {
                await confirmExisting(s, current);
                m.close();
              }
            }),
          );
        }
      }
      btn(el, "Discard recovery plan", () =>
        s.action(async () => {
          if (
            s.data.pending === pending &&
            (await ask(s.app, "Keep both files and remove the recovery plan?"))
          ) {
            await s.discard();
            m.close();
          }
        }),
      );
    }),
  );
}
