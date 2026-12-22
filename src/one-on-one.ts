import { order, visible, week } from "./model";
import { caption, btn, dialog, open } from "./forms";
import { Notice } from "obsidian";
import { knownPeople, readPeople, resolvePerson, type Person } from "./people";
import { shift, today, validDay, type PlannedTask } from "./planning";
import type { Store } from "./store";

type People = ReturnType<typeof readPeople>;
type ResolveLink = (link: string, sourcePath: string) => string | undefined;
type Note = { path: string; raw: string };

export function oneOnOneSince(
  saved: Store["data"]["oneOnOne"],
  key: string,
  day: string,
) {
  const previous = saved?.[key];
  return previous && validDay(previous) ? previous : shift(day, -14);
}

export function personMention(
  text: string,
  person: Person,
  index: People,
  linkTarget?: (link: string) => string | undefined,
) {
  const resolve = (value: string) =>
    resolvePerson(value, index, linkTarget).key === person.key;
  let found = false;
  const plain = text
    .replace(/[\p{L}\p{N}_.%+-]+@[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*/gu, " ")
    .replace(/@?\[\[[^\]\n]+\]\]|(?<![^\s(])@[\p{L}\p{N}_.-]+/gu, (mention) => {
      if (resolve(mention.replace(/[.,:]+$/u, ""))) found = true;
      return " ";
    });
  if (found) return true;
  const names = [
    person.label,
    ...(index.find((p) => p.key === person.key)?.aliases ?? []),
  ];
  return names.some((name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      "(?<![\\p{L}\\p{N}])" + escaped + "(?![\\p{L}\\p{N}])",
      "giu",
    );
    return [...plain.matchAll(pattern)].some(([match]) => resolve(match));
  });
}

function noteLines(raw: string) {
  return visible(
    raw
      .replace(
        /^(?:\uFEFF)?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/u,
        "",
      )
      .split(/\r?\n/),
  );
}

export function personOpenItems(raw: string) {
  return noteLines(raw).flatMap((line) => {
    const item = /^- \[ \]\s+(.+?)\s*$/u.exec(line)?.[1];
    return item ? [item] : [];
  });
}

function datedBullets(raw: string, section: RegExp) {
  const bullets: { day: string; text: string }[] = [];
  let active = false,
    day = "";
  let bullet: (typeof bullets)[number] | undefined;
  for (const line of noteLines(raw)) {
    if (/^#{1,2}\s/u.test(line)) {
      active = section.test(line);
      day = "";
      bullet = undefined;
    } else if (active && /^###\s/u.test(line)) {
      day = /^### (\d{4}-\d\d-\d\d)\s*$/u.exec(line)?.[1] ?? "";
      bullet = undefined;
    } else if (active && day && validDay(day)) {
      const match = /^\s*(?:[-*+]|\d+[.)])\s+(.+)/u.exec(line);
      if (match) {
        bullet = { day, text: match[1]! };
        bullets.push(bullet);
      } else if (bullet && /^\s+\S/u.test(line) && !/^\s*#/u.test(line)) {
        bullet.text += "\n" + line.trim();
      } else if (line.trim()) bullet = undefined;
    }
  }
  return bullets;
}

const withoutExtension = (path: string) => path.replace(/\.md$/iu, "");
const topic = (p: PlannedTask["p"]) => (p.single ? "Standalone task" : p.title);
const label = (text: string) =>
  text
    .replace(
      /\[\[([^\]]+)\]\]/gu,
      (_, target: string) => target.split("|").at(-1)!,
    )
    .replace(/[|[\]]/gu, "");
const link = (path: string, title: string) =>
  "[[" + path + "|" + label(title) + "]]";
const firstLine = (text: string) => {
  const line = text
    .trim()
    .split(/\r?\n/, 1)[0]!
    .replace(/^(?:[-*+]|\d+[.)])\s+/u, "");
  return line.length > 200 ? line.slice(0, 199).trimEnd() + "…" : line;
};

