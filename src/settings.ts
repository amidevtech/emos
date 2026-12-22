import { areaSettings } from "./areas";
import { PluginSettingTab, Setting, Notice } from "obsidian";
import { groups, todo, done, uid } from "./model";
import { validate } from "./store";
import { ask } from "./forms";
import type Emos from "./main";
export class Settings extends PluginSettingTab {
  constructor(public plugin: Emos) {
    super(plugin.app, plugin);
  }
  display() {
    const el = this.containerEl,
      s = this.plugin.store;
    el.empty();
    const columns = s.c.columns.map((col) => ({ ...col }));
    const c = {
      ...s.c,
      roles: { ...s.c.roles },
      columns,
      colors: [...s.c.colors],
    };
    for (const key of [
      "inbox",
      "projects",
      "weeks",
      "planning",
      "areasFolder",
      "people",
    ] as const)
      new Setting(el)
        .setName(
          {
            inbox: "Inbox file",
            projects: "Projects folder",
            weeks: "Weekly notes folder",
            planning: "Planning folder",
            areasFolder: "Areas Folder",
            people: "People folder",
          }[key],
        )
        .addText((t) =>
          t.setValue(c[key]).onChange((v) => {
            c[key] = v.trim();
          }),
        );
    new Setting(el).setName("Compact kanban").addToggle((t) =>
      t.setValue(c.compact).onChange((v) => {
        c.compact = v;
      }),
    );
    new Setting(el).setName("Ask for owner and follow-up when delegating").addToggle((t) =>
      t.setValue(c.promptDelegation).onChange((v) => {
        c.promptDelegation = v;
      }),
    );
    groups.forEach((g, i) => {
      new Setting(el).setName(g).addColorPicker((t) =>
        t.setValue(c.colors[i]!).onChange((v) => {
          c.colors[i] = v;
        }),
      );
    });
    new Setting(el).setName("Kanban columns").setHeading();
    new Setting(el)
      .setDesc(
        "Open tasks from removed columns appear in the first column. Completed tasks stay in the last column. Save to apply changes.",
      )
      .addButton((b) =>
        b
          .setClass("emos-add-column")
          .setButtonText("Add column")
          .onClick(() => {
            columns.push({ id: "column-" + uid().replace(/-/g, ""), name: "" });
            drawColumns();
            list.querySelectorAll("input")[columns.length]?.focus();
          }),
      );
    const list = el.createDiv("emos-column-settings");
    const drawColumns = () => {
      list.empty();
      [todo, ...columns, done].forEach((col, index) => {
        const fixed = col === todo || col === done;
        const row = new Setting(list).addText((t) => {
          t.inputEl.ariaLabel = "Column " + (index + 1);
          t.setValue(col.name)
            .setPlaceholder("Column name")
            .setDisabled(fixed)
            .onChange((value) => {
              col.name = value;
            });
        });
        if (fixed) return;
        row.addDropdown((d) => {
          for (const r of [
            "Standard",
            "Doing",
            "Delegated",
            "Pending",
            "Calendar",
          ])
            d.addOption(r, r);
          d.setValue(c.roles[col.id] ?? "Standard").onChange((value) => {
            c.roles[col.id] = value;
          });
        });
        const i = index - 1;
        const focusColumn = (position: number) => {
          if (!columns.length)
            el.querySelector<HTMLButtonElement>(".emos-add-column")?.focus();
          else {
            const inputs = list.querySelectorAll("input");
            inputs[Math.min(position + 1, columns.length)]?.focus();
          }
        };
        const move = (to: number) => {
          if (to < 0 || to >= columns.length) return;
          columns.splice(i, 1);
          columns.splice(to, 0, col);
          drawColumns();
          focusColumn(to);
        };
        row
          .addButton((b) =>
            b
              .setClass("emos-column-action")
              .setIcon("arrow-up")
              .setTooltip("Move up")
              .setDisabled(i === 0)
              .onClick(() => move(i - 1)),
          )
          .addButton((b) =>
            b
              .setClass("emos-column-action")
              .setIcon("arrow-down")
              .setTooltip("Move down")
              .setDisabled(i === columns.length - 1)
              .onClick(() => move(i + 1)),
          )
          .addButton((b) =>
            b
              .setClass("emos-column-action")
              .setIcon("trash-2")
              .setTooltip("Remove column")
              .onClick(() => {
                columns.splice(i, 1);
                drawColumns();
                focusColumn(i);
              }),
          );
      });
    };
    drawColumns();
    new Setting(el)
      .setDesc(
        "Changing the areas folder copies existing areas. Other path changes leave existing files in place.",
      )
      .addButton((b) =>
        b
          .setButtonText("Save")
          .setCta()
          .onClick(() =>
            s.action(async () => {
              s.guard();
              validate(c);
              if (
                (c.inbox !== s.c.inbox ||
                  c.projects !== s.c.projects ||
                  c.areasFolder !== s.c.areasFolder ||
                  c.planning !== s.c.planning ||
                  c.weeks !== s.c.weeks) &&
                !(await ask(
                  this.app,
                  "Switch to these locations?\n" +
                    [
                      c.inbox,
                      c.projects,
                      c.weeks,
                      c.planning,
                      c.areasFolder,
                    ].join("\n"),
                ))
              )
                return;
              const previous = s.c;
              if (c.areasFolder !== previous.areasFolder)
                await s.plan.copyAreasTo(c.areasFolder);
              s.data.config = {
                ...c,
                columns: columns.map(({ id, name }) => ({
                  id,
                  name: name.trim(),
                })),
                colors: [...c.colors],
              };
              try {
                await s.save();
              } catch (error) {
                s.data.config = previous;
                throw error;
              }
              await s.rebuild();
              new Notice("Saved");
            }),
          ),
      );
    areaSettings(el, s);
  }
}
