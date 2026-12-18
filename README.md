# EMOS 0.5.0

A local desktop plugin for Obsidian. Capture ideas, prioritize projects and manage their tasks without leaving your vault.

## Getting started

Install `manifest.json`, `main.js` and `styles.css` in `.obsidian/plugins/emos/`. Enable EMOS under **Settings → Community plugins**. After replacing the files, toggle EMOS off and on to load the new version.

- Select **Inbox** on an EMOS board to edit the same note in the current tab with the EMOS navigation bar above the native editor. **+ Quick capture** jumps to the end. Use the bar to return to a board.
- **Open inbox** and **Quick capture** open the native editor with EMOS navigation. **Quick capture** moves the cursor to the end of the note. Both are available in the command palette and can be assigned a hotkey.
- Choose the **Open Structured Inbox** icon in the note header, use the **Open EMOS** notebook-and-pen ribbon icon or run **Open Structured Inbox**. This opens a separate tab with actions for each entry.
- In **Matrix**, drag a project by its grip to change its position or move it to another quadrant. Clear search to enable dragging. Select its title to find the corresponding Kanban row. Double-click the card or press Shift+Enter on its title to toggle notes in the right sidebar. Double-click another card to switch projects.
- In **Kanban**, select a project title to open its details. Move tasks horizontally within that project or select a task to change its status. New tasks start in TODO. In **Settings → EMOS → Kanban columns**, add, rename, reorder or remove the columns between TODO and Done, then select **Save**. Removing a column displays its open tasks in TODO without rewriting their Markdown tags. Completed tasks stay in Done and return to TODO if their previous column was removed. The project keeps its rank and color when tasks move.
- After the last task is completed, choose **Close project** or **Later**. Closed projects leave the active boards. Use **Closed → Reopen** to restore a project. Reopening retains task completion.
- To edit notes in Markdown, choose **Open file** in the sidebar. Preserve the YAML properties, section markers, status tags and block IDs. Use one checkbox per task without nesting. Checking it moves it to Done. Unchecking restores the previous stage.

## Keyboard

Use **EMOS: Keyboard shortcuts** from the command palette or press **?** on a board. Assign a hotkey to **EMOS: Focus navigation** to reach the toolbar from the native Inbox editor. In that toolbar, Esc returns to writing. Board shortcuts are local to the focused view. The editor keeps its own keys.

| Context | Keys |
| --- | --- |
| Boards | ↑/↓ or K/J for previous/next, Home/End for first/last, Tab/Shift+Tab for controls, Enter or Space to activate. Esc focuses the toolbar. Use ←/→ there, then Enter. |
| Search | / selects search. Enter or ↓ focuses results. Esc in search clears the filter. |
| Capture | I opens Inbox, Q starts Quick capture. |
| Structured Inbox | 1–4 opens transfer to Q1–Q4, T opens the default Matrix form, W sends to the weekly note, A adds to a project, E edits, S skips. Review and confirm transfers. |
| Matrix | 1–4 moves to the end of another quadrant. Shift+↑/↓ moves one place, Shift+Home/End moves to the top/bottom. Clear the filter first. Enter on a title jumps to Kanban. Shift+Enter toggles notes. |
| Project or task | N shows notes, O opens the file, A adds a task, C requests closure, R requests reopening in Closed. Use Esc in project details to return. |
| Kanban | ←/→ moves between project and tasks. Shift+←/→ moves a task one column, X toggles completion, Enter on a task title edits it. M locates the project in Matrix. |
| Dialogs | Enter on a title submits. Cmd+Enter on macOS or Ctrl+Enter elsewhere confirms task, transfer or closure forms. Esc cancels. |

## Inbox and Structured Inbox

Write directly in the note using your usual Obsidian shortcuts, links, lists and checkboxes. Obsidian saves your changes. The structured tab refreshes after each save.

```markdown
### Work
- Client portal
  - Check the release notes
  - [ ] Reproduce the issue
  - [ ] Contact support
- Waiting for a reply

### Admin
- [ ] Approve invoices
```

This example produces three cards. Headings from `#` through `######` separate sections and never become cards. Each top-level bullet starts a new card. Indented notes and checkboxes stay with their parent. A standalone paragraph also becomes a card. Blank lines separate paragraphs. Properties, fenced code blocks and standalone comments are ignored.

- **Send to matrix** on the first card previews a project with two tasks and a note. Review the title, quadrant and task list. Completed checkboxes retain their status.
- **Add to project** sends the entry to an existing active project.
- **Send to weekly note** moves the whole outline to the ISO week of capture. Entries appear as bullets under one date heading per day. EMOS removes the selected block from Inbox only after verifying the destination. Section headings remain in place.
- **Edit** opens the note at that entry. **Skip** advances to the next card without changing the note.

