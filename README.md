# EMOS

EMOS helps engineering managers turn meeting notes into a week of work that reflects everything they are responsible for, from reliable delivery to the growth of their team.

The plugin runs locally in **Obsidian Desktop 1.12.4 or later**. It works offline and stores projects, tasks and plans in your vault. The examples below follow a manager balancing checkout reliability, on-call coverage and team development. The same workflow suits tech leads and individual contributors who track work across several responsibilities.

![EMOS Matrix in Obsidian. In Do first, Approve coverage for Friday sits between Checkout reliability and On-call handover.](./docs/screenshots/matrix.png)

## How the workflow fits together

1. **Capture everything in Inbox.** Borrow the Rapid Logging habit from the Bullet Journal Method. During a meeting, write one short Markdown bullet per thought, decision or action. “Friday on-call coverage?” is enough to capture the question while you keep listening.
2. **Clarify each entry in Structured Inbox.** Decide what the entry means. “Confirm Friday coverage” is a standalone task. An agreed escalation policy belongs in the project notes. “Redesign the on-call handover” is a project you can break into several tasks.
3. **Prioritize tasks and projects in Matrix.** Use the Eisenhower Matrix to judge importance and urgency. Friday’s coverage gap may need action today, while improving the rotation deserves time next week. Rank cards within each quadrant to make the order of work explicit.
4. **Plan the week around your roles.** Use an Area for each responsibility, such as Delivery, People or Hiring. Following Stephen Covey’s approach to weekly planning, ask of each role, “What outcome matters here this week?” Seeing all your roles together makes it easier to notice when a favorite project has filled the week and a coaching conversation still needs time.
5. **Monitor the work in Kanban.** As the week unfolds, move tasks through their actual states. Track who owns a delegated action, when to follow up on a pending decision and what is done. At the end of the week, use **Planning → Review** to decide what carries forward.

## Install and try it

