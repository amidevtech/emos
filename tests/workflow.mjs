import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const result = await build({
  stdin: {
    contents:
      "export { TFile,MarkdownView } from 'obsidian'; export * from './src/native-inbox'; export { keys, moveFocus } from './src/keyboard'; export * from './src/review';export * from './src/planning';export * from './src/people';export * from './src/delegation';export * from './src/today-view';export * from './src/one-on-one';export * from './src/person-log';export * from './src/store'; export * from './src/inbox'; export * from './src/rapid-log'; export * from './src/model'; export * from './src/recovery'; export * from './src/migrations'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  write: false,
  platform: "node",
  plugins: [
    {
      name: "mock",
      setup(b) {
        b.onResolve({ filter: /^obsidian$/ }, () => ({
          path: "obsidian",
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
          contents:
            'export const stringifyYaml=o=>Object.entries(o).map(([k,v])=>k+": "+JSON.stringify(v)).join("\\n");export class Modal{};export class TFile{};export class TFolder{};export class MarkdownView{};export class Notice{};export const normalizePath=x=>x;export const parseYaml=s=>Object.fromEntries(s.split("\\n").map(line=>{const [key,...v]=line.split(": ");const raw=v.join(": ").trim();try{return [key,JSON.parse(raw)]}catch{return [key,raw]}}))',
        }));
      },
    },
  ],
});
const M = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].text).toString("base64")
);
const { Store, entry, inbox, week, defaults, weekly, position } = M;
function setup() {
  const files = new Map();
  const vault = {
    getFileByPath: (p) => (files.has(p) ? { path: p } : null),
    read: (f) => files.get(f.path),
    getFolderByPath: () => null,
    getMarkdownFiles: () => [...files.keys()].filter((path) => path.endsWith(".md")).map((path) => ({ path })),
    getAbstractFileByPath: (path) => files.has(path) || !path.endsWith(".md"),
    create: (p, v) => {
      assert(!files.has(p));
      files.set(p, v);
    },
    process: (f, fn) => files.set(f.path, fn(files.get(f.path))),
    rename: (file, to) => {
      assert(!files.has(to));
      files.set(to, files.get(file.path));
      files.delete(file.path);
      file.path = to;
    },
  };
  const s = new Store(
    {
      vault,
      fileManager: {
        trashFile: file => files.delete(file.path),
        renameFile: (file, to) => {
          assert(!files.has(to));
          files.set(to, files.get(file.path));
          files.delete(file.path);
          file.path = to;
        },
      },
      workspace: { getLeavesOfType: () => [] },
    },
    { config: defaults },
    async () => {},
  );
  s.ready = true;
  return { s, files };
}
async function rebuildFromFiles(s, files) {
  const { getFiles, getFolderByPath } = s.vault;
  s.vault.getFiles = () => [...files.keys()].map((path) =>
    Object.assign(new M.TFile(), { path, extension: "md" }));
  s.vault.getFolderByPath = (path) => path === s.c.projects
    ? { children: s.vault.getFiles().filter((file) => file.path.startsWith(path + "/")) }
    : null;
  try {
    await s.rebuild();
  } finally {
    s.vault.getFiles = getFiles;
    s.vault.getFolderByPath = getFolderByPath;
  }
}
async function add(s, title = "Projekt", q = 0, tasks = ["A", "B"]) {
  await s.capture(title + "\nNotatka [[link]]");
  const e = s.items.at(-1);
  await s.route(e, "project", title, q, tasks);
  return s.projects.find((p) => p.id === e.id);
}
test("local ISO weeks", () => {
  for (const [a, w] of [
    ["2027-01-01", "2026-W53"],
    ["2027-01-04", "2027-W01"],
    ["2026-12-20", "2026-W51"],
  ])
    assert.equal(week(a + "T23:59:00-11:00"), w);
});
test("multiline, escaped markers and identical entries", () => {
  const t = "Tekst\n<!-- emos:end -->\n\\<!-- emos:abc -->";
  const raw = entry(t) + "\n" + entry(t);
  assert.deepEqual(
    inbox(raw).items.map((x) => x.text),
    [t, t],
  );
  assert.throws(() => inbox(raw + "\n<!-- emos:end -->"));
});
test("task completion, history, reopen", async () => {
  const { s } = setup();
  let prompts = 0;
  s.finish = () => prompts++;
  let p = await add(s);
  assert.equal(p.note, "Notatka [[link]]");
  assert.equal(s.items.length, 0);
  await assert.rejects(s.close(p));
  for (const stage of [1, 2, 3, 4, 5]) {
    await s.task(p, "A", p.tasks[0], stage);
    p = s.active[0];
    assert.equal(p.tasks[0].done, stage === 5);
  }
  assert.equal(prompts, 0);
  await s.task(p, "B", p.tasks[1], 5);
  p = s.active[0];
  await s.refresh(p.path);
  assert.equal(prompts, 1);
  await s.close(p);
  assert.equal(s.active.length, 0);
  await s.close(s.projects[0]);
  assert.equal(s.active[0].tasks[0].lane, 4);
  assert.equal(prompts, 1);
});
test("all priorities and durable reorder", async () => {
  const { s } = setup();
  for (const q of [3, 0, 1, 2, 1]) await add(s, "X" + q, q);
  assert.deepEqual(
    s.active.map((p) => p.q),
    [0, 1, 1, 2, 3],
  );
  const p = s.active[2];
  await s.move(p, 1, 0);
  assert.equal(s.active[1].id, p.id);
  await s.move(s.active[1], 0, 0);
  assert.equal(s.active[0].id, p.id);
  assert.equal(position([{ rank: 1 }, { rank: 2 }], 1), null);
});
test("weekly transfer retry after failed source cleanup", async () => {
  const { s, files } = setup();
  await s.capture("Notatka");
  const e = s.items[0],
    path = defaults.weeks + "/" + week(e.at) + ".md";
  files.set(path, "---\nkey: x\n---\nOpis\n");
  const process = s.vault.process;
  s.vault.process = (f, fn) => {
    if (f.path === defaults.inbox && files.get(path).includes("- Notatka"))
      throw Error("offline");
    process(f, fn);
  };
  await assert.rejects(s.route(e, "week", "", 0, []));
  assert(s.data.pending);
  assert(files.get(path).includes("- Notatka"));
  assert.equal(files.get(defaults.inbox).includes("<!-- emos:"), false);
  assert(s.data.pending.sourceHash);
  assert.equal(s.items.length, 1);
  s.vault.process = process;
  await s.resume();
  assert.equal(s.items.length, 0);
  assert.equal(files.get(path).split("- Notatka").length, 2);
  assert(files.get(path).startsWith("---\nkey: x\n---\nOpis"));
  assert(!files.get(path).includes("emos"));
});
test("new single task and append from Inbox", async () => {
  const { s } = setup();
  await s.capture("Zamówić toner");
  await s.route(s.items[0], "single", "Zamówić toner", 2, []);
  assert.equal(s.active.length,0);
  assert.equal(s.workItems[0].q,2);
  await s.convertTask(s.workItems[0]);
  const p = s.active[0];
  await s.capture("Opłacić\nOpis");
  await s.route(s.items[0], "add", "Opłacić", 0, [], p);
  assert.equal(s.active[0].tasks.length, 2);
  assert(s.active[0].note.includes("Opis"));
  assert.equal(s.active[0].q, 2);
});
test("concurrent modification protected", async () => {
  const { s, files } = setup(),
    p = await add(s);
  files.set(p.path, p.raw + "external");
  await assert.rejects(s.move(p, 3, 0));
  assert(files.get(p.path).endsWith("external"));
});
test("broken project and duplicate IDs", async () => {
  const { s, files } = setup(),
    p = await add(s),
    path = "EMOS/Projects/copy.md";
  files.set(path, p.raw);
  await s.refresh(path);
  assert.equal(s.active.length, 0);
  files.set(path, p.raw.replace("## Tasks", "## Other"));
  await s.refresh(path);
  assert.equal(s.errors.size, 1);
  assert.equal(s.active.length, 1);
});
test("500 projects with 20 tasks, a move reads only one project", async () => {
  const { s, files } = setup();
  const start = performance.now();
  for (let i = 0; i < 500; i++) {
    const path = "EMOS/Projects/" + i + ".md";
    files.set(
      path,
      M.createProject(
        { id: String(i), at: M.stamp() },
        "T" + i,
        "",
        i % 4,
        i * 1024,
        Array.from({ length: 20 }, (_, j) => "Task " + j),
      ),
    );
  }
  const t = performance.now();
  for (const path of files.keys()) await s.refresh(path);
  assert.equal(s.active.length, 500);
  const reads = new Set();
  s.vault.read = (f) => {
    reads.add(f.path);
    return files.get(f.path);
  };
  const p = s.active[0];
  const before = performance.now();
  await s.task(p, "Moved", p.tasks[0], 3);
  assert.deepEqual([...reads], [p.path]);
  const moved = performance.now();
  await s.capture("Szybki wpis");
  console.log({
    setup: t - start,
    index: before - t,
    move: moved - before,
    capture: performance.now() - moved,
  });
});
test("compaction snapshot and restore", async () => {
  const { s } = setup();
  s.review = async () => true;
  await add(s, "One");
  await add(s, "Two");
  await add(s, "Three");
  const p = s.active[1];
  await s.update(p, M.fields(p.raw, { emos_rank: "1025" }));
  await s.move(s.active[2], 0, 1);
  assert(s.data.backup);
  assert.equal(s.active[1].title, "Three");
  await s.restore();
  assert.equal(s.active[1].title, "Two");
});
test("plain paragraphs appear without import or source rewrites", async () => {
  const { s, files } = setup();
  const original = "# Inbox Brain Dump\n\nOne\ncontinued\n\nTwo";
  files.set(defaults.inbox, original);
  await s.refresh(defaults.inbox);
  assert.deepEqual(
    s.items.map((x) => x.text),
    ["One\ncontinued", "Two"],
  );
  assert.equal(files.get(defaults.inbox), original);
});
test("manual checkbox and code samples", async () => {
  const { s, files } = setup();
  const p = await add(s);
  files.set(
    p.path,
    p.raw
      .replace("## Tasks\n", "## Tasks\n" + M.start + "\n")
      .replace("## Notes", "## Notes\n~~~\n" + M.end + "\n- [ ] Example\n~~~")
      + M.end + "\n- [ ] Nowe\n\n## Other\n\n- [ ] Outside tasks\n",
  );
  await s.refresh(p.path);
  const updated = s.active[0];
  assert.equal(updated.tasks.length, 3);
  await s.task(updated, "Nowe", updated.tasks[2], 3);
  assert(s.active[0].tasks[2].id);
  assert(!files.get(p.path).includes(M.start));
  assert.equal(files.get(p.path).split(M.end).length, 2);
  assert.match(files.get(p.path), /## Other[\s\S]*Outside tasks/);
});
test("interrupted transfer before destination creation survives restart", async () => {
  const { s, files } = setup();
  await s.capture("Unfinished");
  const e = s.items[0],
    create = s.vault.create;
  s.vault.create = () => {
    throw Error("disk full");
  };
  await assert.rejects(s.route(e, "single", "Unfinished", 2, []));
  const restarted = new Store(s.app, structuredClone(s.data), async () => {});
  restarted.ready = true;
  restarted.vault.create = create;
  await restarted.refresh(defaults.inbox);
  assert.equal(restarted.orphanMarkers.length, 0);
  await restarted.resume();
  await restarted.resume();
  assert.equal(restarted.workItems.length, 1);
  assert.equal(restarted.workItems[0].tasks.length, 1);
  assert.equal(restarted.workItems[0].q, 2);
  assert.equal(restarted.items.length, 0);
  assert(!files.get(defaults.inbox).includes("emos:pending"));
});
test("synchronized marker without a local plan cannot authorize a write", async () => {
  const { s, files } = setup();
  await s.capture("Entry");
  const e = s.items[0];
  const marker = await M.makeMarker(e, {
    path: "../external.md",
    before: null,
    after: "invalid",
  });
  files.set(defaults.inbox, files.get(defaults.inbox) + "\n" + marker);
  await s.refresh(defaults.inbox);
  assert.equal(s.orphanMarkers.length, 1);
  await assert.rejects(s.route(e, "single", "Entry", 0, []));
  await s.resume();
  assert.equal(files.size, 1);
  assert.equal(s.items.length, 1);
});
test("source edit after project creation keeps both versions", async () => {
  const { s, files } = setup();
  await s.capture("Idea");
  const create = s.vault.create;
  s.vault.create = (p, t) => {
    create(p, t);
    files.set(
      defaults.inbox,
      files.get(defaults.inbox).replace("Idea", "Edit"),
    );
  };
  await assert.rejects(s.route(s.items[0], "single", "Idea", 1, []));
  assert(s.data.pending);
  assert(files.get(defaults.inbox).includes("Edit"));
  assert.equal(s.workItems.length, 1);
  await assert.rejects(s.resume());
  await s.discard();
  assert.equal(s.items[0].text, "Edit");
  assert.equal(s.workItems[0].title, "Idea");
});
test("weekly file renamed and edited before retry needs explicit confirmation", async () => {
  const { s, files } = setup();
  await s.capture("Observation");
  const e = s.items[0],
    path = defaults.weeks + "/" + week(e.at) + ".md";
  const process = s.vault.process;
  s.vault.process = (f, fn) => {
    if (files.has(path)) throw Error("offline");
    process(f, fn);
  };
  await assert.rejects(s.route(e, "week", "", 0, []));
  s.vault.process = process;
  const renamed = defaults.weeks + "/renamed.md",
    actual = files.get(path) + "\nUser edit";
  files.delete(path);
  files.set(renamed, actual);
  s.vault.getFolderByPath = () => ({ children: [{ path: renamed }] });
  await assert.rejects(s.resume());
  assert(!files.has(path));
  await M.confirmExisting(s, actual);
  assert.equal(files.get(renamed), actual);
  assert.equal(s.items.length, 0);
});
test("schema upgrade and rollback keep custom content and original line endings", async () => {
  const { s, files } = setup(),
    p = await add(s);
  const old = p.raw
    .replace("emos_schema: 2", "emos_schema: 1")
    .replace("## Notes", "## Notatka")
    .replace("## Tasks", "## Zadania")
    .replace("[[link]]", "[[link]]\n~~~\n## Zadania\n~~~")
    .replaceAll("\n", "\r\n");
  files.set(p.path, old);
  await s.refresh(p.path);
  const plan = await M.planUpgrade(s);
  assert.equal(plan.length, 1);
  assert.equal(files.get(p.path), old);
  await M.applyUpgrade(s, plan, false);
  assert(s.active[0].raw.includes("## Notes\r\n"));
  assert(s.active[0].raw.includes("~~~\r\n## Zadania\r\n~~~"));
  assert.equal((await M.planUpgrade(s)).length, 0);
  await M.applyUpgrade(s, await M.planUpgrade(s, true), true);
  assert.equal(files.get(p.path), old);
});
test("duplicate task IDs block both affected projects", async () => {
  const { s, files } = setup(),
    a = await add(s),
    b = await add(s),
    c = await add(s);
  files.set(b.path, b.raw.replace(b.tasks[0].id, a.tasks[0].id));
  await s.refresh(b.path);
  assert.deepEqual(
    s.active.map((p) => p.id),
    [c.id],
  );
  await assert.rejects(s.task(a, "Another"));
});
test("renumbering interrupted after one file is resumable", async () => {
  const { s, files } = setup();
  s.review = async () => true;
  await add(s, "A");
  await add(s, "B");
  await add(s, "C");
  const p = s.active[1];
  await s.update(p, M.fields(p.raw, { emos_rank: "1025" }));
  const process = s.vault.process;
  s.vault.process = (f, fn) => {
    if (f.path === p.path) throw Error("offline");
    process(f, fn);
  };
  await assert.rejects(s.move(s.active[2], 0, 1));
  assert(s.data.pending);
  assert(files.has(s.data.backup));
  s.vault.process = process;
  await s.resume();
  assert.deepEqual(
    s.active.map((p) => p.title),
    ["A", "C", "B"],
  );
});
test("manual completion prompts once, deletion never prompts", async () => {
  const { s, files } = setup();
  let prompts = 0;
  s.finish = () => prompts++;
  const p = await add(s);
  files.set(p.path, p.raw.replaceAll("- [ ]", "- [x]"));
  await s.refresh(p.path);
  await s.refresh(p.path);
  assert.equal(prompts, 1);
  files.set(p.path, p.raw);
  await s.refresh(p.path);
  files.set(p.path, p.raw.replace(/^- \[ \].*\n/gm, ""));
  await s.refresh(p.path);
  assert.equal(prompts, 1);
});
test("three quick captures keep distinct IDs and concurrent duplicate decisions create one project", async () => {
  const { s } = setup();
  await Promise.all([1, 2, 3].map(() => s.run(() => s.capture("Repeat"))));
  assert.equal(new Set(s.items.map((x) => x.id)).size, 3);
  const e = s.items[0];
  const results = await Promise.allSettled(
    [1, 2].map(() => s.run(() => s.route(e, "single", "Repeat", 0, []))),
  );
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(s.workItems.length, 1);
  assert.equal(s.items.length, 2);
});

const dailyLog = [
  "- Client portal,&#x20;",
  "  - The team has context",
  "  - [ ] Investigate the issue&#x20;",
  "  - [ ] Contact support",
  "- Waiting for a reply",
  "- [ ] Approve invoices",
].join("\n");

test("rapid log creates three entries in one write and routes each independently", async () => {
  const { s, files } = setup();
  const create = s.vault.create;
  let writes = 0;
  s.vault.create = (p, t) => {
    writes++;
    create(p, t);
  };
  await s.capture(dailyLog);
  assert.equal(writes, 1);
  assert.equal(s.items.length, 3);
  assert.equal(new Set(s.items.map((x) => x.id)).size, 3);
  assert.equal(new Set(s.items.map((x) => x.at)).size, 1);
  const [group, info, item] = s.items;
  assert.deepEqual(
    s.items.map((e) => M.outline(e.text).kind),
    ["project", "note", "task"],
  );
  const plan = M.outline(group.text);
  assert.equal(plan.title, "Client portal,");
  assert.deepEqual(
    plan.tasks.map((x) => x.title),
    ["Investigate the issue", "Contact support"],
  );
  await s.route(
    group,
    "project",
    plan.title,
    1,
    plan.tasks.map((x) => x.title),
  );
  assert.equal(s.active[0].note, "- The team has context");
  assert.deepEqual(
    s.active[0].tasks.map((t) => [t.title, t.lane, t.done]),
    [
      ["Investigate the issue", 0, false],
      ["Contact support", 0, false],
    ],
  );
  assert.equal(s.items.length, 2);
  await s.route(info, "week", "", 0, []);
  assert(
    files.get(defaults.weeks + "/" + week(info.at) + ".md").includes(info.text),
  );
  await s.route(item, "single", M.outline(item.text).title, 2, []);
  assert.equal(s.items.length, 0);
  assert.equal(s.workItems.length, 2);
  assert.equal(s.workItems[1].tasks[0].title, "Approve invoices");
});
test("rapid log preserves a nested weekly note and does not create tasks", async () => {
  const { s, files } = setup();
  const text = "- Example\n  - First\n  - [ ] Leave this in the note";
  await s.capture(text);
  const e = s.items[0];
  await s.route(e, "week", "", 0, []);
  assert(files.get(defaults.weeks + "/" + week(e.at) + ".md").includes(text));
  assert.equal(s.active.length, 0);
});
test("group added to existing project keeps notes and completion state", async () => {
  const { s } = setup();
  const p = await add(s, "Portal", 2, []);
  await s.capture(
    "- Release\n  - Check [[docs]]\n  - [X] Tested\n  - [ ] Publish",
  );
  const e = s.items[0];
  await s.route(e, "add", "Release", 0, ["[x] Tested", "Publish"], p);
  assert.equal(s.active.length, 1);
  assert.deepEqual(
    s.active[0].tasks.map((t) => [t.title, t.done]),
    [
      ["Tested", true],
      ["Publish", false],
    ],
  );
  assert.equal(s.active[0].tasks[0].id, e.id);
  assert(s.active[0].note.includes("Release"));
  assert(s.active[0].note.includes("[[docs]]"));
  assert(!s.active[0].note.includes("Tested"));
});
test("list parsing preserves plain text, ignores empty bullets and respects code fences", () => {
  assert.deepEqual(M.splitLog("one\ntwo"), ["one\ntwo"]);
  assert.deepEqual(M.splitLog("- a\n- b\n- [ ] "), ["- a", "- b"]);
  assert.deepEqual(M.splitLog("- a\n~~~\n- [ ] code\n~~~\n- b"), [
    "- a\n~~~\n- [ ] code\n~~~",
    "- b",
  ]);
  assert.equal(M.outline("- a\n  ~~~\n  - [ ] code\n  ~~~").tasks.length, 0);
  assert.equal(
    M.outline("- Parent\n\t- [ ] First\n\t- [x] Second").tasks.length,
    2,
  );
  assert.deepEqual(M.splitLog("- [ ] \n- "), []);
  assert.deepEqual(M.splitLog("* Parent\r\n  * [ ] Task\r\n+ Note"), [
    "* Parent\n  * [ ] Task",
    "+ Note",
  ]);
});
test("rapid log editing splits new sibling bullets without changing the original ID or date", async () => {
  const { s, files } = setup();
  files.set(defaults.inbox, "# Inbox Brain Dump\r\n");
  await s.capture("- Parent\n  - Note\n- Another");
  const [e, last] = s.items;
  await s.edit(e, "- Parent\n  - Note\n- [ ] Next");
  assert.equal(s.items.length, 3);
  assert.equal(s.items[0].id, e.id);
  assert.equal(s.items[0].at, e.at);
  assert.equal(s.items[2].id, last.id);
  assert.equal(
    files.get(defaults.inbox).replaceAll("\r\n", "").includes("\n"),
    false,
  );
});
test("failed batch leaves previous entries intact", async () => {
  const { s, files } = setup();
  await s.capture("- Before");
  const before = files.get(defaults.inbox);
  s.vault.process = () => {
    throw Error("disk full");
  };
  await assert.rejects(s.capture(dailyLog));
  assert.equal(files.get(defaults.inbox), before);
  assert.equal(s.items.length, 1);
});

test("native headings separate entries without becoming actionable", async () => {
  const { s, files } = setup();
  const raw = [
    "---",
    "tags: [inbox]",
    "---",
    "# Inbox",
    "### Work",
    "- Project",
    "  - A note",
    "",
    "  - [ ] One",
    "  - [x] Two",
    "### Home",
    "- [ ] Three",
    "###",
    "A paragraph",
    "continued",
    "",
    "#tag",
    "~~~md",
    "### Fake",
    "- [ ] Not a task",
    "~~~",
    "%% hidden %%",
    "<!-- hidden -->",
  ].join("\n");
  files.set(defaults.inbox, raw);
  await s.refresh(defaults.inbox);
  assert.deepEqual(
    s.items.map((x) => x.section),
    ["Work", "Home", "", ""],
  );
  assert.deepEqual(
    s.items.map((x) => x.line),
    [5, 11, 13, 16],
  );
  assert.deepEqual(M.outline(s.items[0].text).tasks, [
    { title: "One", done: false },
    { title: "Two", done: true },
  ]);
  assert.equal(s.items[2].text, "A paragraph\ncontinued");
  assert.equal(s.items[3].text, "#tag");
  assert.equal(files.get(defaults.inbox), raw);
  assert(!JSON.stringify(s.data.inboxIndex).includes("A paragraph"));
});
test("routing one identical native bullet keeps its sibling, section and line endings", async () => {
  const { s, files } = setup();
  const raw =
    "### First\r\n- Repeat\r\n### Second\r\n- Repeat\r\n- Repeated\r\n";
  files.set(defaults.inbox, raw);
  await s.refresh(defaults.inbox);
  const [first, second] = s.items;
  await s.route(second, "week", "", 0, []);
  assert.equal(
    files.get(defaults.inbox),
    "### First\r\n- Repeat\r\n### Second\r\n- Repeated\r\n",
  );
  assert.equal(s.items[0].id, first.id);
  assert.equal(s.items.length, 2);
  assert(!s.data.pending);
  assert(!files.get(defaults.inbox).includes("<!--"));
});
test("adjacent identical items have separate stable IDs across removal and restart", async () => {
  const { s, files } = setup();
  files.set(defaults.inbox, "- A\n- A\n");
  await s.refresh(defaults.inbox);
  const [first, second] = s.items;
  await s.route(first, "single", "A", 0, []);
  assert.equal(s.items[0].id, second.id);
  const other = new Store(s.app, structuredClone(s.data), async () => {});
  await other.refresh(defaults.inbox);
  assert.equal(other.items[0].id, second.id);
  await s.route(s.items[0], "single", "A", 1, []);
  assert.equal(s.workItems.length, 2);
  assert.equal(files.get(defaults.inbox), "");
});
test("legacy wrappers are backed up and removed once without changing original dates", async () => {
  const { s, files } = setup();
  const old =
    "# Inbox Brain Dump\n\n\n\n" +
    entry("- Note\n", "note-id", "2026-12-20T23:59:00+01:00") +
    "\n\n" +
    entry(
      "- Project\n  - [ ] Task",
      "project-id",
      "2026-12-21T01:00:00+01:00",
    ) +
    "\n";
  files.set(defaults.inbox, old);
  await s.refresh(defaults.inbox);
  await s.convertLegacy();
  await s.convertLegacy();
  const backups = [...files.keys()].filter((x) =>
    x.endsWith("inbox-original.txt"),
  );
  assert.equal(backups.length, 1);
  assert.equal(files.get(backups[0]), old);
  assert.equal(
    files.get(defaults.inbox),
    "# Inbox Brain Dump\n\n- Note\n\n- Project\n  - [ ] Task\n",
  );
  assert.deepEqual(
    s.items.map((x) => x.id),
    ["note-id", "project-id"],
  );
  assert.equal(s.items[0].at, "2026-12-20T23:59:00+01:00");
  await s.route(s.items[0], "week", "", 0, []);
  assert(files.get(defaults.weeks + "/2026-W51.md").includes("- Note"));
});
test("stale cards cannot delete modified content in a native note", async () => {
  const { s, files } = setup();
  files.set(defaults.inbox, "### One\n- Start");
  await s.refresh(defaults.inbox);
  const original = s.items[0];
  files.set(defaults.inbox, "### One\n- Start here");
  await assert.rejects(s.route(original, "week", "", 0, []));
  assert.equal(files.size, 1);
  await s.refresh(defaults.inbox);
  assert.equal(s.items[0].id, original.id);
  assert.equal(s.items[0].at, original.at);
  assert.equal(s.items[0].text, "- Start here");
});
test("native entries preserve first-seen week through reorder and restart", async () => {
  const first = await M.indexInbox(
    "### Notes\n- A\n- B",
    [],
    "2026-12-20T23:58:02+01:00",
  );
  const after = await M.indexInbox(
    "### Morning\n- B\n- C\n- A",
    first.rows,
    "2026-12-21T08:03:00+01:00",
  );
  assert.deepEqual(
    after.items.map((x) => week(x.at)),
    ["2026-W51", "2026-W52", "2026-W51"],
  );
  assert.equal(after.items[2].id, first.items[0].id);
});

test("Edit and Quick capture reuse the native Markdown editor, including unsaved edits", async () => {
  const { s, files } = setup();
  const path = defaults.inbox;
  let content = "### Morning\n- First\n- Second\n",
    cursor,
    focused = false,
    revealed = 0;
  files.set(path, content);
  await s.refresh(path);
  const view = Object.assign(new M.MarkdownView(), {
    getMode: () => "source",
    file: { path },
    save: async () => files.set(path, content),
    editor: {
      getValue: () => content,
      getLine: (n) => content.split("\n")[n],
      lastLine: () => content.split("\n").length - 1,
      setCursor: (pos) => {
        cursor = pos;
      },
      scrollIntoView: () => {},
      focus: () => {
        focused = true;
      },
    },
  });
  const leaf = { view };
  view.leaf = leaf;
  s.app.workspace = {
    getLeavesOfType: () => [leaf],
    revealLeaf: async (active) => {
      assert.equal(active, leaf);
      revealed++;
    },
  };
  content = "### Morning\n\n- First\n- Second\n- Third\n";
  await M.openInbox(s, s.items[1]);
  assert.equal(s.items.length, 3);
  assert.deepEqual(cursor, { line: 3, ch: 8 });
  assert(focused);
  await M.openInbox(s, undefined, true);
  assert.equal(revealed, 2);
  assert.deepEqual(cursor, { line: 5, ch: 0 });
  content += "\n".repeat(9);
  await M.openInbox(s, undefined, true);
  assert.deepEqual(cursor, { line: 5, ch: 0 });
  assert.equal(files.get(path), content);
  content = "\n\n\n";
  await M.openInbox(s, undefined, true);
  assert.deepEqual(cursor, { line: 0, ch: 0 });
});
test("unconvertible legacy content still opens for manual review without rewriting the note", async () => {
  const { s, files } = setup();
  const path = defaults.inbox;
  const raw = entry("- Two\n- Blocks");
  files.set(path, raw);
  let state;
  const leaf = {
    view: {},
    setViewState: async (next) => {
      state = next;
      leaf.view = Object.assign(new M.MarkdownView(), {
        file: { path },
        editor: { focus: () => {} },
      });
    },
  };
  s.app.workspace = {
    getLeavesOfType: () => [],
    getLeaf: () => leaf,
    revealLeaf: async () => {},
  };
  await M.openInbox(s);
  assert.deepEqual(state, {
    type: "markdown",
    active: true,
    state: { file: path, mode: "source" },
  });
  assert.equal(files.get(path), raw);
  assert.equal(files.size, 1);
});

test("project names are unique across active and completed, even on the same day", async () => {
  const { s, files } = setup(),
    root = defaults.projects + "/";
  const p = await add(s, "Invoice", 0, []);
  assert.equal(p.path, root + "Invoice.md");
  await s.close(p);
  assert.equal(s.projects[0].path, root + "Completed/Invoice.md");
  assert(!files.has(p.path));
  const date = M.stamp().slice(0, 10);
  const second = await add(s, "Invoice", 0, []);
  assert.equal(second.path, root + "Invoice - " + date + ".md");
  assert.equal(
    (await add(s, "Invoice", 0, [])).path,
    root + "Invoice - " + date + " - 2.md",
  );
  await s.close(s.projects.find((x) => x.closed));
  assert.equal(s.active.length, 3);
  assert.equal(s.active.find((x) => x.id === p.id).path, p.path);
});
test("legacy names and archived state are reconciled without rewriting file content", async () => {
  const { s, files } = setup();
  const p = await add(s, "Portal", 0, []);
  const old = p.path.replace(".md", " - " + p.id.slice(0, 8) + ".md");
  const raw = p.raw.replace("emos_state: active", "emos_state: done");
  files.delete(p.path);
  files.set(old, raw);
  await s.refreshBatch([p.path, old]);
  assert.equal(files.get(defaults.projects + "/Completed/Portal.md"), raw);
  assert(!files.has(old));
  assert.equal(s.projects.length, 1);
  assert.equal(s.active.length, 0);
  files.set(p.path, "Unrelated file");
  await s.close(s.projects[0]);
  assert.equal(files.get(p.path), "Unrelated file");
  assert.equal(
    s.active[0].path,
    defaults.projects + "/Portal - " + p.created + ".md",
  );
});
test("a failed move is retried on reindex without losing the closed project", async () => {
  const { s, files } = setup();
  const p = await add(s, "Report", 0, []);
  const rename = s.app.fileManager.renameFile;
  s.app.fileManager.renameFile = () => {
    throw Error("busy");
  };
  await s.close(p);
  assert(files.has(p.path));
  assert(s.projects[0].closed);
  s.app.fileManager.renameFile = rename;
  await s.refreshBatch([p.path]);
  const raw = files.get(p.path);
  files.set(p.path, raw + "\n");
  await s.refreshBatch([p.path]);
  assert.equal(
    files.get(defaults.projects + "/Completed/Report.md"),
    raw + "\n",
  );
});

test("Kanban keeps status across renames and reordering, falls back after removal", async () => {
  const { s } = setup();
  assert.deepEqual(
    s.columns.map((c) => c.name),
    ["TODO", "Delegated", "Calendar", "Doing", "Pending", "Done"],
  );
  const custom = { id: "column-" + M.uid().replace(/-/g, ""), name: "Review" };
  s.data.config = { ...defaults, columns: [...defaults.columns, custom] };
  M.validate(s.c);
  const p = await add(s);
  await s.task(p, "A", p.tasks[0], custom.id);
  s.c.columns = [{ ...custom, name: "Review 2" }, ...defaults.columns];
  const current = () => s.active[0].tasks[0];
  assert.equal(s.columnFor(current()).name, "Review 2");
  await s.task(s.active[0], "A", current(), 5);
  s.c.columns = [];
  assert.equal(s.columnFor(current()).name, "Done");
  await s.task(s.active[0], "A", current(), current().lane);
  assert.equal(s.columnFor(current()).name, "TODO");
  assert.equal(current().title, "A");
  assert.throws(() =>
    M.validate({ ...defaults, columns: [{ ...custom, name: " done " }] }),
  );
});

test("EMOS Inbox edits in the board tab even with a separate unsaved Inbox", async () => {
  const { s, files } = setup();
  const path = defaults.inbox;
  files.set(path, "- Saved");
  const content = "- New draft";
  const ordinary = Object.assign(new M.MarkdownView(), {
    file: { path },
    getMode: () => "source",
    editor: { getValue: () => content },
    save: async () => files.set(path, content),
  });
  const other = { view: ordinary };
  ordinary.leaf = other;
  let focused = false;
  const board = {};
  const leaf = {
    view: board,
    setViewState: async ({ type, state }) => {
      assert.equal(type, "markdown");
      assert.deepEqual(state, { file: path, mode: "source" });
      assert.equal(files.get(path), content);
      leaf.view = Object.assign(new M.MarkdownView(), {
        leaf,
        file: { path },
        editor: {
          focus: () => {
            focused = true;
          },
        },
      });
    },
  };
  board.leaf = leaf;
  s.app.workspace = {
    getLeavesOfType: () => [other],
    revealLeaf: async (active) => assert.equal(active, leaf),
  };
  assert.equal(await M.openInbox(s, undefined, false, board), leaf.view);
  assert.ok(focused);
  assert.equal(other.view, ordinary);
  const fresh = {
    view: {},
    setViewState: async ({ state }) => {
      assert.equal(state.file, path);
      fresh.view = Object.assign(new M.MarkdownView(), {
        file: { path },
        editor: { focus() {} },
      });
    },
  };
  s.app.workspace.getLeaf = (type) => {
    assert.equal(type, "tab");
    return fresh;
  };
  s.app.workspace.revealLeaf = async (active) => assert.equal(active, fresh);
  assert.equal(await M.openInbox(s, undefined, false, "new-tab"), fresh.view);
  assert.equal(other.view, ordinary);
  await assert.rejects(M.openInbox(s, undefined, false, board), /tab changed/);
});

test("weekly groups old and new notes by day, including late arrivals", () => {
  const old =
    "# 2026-W51\n\n## Inbox Brain Dump\n\n<!-- emos:weekly -->\n**2026-12-17 · 14:28** ^emos-a\n\nPlain\n\n**2026-12-17 · 15:06** ^emos-b\n\n- Project\n  - Nested\n\n<!-- emos:weekly-end -->\n\n## Other\nKeep me\n";
  const add = (raw, day, text) =>
    weekly(raw, { id: "x", at: "2026-12-" + day + "T11:00:00Z", text });
  const result = add(add(add(old, 18, "Next"), 17, "Late"), 18, "- Next 2");
  assert.equal(
    result,
    "# 2026-W51\n\n## Inbox Brain Dump\n\n### 2026-12-17\n\n- Plain\n- Project\n  - Nested\n- Late\n\n### 2026-12-18\n\n- Next\n- Next 2\n\n## Other\nKeep me\n",
  );
});

test("keyboard commands leave editing, modifiers, IME and repeated writes alone", () => {
  const panel = new EventTarget();
  let editing = false;
  panel.closest = () => (editing ? {} : null);
  let moves = 0,
    jumps = 0;
  M.keys(panel, { "Shift+ArrowLeft": () => moves++, j: () => jumps++ });
  const press = (key, props = {}) =>
    panel.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key,
        ...props,
      }),
    );
  for (const extra of [
    { metaKey: true },
    { ctrlKey: true },
    { altKey: true },
    { isComposing: true },
  ])
    assert.equal(press("ArrowLeft", { shiftKey: true, ...extra }), true);
  editing = true;
  assert.equal(press("j"), true);
  editing = false;
  assert.equal(press("ArrowLeft", { shiftKey: true }), false);
  press("ArrowLeft", { shiftKey: true, repeat: true });
  press("j");
  press("j", { repeat: true });
  assert.equal(moves, 1);
  assert.equal(jumps, 2);
});

