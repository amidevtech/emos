# EMOS 0.2.0

A local desktop plugin for Obsidian. Capture ideas, prioritize projects and manage their tasks without leaving your vault.

## Getting started

Install `manifest.json`, `main.js` and `styles.css` in `.obsidian/plugins/emos/`. Enable EMOS under **Settings → Community plugins**. After replacing the files, toggle EMOS off and on to load the new version.

- Open the dashboard from the ribbon or search for **EMOS** in the command palette. Assign a shortcut to **Quick capture** under **Settings → Hotkeys**.
- Press **Enter** to save and keep typing, **Shift+Enter** for a new line or **Esc** to close. The optional prefixes `- [ ] ` and `- ` suggest a task or note.
- In **Inbox**, send an entry to the weekly note, send it to the matrix or add it to an active project. Weekly notes use the local date of capture and the ISO week year.
- In **Matrix**, drag a project by its grip or use the ordering controls and quadrant selector. Clear search to reorder. Select its title to find the corresponding Kanban row. **Notes** opens project details in the right sidebar.
- In **Kanban**, select a project title to open its details. Move tasks horizontally within that project or select a task to change its status. New tasks start in TODO. Calendar is a manual stage. The project keeps its rank and color when tasks move.
- After the last task is completed, choose **Close project** or **Later**. Closed projects leave the active boards. Use **Closed → Reopen** to restore a project. Reopening retains task completion.
- To edit notes in Markdown, choose **Open file** in the sidebar. Preserve the YAML properties, section markers, status tags and block IDs. Use one checkbox per task without nesting. Checking it moves it to Done. Unchecking restores the previous stage.

## Files and compatibility

New installations use `EMOS/Inbox.md`, `EMOS/Projects/` and `EMOS/Weeks/`. Existing vaults keep their configured locations. Changing paths in settings does not move files. Each project is one Markdown file. Version 0.2 reads schema 1 and 2. New projects use schema 2 with English template headings.

**Upgrade legacy projects to English headings** previews the template changes before saving a backup to `EMOS/Backups/`. It leaves folder names and your own text alone. **Restore pre-upgrade projects** restores files that still match the upgraded versions. If any file has changed, compare it with the backup first. Newer unsupported schemas are excluded from board edits.

## Recovery

- **Resume** retries an interrupted operation. **Compare** shows the current and expected text. Accept an existing result only after verifying its contents. **Discard recovery plan** keeps existing files and removes the recovery metadata. Check for duplicates before routing the same entry again.
- A transfer temporarily stores a base64-encoded marker in the inbox and a local plan with file snapshots in the plugin's `data.json`. Base64 does not encrypt data. Keep these files until the operation finishes. A synchronized marker without its local plan needs manual review. EMOS never runs arbitrary instructions from a note.
- Bulk reordering requires review and creates a JSON backup. **Restore order from the last backup** restores positions while keeping the current notes and tasks. **Rebuild index** reloads your files.
- EMOS works offline. Vault sync is separate. Avoid simultaneous editing on multiple devices and keep backups. Check unusual relative links after moving content.

## Development

Use Node.js 22+ and npm. Run `npm ci`, then `npm run dev` for watch mode or `npm run build` for release files. Run `npm test` and `npm run lint` before releasing. Automated tests use an in-memory vault. Desktop UI, keyboard navigation, theme compatibility and real sync behavior also require manual testing.