1. Download `main.js`, `manifest.json` and `styles.css` from the same [GitHub release](https://github.com/amidevtech/emos/releases). To run a source checkout, follow [Build from source](#build-from-source).
2. In your vault, create `.obsidian/plugins/emos/` and place the three files directly inside it. If your vault uses a custom configuration folder, use that folder in place of `.obsidian`.
3. Reload Obsidian, open **Settings → Community plugins**, enable community plugins if prompted, then enable **EMOS**.
4. Open the command palette and run **EMOS: Quick capture**. Paste the following into the Inbox note.

```markdown
## Monday staff meeting

- On-call handover
  - Agree who covers Friday before the rotation changes.
  - [ ] Review weekend pages
  - [ ] Agree on an escalation owner
- Approve coverage for Friday
```

Open **Structured Inbox** from the toolbar. On **On-call handover**, choose **Send to matrix → Project**, select **Do first**, and confirm with **Move**. Route **Approve coverage for Friday** to the same quadrant as a **Task**. Open **Matrix** to rank them, then open **Kanban** to change a task's status. The project keeps the note and both checkboxes.

## Capture and triage

**Inbox** opens a normal Markdown note in Obsidian's editor. **Quick capture** moves the cursor to its end. **Structured Inbox** reads that same note after saving and presents its entries as cards. A heading groups entries, a top-level bullet starts a card, and indented notes and checkboxes stay with their parent. A paragraph separated by blank lines can also be a card. Frontmatter, fenced code and standalone comments are skipped.

![Structured Inbox groups notes from a staff meeting and offers routing actions below each entry.](./docs/screenshots/structured-inbox.png)

| Action | What happens |
| --- | --- |
| **Send to matrix** | Create a standalone task for one action or a project with notes and a checklist. Review the title, quadrant, optional Area and initial tasks. Checked items keep their completion state. |
| **Add to project** | Find an active project and append tasks or a dated note. Use **Note** for a decision or meeting summary. |
| **Send to weekly note** | File the entire entry under its capture date in that ISO week's Markdown note. To schedule a task for execution, use **Planning → Week**. |
| **Edit / Skip** | Jump to the source entry in the editor, or advance to the next card while keeping the entry in the Inbox. |

Capture `- @Joanna review the test plan` to delegate while you take notes. When you send it to Matrix as a **Task** or add it to a project as a **Task**, EMOS fills in the owner and suggests a follow-up three working days ahead. You can edit or clear either field before moving it. Use `@[[Joanna Milczarska]]` to name a specific note. Tagged lines in the project task list work the same way, and checked lines stay complete.

A transfer verifies the destination before removing the source block. For plain Markdown entries, the capture date is the local time EMOS first sees the saved entry. The local index tracks identities across edits. Identical entries or moving and rewriting a block at the same time can affect the match.

## Rank work in Matrix

The quadrant describes the priority of a project or standalone task. Its numbered position gives you a finer order **within** that quadrant.

| Quadrant | Importance and urgency | Example |
| --- | --- | --- |
| **Q1 · Do first** | Important and urgent | Confirm Friday's on-call coverage. |
| **Q2 · Schedule** | Important, less urgent | Prepare a coaching session. |
| **Q3 · Delegate** | Less important, urgent | Ask a teammate to collect release notes. |
| **Q4 · Don't do** | Less important, less urgent | Park a cosmetic dashboard refresh. |

Drag a card onto the upper half of another card to place it above, or the lower half to place it below. **Projects and standalone tasks share the same order**. To place a task between two projects, drop it on the upper half of the second project. Drop on a quadrant's background to move to its end. Clear the search and Area filter before reordering.

Select a project title to find its Kanban row. Double-click a project card or press **Shift+Enter** on its title to open its notes in the right sidebar. A standalone task title opens its Markdown block. **Convert to project** keeps the task when a single action grows into a project. Project details also let you turn an open project with one identified task back into a standalone task.

## Track execution in Kanban

Each project has its own row. Its tasks move horizontally while the project keeps its Matrix rank and color. Standalone tasks have their own rows. Drag a task within its row, or open its title to edit it. Use the filters for Area, person, this week, today or waiting work.

![Kanban shows Checkout reliability with tasks in Delegated, Doing and Done. The standalone coverage task has its own row.](./docs/screenshots/kanban.png)

| Default status | When to use it | What EMOS records or shows |
| --- | --- | --- |
| **TODO** | An action is ready to pick up. | New unassigned tasks start here. You can add one to a week or give it a planned day. |
| **Delegated** | Someone else is taking the next action. | Set the owner, what you are waiting for and when to follow up. Tasks with a person note link back to it. |
| **Calendar** | Work has a reserved time, such as a coaching session. | Use the **Calendar** status for work with a reserved time. |
| **Doing** | You are working on the task. | The task stays open and can appear in the weekly or daily plan. |
| **Pending** | Progress depends on a reply, decision or dependency. | Record who can unblock it, what you need and when to check again. |
| **Done** | The action is complete. | EMOS checks the Markdown checkbox. Reopening the task restores its previous available column. |

Moving into **Delegated** or **Pending** opens an optional delegation form. Press **Esc** to keep the new status and skip the form. To edit the details later, press **F** on the task or choose **Delegation** in its edit form.

Quadrant, status and planned date answer different questions. For example, a **Q1** project can have a **Delegated** task with a planned work day on Friday. Moving the task to **Doing** changes its execution status while preserving the project's priority.

In **Settings → EMOS → Kanban columns**, add, rename, reorder or remove middle columns. Assign the **Delegated** or **Pending** role to include a custom column in the **Waiting** filter. **TODO** and **Done** are fixed. Open tasks from a removed column appear in TODO, and completed tasks remain in Done. Settings also include compact Kanban and quadrant colors.

**Project lifecycle.** A project starts active. After its last open task is completed, choose **Close project** or **Later**. Closing moves its Markdown file into the projects folder's `Completed/` subfolder and removes it from the active boards. **Closed → Reopen** moves it back with its task checkboxes intact. A completed standalone task leaves Matrix and stays in Kanban until you use **Archive completed standalone tasks**.

## Plan by responsibility

**Areas** represent ongoing responsibilities such as Delivery, People or Hiring. Create them in **Settings → EMOS → Areas**, give them optional two-letter abbreviations and put them in the order you want to review them. Assign projects individually or in bulk. Tasks inherit the project's Area and can override it. Each Area has a Markdown note for context and links. Assigning a project adds an Area link to its properties, so you can also find it through Obsidian backlinks.

In **Settings → EMOS → Areas**, select **Engineering Manager Starter** to preview four responsibilities. Applying it adds missing Areas and keeps existing assignments.

| Area | Code | Focus | Example weekly commitment |
| --- | --- | --- | --- |
| **Delivery** | DL | Product outcomes | Agree on a checkout reliability target before the next release. |
| **People** | PE | Team growth | Give an engineer feedback on their first design review. |
| **Org Change** | OC | Processes and collaboration | Try a shorter handover between product and engineering. |
| **Self Development** | SD | Sharpen the saw | Reserve time to reflect on a hard conversation and practice a different approach. |

![Weekly planning in the Delivery Area. Review error budget is planned for Monday while Assign alert owners is still available.](./docs/screenshots/week.png)

| Planning view | How to use it |
| --- | --- |
| **Week** | Choose a week. Each Area shows **Available tasks** and **Planned this week** in Matrix priority order. Drag between lanes or use **Add to week**. Drag standalone tasks across Areas to reassign them. Project tasks use their project’s Area. Use **Set day** when a commitment needs a date. |
| **Today** | See **Follow-ups due**, tasks scheduled for today, **Overdue** commitments and **In progress** work. Choose **Followed up** to record the contact and move a due follow-up three working days ahead. |
| **Review** | Use **Needs attention** to find waiting tasks without a follow-up, active projects without a next action and Inbox entries older than three days. **Carry over unfinished to next week** moves the remaining commitments together. Resolve missing references, then **Close week** to keep a snapshot. **Preview export** shows what will go into the weekly note. |

## Prepare a 1:1

Run **EMOS: Prepare 1:1**, or select a person in Kanban and choose **1:1 prep**. The preview brings together unchecked agenda items in their note, work they own, tasks that mention them, recent completions and dated notes from projects, weekly notes and Inbox.

Choose **Copy as Markdown** to take the agenda into your meeting, or **Copy and paste to person note** to also save it under **Log** in the person’s note. EMOS creates the section if needed. EMOS remembers the copy date for that person as the next **Since** date. On the first use, it looks back 14 days.

## Keyboard

Press **?** on a board for the full shortcut reference. Shortcuts act on the focused card. The native Inbox editor keeps its normal Obsidian bindings.

| Where | Shortcuts |
| --- | --- |
| Boards | **↑ / ↓** or **K / J** selects the previous or next item. **Home / End** jumps to the first or last. **/** focuses search, **Esc** focuses navigation, **I** opens Inbox and **Q** starts Quick capture. |
| Structured Inbox | **1–4** chooses a quadrant, **T** opens the Matrix form, **W** sends to a weekly note, **A** adds to a project, **E** edits and **S** skips. |
| Matrix | **Shift+↑ / ↓** moves one place. **Shift+Home / End** moves to the top or bottom. **1–4** moves to another quadrant. |
| Kanban and project cards | **Shift+← / →** moves a task one column. **X** toggles completion. **N** shows project notes, **O** opens the file and **M** locates the project in Matrix from Kanban. |
| Kanban and Planning tasks | **F** edits the owner, waiting reason and follow-up for the focused open task. |
| Planning controls | **W** adds or removes a weekly commitment, **T** toggles today, and **P** opens the date control. |
| Native editor and forms | Assign a hotkey to **EMOS: Focus navigation** to reach the Inbox toolbar. **Esc** there returns to writing. **Cmd+Enter** on macOS or **Ctrl+Enter** elsewhere confirms a task or transfer form. |

## Vault files, settings and recovery

| Default location | Contents |
| --- | --- |
| `EMOS/Inbox.md` | Native capture note used by both Inbox views. |
| `EMOS/Projects/<title>.md` | One file per project with YAML properties, notes and Markdown checkboxes. File name collisions get a date suffix, then a number if needed. |
| `EMOS/Projects/@Tasks.md` | Active and completed standalone task blocks. Archiving moves completed blocks to `EMOS/Projects/Completed/Tasks/YYYY-MM.md`. |
| `EMOS/Areas/` | Area notes. You can create one manually with the text property `emos_type: area`. |
| `EMOS/People/` | One Markdown note per person, including notes in subfolders. EMOS reads these notes and writes to them when you choose **Copy and paste to person note**. |
| `EMOS/Weeks/YYYY-Www.md` | Weekly notes for routed Inbox entries and exported reviews. |
| `EMOS/Planning/weeks/YYYY-Www.md` | Weekly commitments with planned dates, Areas, task links, schedule changes and the review when the week is closed. Open it from Planning with **Open week plan note**. |
| Project notes and `@Tasks.md` | Task details are stored as nested Markdown bullets under the task. The **Move legacy task details into task notes** command migrates older files and archives the originals under `EMOS/Backups`. |
| `EMOS/Planning/events/YYYY-Www.md` | Chronological record of completions and reopenings, with the Area and priority at the time of each change. |
| `EMOS/Backups/` | Snapshots for operations such as bulk reordering, Area assignment and legacy migration. |
| `.obsidian/plugins/emos/data.json` | Local settings, Inbox index and the recovery plan for an interrupted operation. |

Weekly plans and completion history are plain Markdown. Under **Planned tasks**, put a project task block link beneath **Any day** or a dated heading such as **Tuesday, 2026-12-22**. Moving or removing that bullet updates the plan. Links outside **Planned tasks** are ignored. Task status stays in the source note. Write personal notes in a separate section such as **Notes**. Planning history, schedule changes and frozen reviews are stored in visible tables in the same file. Older YAML-based planning notes still open and convert when EMOS next saves that note. If the generated legacy text was edited, the conversion keeps a copy under **Previous planning text**.

Keep the project, standalone task and Area notes together with the planning notes to restore a vault. Custom folder paths and Kanban column definitions live in the plugin settings in `data.json`. The weekly plan and the weekly journal in `EMOS/Weeks/` are separate notes. Include both folders in backups and sync.

Run **EMOS: Rebuild index** to reload planning state directly from the Markdown notes in your configured vault folders. EMOS ignores older planning JSON files.

You can edit project notes and checkboxes in Markdown. Keep the YAML properties, status tags and block IDs. EMOS reads top-level checkboxes under **Tasks** until the next level-two heading. Older task markers remain readable and are removed when EMOS edits a project task. Obsidian's automatic internal link updates help keep links current when project files move.

In **Settings → EMOS**, choose the Inbox file and the projects, weekly notes, planning, Areas and **People folder** locations. Keep the People folder separate from the other EMOS locations. Changing the Areas folder copies existing Areas. Other path changes leave existing files in place. Turn off **Ask for owner and follow-up when delegating** if you prefer to open the form yourself.

Keep one note per person in your People folder. Add `aliases: [Bartosz]` to the properties of `Bartosz Pater.md` to match plain-text first-name mentions in 1:1 prep. With `@Bartosz`, a unique first name also works without an alias.

<details>
<summary>Interrupted transfers, order backups and older vaults</summary>

- **Resume** retries a pending operation. **Compare** shows expected and current content. If you discard the recovery plan, inspect both files before routing the same entry again.
- A bulk rank change shows a preview and creates an order backup. **Restore order from the last backup** restores positions while keeping current notes and task text. **Rebuild index** reloads vault files and retries project organization.
- EMOS reads project schemas 1 and 2. New projects use schema 2. The legacy Inbox conversion backs up the original before removing old entry wrappers. **Recover previous inbox draft** previews a saved draft from version 0.3 if one exists.
- **Upgrade legacy projects to English headings** previews the template changes and backs up the originals. **Restore pre-upgrade projects** restores files that still match the upgraded versions. If a file changed afterward, compare it with its backup.
- Vault sync is managed separately. Let changes finish syncing before editing the same files on another device. If a task changed while EMOS was offline, Planning can ask you to confirm its completion date.

</details>

## Build from source

Use Git, Node.js 22 or later, npm and an Obsidian desktop vault. For development, open a terminal **at the root of a test vault** and run the following in a POSIX shell. Cloning into the vault's plugin directory puts the compiled file where Obsidian loads it.

```sh
mkdir -p .obsidian/plugins
git clone https://github.com/amidevtech/emos.git .obsidian/plugins/emos
cd .obsidian/plugins/emos
npm ci
npm run build
```

If you already have a checkout, run the last two commands from its root. The build type-checks TypeScript and bundles `src/main.ts` into `main.js`. For a checkout outside a vault, copy the resulting `main.js` together with `manifest.json` and `styles.css` into your test vault's `.obsidian/plugins/emos/`. Enable EMOS and run **EMOS: Open Matrix** from the command palette to verify the installation.

| Command in the plugin directory | Purpose |
| --- | --- |
| `npm run dev` | Watch source files and rebuild on save. Toggle EMOS off and on in Obsidian to load the rebuilt bundle. |
| `npm test` | Run workflow and regression tests against an in-memory vault. |
| `npm run lint` | Check the plugin source with ESLint. |
| `npm run build` | Type-check and create the minified production bundle. |

For a release, tag the version exactly as it appears in `manifest.json` and attach the three runtime files as individual assets. The matrix screenshot for the directory listing is `docs/screenshots/matrix.png`. [Obsidian's plugin submission guide](https://docs.obsidian.md/plugins/releasing/submit-plugin)

## License

EMOS is distributed under the [Zero-Clause BSD license](./LICENSE).
