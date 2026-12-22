import { outline } from "./rapid-log";
import { App, Modal, Notice } from "obsidian";
import {
  groups,
  week,
  uid,
  complete,
  check,
  type Project,
  type Entry,
  type Task,
  type Lane,
} from "./model";
import { taskPlanning } from "./planning-controls";
import { addWorkingDays, today } from "./planning";
import { delegationDetail } from "./delegation";
import { knownPeople, ownerFromText, ownerValue, personIn, readPeople } from "./people";
import type { Store } from "./store";
export function btn(
  el: HTMLElement,
  text: string,
  click: () => void,
  cls = "",
) {
  const b = el.createEl("button", { text, cls });
  b.onclick = click;
  return b;
}
export function caption(control: HTMLElement, text: string) {
  const label = control.ownerDocument.createElement("label");
  label.className = "emos-field";
  control.before(label);
  const name = label.createSpan({ text });
  label.append(control);
  return name;
}
export function select(el: HTMLElement, items: string[], value = 0) {
  const s = el.createEl("select");
  items.forEach((text, i) => s.createEl("option", { text, value: String(i) }));
  s.selectedIndex = value;
  return s;
}
// Dialog submissions can replace the original DOM nodes before the modal closes.
function returnFocus(origin?: HTMLElement | null) {
  const active = origin ?? (activeDocument.activeElement as HTMLElement | null);
  const root = active?.closest<HTMLElement>(
    ".emos-root, .emos-detail, .emos-editor-nav",
  );
  if (!active || !root) return;
  const card = active.closest<HTMLElement>(
    "[data-emos-id],[data-emos-entry],[data-emos-task]",
  );
  const attribute = ["data-emos-id", "data-emos-entry", "data-emos-task"].find(
    (name) => card?.hasAttribute(name),
  );
  const key = attribute && card?.getAttribute(attribute);
  const controls = "button, input, select";
  const index = Array.from((card ?? root).querySelectorAll(controls)).indexOf(
    active,
  );
  return () => {
    const doc = root.ownerDocument;
    if (
      !root.isConnected ||
      doc.querySelector(".modal-container") ||
      (doc.activeElement !== doc.body && doc.activeElement !== root)
    )
      return;
    if (active.isConnected) return active.focus();
    const target = key
      ? root.querySelector("[" + attribute + '="' + key + '"]')
      : root;
    const control =
      target?.querySelectorAll<HTMLElement>(controls)[index] ??
      target?.querySelector<HTMLElement>(".emos-title, button") ??
      root.querySelector<HTMLElement>("[aria-current=page], button");
    control?.focus();
  };
}
export function dialog(app: App, title: string, restore = returnFocus()) {
  const m = new Modal(app);
  m.setTitle(title);
  m.contentEl.addClass("emos-form");
  if (restore) m.onClose = () => window.requestAnimationFrame(restore);
  m.open();
  return m;
}
export function submit(
  m: Modal,
  s: Store,
  label: string,
  fn: () => Promise<void | (() => void)>,
) {
  const b = btn(
    m.contentEl,
    label,
    () => {
      if (b.disabled) return;
      b.disabled = true;
      void s
        .run(fn)
        .then((after) => {
          m.close();
          after?.();
        })
        .catch((e: unknown) => {
          new Notice(String(e), 8000);
          s.emit();
          if (s.data.pending) m.close();
        })
        .finally(() => (b.disabled = false));
    },
    "mod-cta",
  );
  m.scope.register(["Mod"], "Enter", (ev) => {
    if (!ev.repeat && !ev.isComposing) b.click();
    return false;
  });
  return b;
}
export function ask(app: App, question: string) {
  return new Promise<boolean>((resolve) => {
    const prompt = dialog(app, "Confirmation");
    prompt.contentEl.createDiv({ cls: "emos-text", text: question });
    const onClose = prompt.onClose.bind(prompt);
    prompt.onClose = () => {
      onClose();
      resolve(false);
    };
    btn(prompt.contentEl, "Cancel", () => prompt.close());
    btn(
      prompt.contentEl,
      "Confirm",
      () => {
        resolve(true);
        prompt.close();
      },
      "mod-cta",
    );
  });
}
export function closing(s: Store, p: Project) {
  const m = dialog(s.app, p.closed ? "Reopen project?" : "Close project?");
  m.contentEl.createEl("strong", { text: p.title });
  if (!p.closed && p.tasks.some((t) => !t.done)) {
    m.contentEl.createDiv({
      text: "Open tasks: " + p.tasks.filter((t) => !t.done).length,
    });
    btn(m.contentEl, "Show tasks", () => {
      m.close();
      s.inspect(p);
    }).focus();
    return;
  }
  if (complete(p) && !p.closed)
    m.contentEl.createDiv({
      text: "All tasks complete (" + p.tasks.length + ").",
    });
  submit(m, s, p.closed ? "Reopen" : "Close project", () => s.close(p)).focus();
  btn(m.contentEl, "Later", () => m.close());
}
export function open(s: Store, path: string) {
  const file = s.file(path);
  if (file) void s.app.workspace.getLeaf("tab").openFile(file);
  else new Notice("File not found");
}
export function taskDialog(s: Store, p: Project, t?: Task) {
  const restore = returnFocus();
  const m = dialog(s.app, p.title, restore);
  const input = m.contentEl.createEl("input", { placeholder: "Task title" });
  input.value = t?.title ?? "";
  caption(input, "Task title");
  const columns = s.columns;
  const taskArea = t && s.plan.detail(p, t).area;
  const selectedArea = taskArea === null ? ":unassigned" : s.plan.resolveArea(taskArea, p.path);
  const override =
    p.single && t?.id && s.plan.areas.length
      ? areaSelect(s, m.contentEl, selectedArea, false, true)
      : null;
  const stage = t
    ? select(
        m.contentEl,
        columns.map((c) => c.name),
        columns.indexOf(s.columnFor(t)),
      )
    : null;
  if (stage) caption(stage, "Task status");
  if (t && !t.done && !p.closed) {
    taskPlanning(m.contentEl, s, p, t);
    btn(m.contentEl, "Delegation", () => {
      m.close();
      delegationDialog(s, p, t, { restore });
    });
  }
  const b = submit(
    m,
    s,
    t ? (t.id ? "Save" : "Assign ID and save") : "Add to TODO",
    () => moveTask(
      s, p, t,
      input.value,
      columns[stage?.selectedIndex ?? 0]!.id,
      override && override.value !== selectedArea
        ? override.value === ":unassigned" ? null : override.value
        : undefined,
      restore,
    ),
  );
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing && !e.defaultPrevented) {
      e.preventDefault();
      if (!e.repeat) b.click();
    }
  };
  input.focus();
}
const missingPerson = (s: Store) => "No note in " + s.c.people + ". Saved as plain text.";

