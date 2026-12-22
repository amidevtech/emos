import { delegationMeta } from "./delegation";
import { readPeople } from "./people";
import { drag } from "./drag";
import type { Store } from "./store";
import type { PlannedTask } from "./planning";
import { shift, weekStart } from "./planning";
import { week } from "./model";
import { btn, taskDialog, delegationDialog } from "./forms";
import { keys, moveFocus } from "./keyboard";
import { planControls } from "./planning-controls";
export function taskList(
  el: HTMLElement,
  s: Store,
  tasks: PlannedTask[],
  w: string,
  empty: string,
  reviewing = false,
  followUps = false,
) {
  if (!tasks.length) {
    el.createEl("p", { text: empty });
    return;
  }
  const list = el.createDiv();
  const weekly = el.hasClass("emos-week-lane");
  const people = readPeople(s);
  let offset = 0;
  function more() {
    for (const { p, t, item } of tasks.slice(offset, offset + 80)) {
      const card = list.createDiv("emos-action");
      card.dataset.emosTask = t.id || p.id + ":" + t.line;
      card.style.setProperty("--emos", s.c.colors[p.q]!);
      if (weekly && t.id && !t.done && !p.closed) drag(card, s, { p, t });
      const main = card.createDiv("emos-task-copy");
      main.createEl("small", {
        text: [
          "Q" + (p.q + 1),
          p.single ? "Standalone task" : p.title,
          s.columnFor(t).name,
          item?.day,
          ...delegationMeta(s, p, t, people),
          followUps && s.plan.detail(p, t).reason,
        ]
          .filter(Boolean)
          .join(" · "),
      });
      btn(main, t.title, () => taskDialog(s, p, t), "emos-title");
      if (t.done) card.createSpan({ text: "Completed" });
      else {
        const complete = () => s.action(() => s.task(p, t.title, t, 5));
        if (followUps)
          btn(card, "Followed up", () => delegationDialog(s, p, t, { contacted: true }), "mod-cta");
        if (weekly) {
          const checkbox = main.createEl("input", {
            type: "checkbox",
            cls: "emos-week-check",
          });
          checkbox.ariaLabel = "Complete " + t.title;
          checkbox.onchange = complete;
          main.prepend(checkbox);
        } else btn(card, "Complete", complete);
        planControls(card, s, p, t, w, { compact: weekly });
        if (reviewing)
          btn(card, "Next week", () =>
            s.action(() =>
              s.plan.choose(p, t, week(shift(weekStart(w), 7)), { day: "" }),
            ),
          );
        keys(card, { x: complete, f: () => delegationDialog(s, p, t) });
      }
      keys(card, {
        ArrowDown: () => moveFocus(list, "[data-emos-task]", 1),
        ArrowUp: () => moveFocus(list, "[data-emos-task]", -1),
      });
    }
    offset += 80;
    if (offset < tasks.length) {
      const button = btn(list, "Show more", () => {
        button.remove();
        more();
      });
    }
  }
  more();
}
