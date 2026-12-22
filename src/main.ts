import { oneOnOneDialog } from "./one-on-one";
import { today } from "./planning";
import { keys, shortcuts, toolbarKeys } from "./keyboard";
import { openInbox, registerInbox, syncInbox } from "./native-inbox";
import { Plugin, Notice, type View, MarkdownView } from "obsidian";
import { Store, defaults, type Data } from "./store";
import { Board, names, types, navigation } from "./ui";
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
      const origin = this.app.workspace.getActiveViewOfType(Board);
      const id = p.id;
      const back = origin
        ? () => {
            if (origin.leaf.view !== origin) {
              void this.show(p.closed ? 3 : 2, id);
              return;
            }
            this.app.workspace.setActiveLeaf(origin.leaf, { focus: true });
            origin.focusProject(id);
          }
        : undefined;
      void showDetails(s, p.id, toggle, back).catch(
        (err: unknown) => new Notice(String(err)),
      );
    };
    registerMigrations(this, s);
    s.finish = (p) => closing(s, p);
    s.review = (writes) =>
      new Promise((resolve) => {
        const m = dialog(this.app, "Review matrix order changes");
        m.onClose = () => resolve(false);
        for (const { before: a, after: b } of writes.flatMap((w) =>
          s.orderChanges(w),
        )) {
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
      id: "migrate-area-links",
      name: "Convert area assignments to note links",
      callback: () => s.action(async () => {
        const count = await s.plan.migrateAreaLinks();
        new Notice(count ? "Area links updated in " + count + " notes." : "Area links are up to date.");
      }),
    });
    this.addCommand({
      id: "migrate-task-details",
      name: "Move legacy task details into task notes",
      callback: () => s.action(async () => {
        const count = await s.plan.migrateTaskDetails();
        new Notice(count ? "Task details migrated. Originals moved to EMOS/Backups." : "No legacy task details to migrate.");
      }),
    });
    this.addCommand({
      id: "archive-completed-tasks",
      name: "Archive completed standalone tasks",
      callback: () => s.action(() => s.archiveTasks()),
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
    // Keep the native editor intact. Only the toolbar changes on index updates.
    const bars = new Map<MarkdownView, HTMLElement>();
    const refreshBars = () => {
      for (const [view, bar] of bars) {
        if (
          view.leaf.view !== view ||
          view.file?.path !== s.c.inbox ||
          !bar.isConnected
        ) {
          bar.remove();
          bars.delete(view);
          continue;
        }
        const focused = Array.from(bar.children).indexOf(
          bar.ownerDocument.activeElement!,
        );
        bar.empty();
        navigation(
          bar,
          s,
          -1,
          (mode) => {
            s.action(async () => {
              await syncInbox(s);
              if (view.leaf.view === view && view.file?.path === s.c.inbox)
                await view.leaf.setViewState({
                  type: types[mode]!,
                  active: true,
                });
              const board = view.leaf.view;
              if (board instanceof Board) board.focusFirst();
            });
          },
          (quick) => inbox(view, quick),
        );
        if (focused >= 0) bar.querySelectorAll("button")[focused]?.focus();
      }
    };
    const inbox = (target: View | null, quick: boolean) => {
      s.action(async () => {
        const workspace = this.app.workspace;
        const active = workspace.getActiveViewOfType(MarkdownView);
        const destination =
          target ??
          workspace.getActiveViewOfType(Board) ??
          (active && bars.has(active) ? active : bars.keys().next().value);
        const view = await openInbox(
          s,
          undefined,
          quick,
          destination ?? "new-tab",
        );
        if (!s.alive || view.leaf.view !== view) return;
        if (!bars.has(view)) {
          const bar = view.containerEl.createDiv("emos-bar emos-editor-nav");
          toolbarKeys(bar);
          keys(bar, {
            Escape: () => view.editor.focus(),
            "?": () => shortcuts(this.app),
          });
          view.contentEl.before(bar);
          bars.set(view, bar);
        }
        refreshBars();
      });
    };
    registerInbox(
      this,
      s,
      () => go(0),
      (quick) => inbox(null, quick),
    );
    this.addCommand({
      id: "prepare-one-on-one",
      name: "Prepare 1:1",
      callback: () => oneOnOneDialog(s, this.app.workspace.getActiveViewOfType(Board)?.person),
    });
    this.addCommand({
      id: "keyboard-shortcuts",
      name: "Keyboard shortcuts",
      callback: () => shortcuts(this.app),
    });
    this.addCommand({
      id: "focus-navigation",
      name: "Focus navigation",
      checkCallback: (checking) => {
        const board = this.app.workspace.getActiveViewOfType(Board);
        const editor = this.app.workspace.getActiveViewOfType(MarkdownView);
        const bar = editor && bars.get(editor);
        if (!board && !bar) return false;
        if (!checking) {
          if (board) board.focusNavigation();
          else bar?.querySelector("button")?.focus();
        }
        return true;
      },
    });
    s.listeners.add(refreshBars);
    this.registerEvent(this.app.workspace.on("file-open", refreshBars));
    this.registerEvent(this.app.workspace.on("layout-change", refreshBars));
    this.register(() => {
      s.listeners.delete(refreshBars);
      for (const bar of bars.values()) bar.remove();
      bars.clear();
    });
    types.forEach((type, i) => {
      this.registerView(type, (leaf) => new Board(leaf, s, i, go, inbox));
      this.addCommand({
        id: [
          "open-structured-inbox",
          "open-matrix",
          "open-kanban",
          "open-closed",
          "open-weekly-planning",
        ][i]!,
        name: i === 4 ? "Open weekly planning" : "Open " + names[i],
        callback: () => go(i),
      });
    });
    this.addCommand({
      id: "open-weekly-review",
      name: "Open weekly review",
      callback: () => void this.show(4, undefined, "Review"),
    });
    let date = today();
    const tick = () => {
      if (date !== today()) {
        date = today();
        s.emit();
      }
    };
    this.registerInterval(window.setInterval(tick, 30000));
    this.registerDomEvent(window, "focus", tick);
    this.addCommand({
      id: "open-today",
      name: "Open today",
      callback: () => void this.show(4, undefined, "Today"),
    });
    this.addCommand({
      id: "plan-selected-task",
      name: "Plan selected task",
      checkCallback: (checking) => {
        const board = this.app.workspace.getActiveViewOfType(Board);
        const card = board?.selectedTask
          ? board.contentEl.querySelector<HTMLButtonElement>(
              '[data-emos-task="' + board.selectedTask + '"] .emos-plan-open',
            )
          : null;
        if (!checking) card?.click();
        return !!card;
      },
    });
    this.addRibbonIcon("notebook-pen", "Open " + this.manifest.name, () =>
      go(0),
    );
    this.addCommand({
      id: "rebuild-index",
      name: "Rebuild index",
      callback: () => s.action(() => s.rebuild()),
    });
    this.addSettingTab(new Settings(this));
    let day = today();
    this.registerInterval(window.setInterval(() => {
      const current = today();
      if (current === day) return;
      day = current;
      s.emit();
    }, 30_000));
    this.app.workspace.onLayoutReady(() => {
      if (!s.alive) return;
      const paths = new Set<string>();
      let timer = 0;
      const changed = (path: string) => {
        if (path.startsWith(s.c.people + "/")) s.emit();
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
      this.registerEvent(this.app.metadataCache.on("changed", (file) => {
        if (file.path.startsWith(s.c.people + "/")) s.emit();
      }));
      s.action(() => s.rebuild());
    });
  }
  onunload() {
    this.store.alive = false;
  }
  async show(i: number, id?: string, mode = "Week") {
    const w = this.app.workspace,
      type = types[i]!;
    const leaf = w.getLeavesOfType(type)[0] ?? w.getLeaf("tab");
    if (leaf.getViewState().type !== type)
      await leaf.setViewState({ type, active: true });
    await w.revealLeaf(leaf);

    if (!(leaf.view instanceof Board)) return;
    if (i === 4) {
      leaf.view.state.mode = mode;
      if (mode === "Today") {
        leaf.view.filter = "";
      }
      leaf.view.draw();
    }
    if (id) {
      leaf.view.filter = "";
      leaf.view.areaId = "*";
      leaf.view.scopeFilter = 0;
      leaf.view.person = "";
      leaf.view.draw();
      leaf.view.focusProject(id);
    } else leaf.view.focusFirst();
  }
}
