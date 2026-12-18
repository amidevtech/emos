import { registerInbox, syncInbox } from "./native-inbox";
import { Plugin, Notice } from "obsidian";
import { Store, defaults, type Data } from "./store";
import { Board, names, types } from "./ui";
import { closing, dialog, btn } from "./forms";
import { Details, detailType, showDetails } from "./details";
import { Settings } from "./settings";
import { registerMigrations } from "./migrations";
export default class Emos extends Plugin {
  store!: Store;
  async onload() {
    const saved = (await this.loadData()) as Data | null;
    const data: Data = { ...saved, config: { ...defaults, ...saved?.config } };
    const s = (this.store = new Store(this.app, data, () =>
      this.saveData(data),
    ));
    this.registerView(
      detailType,
      (leaf) => new Details(leaf, s, (mode, id) => void this.show(mode, id)),
    );
    s.inspect = (p, toggle) => {
      void showDetails(s, p.id, toggle).catch(
        (err: unknown) => new Notice(String(err)),
      );
    };
    registerMigrations(this, s);
    s.finish = (p) => closing(s, p);
    s.review = (writes) =>
      new Promise((resolve) => {
        const m = dialog(this.app, "Review project order changes");
        m.onClose = () => resolve(false);
        for (const w of writes) {
          const a = s.decode(w.path, w.before!),
            b = s.decode(w.path, w.after);
          m.contentEl.createDiv({
            text:
              a.title +
              " · Q" +
              (a.q + 1) +
              " / " +
              a.rank +
              " → Q" +
              (b.q + 1) +
              " / " +
              b.rank,
          });
        }
        btn(
          m.contentEl,
          "Apply",
          () => {
            resolve(true);
            m.close();
          },
          "mod-cta",
        );
        btn(m.contentEl, "Cancel", () => m.close());
      });
    this.addCommand({
      id: "restore-order",
      name: "Restore order from the last backup",
      checkCallback: (checking) => {
        if (!s.data.backup) return false;
        if (!checking) s.action(() => s.restore());
        return true;
      },
    });
    const go = (n: number, id?: string) => {
      if (n === 0)
        s.action(async () => {
          await syncInbox(s);
          await this.show(n, id);
        });
      else void this.show(n, id);
    };
    registerInbox(this, s, () => go(0));
    types.forEach((type, i) => {
      this.registerView(type, (leaf) => new Board(leaf, s, i, go));
      this.addCommand({
        id: [
          "open-structured-inbox",
          "open-matrix",
          "open-kanban",
          "open-closed",
        ][i]!,
        name: "Open " + names[i],
        callback: () => go(i),
      });
    });
    this.addRibbonIcon("layout-dashboard", "Open " + this.manifest.name, () =>
      go(0),
    );
    this.addCommand({
      id: "rebuild-index",
      name: "Rebuild index",
      callback: () => s.action(() => s.rebuild()),
    });
    this.addSettingTab(new Settings(this));
    this.app.workspace.onLayoutReady(() => {
      if (!s.alive) return;
      const paths = new Set<string>();
      let timer = 0;
      const changed = (path: string) => {
        if (!s.relevant(path)) return;
        paths.add(path);
        window.clearTimeout(timer);
        timer = window.setTimeout(
          () =>
            s.action(async () => {
              const batch = [...paths];
              paths.clear();
              await s.refreshBatch(batch);
            }),
          170,
        );
      };
      this.register(() => window.clearTimeout(timer));
      for (const event of ["create", "modify", "delete"] as const) {
        const handle = (file: { path: string }) => changed(file.path);
        const v = this.app.vault;
        this.registerEvent(
          event === "create"
            ? v.on("create", handle)
            : event === "modify"
              ? v.on("modify", handle)
              : v.on("delete", handle),
        );
      }
      this.registerEvent(
        this.app.vault.on("rename", (f, old) => {
          changed(old);
          changed(f.path);
        }),
      );
      s.action(() => s.rebuild());
    });
  }
  onunload() {
    this.store.alive = false;
  }
  async show(i: number, id?: string) {
    const w = this.app.workspace,
      type = types[i]!;
    const leaf = w.getLeavesOfType(type)[0] ?? w.getLeaf("tab");
    if (leaf.getViewState().type !== type)
      await leaf.setViewState({ type, active: true });
    await w.revealLeaf(leaf);

    if (id && leaf.view instanceof Board) {
      leaf.view.filter = "";
      leaf.view.draw();
      leaf.view.focusProject(id);
    }
  }
}