export function oneOnOnePrep(
  s: Store,
  person: Person,
  since: string,
  day: string,
  sources: {
    index: People;
    personNote?: string;
    weeklyNotes?: Note[];
    linkTarget?: ResolveLink;
    personLink?: string;
  },
) {
  const { index, linkTarget } = sources;
  const lookup = (path: string) =>
    linkTarget && ((link: string) => linkTarget(link, path));
  const owns = ({ p, t }: PlannedTask) => {
    const owner = s.plan.detail(p, t).owner;
    return (
      !!owner && resolvePerson(owner, index, lookup(p.path)).key === person.key
    );
  };
  const mentions = (text: string, path: string) =>
    personMention(text, person, index, lookup(path));
  const openTasks = s.kanbanItems.flatMap((p) =>
    p.tasks.filter((t) => !t.done).map((t) => ({ p, t })),
  );
  const byFollow = ({ p, t }: PlannedTask) =>
    s.plan.detail(p, t).follow || "9999-99-99";
  const waiting = openTasks
    .filter(owns)
    .sort((a, b) => byFollow(a).localeCompare(byFollow(b)) || order(a.p, b.p));
  const discuss = openTasks.filter(
    (x) => !owns(x) && mentions(x.t.title, x.p.path),
  );
  const formatTask = ({ p, t }: PlannedTask) => {
    const detail = s.plan.detail(p, t);
    return [
      link(withoutExtension(p.path) + (t.id ? "#^emos-" + t.id : ""), t.title),
      topic(p),
      s.columnFor(t).name,
      detail.follow && "follow up " + detail.follow,
      detail.reason && "waiting for: " + detail.reason,
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const projects = new Map(s.workItems.map((p) => [p.id, p]));
  const done = s.plan.results(since, day).flatMap((result) => {
    const p = projects.get(result.project);
    const t = p?.tasks.find((task) => task.id === result.task);
    return p && t && owns({ p, t })
      ? [result.title + " · " + topic(p) + " · " + result.at.slice(0, 10)]
      : [];
  });
  const notes: { day: string; text: string; path: string; source: string }[] =
    [];
  const add = (
    path: string,
    source: string,
    items: { day: string; text: string }[],
  ) => {
    for (const item of items)
      if (item.day >= since && item.day <= day && mentions(item.text, path))
        notes.push({ ...item, path, source });
  };
  for (const p of s.projects)
    add(p.path, p.title, datedBullets(p.raw, /^## (Notes|Notatka)\s*$/u));
  for (const note of sources.weeklyNotes ?? [])
    add(
      note.path,
      withoutExtension(note.path.split("/").at(-1)!),
      datedBullets(note.raw, /^## Inbox Brain Dump\s*$/u),
    );
  add(
    s.c.inbox,
    "Inbox",
    s.items.map((item) => ({
      day: item.at.slice(0, 10),
      text: noteLines(item.text).join("\n"),
    })),
  );
  notes.sort((a, b) => a.day.localeCompare(b.day));
  const sections: [string, string[]][] = [
    [
      "Open items in " + person.label + "'s note",
      personOpenItems(sources.personNote ?? ""),
    ],
    ["Waiting on " + person.label, waiting.map(formatTask)],
    ["To discuss", discuss.map(formatTask)],
    ["Done since " + since, done],
    [
      "Notes since " + since,
      notes.map(
        ({ day, path, source, text }) =>
          day +
          " · " +
          link(withoutExtension(path), source) +
          " · " +
          firstLine(text),
      ),
    ],
  ];
  const heading =
    "## 1:1 · " +
    (person.path
      ? "[[" + (sources.personLink ?? person.label) + "]]"
      : person.label) +
    " · " +
    day;
  const body = sections.flatMap(([title, rows]) =>
    rows.length
      ? ["### " + title + "\n" + rows.map((row) => "- " + row).join("\n")]
      : [],
  );
  return [
    heading,
    ...(body.length
      ? body
      : ["Nothing tracked for this person since " + since + "."]),
  ].join("\n\n");
}

async function prepNotes(s: Store, person: Person, since: string, day: string) {
  const first = week(since),
    last = week(day);
  const paths = (s.vault.getMarkdownFiles?.() ?? [])
    .flatMap(({ path }) => {
      if (!path.startsWith(s.c.weeks + "/")) return [];
      const key = /^(\d{4}-W\d{2})\.md$/u.exec(
        path.slice(s.c.weeks.length + 1),
      )?.[1];
      return key && key >= first && key <= last ? [path] : [];
    })
    .sort();
  const [personNote, weeklyNotes] = await Promise.all([
    person.path ? s.read(person.path) : null,
    Promise.all(
      paths.map(async (path) => ({ path, raw: (await s.read(path)) ?? "" })),
    ),
  ]);
  return { personNote: personNote ?? "", weeklyNotes };
}

export function oneOnOneDialog(s: Store, selected = "") {
  const m = dialog(s.app, "Prepare 1:1");
  const el = m.contentEl;
  const index = readPeople(s),
    people = knownPeople(s, index);
  if (!people.length) {
    el.createEl("p", {
      text: "No people found in " + s.c.people + " or on open tasks.",
    });
    btn(el, "Close", () => m.close()).focus();
    return;
  }
  const choice = el.createEl("select");
  caption(choice, "Person");
  for (const person of people)
    choice.createEl("option", { value: person.key, text: person.label });
  if (people.some((person) => person.key === selected)) choice.value = selected;
  const person = () => people[choice.selectedIndex]!;
  const openPerson = btn(el, "Open person note", () => {
    const path = person().path;
    if (path) open(s, path);
  });
  const since = el.createEl("input", { type: "date" });
  caption(since, "Since");
  const preview = el.createEl("textarea", {
    attr: { readonly: "", rows: "12" },
  });
  caption(preview, "Preview");
  const copyAgenda = (path?: string) => {
    const key = person().key, text = preview.value;
    const generation = current;
    copy.disabled = paste.disabled = true;
    s.action(async () => {
      try {
        await navigator.clipboard.writeText(text);
        if (path) await s.logOneOnOne(path, text);
        const previous = s.data.oneOnOne;
        s.data.oneOnOne = { ...previous, [key]: today() };
        try {
          await s.save();
        } catch (error) {
          s.data.oneOnOne = previous;
          throw error;
        }
        new Notice(path ? "1:1 prep copied and saved to the person note" : "1:1 prep copied");
      } finally {
        if (generation === current) copy.disabled = paste.disabled = false;
      }
    });
  };
  const copy = btn(el, "Copy as Markdown", () => copyAgenda(), "mod-cta");
  const paste = btn(el, "Copy and paste to person note", () => {
    const path = person().path;
    if (path) copyAgenda(path);
  });
  btn(el, "Close", () => m.close());
  let current = 0;
  const onClose = m.onClose.bind(m);
  m.onClose = () => {
    current++;
    onClose();
  };
  const day = today();
  since.max = day;
  const update = async () => {
    const generation = ++current,
      selected = person(),
      start = since.value;
    copy.disabled = paste.disabled = true;
    if (!validDay(start) || start > day) {
      preview.value = "Choose a start date on or before today.";
      return;
    }
    preview.value = "";
    try {
      const notes = await prepNotes(s, selected, start, day);
      if (generation !== current) return;
      const file = selected.path && s.file(selected.path);
      const personLink = file
        ? s.app.metadataCache?.fileToLinktext(file, "", true) ||
          withoutExtension(file.path)
        : undefined;
      preview.value = oneOnOnePrep(s, selected, start, day, {
        ...notes,
        index,
        personLink,
        linkTarget: (link, source) =>
          s.app.metadataCache?.getFirstLinkpathDest(link, source)?.path,
      });
      copy.disabled = paste.disabled = false;
    } catch (error) {
      if (generation === current) preview.value = String(error);
    }
  };
  const pick = () => {
    openPerson.toggle(!!person().path);
    paste.toggle(!!person().path);
    since.value = oneOnOneSince(s.data.oneOnOne, person().key, day);
    void update();
  };
  choice.onchange = pick;
  since.oninput = () => void update();
  pick();
  choice.focus();
}
