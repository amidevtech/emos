import { PluginSettingTab, Setting, Notice } from "obsidian";
import { groups } from "./model";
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
    const c = { ...s.c, colors: [...s.c.colors] };
    for (const key of ["inbox", "projects", "weeks"] as const)
      new Setting(el)
        .setName(
          {
            inbox: "Inbox file",
            projects: "Projects folder",
            weeks: "Weekly notes folder",
          }[key],
        )
        .addText((t) =>
          t.setValue(c[key]).onChange((v) => {
            c[key] = v.trim();
          }),
        );
    groups.forEach((g, i) => {
      new Setting(el).setName(g).addColorPicker((t) =>
        t.setValue(c.colors[i]!).onChange((v) => {
          c.colors[i] = v;
        }),
      );
    });
    new Setting(el)
      .setDesc("Changing paths leaves existing files in place.")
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
                  c.weeks !== s.c.weeks) &&
                !(await ask(
                  this.app,
                  "Switch to these locations?\n" +
                    [c.inbox, c.projects, c.weeks].join("\n"),
                ))
              )
                return;
              s.data.config = { ...c, colors: [...c.colors] };
              await s.save();
              await s.rebuild();
              new Notice("Saved");
            }),
          ),
      );
  }
}