export function ownerInput(s: Store, el: HTMLElement, value: string, sourcePath: string) {
  const input = el.createEl("input", { type: "text" });
  input.value = value;
  caption(input, "Owner");
  const list = el.createEl("datalist");
  list.id = "emos-people-" + uid();
  input.setAttribute("list", list.id);
  for (const person of knownPeople(s))
    list.createEl("option", { value: person.label });
  const hint = el.createEl("small", {
    text: missingPerson(s),
  });
  const refresh = () => hint.toggle(!!input.value.trim() && !personIn(s, input.value, sourcePath).path);
  input.addEventListener("input", refresh);
  refresh();
  return { input, refresh };
}

export function delegationDialog(
  s: Store, p: Project, t: Task,
  options: { prefill?: string; contacted?: boolean; restore?: () => void } = {},
) {
  const m = dialog(s.app, "Delegation", options.restore);
  const previous = s.plan.detail(p, t);
  const value = previous.owner ?? "";
  const person = personIn(s, value, p.path);
  const { input: owner } = ownerInput(s, m.contentEl, person.path ? person.label : value, p.path);
  const initialOwner = owner.value;
  const reason = m.contentEl.createEl("input", { type: "text" });
  reason.value = previous.reason ?? "";
  caption(reason, "Waiting for");
  const follow = m.contentEl.createEl("input", { type: "date" });
  follow.value = previous.follow || options.prefill || "";
  caption(follow, "Follow up");
  const waiting = s.plan.waiting(t);
  const contacted = waiting ? m.contentEl.createEl("input", { type: "checkbox" }) : undefined;
  if (contacted) {
    contacted.checked = !!options.contacted;
    caption(contacted, "I followed up today");
  }
  submit(m, s, "Save", () => s.plan.setDetail(p, t, delegationDetail(previous, {
    owner: owner.value.trim() ? ownerValue(s, owner.value === initialOwner ? value : owner.value, p.path) : undefined,
    reason: reason.value.trim() || undefined,
    follow: follow.value || undefined,
  }, waiting, !!contacted?.checked, today())));
  owner.focus();
}

