import type { Store } from "./store";
import type { PlannedTask } from "./planning";
import { shift, weekStart } from "./planning";
import { week } from "./model";
import { btn, taskDialog } from "./forms";
import { keys, moveFocus } from "./keyboard";
import { planControls } from "./planning-controls";
export function taskList(
  el: HTMLElement,
  s: Store,
  tasks: PlannedTask[],
  w: string,
  empty: string,
  reviewing = false,
) {
  if (!tasks.length) {
    el.createEl("p", { text: empty });
    return;
  }
  const list = el.createDiv();
  let offset = 0;
  function more() {
    for (const { p, t, item } of tasks.slice(offset, offset + 80)) {
      const card = list.createDiv("emos-action");
      card.dataset.emosTask = t.id || p.id + ":" + t.line;
      card.style.setProperty("--emos", s.c.colors[p.q]!);
      const main = card.createDiv();
      main.createEl("small", {
        text: [
          "Q" + (p.q + 1),
          p.single ? "Standalone task" : p.title,
          s.columnFor(t).name,
          item?.day,
        ]
          .filter(Boolean)
          .join(" · "),
      });
      btn(main, t.title, () => taskDialog(s, p, t), "emos-title");
      if (t.done) card.createSpan({ text: "Completed" });
      else {
        const complete = () => s.action(() => s.task(p, t.title, t, 5));
        btn(card, "Complete", complete);
        planControls(card, s, p, t, w);
        if (reviewing)
          btn(card, "Next week", () =>
            s.action(() =>
              s.plan.choose(p, t, week(shift(weekStart(w), 7)), { day: "" }),
            ),
          );
        keys(card, { x: complete });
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