test("horizontal task navigation advances from a task, vertical navigation uses its project", () => {
  let focused;
  const control = (project = false) => ({
    contains: () => false,
    hasAttribute: () => project,
    matches: () => true,
    isConnected: true,
    scrollIntoView() {},
    focus() {
      focused = this;
    },
  });
  const topic = control(true),
    nextTopic = control(true);
  const first = control(),
    second = control();
  const row = {
    contains: (node) => node === topic,
    querySelectorAll: () => [topic, first, second],
  };
  const active = { closest: () => row };
  first.contains = (node) => node === active;
  const doc = { activeElement: active };
  row.ownerDocument = doc;
  M.moveFocus(row, ".emos-topic,.emos-task", 1);
  assert.equal(focused, second);
  M.moveFocus(
    { ownerDocument: doc, querySelectorAll: () => [topic, nextTopic] },
    "[data-emos-id]",
    1,
  );
  assert.equal(focused, nextTopic);
});
test("areas keep stable IDs and project tasks inherit their area",async()=>{
const {s}=setup(),p=await add(s)
const a=Array.from({length:50},(_,i)=>M.area("Role "+i))
await s.plan.saveAreas(a)
await assert.rejects(s.plan.saveAreas([...a,M.area(" role 1 ")]))
await s.plan.assign([p],a[1].id)
let next=s.active[0]
await s.plan.setDetail(next,next.tasks[0],{area:a[2].id})
next=s.active[0]
assert.equal(s.plan.effective(next,next.tasks[0]),a[1].id)
assert.equal(s.plan.effective(next,next.tasks[1]),a[1].id)
})
test("planning move recovers destination before previous week removal",async()=>{
const {s,files}=setup(),p=await add(s),t=p.tasks[0],item={day:""}
await s.plan.choose(p,t,"2026-W53",item)
const path=s.plan.path("weeks/2026-W53"),raw=files.get(path)
files.set(path,raw+" ")
await assert.rejects(s.plan.choose(p,t,"2027-W01",item))
assert.ok(files.has(s.plan.path("weeks/2027-W01")))
files.set(path,raw)
await s.resume();await s.resume()
assert.equal(s.plan.find(t.id).length,1)
assert.equal(s.plan.get("2026-W53").changes.length,1)
})
test("completion snapshots",async()=>{
const {s}=setup(),p=await add(s),t=p.tasks[0],d=M.today()
await s.plan.choose(p,t,week(d),{day:""})
await s.task(p,t.title,t,5);await s.refresh(p.path)
assert.equal(s.plan.results(d,d)[0].task,t.id)
await s.task(s.active[0],t.title,s.active[0].tasks[0],0)
assert.equal(s.plan.results(d,d).length,0)
})
test("planning a day never changes status or rank",async()=>{
const {s}=setup(),p=await add(s),t=p.tasks[0]
await assert.rejects(s.plan.choose(p,t,"2027-W01",{day:"2027-01-01"}))
await s.plan.choose(p,t,"2026-W53",{day:"2027-01-01"})
assert.equal(s.active[0].raw,p.raw)
})
test("project notes group by capture day outside task markers",async()=>{
const {s}=setup();await add(s)
for(const text of ["First [[link]]","- [ ] second"]){
await s.capture(text);await s.route(s.items[0],"note","",0,[],s.active[0])
}
const p=s.active[0]
assert.equal(p.tasks.length,2)
assert.equal(p.raw.split("### ").length,2)
assert.match(p.raw,/First \[\[link\]\]\n- \[ \] second/)
assert.equal(s.items.length,0)
assert.throws(()=>M.projectNote(p.raw.replace("## Notes","## Notes\n## Notatka"),M.today(),"x"))
})
test("delegation follows column identity and completion silences reminders",async()=>{
const {s}=setup(),p=await add(s)
await s.task(p,"A",p.tasks[0],1)
s.data.config={...defaults,columns:defaults.columns.map(x=>({...x,name:"Stage "+x.id}))}
let next=s.active[0];
await s.plan.setDetail(next,next.tasks[0],{owner:"[[Ola]]",follow:M.today(),contacts:[M.today()]})
next=s.active[0]
assert.ok(s.plan.due(next,next.tasks[0]))
await s.task(next,"A",next.tasks[0],3)
next=s.active[0]
assert.deepEqual(s.plan.detail(next,next.tasks[0]),{owner:"[[Ola]]",contacts:[M.today()]})
await s.task(next,"A",next.tasks[0],1)
next=s.active[0]
await s.plan.setDetail(next,next.tasks[0],{owner:"[[Ola]]",follow:M.today(),contacts:[M.today()]})
next=s.active[0]
await s.task(next,"A",next.tasks[0],5)
next=s.active[0]
assert.deepEqual(s.plan.detail(next,next.tasks[0]),{owner:"[[Ola]]",contacts:[M.today()]})
})
test("calendar is local and validates dates, times and URLs",async()=>{
const {s}=setup(),p=await add(s)
await s.task(p,"A",p.tasks[0],2)
const next=s.active[0],t=next.tasks[0],d={booking:M.today(),start:"11:00",end:"12:00"}
for(const v of [{end:"09:00"},{url:"javascript:alert(1)"},{booking:"2027-02-29"}])await assert.rejects(s.plan.setDetail(next,t,{...d,...v}))
await s.plan.setDetail(next,t,d)
assert.equal(s.plan.booking(s.active[0],s.active[0].tasks[0]),M.today())
})
test("closed review preserves completion after reopen",async()=>{
const {s}=setup(),p=await add(s),t=p.tasks[0],day=M.monday(M.today()),w=week(day)
await s.task(p,t.title,t,5)
const report=M.report(s.plan,day)
await s.plan.save({...s.plan.get(w),closed:M.stamp(),report})
await s.task(s.active[0],t.title,s.active[0].tasks[0],0)
assert.equal(s.plan.get(w).report.results.length,1)
await assert.rejects(s.plan.save(s.plan.get(w)))
})
test("planning restart on a vault copy, confirming offline completion and rebuilding without local data", async()=>{
const {s,files}=setup(),p=await add(s),t=p.tasks[0],w=week(M.today())
await s.plan.saveAreas(M.managerStarter())
await s.plan.choose(p,t,w,{day:M.today()})
const copy=new Map(files)
const file=Object.assign(new M.TFile(),{path:p.path,extension:"md",name:"project.md"})
s.vault.getFolderByPath=path=>path===defaults.projects?{children:[file]}:null
s.vault.getFiles=()=>Array.from(files.keys(),path=>({path}))
s.organize=async()=>{}
await s.rebuild()
assert.deepEqual(files,copy)
assert.deepEqual(s.plan.areas.map(a=>a.name), ["Delivery", "People", "Org Change", "Self Development"])
assert.deepEqual(s.plan.areas.map(a=>a.code), ["DL", "PE", "OC", "SD"])
assert.deepEqual(M.managerStarter(s.plan.areas), [])
assert.equal(s.plan.get(w).items[0].taskId,t.id)
files.set(p.path,p.raw.replace("- [ ]","- [x]"))
await s.rebuild()
assert.equal(s.data.uncertain.length,1)
assert.equal(s.plan.events.size,0)
const next=s.active[0]
await s.confirmDate(next,next.tasks[0],M.today())
assert.equal(s.data.uncertain.length,0)
delete s.data.observed
await s.rebuild()
assert.equal(s.plan.results(M.today(),M.today()).length,1)
assert.equal(s.data.uncertain.length,0)
})
test("completion event failure is recoverable after checkbox write",async()=>{
const {s,files}=setup(),p=await add(s),t=p.tasks[0],create=s.vault.create
s.vault.create=(path,v)=>{if(path.includes("/events/"))throw Error("disk");create(path,v)}
await assert.rejects(s.task(p,t.title,t,5))
assert.ok(files.get(p.path).includes("[x]"))
s.vault.create=create
await s.resume();await s.resume()
assert.equal(s.plan.results(M.today(),M.today()).length,1)
})
test("ISO week boundaries",()=>{
assert.equal(M.weekStart("2026-W53"),"2026-12-28")
assert.throws(()=>M.weekStart("2027-W53"))
})
test("weekly portfolio preserves Matrix order, counts unplanned tasks and freezes review",async()=>{
const {s,files}=setup()
const areas=M.managerStarter(),day=M.today(),start=M.monday(day),w=week(day)
await s.plan.saveAreas(areas)
for(let i=0;i<5;i++)await add(s,"Delivery "+i,0)
const sec=await add(s,"Security",1)
await s.plan.assign(s.active.filter(p=>p.q===0),areas[0].id)
await s.plan.assign([sec],areas[2].id)
const before=s.active.map(p=>[p.id,p.rank,p.q])
const project=s.active.find(p=>p.id===sec.id),t=project.tasks[0]
await s.plan.choose(project,t,w,{day})
const plan=s.plan.get(w)
await s.plan.save({...plan,baseline:plan.items,skipped:{[areas[3].id]:"Conference"}})
files.set(project.path,project.raw.replace("- [ ]","- [x]"))
await s.refreshBatch([project.path])
const first=s.active[0]
await s.task(first,first.tasks[0].title,first.tasks[0],5)
const report=M.report(s.plan,start)
assert.equal(report.results.length,2)
assert.equal(report.results.find(x=>x.area===areas[2].id).title,t.title)
await s.plan.save({...s.plan.get(w),closed:M.stamp(),report})
assert.deepEqual(s.active.map(p=>[p.id,p.rank,p.q]),before)
await s.plan.saveAreas(areas.map(a=>({...a,name:"New "+a.name})))
assert.equal(s.plan.get(w).report.results.find(x=>x.area===areas[2].id).label,"Org Change")
})
test("area folder copies preserve order and removed areas stay removed", async () => {
  const { s, files } = setup();
  const a = M.area("Security"), b = M.area("Delivery");
  await s.plan.saveAreas([a, b]);
  assert.equal(s.plan.used(b.id), false);
  await s.plan.saveAreas([a]);
  assert.equal(files.has(defaults.areasFolder+"/Delivery.md"), false);
  await s.plan.copyAreasTo("Work/Areas");
  s.data.config = { ...s.c, areasFolder: "Work/Areas" };
  s.vault.getFiles = () => [...files.keys()].map(path => ({ path }));
  await s.rebuild();
  assert.deepEqual(s.plan.areas, [a]);
  assert.ok(files.has(defaults.areasFolder+"/Security.md"));
});
test("manual area note gets a stable ID and preserves project links on settings edits",async()=>{
const {s,files}=setup(),path=defaults.areasFolder+"/Security.md",body="\n## Projects\n\n- [[Pen tests]]\n"
files.set(path,"---\nemos_type: area\nowner: Ola\n---\n"+body)
await s.refresh(path)
const a=s.plan.areas[0]
assert.equal(a.name,"Security")
await s.plan.saveAreas([{...a,code:"SE"}])
assert.ok(files.get(path).endsWith(body))
assert.match(files.get(path),/owner: .*Ola/)
const p=await add(s)
await s.plan.assign([p],a.id)
assert.match(files.get(p.path),/\[\[EMOS\/Areas\/Security\]\]/)
})
test("project assignment synchronizes area notes and recovers interrupted writes",async()=>{
const {s,files}=setup(),a=M.area("Delivery"),b=M.area("Security")
await s.plan.saveAreas([a,b])
const p=await add(s,"Portal")
const areaA="EMOS/Areas/Delivery.md",areaB="EMOS/Areas/Security.md"
const original=files.get(areaA)+"\n## Notes\nKeep this text\n"
files.set(areaA,original);await s.refresh(areaA)
await s.plan.assign([p],a.id)
assert.match(files.get(areaA),/## Projects[\s\S]*\[\[EMOS\/Projects\/Portal\|Portal\]\]/)
assert.match(files.get(areaA),/Keep this text/)
const current=s.active[0],process=s.vault.process
s.vault.process=(f,fn)=>{if(f.path===areaB)throw Error("disk");return process(f,fn)}
await assert.rejects(s.plan.assign([current],b.id))
assert.ok(s.data.pending)
s.vault.process=process
await s.resume();await s.resume()
assert.doesNotMatch(files.get(areaA),/\[\[EMOS\/Projects\/Portal\|Portal\]\]/)
assert.match(files.get(areaB),/\[\[EMOS\/Projects\/Portal\|Portal\]\]/)
await s.plan.assign([s.active[0]],"")
assert.doesNotMatch(files.get(areaB),/\[\[EMOS\/Projects\/Portal\|Portal\]\]/)
})
test("creating a project from inbox adds it to its area",async()=>{
const {s,files}=setup(),a=M.area("Delivery");await s.plan.saveAreas([a])
await s.capture("New project")
const e=s.items[0]
await s.route(e,"project","New project",0,["Task"],undefined,a.id)
assert.match(files.get("EMOS/Areas/Delivery.md"),/\[\[EMOS\/Projects\/New project\|New project\]\]/)
assert.equal(s.items.length,0)
})

test("standalone checkbox, weekly commitment and archive retain identity", async () => {
  const {s,files} = setup();
  await s.capture("Send invoice\nInvoice 22");
  await s.route(s.items[0],"single","Send invoice",1,[]);
  await s.capture("Call");
  await s.route(s.items[0],"single","Call",2,[]);
  const p = s.workItems.find(x=>x.title==="Send invoice"), t = p.tasks[0];
  const day = M.today(), w = week(day);
  await s.plan.choose(p,t,w,{day});
  files.set(p.path,p.raw.replace("- [ ] Send invoice","- [x] Send invoice"));
  await s.refresh(p.path);
  assert.match(files.get(p.path), /## Completed[\s\S]*Send invoice ✅/);
  const completed = s.workItems.find(x=>x.id===p.id);
  await s.task(completed,t.title,completed.tasks[0],0);
  assert.match(files.get(p.path),/- \[ \] Send invoice #emos/);
  const reopened = s.workItems.find(x=>x.id===p.id);
  await s.task(reopened,t.title,reopened.tasks[0],5);
  await s.archiveTasks();
  await s.archiveTasks();
  const archived = s.workItems.find(x=>x.id===p.id);
  assert.equal(archived.path, defaults.projects+"/Completed/Tasks/"+day.slice(0,7)+".md");
  assert.equal(archived.note,"Invoice 22");
  assert.equal(archived.tasks[0].id,s.plan.get(w).items[0].taskId);
  assert.equal(s.projects.length,0);
  assert.equal(s.workItems.filter(x=>!x.closed).length,1);
  assert.doesNotMatch(files.get(p.path),/Send invoice/);
});
test("manual conversion preserves planning identifiers and context in both directions",async()=>{
  const {s,files}=setup(), p=await add(s,"Portal",1,["Call"]);
  await s.convertTask(p);
  assert.equal(files.has(p.path),false);
  const single=s.workItems[0];
  assert.equal(single.tasks[0].id,p.tasks[0].id);
  assert.match(single.note,/Portal/);
  await s.convertTask(single);
  assert.equal(s.active[0].id,p.id);
  assert.equal(s.active[0].tasks[0].id,p.tasks[0].id);
});

test("Kanban includes Q1 standalone tasks alongside projects until archived", async () => {
  const { s } = setup();
  const project = await add(s, "Scheduled project", 1);
  await s.capture("Kuppić pierogi");
  await s.route(s.items[0], "single", "Kuppić pierogi", 0, []);
  for (const lane of [3, 5, 0, 5]) {
    const [single, other] = s.kanbanItems;
    assert.equal(single.title, "Kuppić pierogi");
    assert.equal(single.q, 0);
    assert.equal(other.id, project.id);
    await s.task(single, single.title, single.tasks[0], lane);
    assert.equal(s.columnFor(s.kanbanItems[0].tasks[0]).id, lane);
  }
  await s.archiveTasks();
  assert.deepEqual(s.kanbanItems.map(p => p.id), [project.id]);
});

test("weekly Areas show Matrix order, inherited areas, empty roles and completed commitments", async () => {
  const {s} = setup();
  const delivery = M.area("Delivery"), leadership = M.area("Leadership"), empty = M.area("Development");
  await s.plan.saveAreas([leadership, delivery, empty]);
  const later = await add(s, "Later priority", 1, ["Later task"]);
  const urgent = await add(s, "Urgent priority", 0, ["Urgent task", "Leadership task"]);
  await s.plan.assign([later, urgent], delivery.id);
  let p = s.workItems.find(x => x.id === urgent.id);
  await s.plan.setDetail(p, p.tasks[1], {area: leadership.id});
  p = s.workItems.find(x => x.id === urgent.id);
  const w = week(M.today());
  let groups = s.plan.weekGroups(w);
  assert.deepEqual(groups.slice(0, 3).map(g => g.id), [leadership.id, delivery.id, empty.id]);
  assert.deepEqual(groups.find(g => g.id === delivery.id).available.map(x => x.t.title), ["Urgent task", "Leadership task", "Later task"]);
  assert.equal(groups.find(g => g.id === leadership.id).available.length, 0);
  await s.plan.choose(p, p.tasks[0], w, {day: ""});
  await s.task(p, p.tasks[0].title, p.tasks[0], 5);
  groups = s.plan.weekGroups(w);
  assert.equal(groups.find(g => g.id === delivery.id).planned[0].t.done, true);
  assert.equal(groups.find(g => g.id === delivery.id).available.length, 2);
  assert.equal(groups.find(g => g.id === empty.id).planned.length, 0);
  assert.equal(s.plan.weekGroups(w, "leadership task")[0].id, delivery.id);
  await s.plan.assign([s.workItems.find(x => x.id === urgent.id)], leadership.id);
  assert.equal(s.plan.weekGroups(w).find(g => g.id === leadership.id).planned.length, 1);
});

test("Planning can move standalone tasks across areas, while project tasks inherit their area", async () => {
  const {s} = setup();
  const a = M.area("Delivery"), b = M.area("Operations");
  await s.plan.saveAreas([a, b]);
  const project = await add(s, "Release", 0, ["Check logs", "Publish"]);
  await s.plan.assign([project], a.id);
  const p = s.active[0], day = M.today(), w = week(day);
  await assert.rejects(s.plan.choose(p, p.tasks[0], w, {day}, b.id));
  await s.plan.choose(p, p.tasks[0], w, {day}, a.id);
  assert.equal(s.plan.get(w).items[0].areaAtSelection, a.id);
  await s.capture("Standalone");
  await s.route(s.items[0], "single", "Standalone", 0, []);
  const single = s.workItems.find((item) => item.single);
  await s.plan.choose(single, single.tasks[0], w, {day}, b.id);
  const updated = s.workItems.find((item) => item.single);
  assert.equal(s.plan.effective(updated, updated.tasks[0]), b.id);
  assert.equal(s.plan.get(w).items.find((item) => item.taskId === updated.tasks[0].id).day, day);
});

test("Matrix reorders projects and legacy standalone tasks together", async () => {
  const { s, files } = setup();
  const project = await add(s, "Project");
  for (const title of ["First", "Second"]) {
    await s.capture(title);
    await s.route(s.items[0], "single", title, 0, []);
  }
  files.set(s.tasksPath, files.get(s.tasksPath).replace(/,"rank":-?\d+/g, ""));
  await s.refresh(s.tasksPath);
  const items = () => s.workItems.map(p => p.title);
  const item = title => s.workItems.find(p => p.title === title);
  assert.deepEqual(items(), ["Second", "First", "Project"]);

  await s.move(project, 0, 1);
  assert.deepEqual(items(), ["Second", "Project", "First"]);
  await s.move(item("Second"), 0, 2);
  await s.refresh(s.tasksPath);
  assert.deepEqual(items(), ["Project", "First", "Second"]);
  await s.move(item("First"), 2, 0);
  assert.equal(item("First").q, 2);
  await s.move(item("First"), 0, 0);
  assert.deepEqual(items(), ["First", "Project", "Second"]);

  const first = item("First");
  await s.update(item("Project"), M.fields(item("Project").raw, { emos_rank: String(first.rank + 1) }));
  s.review = async () => true;
  await s.move(item("Second"), 0, 1);
  assert.deepEqual(items(), ["First", "Second", "Project"]);
  const second = item("Second");
  await s.task(second, "Renamed", second.tasks[0], 0);
  await s.restore();
  assert.deepEqual(items(), ["First", "Project", "Renamed"]);
});

test("planning notes preserve user prose and survive reindexing", async () => {
  const {s, files} = setup();
  const p = await add(s, "Delivery"), t = p.tasks[0], day = M.today(), w = week(day);
  await s.plan.choose(p, t, w, {day: ""});
  const path = s.plan.path("weeks/" + w);
  files.set(path, files.get(path) + "\n## Meeting notes\n\nAsk about coverage.\n");
  await s.refresh(path);
  await s.plan.choose(p, t, w, {day});
  const content = files.get(path);
  assert.match(content, /## Planned tasks/);
  assert.match(content, new RegExp("### [A-Za-z]+, " + day + "\\n\\n- \\[\\["));
  assert.ok(!content.startsWith("---"));
  assert.ok(content.includes("#^emos-" + t.id));
  assert.ok(content.endsWith("Ask about coverage.\n"));
  await s.plan.setDetail(p, t, {owner: "Alex", reason: "Coverage", follow: day, contacts: [day]});
  const details = files.get(p.path);
  assert.ok(!files.has(s.plan.path("tasks/" + p.id)));
  assert.match(details, /- Owner: Alex/);
  assert.ok(details.includes("- Contacts: " + day));
  const updated = s.active[0];
  await s.task(updated, t.title, updated.tasks[0], 5);
  assert.match(files.get(s.plan.path("events/" + w)), / \| Completed \| /);
  await s.plan.save({...s.plan.get(w), closed: M.stamp(), report: {results: s.plan.results(day, day)}});
  assert.match(files.get(path), /## Weekly review/);
  s.plan = new M.Planning(s);
  for (const path of files.keys()) if (s.plan.matches(path)) await s.refresh(path);
  assert.equal(s.plan.get(w).report.results[0].task, t.id);
  assert.equal(s.plan.get(w).items[0].day, day);
  const restored = s.active[0];
  assert.equal(s.plan.detail(restored, restored.tasks[0]).owner, "Alex");
  assert.equal(s.plan.results(day, day)[0].task, t.id);
});

test("prose in the plan is retained once, including across restart", async () => {
  const {s, files} = setup(), p = await add(s), w = "2026-W52", t = p.tasks[0];
  await s.plan.choose(p, t, w, {day: ""});
  const path = s.plan.path("weeks/" + w);
  files.set(path, files.get(path).replace("## Planned tasks", "## Planned tasks\n\nCall Alex first."));
  s.plan = new M.Planning(s);
  await s.refresh(path);
  await s.plan.choose(p, t, w, {day: "2026-12-22"});
  await s.plan.choose(p, t, w, {day: "2026-12-23"});
  const text = files.get(path);
  assert.match(text, /## Planning notes[\s\S]*Call Alex first/);
  assert.equal(text.match(/Call Alex first/g).length, 1);
  assert.equal(s.plan.get(w).items[0].day, "2026-12-23");
});

test("stale review cannot remove a newer commitment or freeze missing history", async () => {
  const {s, files} = setup(), p = await add(s), w = "2026-W52";
  const path = s.plan.path("weeks/" + w);
  await s.plan.choose(p, p.tasks[0], w, {day: ""});
  const original = files.get(path), snapshot = s.plan.get(w);
  await s.plan.choose(p, p.tasks[1], w, {day: ""});
  const latest = files.get(path);
  await assert.rejects(s.plan.save({...snapshot, closed: M.stamp(), report: {results: []}}, original), /Week changed/);
  assert.equal(files.get(path), latest);
  const eventPath = s.plan.path("events/" + w);
  files.set(eventPath, "---\nemos_type: planning\nschema: 1\nevents: {}\n---\n");
  await s.refresh(eventPath);
  await assert.rejects(s.plan.save({...s.plan.get(w), closed: M.stamp(), report: {results: []}}, latest), /history errors/);
  assert.equal(files.get(path), latest);
});

test("a fresh store rebuilds the planning context from Markdown alone", async () => {
  const {s, files} = setup();
  const role = M.area("Delivery");
  await s.plan.saveAreas([role]);
  const p = await add(s, "Handover", 1, ["Confirm coverage", "Write notes"]);
  await s.plan.assign([p], role.id);
  let project = s.active[0];
  await s.task(project, project.tasks[0].title, project.tasks[0], 1);
  project = s.active[0];
  const [waiting, finished] = project.tasks;
  const day = M.today(), w = week(day);
  await s.plan.setDetail(project, waiting, {owner: "[[Alex]]", reason: "Coverage", follow: day, contacts: [day]});
  project = s.active[0];
  await s.plan.choose(project, project.tasks[0], w, {day});
  await s.task(project, finished.title, project.tasks[1], 5);
  const {s: cold, files: vaultNotes} = setup();
  for (const [path, content] of files)
    if (path.endsWith(".md")) vaultNotes.set(path, content);
  cold.vault.getFiles = () => [...vaultNotes.keys()].map(path => Object.assign(new M.TFile(), {path, extension: "md"}));
  cold.vault.getFolderByPath = path => path === defaults.projects ? {children: cold.vault.getFiles().filter(f => f.path.startsWith(path + "/"))} : null;
  await cold.rebuild();
  assert.equal(cold.errors.size, 0);
  const restored = cold.active[0];
  assert.equal(restored.id, project.id);
  assert.equal(restored.q, 1);
  assert.equal(restored.rank, project.rank);
  const [t, done] = restored.tasks;
  assert.equal(t.id, waiting.id);
  assert.equal(cold.plan.get(w).items[0].day, day);
  assert.equal(cold.plan.weekGroups(w).find(g => g.name === "Delivery").planned[0].t.id, t.id);
  assert.equal(cold.columnFor(t).name, "Delegated");
  assert.ok(cold.plan.due(restored, t));
  assert.deepEqual(cold.plan.detail(restored, t), {owner: "[[Alex]]", reason: "Coverage", follow: day, contacts: [day]});
  assert.equal(done.done, true);
  assert.equal(cold.plan.results(day, day)[0].task, done.id);
});

test("rebuilding and saving Planning ignores old JSON files", async () => {
  const {s, files} = setup(), w = "2026-W52";
  const old = [defaults.planning + "/weeks/" + w + ".json", defaults.planning + "/areas.json", defaults.areasFolder + "/index.json"];
  for (const path of old) files.set(path, "unused");
  s.vault.getFiles = () => [...files.keys()].map(path => ({path}));
  await s.rebuild();
  assert.equal(s.errors.size, 0);
  assert.equal(files.has(s.plan.path("weeks/" + w)), false);
  await s.plan.save(s.plan.get(w));
  assert.match(files.get(s.plan.path("weeks/" + w)), /## Planned tasks/);
  for (const path of old) assert.equal(files.get(path), "unused");
});

test("Area abbreviations accept two letters or an empty code", async () => {
  const {s} = setup();
  const a = M.area("Team", "ŻŁ");
  await s.plan.saveAreas([a]);
  for (const code of ["A", "ABC", "A2"]) {
    await assert.rejects(s.plan.saveAreas([{...a, code}]), /two letters/);
    assert.equal(s.plan.areas[0].code, "ŻŁ");
  }
  await s.plan.saveAreas([{...a, code: ""}]);
  assert.equal(s.plan.areas[0].code, "");
});

test("legacy task details migrate into project and standalone notes with backups", async () => {
  const {s, files} = setup();
  const project = await add(s, "Project", 0, ["First", "Second"]);
  await s.capture("Standalone");
  await s.route(s.items[0], "single", "Standalone", 0, []);
  const single = s.workItems.find((p) => p.single);
  const day = M.today();
  const detail = {reason: "Coverage", follow: day, contacts: [day]};
  const sources = new Map();
  for (const p of [project, single]) {
    const key = "tasks/" + p.id;
    const write = s.plan.write(key, {
      tasks: Object.fromEntries(p.tasks.map((t) => [t.id, detail])),
    });
    await s.write(write);
    sources.set(write.path, write.after);
  }
  assert.equal(await s.plan.migrateTaskDetails(), 2);
  assert.equal(await s.plan.migrateTaskDetails(), 0);
  for (const [path, original] of sources) {
    assert.ok(!files.has(path));
    const backup = [...files.keys()].find((key) =>
      key.startsWith("EMOS/Backups/") && key.endsWith("/" + path.split("/").at(-1)));
    assert.equal(files.get(backup), original);
  }
  for (const p of s.workItems)
    for (const t of p.tasks) assert.deepEqual(t.detail, detail);
  await s.convertTask(s.workItems.find((p) => p.single));
  const converted = s.workItems.find((p) => p.id === single.id);
  assert.deepEqual(converted.tasks[0].detail, detail);
  await s.convertTask(converted);
  assert.deepEqual(s.workItems.find((p) => p.id === single.id).tasks[0].detail, detail);
});

test("Area assignments use links that resolve after an Obsidian rename", async () => {
  const {s, files} = setup();
  const role = M.area("Delivery");
  await s.plan.saveAreas([role]);
  const original = await add(s, "Project");
  await s.plan.assign([original], role.id);
  await s.capture("Standalone");
  await s.route(s.items[0], "single", "Standalone", 0, [], undefined, role.id);
  const oldPath = s.plan.notePath(role.id);
  const newPath = defaults.areasFolder + "/Delivery renamed.md";
  const oldLink = "[[" + oldPath.slice(0, -3) + "]]";
  const newLink = "[[" + newPath.slice(0, -3) + "]]";
  assert.ok(files.get(original.path).includes('emos_area: "' + oldLink + '"'));
  assert.ok(files.get(s.tasksPath).includes("  - Area: " + oldLink));
  assert.equal(await s.plan.migrateAreaLinks(), 0);

  await s.vault.rename(s.file(oldPath), newPath);
  await s.refresh(oldPath);
  await s.refresh(newPath);
  for (const path of [original.path, s.tasksPath]) {
    files.set(path, files.get(path).replace(oldLink, newLink));
    await s.refresh(path);
  }
  for (const item of s.workItems)
    assert.equal(s.plan.effective(item, item.tasks[0]), role.id);
});

test("hand-edited weekly Markdown drives planning after reload", async () => {
  const {s, files} = setup(), p = await add(s), w = "2026-W52", t = p.tasks[0];
  const path = s.plan.path("weeks/" + w);
  const link = `- [[${p.path.slice(0, -3)}#^emos-${t.id}|${t.title}]]`;
  files.set(path, `# Week ${w}\n\n## Planned tasks\n\n### Tuesday, 2026-12-22\n\n${link}\n\n## Notes\n\n${link}\n`);
  s.plan = new M.Planning(s);
  await s.refresh(path);
  assert.equal(s.plan.get(w).items.length, 1);
  assert.equal(s.plan.get(w).items[0].day, "2026-12-22");
  await s.plan.choose(p, t, w, {day: "2026-12-23"});
  assert.match(files.get(path), /### Wednesday, 2026-12-23/);
  assert.ok(files.get(path).endsWith("## Notes\n\n" + link + "\n"));
  files.set(path, files.get(path).replace(link, ""));
  await s.refresh(path);
  assert.equal(s.plan.get(w).items.length, 0);
});

test("people resolve by note, link, alias and unique first name", () => {
  const index = M.peopleIndex([
    ["Team/Bartosz Pater", ["BP"]],
    ["Marcin Nowak", []],
    ["Marcin Kowalski", []],
    ["Łukasz Sikora", []],
    ["Żaneta", []],
  ].map(([name, aliases]) => ({ path: defaults.people + "/" + name + ".md", aliases })));
  for (const [value, expected] of [
    ["Bartosz Pater", "Bartosz Pater"],
    ["bp", "Bartosz Pater"],
    ["@[[EMOS/People/Team/Bartosz Pater#Notes|Bartek]]", "Bartosz Pater"],
    ["@Bartosz", "Bartosz Pater"],
    ["@Bartosz_Pater", "Bartosz Pater"],
    ["ŁUKASZ", "Łukasz Sikora"],
    ["żaneta", "Żaneta"],
    ["Marcin", undefined],
    ["Nobody", undefined],
  ]) {
    const person = M.resolvePerson(value, index);
    assert.equal(person.path ? person.label : undefined, expected, value);
  }
  assert.equal(M.resolvePerson("[[Bartosz Pater]]", index, () => "Other/Bartosz Pater.md").path, undefined);
  assert.equal(M.storeOwner("BP", M.resolvePerson("BP", index)), "[[Bartosz Pater]]");
  assert.equal(M.storeOwner("BP", M.resolvePerson("BP", index), () => "Team/Bartosz Pater"), "[[Team/Bartosz Pater]]");
  assert.equal(M.storeOwner("  @Nobody  ", M.resolvePerson("@Nobody", index)), "  @Nobody  ");
});

test("people folder has a separate path and can be missing", () => {
  for (const key of ["projects", "planning", "weeks", "areasFolder", "inbox"])
    for (const people of [defaults[key], defaults[key] + "/People"])
      assert.throws(() => M.validate({ ...defaults, people }), /separate location/);
  const { s } = setup();
  assert.deepEqual(M.readPeople(s), []);
});

test("working days skip weekends across calendar years", () => {
  assert.equal(M.addWorkingDays("2026-12-25", 1), "2026-12-28");
  assert.equal(M.addWorkingDays("2026-12-26", 1), "2026-12-28");
  assert.equal(M.addWorkingDays("2026-12-31", 2), "2027-01-04");
});

test("delegation details preserve other metadata and survive a rebuild", async () => {
  const { s, files } = setup();
  files.set(defaults.people + "/Bartosz Pater.md", "# Bartosz");
  await s.capture("Review test plan");
  await s.route(s.items[0], "single", "Review test plan", 1, []);
  const current = () => s.kanbanItems.find((p) => p.single);
  const p = current();
  await s.task(p, p.title, p.tasks[0], 1);
  const original = {
    area: null, owner: "Bartosz Pater", follow: "2026-12-24",
    booking: "2026-12-28", start: "09:00", end: "10:00", url: "https://example.test/event",
    contacts: ["2026-12-23", "2026-12-24"],
  };
  await s.plan.setDetail(current(), current().tasks[0], original);
  assert.equal(M.knownPeople(s)[0].label, "Bartosz Pater");
  assert.equal(current().tasks[0].detail.owner, "Bartosz Pater");
  const detail = M.delegationDetail(original, {
    owner: M.ownerValue(s, "@Bartosz", p.path), reason: "Sign-off", follow: original.follow,
  }, true, true, "2026-12-24");
  assert.deepEqual(detail, {
    ...original, owner: "[[Bartosz Pater]]", reason: "Sign-off", since: "2026-12-24", follow: "2026-12-29",
  });
  assert.deepEqual(M.delegationDetail(detail, {}, true, true, "2026-12-25").contacts, [
    "2026-12-23", "2026-12-24", "2026-12-25",
  ]);
  await s.plan.setDetail(current(), current().tasks[0], detail);
  await rebuildFromFiles(s, files);
  assert.deepEqual(current().tasks[0].detail, detail);
  await s.task(current(), p.title, current().tasks[0], 4);
  assert.equal(current().tasks[0].detail.follow, detail.follow);
  await s.task(current(), p.title, current().tasks[0], 3);
  assert.equal(current().tasks[0].detail.follow, undefined);
  assert.deepEqual(current().tasks[0].detail.contacts, detail.contacts);
});

test("today shows each open task once in the first matching section", async () => {
  const { s } = setup();
  const day = "2026-12-23";
  const make = async (title, q, lane, follow, scheduled) => {
    const { id } = await add(s, title, q, [title]);
    const current = () => s.workItems.find((p) => p.id === id);
    await s.task(current(), title, current().tasks[0], lane);
    if (follow) await s.plan.setDetail(current(), current().tasks[0], { follow });
    if (scheduled)
      await s.plan.choose(current(), current().tasks[0], week(scheduled), { day: scheduled });
  };
  await make("Due and scheduled", 1, 1, day, day);
  await make("Due since last week", 3, 4, "2026-12-18");
  await make("Due and higher priority", 0, 4, day);
  await make("Doing and scheduled", 2, 3, undefined, day);
  await make("Doing and overdue", 2, 3, undefined, "2026-12-21");
  await make("Doing without a plan", 2, 3);
  await make("Waiting for later", 2, 4, "2026-12-24");
  await make("Done", 2, 5);
  assert.deepEqual(M.todaySections(s, day).map(({ title, tasks }) => [
    title, tasks.map(({ t }) => t.title),
  ]), [
    ["Follow-ups due", ["Due since last week", "Due and higher priority", "Due and scheduled"]],
    ["Today", ["Doing and scheduled"]],
    ["Overdue", ["Doing and overdue"]],
    ["In progress", ["Doing without a plan"]],
  ]);
  assert.deepEqual(M.todaySections(s, day, "scheduled").map(({ tasks }) => tasks.length), [1, 1, 0, 0]);
});

test("1:1 mentions resolve exact Unicode names, aliases, links and @tokens", () => {
  const index = M.peopleIndex([
    { path: "EMOS/People/Łukasz Sikora.md", aliases: ["Łuk", "L.S."] },
    { path: "EMOS/People/Bartosz Pater.md", aliases: [] },
  ]);
  const person = M.resolvePerson("Łukasz Sikora", index);
  for (const text of [
    "Ask [[EMOS/People/Łukasz Sikora#Agenda|Ł.]] about this",
    "Ask (@Łukasz_Sikora) about this",
    "Ask @Łukasz about this",
    "ŁUKASZ SIKORA agreed",
    "Ask Łuk and L.S. again",
  ]) assert.equal(M.personMention(text, person, index), true, text);
  for (const text of [
    "Łukasz agreed", "xŁukasz Sikora", "Łukasz Sikora2", "Łukaszek",
    "L.S.@company.com", "Łuk@company.com", "name@Łuk.com", "name@company.com",
    "[[Some Other Person|Łuk]]", "x@Łukasz",
  ]) assert.equal(M.personMention(text, person, index), false, text);
  assert.equal(M.personMention("Bartosz agreed", M.resolvePerson("Bartosz Pater", index), index), false);
});

test("1:1 prep combines read-only notes, owned tasks and completion history", async () => {
  const { s, files } = setup();
  const day = M.today(), since = M.shift(day, -14), recent = M.shift(day, -2);
  const old = M.shift(since, -1), future = M.shift(day, 1);
  const index = M.peopleIndex([
    { path: "EMOS/People/Joanna Milczarska.md", aliases: ["Joanna"] },
    { path: "EMOS/People/Marek Kuzmicki.md", aliases: ["Marek"] },
  ]);
  const joanna = M.resolvePerson("Joanna", index);
  const personNote = "---\ntitle: ignored\n---\n- [ ] Ask about budget\n  - [ ] Nested\n- [x] Done\n```\n- [ ] Example\n```\n- [ ] Second item";
  assert.deepEqual(M.personOpenItems(personNote), ["Ask about budget", "Second item"]);
  const { id } = await add(s, "Checkout reliability", 0, [
    "Review test plan", "Follow up on rollout", "Assign alert owners", "Feedback for [[Joanna Milczarska]]",
    "Blocked with Joanna", "Undated action", "An old completion",
  ]);
  const project = () => s.workItems.find((p) => p.id === id);
  const assign = (i, detail) => s.plan.setDetail(project(), project().tasks[i], detail);
  await assign(0, { owner: "Joanna", follow: day, reason: "Sign-off" });
  await assign(1, { owner: "[[Joanna Milczarska]]", follow: recent });
  await assign(2, { owner: "Joanna Milczarska" });
  await assign(4, { owner: "Marek" });
  await assign(5, { owner: "@Joanna" });
  await assign(6, { owner: "@Joanna" });
  for (const i of [2, 6])
    await s.task(project(), project().tasks[i].title, project().tasks[i], 5);
  for (const records of s.plan.events.values())
    for (const result of records)
      if (result.title === "An old completion") result.at = old;
  const p = project();
  const projectText = [
    [old, "Joanna old discussion"],
    [recent, "Joanna confirmed the environment is ready."],
    [future, "Joanna future discussion"],
  ].reduce((raw, [date, text]) => M.projectNote(raw, date, "- " + text), p.raw);
  files.set(p.path, projectText);
  await s.refresh(p.path);
  s.items = [{ at: since, text: "- Remind Joanna about the conference" }];
  const weeklyNotes = [{
    path: "EMOS/Weeks/" + week(day) + ".md",
    raw: "## Inbox Brain Dump\n### " + recent + "\n- Weekly with @Joanna\n" +
      "## Other\n### " + recent + "\n- Outside section with Joanna",
  }];
  const before = [...files];
  const text = M.oneOnOnePrep(s, joanna, since, day, { index, personNote, weeklyNotes });
  assert.match(text, /^## 1:1 · \[\[Joanna Milczarska\]\]/);
  assert.match(text, /- Ask about budget\n- Second item/);
  assert(text.indexOf("Follow up on rollout") < text.indexOf("Review test plan"));
  assert(text.indexOf("Review test plan") < text.indexOf("Undated action"));
  assert.match(text, /Checkout reliability#\^emos-[\w-]+\|Review test plan\]\] · Checkout reliability · TODO · follow up [\d-]+ · waiting for: Sign-off/);
  assert.match(text, /### To discuss[\s\S]*Feedback for Joanna Milczarska[\s\S]*Blocked with Joanna/);
  assert.match(text, /### Done since [\d-]+\n- Assign alert owners/);
  assert.match(text, /Joanna confirmed the environment is ready/);
  assert.match(text, /Weekly with @Joanna/);
  assert.match(text, /Remind Joanna about the conference/);
  assert.doesNotMatch(text, /old discussion|future discussion|Outside section|old completion/);
  assert.deepEqual([...files], before);
  const nobody = M.resolvePerson("Nobody", index);
  assert.equal(M.oneOnOnePrep(s, nobody, since, day, { index }),
    "## 1:1 · Nobody · " + day + "\n\nNothing tracked for this person since " + since + ".");
  assert.equal(M.oneOnOneSince({}, joanna.key, day), since);
  assert.equal(M.oneOnOneSince({ [joanna.key]: recent }, joanna.key, day), recent);
});

test("bulk carry-over journals two week files and leaves completed and missing references", async () => {
  const { s, files } = setup();
  const p = await add(s, "Weekly review", 0, ["Unfinished A", "Done", "Unfinished B", "Missing", "Already next week"]);
  const [a, done, b, missing, existing] = p.tasks;
  const w = "2026-W53", next = "2027-W01";
  for (const t of [a, done, b, missing])
    await s.plan.choose(p, t, w, { day: "2026-12-30" });
  await s.plan.choose(p, existing, next, { day: "2027-01-05" });
  await s.task(p, done.title, done, 5);
  const updated = s.active[0];
  files.set(p.path, updated.raw.split("\n").filter((line) => !line.includes("^emos-" + missing.id)).join("\n"));
  await s.refresh(p.path);
  assert.throws(() => M.checkWeekFinished(s, s.plan.get(w)), /unfinished/);
  const writes = [];
  s.save = async () => { if (s.data.pending) writes.push(s.data.pending); };
  await s.plan.carryOver(w);
  assert.equal(new Set(writes).size, 1);
  assert(writes[0].operation);
  assert.deepEqual(writes[0].writes.map((write) => write.path),
    [s.plan.path("weeks/" + next), s.plan.path("weeks/" + w)]);
  assert.deepEqual(s.plan.get(w).items.map((i) => i.taskId), [done.id, missing.id]);
  assert.deepEqual(s.plan.get(w).changes.map(({ item, to }) => [item.taskId, item.day, to]),
    [[a.id, "2026-12-30", next], [b.id, "2026-12-30", next]]);
  assert.deepEqual(s.plan.get(next).items.map((i) => [i.taskId, i.day]),
    [[existing.id, "2027-01-05"], [a.id, ""], [b.id, ""]]);
  await rebuildFromFiles(s, files);
  assert.equal(s.plan.get(w).changes.length, 2);
  assert.equal(s.plan.get(next).items.length, 3);
  assert.throws(() => M.checkWeekFinished(s, s.plan.get(w)), /unfinished/);
  const withoutMissing = { ...s.plan.get(w), items: s.plan.get(w).items.filter((i) => i.taskId !== missing.id) };
  await s.plan.save(withoutMissing);
  M.checkWeekFinished(s, withoutMissing);
  await s.plan.save({ ...withoutMissing, closed: M.stamp(), report: M.report(s.plan, M.weekStart(w)) });
  assert(s.plan.get(w).closed);
});

test("bulk carry-over refuses a closed destination without editing either week", async () => {
  const { s, files } = setup();
  const p = await add(s);
  const w = "2026-W52", next = "2026-W53";
  await s.plan.choose(p, p.tasks[0], w, { day: "" });
  await s.plan.save({ ...s.plan.get(next), closed: M.stamp(), report: { results: [] } });
  const before = [...files];
  await assert.rejects(s.plan.carryOver(w), /Next week 2026-W53 is closed/);
  assert.deepEqual([...files], before);
});

test("attention finds only open waiting tasks without follow-up", async () => {
  const { s } = setup();
  const p = await add(s, "Review", 0, ["Waiting", "Has date", "Done", "Doing"]);
  for (const [i, lane] of [1, 4, 5, 3].entries()) {
    const current = s.active[0];
    await s.task(current, current.tasks[i].title, current.tasks[i], lane);
  }
  const current = s.active[0];
  await s.plan.setDetail(current, current.tasks[1], { follow: "2026-12-20" });
  assert.deepEqual(M.attention(s, "2026-12-22").waiting.map(({ t }) => t.id), [p.tasks[0].id]);
});

test("attention flags active projects with no open tasks", async () => {
  const { s } = setup();
  const empty = await add(s, "Empty", 0, []);
  const done = await add(s, "Done", 1, ["Complete"]);
  await s.task(done, "Complete", done.tasks[0], 5);
  const closed = await add(s, "Closed", 2, []);
  await s.close(closed);
  await add(s, "Has next action", 3);
  assert.deepEqual(M.attention(s, "2026-12-22").projects.map(({ id }) => id), [empty.id, done.id]);
});

test("attention counts inbox items strictly older than three local days", () => {
  const { s } = setup();
  s.items = ["2026-12-18", "2026-12-19", "2026-12-02", "2026-12-20"]
    .map((date) => ({ at: date + "T23:59:00+01:00" }));
  assert.deepEqual(M.attention(s, "2026-12-22").oldInbox, { count: 2, oldest: "2026-12-02" });
});

test("@ capture finds the first Unicode token or wiki link and skips email addresses", () => {
  for (const [text, owner] of [
    ["@Joanna, review @Ola", "@Joanna"],
    ["Discuss (@Łukasz.)", "@Łukasz"],
    ["Ask @Bartosz_Pater: soon", "@Bartosz_Pater"],
    ["@[[EMOS/People/Joanna Milczarska#Notes|Joanna]] review", "@[[EMOS/People/Joanna Milczarska#Notes|Joanna]]"],
    ["bartosz@fluke.com and @Ola", "@Ola"],
    ["bartosz@fluke.com", undefined],
    ["No owner", undefined],
  ]) assert.equal(M.ownerFromText(text), owner);
});

test("routing tagged standalone tasks uses configured delegated roles and keeps the original title", async () => {
  const { s, files } = setup();
  const people = defaults.people;
  files.set(people + "/Joanna Milczarska.md", "# Joanna");
  files.set(people + "/Łukasz Bąk.md", "# Łukasz");
  const id = "column-" + "c".repeat(32);
  s.data.config = {
    ...defaults, columns: [{ id, name: "Assigned" }, ...defaults.columns],
    roles: { ...defaults.roles, [id]: "Delegated" },
  };
  const day = M.today();
  const inputs = [
    ["@Joanna review test plan", "[[Joanna Milczarska]]"],
    ["@Nobody ask about budget", "@Nobody"],
    ["@[[Joanna Milczarska]] review handover", "[[Joanna Milczarska]]"],
    ["@Łukasz review test plan", "[[Łukasz Bąk]]"],
    ["Email joanna@example.com", undefined],
  ];
  for (const [title, owner] of inputs) {
    await s.capture("- " + title);
    await s.route(s.items[0], "single", title, 1, []);
    const { tasks: [t] } = s.kanbanItems.find((p) => p.title === title);
    assert.equal(t.lane, owner ? id : 0);
    assert.equal(t.title, title);
    assert.equal(t.detail?.owner, owner);
    assert.equal(t.detail?.follow, owner ? M.addWorkingDays(day, 3) : undefined);
  }
  await s.capture("- @Joanna wait for a reply");
  await s.route(s.items[0], "single", "@Joanna wait for a reply", 1, [], undefined, "", {
    owner: "", follow: "",
  });
  assert.equal(s.kanbanItems.find((p) => p.title.endsWith("wait for a reply")).tasks[0].detail, undefined);
  await s.capture("- @Joanna optional follow-up");
  await s.route(s.items[0], "single", "@Joanna optional follow-up", 1, [], undefined, "", {
    owner: "@Joanna", follow: "",
  });
  const explicit = s.kanbanItems.find((p) => p.title.endsWith("optional follow-up")).tasks[0];
  assert.equal(explicit.detail.owner, "[[Joanna Milczarska]]");
  assert.equal(explicit.detail.follow, undefined);
  s.data.config = { ...s.c, roles: {} };
  await s.capture("- @Joanna no delegated column");
  await s.route(s.items[0], "single", "@Joanna no delegated column", 1, []);
  const fallback = s.kanbanItems.find((p) => p.title.endsWith("no delegated column")).tasks[0];
  assert.equal(fallback.lane, 0);
  assert.equal(fallback.detail.owner, "[[Joanna Milczarska]]");
  await rebuildFromFiles(s, files);
  assert.equal(s.kanbanItems.find((p) => p.title === inputs[0][0]).tasks[0].detail.owner, inputs[0][1]);
});

test("project creation and append delegate each open tagged task and retain completed owners", async () => {
  const { s, files } = setup();
  files.set(defaults.people + "/Ola.md", "# Ola");
  files.set(defaults.people + "/Joanna Milczarska.md", "# Joanna");
  const p = await add(s, "Mixed project", 1, [
    "@Joanna review", "Ordinary task", "[x] @Ola done", "Write to ola@example.com",
  ]);
  assert.deepEqual(p.tasks.map((t) => [t.title, t.lane, t.done, t.detail?.owner]), [
    ["@Joanna review", 1, false, "[[Joanna Milczarska]]"],
    ["Ordinary task", 0, false, undefined],
    ["@Ola done", 0, true, "[[Ola]]"],
    ["Write to ola@example.com", 0, false, undefined],
  ]);
  assert.equal(p.tasks[2].detail.follow, undefined);
  await s.capture("- @[[Ola]] prepare agenda");
  await s.route(s.items[0], "add", "@[[Ola]] prepare agenda", 0, [], p);
  let current = s.active[0];
  assert.equal(current.tasks[4].detail.owner, "[[Ola]]");
  assert.equal(current.tasks[4].lane, 1);
  await s.capture("- Notes\n  - [ ] @Ola first\n  - [x] @Joanna second");
  await s.route(s.items[0], "add", "Notes", 0, ["@Ola first", "[x] @Joanna second"], current);
  current = s.active[0];
  assert.deepEqual(current.tasks.slice(-2).map((t) => [t.lane, t.done, t.detail.owner]), [
    [1, false, "[[Ola]]"], [0, true, "[[Joanna Milczarska]]"],
  ]);
});

test("delegated route recovers from interrupted source cleanup without losing owner metadata", async () => {
  const { s, files } = setup();
  files.set(defaults.people + "/Joanna Milczarska.md", "---\naliases: [Joanna]\n---\n# Joanna");
  await s.capture("- @Joanna review test plan");
  const source = s.items[0];
  const process = s.vault.process;
  s.vault.process = (file, edit) => {
    if (file.path === defaults.inbox && files.has(s.tasksPath)) throw Error("offline");
    process(file, edit);
  };
  await assert.rejects(s.route(source, "single", "@Joanna review test plan", 1, []), /offline/);
  const journal = structuredClone(s.data.pending);
  assert.equal(journal.writes.length, 1);
  assert.match(journal.writes[0].after, /Owner: \[\[Joanna Milczarska\]\]/);
  assert.equal(s.items.length, 1);
  const restarted = setup();
  for (const [path, content] of files) restarted.files.set(path, content);
  restarted.s.data.pending = journal;
  restarted.s.data.inboxIndex = structuredClone(s.data.inboxIndex);
  await rebuildFromFiles(restarted.s, restarted.files);
  await restarted.s.resume();
  assert.equal(restarted.s.data.pending, undefined);
  assert.equal(restarted.s.items.length, 0);
  const [{ p, t }] = M.todaySections(restarted.s, M.addWorkingDays(M.today(), 3))[0].tasks;
  assert.equal(p.q, 1);
  assert.equal(t.id, source.id);
  assert.equal(t.lane, 1);
  assert.equal(t.detail.owner, "[[Joanna Milczarska]]");
});

test("people files cannot be created or changed by Store writes", async () => {
  const { s, files } = setup();
  const path = defaults.people + "/Joanna.md";
  await assert.rejects(s.ensure(path), /read-only/);
  await assert.rejects(s.write({ path, before: null, after: "# Joanna" }), /read-only/);
  files.set(path, "# Joanna");
  await assert.rejects(s.write({ path, before: "# Joanna", after: "Edited" }), /read-only/);
  assert.equal(files.get(path), "# Joanna");
});

test("clearing delegation fields shadows legacy details through migration", async () => {
  const { s } = setup();
  const p = await add(s, "Old metadata", 0, ["Confirm escalation"]);
  const t = p.tasks[0];
  const key = "tasks/" + p.id;
  await s.write(s.plan.write(key, {
    tasks: { [t.id]: { owner: "Joanna", reason: "Sign-off", follow: "2026-12-22" } },
  }));
  assert.equal(s.plan.detail(p, t).owner, "Joanna");
  await s.plan.setDetail(p, t, { owner: undefined, reason: undefined, follow: undefined });
  const current = () => s.workItems.find((item) => item.id === p.id);
  assert.equal(s.plan.detail(current(), current().tasks[0]).owner, "");
  await s.plan.migrateTaskDetails();
  assert.deepEqual(current().tasks[0].detail, { owner: "", reason: "", follow: "" });
});

test("capture through follow-up, 1:1, and Friday review survives reindexing", async () => {
  const { s, files } = setup();
  const joannaPath = defaults.people + "/Joanna Milczarska.md";
  const marekPath = defaults.people + "/Marek Kuzmicki.md";
  files.set(joannaPath, "- [ ] Ask about conference budget");
  files.set(marekPath, "# Marek");
  files.set(defaults.people + "/Adrianna.md", "# Adrianna");
  s.app.metadataCache = {
    getFileCache: (file) => file.path === joannaPath ? { frontmatter: { aliases: ["Jo"] } } : undefined,
    getFirstLinkpathDest: (link) => [joannaPath, marekPath]
      .map((path) => ({ path })).find((file) => file.path.endsWith("/" + link + ".md")),
    fileToLinktext: (file) => file.path.split("/").at(-1).slice(0, -3),
  };
  await s.capture("- @Joanna review test plan for 3.2\n- Agree on escalation owner");
  const [review, escalation] = s.items;
  await s.route(review, "single", M.outline(review.text).title, 1, []);
  await s.route(escalation, "single", M.outline(escalation.text).title, 1, []);
  const locate = (id) => {
    const p = s.kanbanItems.find((item) => item.tasks.some((task) => task.id === id));
    return { p, t: p.tasks.find((task) => task.id === id) };
  };
  const day = M.today(), due = M.addWorkingDays(day, 3), w = week(day);
  let { p, t } = locate(escalation.id);
  await s.task(p, t.title, t, 4);
  ({ p, t } = locate(escalation.id));
  await s.plan.setDetail(p, t, M.delegationDetail(s.plan.detail(p, t), {
    owner: M.ownerValue(s, "Marek", p.path), reason: "Decision", follow: due,
  }, true, false, day));
  assert.deepEqual(new Set(M.todaySections(s, due)[0].tasks.map(({ t }) => t.id)),
    new Set([review.id, escalation.id]));
  ({ p, t } = locate(review.id));
  await s.plan.setDetail(p, t, M.delegationDetail(s.plan.detail(p, t), {
    follow: due,
  }, true, true, due));
  ({ p, t } = locate(review.id));
  assert.equal(s.plan.detail(p, t).follow, M.addWorkingDays(due, 3));
  assert.deepEqual(s.plan.detail(p, t).contacts, [due]);
  assert.equal(M.todaySections(s, due)[0].tasks.length, 1);
  const index = M.readPeople(s);
  const joanna = M.resolvePerson("Jo", index);
  const prep = M.oneOnOnePrep(s, joanna, M.shift(day, -14), due, {
    index, personNote: await s.read(joannaPath),
  });
  assert.match(prep, /Ask about conference budget/);
  assert.match(prep, /@Joanna review test plan for 3.2/);
  await add(s, "No next action", 0, []);
  assert.equal(M.attention(s, day).projects[0].title, "No next action");
  for (const id of [review.id, escalation.id]) {
    const { p, t } = locate(id);
    await s.plan.choose(p, t, w, { day });
  }
  await s.plan.carryOver(w);
  M.checkWeekFinished(s, s.plan.get(w));
  await s.plan.save({ ...s.plan.get(w), closed: M.stamp(), report: M.report(s.plan, M.weekStart(w)) });
  await rebuildFromFiles(s, files);
  assert(s.plan.get(w).closed);
  assert.equal(s.plan.get(week(M.shift(M.weekStart(w), 7))).items.length, 2);
  assert.equal(locate(review.id).t.detail.owner, "[[Joanna Milczarska]]");
  assert.equal(locate(escalation.id).t.detail.owner, "[[Marek Kuzmicki]]");
});

test("1:1 log creates the section or appends within it and keeps Markdown heading levels", async () => {
  const { s, files } = setup();
  const path = defaults.people + "/Bartosz Pater.md";
  const agenda = "## 1:1 · 2026-12-22\n\n### Waiting on Bartosz\n- Review the error";
  await assert.rejects(s.logOneOnOne(path, agenda), /not found/);
  files.set(path, "# Bartosz\r\n");
  await s.logOneOnOne(path, agenda);
  assert.equal(files.get(path), "# Bartosz\r\n\r\n## Log\r\n\r\n### 1:1 · 2026-12-22\r\n\r\n#### Waiting on Bartosz\r\n- Review the error\r\n");
  files.set(path, "# Bartosz\n\n## Log\n\n### Previous\n- Old item\n\n## Notes\n- Keep this\n");
  await s.logOneOnOne(path, agenda);
  assert.equal(files.get(path),
    "# Bartosz\n\n## Log\n\n### Previous\n- Old item\n\n### 1:1 · 2026-12-22\n\n#### Waiting on Bartosz\n- Review the error\n\n## Notes\n- Keep this\n");
  assert.equal(s.data.pending, undefined);
});