async function moveTask(
  s: Store, p: Project, t: Task | undefined, title: string, lane: Lane,
  area?: string | null, restore?: () => void,
) {
  const prompt = t && s.c.promptDelegation && !s.plan.waiting(t) &&
    s.plan.waiting({ ...t, lane, done: false });
  await s.task(p, title, t, lane, area);
  if (!prompt) return;
  const current = s.workItems.find((item) => item.id === p.id);
  const task = current?.tasks.find((task) => t.id ? task.id === t.id : task.line === t.line);
  if (current && task)
    return () => delegationDialog(s, current, task, {
      prefill: addWorkingDays(today(), 3),
      restore,
    });
  return undefined;
}

export function moveTaskFromCard(s: Store, p: Project, t: Task, lane: Lane, card?: HTMLElement | null) {
  const restore = returnFocus(card?.querySelector(".emos-title"));
  s.action(async () => {
    const after = await moveTask(s, p, t, t.title, lane, undefined, restore);
    after?.();
  });
}

export function route(
  s: Store,
  e: Entry,
  kind: string,
  q = -1,
  after?: () => void,
) {
  const m = dialog(
    s.app,
    kind === "week"
      ? "Send to weekly note"
      : kind === "add"
        ? "Add to project"
        : "Send to matrix",
  );
  const el = m.contentEl;
  const source = el.createDiv("emos-source");
  source.createEl("small", { text: "Inbox entry" });
  source.createDiv({ cls: "emos-text", text: e.text });
  const log = outline(e.text);
  let projectList = s.active;
  const dest = kind === "add" ? select(el, ["Task", "Note"]) : null;
  const search = dest
    ? el.createEl("input", { type: "search", placeholder: "Find project" })
    : null;
  const area = kind === "new" && s.plan.areas.length ? areaSelect(s, el) : null;
  const actions =
    kind === "new"
      ? select(el, ["Task", "Project"], log.kind === "project" ? 1 : 0)
      : null;
  const title = el.createEl("input", { placeholder: "Title" });
  title.value = log.title;
  const choice = select(
    el,
    kind === "add"
      ? projectList.map((p) => p.title + " · " + p.id.slice(0, 6))
      : groups,
    q < 0 ? 0 : q,
  );
  if (search)
    search.oninput = () => {
      projectList = s.active.filter((p) =>
        p.title.toLowerCase().includes(search.value.toLowerCase()),
      );
      choice.empty();
      for (const p of projectList)
        choice.createEl("option", { text: p.title + " · " + p.id.slice(0, 6) });
    };
  if (dest) caption(dest, "Add as");
  if (search) caption(search, "Find a project");
  if (actions) caption(actions, "Create as");
  if (area && actions) {
    const pair = el.createDiv("emos-pair");
    area.parentElement!.before(pair);
    pair.append(area.parentElement!, actions.parentElement!);
  }
  const titleLabel = caption(title, "Task title");
  if (kind !== "week")
    caption(choice, kind === "add" ? "Destination project" : "Matrix quadrant");
  else el.createEl("small", { text: "Destination note" });
  const tasks = el.createEl("textarea", {
    placeholder: "Initial tasks, one per line (optional)",
  });
  tasks.value = log.tasks
    .map((t) => (t.done ? "[x] " : "") + t.title)
    .join("\n");
  caption(tasks, "Project tasks");
  const help = el.createEl("small", {
    text: "One task per line. Use [X] for completed tasks. Other lines stay in the project notes.",
  });
  const tagHelp = el.createEl("small", { text: "Lines with @name are delegated to that person." });
  const unknownLine = el.createEl("small", { text: missingPerson(s) });
  const ownerFields = kind === "week" ? null : el.createDiv("emos-form");
  const owner = ownerFields && ownerInput(s, ownerFields, "", s.c.inbox);
  const follow = ownerFields?.createEl("input", { type: "date" });
  if (follow) {
    follow.value = addWorkingDays(today(), 3);
    caption(follow, "Follow up");
  }
  const taskLines = () => tasks.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  let ownerChanged = false;
  let suggested = "", suggestedToken = "";
  const fromTitle = () => {
    if (!owner || ownerChanged) return;
    suggestedToken = ownerFromText(title.value) ?? "";
    const person = personIn(s, suggestedToken, s.c.inbox);
    suggested = person.path ? person.label : suggestedToken;
    owner.input.value = suggested;
    owner.refresh();
  };
  const showFollow = () => follow?.parentElement?.toggle(!!owner?.input.value.trim() && !log.done);
  const group = () => actions?.selectedIndex === 1 || (kind === "add" && log.kind === "project");
  const refreshLineHint = () => {
    const shown = !dest?.selectedIndex && group();
    const index = shown ? readPeople(s) : [];
    unknownLine.toggle(shown && taskLines().some((line) => {
      const token = ownerFromText(line);
      return !!token && !personIn(s, token, s.c.inbox, index).path;
    }));
  };
  tasks.oninput = refreshLineHint;
  title.oninput = () => {
    fromTitle();
    showFollow();
  };
  if (owner) owner.input.oninput = () => {
    ownerChanged = true;
    showFollow();
  };
  fromTitle();
  const refresh = () => {
    const active = kind !== "week" && !dest?.selectedIndex;
    const project = active && group();
    titleLabel.textContent = actions?.selectedIndex
      ? "Project title"
      : "Task title";
    tasks.parentElement!.toggle(project);
    help.toggle(project);
    tagHelp.toggle(project);
    refreshLineHint();
    ownerFields?.toggle(active && !project);
    showFollow();
    title.parentElement!.toggle(active && !(kind === "add" && project));
  };
  refresh();
  if (dest) dest.onchange = refresh;
  if (actions) actions.onchange = refresh;
  if (kind === "week") {
    title.hide();
    choice.hide();
    el.createEl("strong", { text: s.c.weeks + "/" + week(e.at) + ".md" });
  }
  const move = submit(m, s, "Move", async () => {
    const target =
      kind === "add" ? projectList[choice.selectedIndex] : undefined;
    check(kind !== "add" || target, "Select a project");
    await s.route(
      e,
      actions
        ? actions.selectedIndex
          ? "project"
          : "single"
        : dest?.selectedIndex
          ? "note"
          : kind,
      title.value.trim(),
      choice.selectedIndex,
      taskLines(),
      target,
      area?.value,
      owner && !group() && !dest?.selectedIndex ? {
        owner: !ownerChanged && owner.input.value === suggested ? suggestedToken : owner.input.value,
        follow: follow?.value,
      } : undefined,
    );
    if (after) window.requestAnimationFrame(after);
  });
  if (kind === "week") move.focus();
  else if (kind === "add") choice.focus();
  else {
    title.onkeydown = (ev) => {
      if (ev.key !== "Enter" || ev.isComposing || ev.defaultPrevented) return;
      ev.preventDefault();
      if (!ev.repeat) move.click();
    };
    title.focus();
  }
}
export function areaSelect(
  s: Store,
  el: HTMLElement,
  id = "",
  all = false,
  inherit = false,
) {
  const v = el.createEl("select");
  if (!all) caption(v, inherit ? "Task area" : "Area");
  else v.ariaLabel = "Area";
  if (all) v.createEl("option", { value: "*", text: "All areas" });
  v.createEl("option", {
    value: "",
    text: inherit ? "Inherit project area" : "Unassigned",
  });
  if (inherit)
    v.createEl("option", { value: ":unassigned", text: "Unassigned" });
  const ids = s.plan.areas
    .filter((a) => all || !a.archived || a.id === id)
    .map((a) => a.id);
  if (id && id !== "*" && id !== ":unassigned" && !ids.includes(id))
    ids.push(id);
  for (const value of ids)
    v.createEl("option", { value, text: s.plan.label(value) });
  v.value = id;
  return v;
}