For plain Markdown, EMOS records the local time when it first sees a saved entry. The local index in `data.json` stores fingerprints, line numbers, timestamps and IDs. Moving an unchanged entry or editing it in place usually preserves its date. Simultaneous moves and edits, identical entries, or deleting this index can affect date matching. If EMOS is disabled while writing, new entries receive the date of the next scan.

## Files and compatibility

New installations use `EMOS/Inbox.md`, `EMOS/Projects/` and `EMOS/Weeks/`. Existing vaults keep their configured locations. Changing paths in settings does not move files. Each project is one Markdown file. Version 0.5 reads schema 1 and 2. New projects use schema 2 with English template headings.

Project files use the project title. If the filename is already taken in either folder, EMOS appends the local creation date, then a number for further collisions on that day. Closing a project moves its file into **Completed** under your projects folder. Reopening moves it back. Finishing a task leaves it with its project until you close the whole project.

On indexing, EMOS removes old matching ID suffixes from project filenames and sorts files between these two folders using the project state. Other subfolders are left alone. Moves use Obsidian’s file manager. Enable automatic internal link updates in Obsidian to keep links current. Use **Rebuild index** to retry a failed move.

On first opening Inbox through EMOS, the plugin backs up a legacy Inbox to `EMOS/Backups/<id>/inbox-original.txt`, verifies the backup and removes the old entry wrappers. It keeps existing capture dates. If the blocks cannot be matched safely, review the original note or use **Split into … entries** on a legacy list. If an unsaved draft from v0.3 exists, use **Recover previous inbox draft** to preview and append it.

**Upgrade legacy projects to English headings** previews the template changes before saving a backup to `EMOS/Backups/`. It leaves folder names and your own text alone. **Restore pre-upgrade projects** restores files that still match the upgraded versions. If any file has changed, compare it with the backup first. Newer unsupported schemas are excluded from board edits.

## Recovery

- **Resume** retries an interrupted operation. **Compare** shows the current and expected text. Accept an existing result only after verifying its contents. **Discard recovery plan** keeps existing files and removes the recovery metadata. Check for duplicates before routing the same entry again.
- An interrupted transfer leaves a local recovery plan with file snapshots and source checksums in `data.json`. Keep it until the transfer finishes. Older transfers may also have an Inbox comment. If that comment arrives without its local plan, review the files manually.
- Bulk reordering requires review and creates a JSON backup. **Restore order from the last backup** restores positions while keeping the current notes and tasks. **Rebuild index** reloads your files.
- EMOS works offline. Vault sync is separate. Avoid simultaneous editing on multiple devices and keep backups. Check unusual relative links after moving content.

## Development

Use Node.js 22+ and npm. Run `npm ci`, then `npm run dev` for watch mode or `npm run build` for release files. Run `npm test` and `npm run lint` before releasing. Automated tests use an in-memory vault. Desktop UI, keyboard navigation, theme compatibility and real sync behavior also require manual testing.
## Weekly planning

In **Settings → EMOS → Areas**, start empty or preview the optional Dev template. Add any number of areas. Use **Assign projects** to preview a bulk change, or open a single project's sidebar. Tasks inherit the project area unless you override it in the task form. Set targets per week, fortnight (Monday anchor) or calendar month. Zero disables the minimum.

1. **Open weekly planning** to decide urgent projects, pick tasks in Matrix order, skip an area with a reason and confirm a baseline. Planning leaves rank and status intact.
2. **Open today** to choose daily work and resolve overdue items. On a focused Kanban or Planning task, use **W** for the week, **B** for a Big Rock, **T** for today, **P** for a date or removal and **X** to complete. **Plan selected task** opens the same date controls. In Week use arrows or J/K, Enter and Esc to explore areas.
3. Map column behavior in settings. **F** on Delegated or Pending edits a follow-up. Log a contact separately from completing a task. Calendar records a local reservation after you book time in Outlook. EMOS does not connect to Outlook. Use Kanban filters for week, day, waiting, person or area. Enable **Compact Kanban** for denser rows.
4. **Open weekly review** to compare targets with actual completions and inspect eight weeks of history. Move unfinished work or return it to the backlog before closing. A closed report is frozen. Preview an optional export to the weekly note.

Use **Structured Inbox → Add to project → Note** or **Add note** in project details to append dated Markdown without creating a task.

Include the configured planning folder (default `EMOS/Planning`) in vault backups and sync, including JSON files. Projects use optional `emos_area`. Keep task IDs intact. If a write conflicts, inspect **Compare** before resuming. Switching folders leaves files at their previous locations.
Area definitions are Obsidian Markdown notes in `EMOS/Areas/` (configurable in **Areas Folder**). Create one in settings, or create a note there and add the text property `emos_type` with value `area`. EMOS supplies its stable ID and uses the filename as the default name. Write freely in its body and add project links such as `[[FCM Pen Tests]]`. Assigning a project through EMOS writes a clickable `emos_area_link` property in the project and makes it visible in the area's Obsidian backlinks.
