import { Notice, type Plugin } from "obsidian";
import { check, fields, linesOf, uid, visible, type Project } from "./model";
import type { Store, Write } from "./store";
import { comparison } from "./recovery-ui";
import { btn, dialog } from "./forms";

// Only change the two headings at the template boundaries. User-authored
// headings inside the note and examples in code fences must survive unchanged.
export function upgrade(p: Project) {
  const front = p.raw.split(/\r?\n---\r?\n/, 1)[0]!;
  if (!/^emos_schema:\s*1\s*(?:#.*)?$/m.test(front)) return p.raw;
  return linesOf(fields(p.raw, { emos_schema: "2" }), (lines) => {
    const body = visible(lines);
    const title = body.findIndex(
      (l, i) => i > front.split(/\r?\n/).length && l.startsWith("# "),
    );
    let note = title + 1,
      tasks = p.first;
    while (note < p.first && !lines[note]!.trim()) note++;
    while (tasks > title && !/^## (Tasks|Zadania)[ \t]*$/.test(body[tasks]!)) tasks--;
    if (title >= 0 && body[note] === "## Notatka") lines[note] = "## Notes";
    if (body[tasks] === "## Zadania") lines[tasks] = "## Tasks";
  });
}
export async function planUpgrade(s: Store, undo = false) {
  s.guard();
  const changes: Write[] = [];
  if (!undo) {
    for (const p of s.projects) {
      const after = upgrade(p);
      if (after === p.raw) continue;
      s.decode(p.path, after);
      changes.push({ path: p.path, before: p.raw, after });
    }
  } else {
    const path = s.data.migration;
    check(
      path && /^EMOS\/Backups\/[\w-]+\/schema.json$/.test(path),
      "No schema backup",
    );
    const raw = await s.read(path);
    check(raw, "Missing backup file");
    for (const w of JSON.parse(raw) as Write[]) {
      const id = s.decode(w.path, w.after).id;
      const p = s.projects.find((x) => x.id === id);
      check(
        p && p.raw === w.after && w.before,
        "Project changed since migration. Review " +
          w.path +
          " before restoring.",
      );
      const old = s.decode(w.path, w.before);
      check(
        old.id === p.id && upgrade(old) === p.raw,
        "Unexpected backup content",
      );
      changes.push({ path: p.path, before: w.after, after: w.before });
    }
  }
  return changes;
}
export async function applyUpgrade(s: Store, changes: Write[], undo: boolean) {
  s.guard();
  for (const w of changes)
    check(
      w.before === (await s.read(w.path)),
      "Project changed. Review " + w.path,
    );
  if (!undo) {
    const path = "EMOS/Backups/" + uid() + "/schema.json";
    await s.ensure(path);
    await s.vault.create(path, JSON.stringify(changes, null, 2));
    s.data.migration = path;
  }
  await s.start({ writes: changes });
}
export function registerMigrations(plugin: Plugin, s: Store) {
  for (const undo of [false, true]) {
    const name = undo
      ? "Restore pre-upgrade projects"
      : "Upgrade legacy projects to English headings";
    plugin.addCommand({
      id: undo ? "restore-schema" : "upgrade-schema",
      name,
      callback: () =>
        s.action(async () => {
          const changes = await planUpgrade(s, undo);
          if (!changes.length) {
            new Notice("No projects need changes.");
            return;
          }
          const modal = dialog(s.app, name);
          modal.contentEl.createDiv({
            text: undo
              ? "Restore unchanged projects from the last backup."
              : "A backup will be saved before updating project templates. Existing folders and note content will stay in place.",
          });
          for (const w of changes) {
            modal.contentEl.createEl("h4", { text: w.path });
            comparison(modal.contentEl, w.before!, w.after);
          }
          btn(modal.contentEl, "Cancel", () => modal.close());
          btn(
            modal.contentEl,
            "Apply changes",
            () => {
              modal.close();
              s.action(async () => {
                await applyUpgrade(s, changes, undo);
                new Notice("Projects updated");
              });
            },
            "mod-cta",
          );
        }),
    });
  }
}
