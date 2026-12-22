import { areaFilePath } from "./planning";
import { App, MarkdownView, normalizePath, parseYaml } from "obsidian";
import { parse, check } from "./model";
import type { Write, Config } from "./store";
export abstract class Repository {
  constructor(public app: App) {}
  abstract get c(): Config;
  abstract refresh(path: string): Promise<void>;
  alive = true;
  get vault() {
    return this.app.vault;
  }
  file(path: string) {
    return this.vault.getFileByPath(path);
  }
  async read(path: string) {
    const f = this.file(path);
    return f ? await this.vault.read(f) : null;
  }
  decode(path: string, raw: string) {
    return parse(path, raw, (s) => parseYaml(s) as Record<string, unknown>);
  }
  private writable(path: string) {
    check(path !== this.c.people && !path.startsWith(this.c.people + "/"), "The people folder is read-only");
  }
  async ensure(path: string) {
    this.writable(path);
    let dir = "";
    for (const part of path.split("/").slice(0, -1)) {
      dir = dir ? dir + "/" + part : part;
      if (!this.vault.getAbstractFileByPath(dir))
        await this.vault.createFolder(dir);
    }
  }
  async write({ path, before, after, removeArea, retireProject, personLog }: Write) {
    if (personLog)
      check(path.startsWith(this.c.people + "/") && before !== null && !removeArea && !retireProject,
        "Expected an existing person note");
    else this.writable(path);
    check(
      this.alive &&
        normalizePath(path) === path &&
        path.endsWith(".md") &&
        !path.split("/").some((x) => x.startsWith(".")),
      "Invalid path",
    );
    const f = this.file(path);
    const conflict = "File changed. Check " + path;
    if (removeArea || retireProject) {
      check(
        (removeArea
          ? areaFilePath(this.c.areasFolder, path)
          : path.startsWith(this.c.projects + "/") &&
            before !== null &&
            this.decode(path, before).id === retireProject) &&
          path.endsWith(".md") &&
          f &&
          before !== null &&
          (await this.read(path)) === before,
        conflict,
      );
      await this.app.fileManager.trashFile(f);
      check(!this.file(path), "Could not remove " + path);
      await this.refresh(path);
      return;
    }
    if (before === null) {
      check(!f, conflict);
      await this.ensure(path);
      await this.vault.create(path, after);
    } else {
      check(f, conflict);
      const editors = this.app.workspace
        .getLeavesOfType("markdown")
        .map((l) => l.view)
        .filter(
          (v): v is MarkdownView =>
            v instanceof MarkdownView &&
            v.file?.path === path &&
            v.getMode() === "source",
        );
      if (editors.length) {
        check(
          editors.every(
            (v) =>
              v.editor.getValue().replace(/\r\n/g, "\n") ===
              before.replace(/\r\n/g, "\n"),
          ) && (await this.read(path)) === before,
          conflict,
        );
        const view = editors[0]!,
          ed = view.editor;
        check(
          editors.every(
            (v) =>
              v.editor.getValue().replace(/\r\n/g, "\n") ===
              before.replace(/\r\n/g, "\n"),
          ),
          conflict,
        );
        const old = ed.getValue(),
          next = after.replace(/\r\n/g, "\n");
        let i = 0,
          k = 0;
        while (i < old.length && old[i] === next[i]) i++;
        while (
          k < Math.min(old.length, next.length) - i &&
          old[old.length - k - 1] === next[next.length - k - 1]
        )
          k++;
        ed.transaction({
          changes: [
            {
              from: ed.offsetToPos(i),
              to: ed.offsetToPos(old.length - k),
              text: next.slice(i, next.length - k),
            },
          ],
        });
        await view.save();
      } else
        await this.vault.process(f, (raw) => {
          check(raw === before, conflict);
          return after;
        });
    }
    check(
      (await this.read(path))?.replace(/\r\n/g, "\n") ===
        after.replace(/\r\n/g, "\n"),
      "Could not verify the saved file " + path,
    );
    await this.refresh(path);
  }
  relocate(text: string, path: string, source = this.c.inbox) {
    if (!this.app.metadataCache) return text;
    const destination = (link: string) => {
      if (!link || link.startsWith("#") || /^(?:\w+:|\/)/.test(link))
        return link;
      const [ref, ...hash] = link.split("#");
      let key: string;
      try {
        key = decodeURIComponent(ref!);
      } catch {
        return link;
      }
      const target = this.app.metadataCache.getFirstLinkpathDest(key, source);
      if (
        !target ||
        this.app.metadataCache.getFirstLinkpathDest(key, path) === target
      )
        return link;
      return target.path + (hash.length ? "#" + hash.join("#") : "");
    };
    return text
      .split(/(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]*\x60)/)
      .map((chunk, i) =>
        i % 2
          ? chunk
          : chunk
              .replace(
                /\[\[([^\]|\n]+)(\|[^\]\n]*)?\]\]/g,
                (_, link: string, alias?: string) =>
                  "[[" + destination(link) + (alias ?? "") + "]]",
              )
              .replace(/\]\(([^)\s]+)\)/g, (_, link: string) => {
                const to = destination(link);
                if (to === link) return "](" + link + ")";
                const from = path.split("/").slice(0, -1),
                  parts = to.split("/");
                while (from.length && from[0] === parts[0]) {
                  from.shift();
                  parts.shift();
                }
                return (
                  "](" +
                  "../".repeat(from.length) +
                  parts.join("/").replace(/ /g, "%20") +
                  ")"
                );
              }),
      )
      .join("");
  }
}
