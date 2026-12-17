import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const result = await build({
  stdin: {
    contents:
      "export * from './src/store'; export * from './src/rapid-log'; export * from './src/model'; export * from './src/recovery'; export * from './src/migrations'",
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
            'export class Modal{};export class TFile{};export class TFolder{};export class MarkdownView{};export class Notice{};export const normalizePath=x=>x;export const parseYaml=s=>Object.fromEntries(s.split("\\n").map(line=>{const [key,...v]=line.split(": ");const raw=v.join(": ").trim();try{return [key,JSON.parse(raw)]}catch{return [key,raw]}}))',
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
    getAbstractFileByPath: () => true,
    create: (p, v) => {
      assert(!files.has(p));
      files.set(p, v);
    },
    process: (f, fn) => files.set(f.path, fn(files.get(f.path))),
  };
  const s = new Store(
    { vault, workspace: { getLeavesOfType: () => [] } },
    { config: defaults },
    async () => {},
  );
  s.ready = true;
  return { s, files };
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
    if (f.path === defaults.inbox && files.get(path).includes(e.id))
      throw Error("offline");
    process(f, fn);
  };
  await assert.rejects(s.route(e, "week", "", 0, []));
  assert(s.data.pending);
  assert(files.get(path).includes(e.id));
  assert(files.get(defaults.inbox).includes("emos:pending"));
  assert.equal(s.items.length, 1);
  s.vault.process = process;
  await s.resume();
  assert.equal(s.items.length, 0);
  assert.equal(files.get(path).split(e.id).length, 2);
  assert(files.get(path).startsWith("---\nkey: x\n---\nOpis"));
  assert.throws(() => weekly(files.get(path), e));
});
test("new single task and append from Inbox", async () => {
  const { s } = setup();
  await s.capture("Zamówić toner");
  await s.route(s.items[0], "single", "Zamówić toner", 2, []);
  const p = s.active[0];
  assert.equal(p.tasks.length, 1);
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
  files.set(path, p.raw.replace(M.end, ""));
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
test("raw inbox import keeps unrelated content", async () => {
  const { s, files } = setup();
  files.set(defaults.inbox, "# Inbox Brain Dump\n\nJeden\nDwa");
  await s.refresh(defaults.inbox);
  await s.importText("Jeden");
  assert.equal(s.items[0].text, "Jeden");
  assert.equal(s.rest, "Dwa");
});
test("manual checkbox and code samples", async () => {
  const { s, files } = setup();
  const p = await add(s);
  files.set(
    p.path,
    p.raw
      .replace(M.end, "- [ ] Nowe\n" + M.end)
      .replace("## Notes", "## Notes\n~~~\n" + M.end + "\n~~~"),
  );
  await s.refresh(p.path);
  const updated = s.active[0];
  assert.equal(updated.tasks.length, 3);
  await s.task(updated, "Nowe", updated.tasks[2], 3);
  assert(s.active[0].tasks[2].id);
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
  assert.equal(restarted.active.length, 1);
  assert.equal(restarted.active[0].tasks.length, 1);
  assert.equal(restarted.active[0].q, 2);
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
  assert.equal(s.projects.length, 1);
  await assert.rejects(s.resume());
  await s.discard();
  assert.equal(s.items[0].text, "Edit");
  assert.equal(s.projects[0].title, "Idea");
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
  assert.equal(s.active.length, 1);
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
  assert.equal(s.active.length, 2);
  assert.equal(s.active[1].tasks[0].title, "Approve invoices");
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
  assert.equal(s.items[1].at, e.at);
  assert.equal(s.items[2].id, last.id);
  assert.equal(
    files.get(defaults.inbox).replaceAll("\r\n", "").includes("\n"),
    false,
  );
});
test("keyboard commands continue, indent, outdent and exit lists", () => {
  const change = (text, action, start = text.length, end = start) => {
    const edit = M.listEdit(text, start, end, action);
    return edit
      ? text.slice(0, edit.from) + edit.text + text.slice(edit.to)
      : text;
  };
  assert.equal(change("- Note", "continue"), "- Note\n- ");
  assert.equal(change("  - [x] Done", "continue"), "  - [x] Done\n  - [ ] ");
  assert.equal(change("- ", "indent"), "  - ");
  assert.equal(change("  - ", "task"), "  - [ ] ");
  assert.equal(change("  - [ ] ", "continue"), "- [ ] ");
  assert.equal(change("- [ ] ", "continue"), "");
  assert.equal(change("- A\n- B", "indent", 0, 7), "  - A\n  - B");
  assert.equal(change("  - Child", "outdent"), "- Child");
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
