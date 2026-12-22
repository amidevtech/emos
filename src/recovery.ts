import { digest, withoutEntry } from "./inbox";
import { noteRange, check, inbox, type Entry } from "./model";
import type { Store, Write } from "./store";

export type Journal = {
  operation?: string;
  confirmed?: string;
  weeklyItem?: string;
  noteProject?: string;
  sourceHash?: string;
  cleanHash?: string;
  inboxPath?: string;
  writes: Write[];
  source?: Entry;
  marker?: string;
};
export const markerPattern = /^<!-- emos:pending ([A-Za-z0-9+/=]+) -->\r?$/gm;
export const equalText = (a: string | null, b: string | null) =>
  a?.replace(/\r\n/g, "\n") === b?.replace(/\r\n/g, "\n");

export function delta(before: string, after: string) {
  let start = 0,
    end = 0;
  while (start < before.length && before[start] === after[start]) start++;
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  return {
    start,
    removed: before.slice(start, before.length - end),
    inserted: after.slice(start, after.length - end),
  };
}
export async function makeMarker(e: Entry, w: Write) {
  const patch = delta(w.before ?? "", w.after);
  const meta = {
    v: 1,
    id: e.id,
    path: w.path,
    source: await digest(e.raw),
    before: w.before === null ? null : await digest(w.before),
    after: await digest(w.after),
    patch,
  };
  let binary = "";
  for (const b of new TextEncoder().encode(JSON.stringify(meta)))
    binary += String.fromCharCode(b);
  return "<!-- emos:pending " + btoa(binary) + " -->";
}
// Only a locally prepared journal can authorize a write. Never execute vault comments.
export async function prepare(s: Store, j: Journal) {
  const e = j.source;
  if (e && j.sourceHash) {
    check(j.inboxPath === s.c.inbox, "Inbox location changed");
    const raw = await s.read(s.c.inbox);
    check(raw !== null, "Inbox is missing");
    const hash = await digest(raw);
    if (hash === j.cleanHash) {
      const target = j.writes[0]!;
      check(
        equalText(await s.read(target.path), target.after),
        "Destination no longer matches",
      );
    } else
      check(hash === j.sourceHash, "Inbox changed. Compare before resuming.");
    return;
  }
  if (!e || !j.marker) return;
  const raw = await s.read(s.c.inbox);
  check(raw !== null, "Inbox is missing");
  const current = inbox(raw).items.find((x) => x.id === e.id);
  if (!current) {
    const w = j.writes[0]!;
    check(
      !raw.includes(j.marker) && equalText(await s.read(w.path), w.after),
      "Missing source. Compare files first.",
    );
    return;
  }
  check(
    current.raw === e.raw,
    "The original entry has changed. Compare both versions.",
  );
  if (raw.includes(j.marker)) return;
  check(!raw.match(markerPattern), "Another transfer is pending");
  await s.changeInbox((text) => {
    check(text === raw, "Inbox changed");
    return text.replace(
      e.raw,
      () => e.raw + (text.includes("\r\n") ? "\r\n" : "\n") + j.marker!,
    );
  });
}
export function removeMarker(raw: string, marker: string | undefined) {
  if (!marker) return raw;
  return raw
    .replace("\r\n" + marker, "")
    .replace("\n" + marker, "")
    .replace(marker, "");
}
export async function finishTransfer(s: Store, j: Journal) {
  const e = j.source;
  if (!e) return;
  const raw = await s.read(s.c.inbox);
  check(raw !== null, "Inbox is missing");
  if (j.sourceHash) {
    check(j.inboxPath === s.c.inbox, "Inbox location changed");
    const hash = await digest(raw);
    if (hash === j.cleanHash) return;
    check(hash === j.sourceHash, "Inbox changed. Both copies have been kept.");
    await s.changeInbox((text) => {
      check(text === raw, "Inbox changed");
      return withoutEntry(text, e);
    });
    return;
  }
  if (inbox(raw).items.some((x) => x.id === e.id)) {
    await s.changeInbox((text) => {
      check(
        text.includes(e.raw) && (!j.marker || text.includes(j.marker)),
        "Source changed. Keep both versions and compare.",
      );
      return removeMarker(text, j.marker).replace(e.raw, "");
    });
  }
}
// New weekly notes have no block IDs. Compare the saved item under its capture date.
export function containsTransfer(j: Journal, raw: string) {
  if (!j.source) return false;
  if (!j.weeklyItem) return raw.includes("^emos-" + j.source.id);
  const heading = "### " + j.source.at.slice(0, 10);
  const item = j.weeklyItem.split("\n");
  function count(text: string) {
    const lines = text.split(/\r?\n/);
    if (j.noteProject) {
      try {
        const { first, last } = noteRange(lines);
        lines.splice(last);
        lines.splice(0, first);
      } catch {
        return 0;
      }
    }
    const start = lines.indexOf(heading);
    if (start < 0) return 0;
    let matches = 0;
    for (
      let i = start + 1;
      i < lines.length && !/^#{1,3}\s/.test(lines[i]!);
      i++
    ) {
      if (item.every((line, n) => line === lines[i + n])) matches++;
    }
    return matches;
  }
  const expected = count(j.writes[0]!.after);
  return expected > 0 && count(raw) === expected;
}
export async function resolveDestination(
  s: Store,
  w: Write,
  e: Entry,
  retry: boolean,
) {
  const conflict =
    "Multiple files contain this entry. Compare the files before continuing.";
  if (w.path === s.tasksPath) {
    check(containsTransfer(s.data.pending!, w.after), "Missing task ID");
  } else if (w.path.startsWith(s.c.projects + "/")) {
    const expected = s.decode(w.path, w.after);
    const existing = [...s.files.values()].filter(
      (p) => p.id === expected.id || p.tasks.some((t) => t.id === e.id),
    );
    check(
      existing.length <= 1 &&
        (!existing.length || existing[0]!.id === expected.id),
      conflict,
    );
    if (existing[0]) w.path = existing[0].path;
  } else if (retry) {
    const pending = s.data.pending;
    check(pending, "No transfer to resume");
    if (pending.weeklyItem && (await s.read(w.path)) !== null) return;
    const matches: string[] = [];
    const folder = s.vault.getFolderByPath?.(s.c.weeks);
    for (const file of folder?.children ?? []) {
      if (!file.path.endsWith(".md")) continue;
      if (containsTransfer(pending, (await s.read(file.path)) ?? ""))
        matches.push(file.path);
    }
    check(matches.length <= 1, conflict);
    if (matches[0]) w.path = matches[0];
  }
}
export async function resumeJournal(s: Store, retry = true) {
  const j = s.data.pending;
  if (!j) return;
  check(s.ready, "Wait for indexing to finish");
  await prepare(s, j);
  for (const w of j.writes) {
    check(
      w.path.startsWith(s.c.projects + "/") ||
        w.path.startsWith(s.c.weeks + "/") ||
        (!!j.operation && s.plan.matches(w.path)) ||
        (!!j.operation && !j.source && w.personLog && w.path.startsWith(s.c.people + "/")),
      "Invalid destination",
    );
    if (j.source && w === j.writes[0])
      await resolveDestination(s, w, j.source, retry);
    const now = await s.read(w.path);
    if (!equalText(now, w.removeArea || w.retireProject ? null : w.after)) {
      check(now === w.before, "Conflict. Compare the file " + w.path);
      await s.write(w);
    } else if (retry && s.plan.matches(w.path)) {
      await s.refresh(w.path);
    }
  }
  if (j.noteProject) {
    const w = j.writes[0]!,
      raw = await s.read(w.path);
    check(
      raw &&
        equalText(raw, w.after) &&
        s.decode(w.path, raw).id === j.noteProject &&
        containsTransfer(j, raw),
      "Check project note",
    );
  }
  await finishTransfer(s, j);
  if (j.confirmed)
    s.data.uncertain = s.data.uncertain?.filter((x) => x !== j.confirmed);
  await s.clear();
}
export async function confirmExisting(s: Store, current: string) {
  const j = s.data.pending;
  check(j?.source && j.writes.length === 1, "No transfer to confirm");
  const w = j.writes[0]!,
    e = j.source;
  await resolveDestination(s, w, e, true);
  check(current === (await s.read(w.path)), "Destination changed again");
  if (w.path === s.tasksPath) {
    check(containsTransfer(j, current), "Missing task ID");
  } else if (w.path.startsWith(s.c.projects + "/")) {
    const p = s.decode(w.path, current);
    check(
      j.noteProject
        ? p.id === j.noteProject && containsTransfer(j, current)
        : p.id === e.id || p.tasks.some((t) => t.id === e.id),
      "Missing entry ID",
    );
  } else
    check(
      j.weeklyItem
        ? containsTransfer(j, current)
        : current.split("^emos-" + e.id).length === 2,
      "Missing or duplicate weekly entry",
    );
  await finishTransfer(s, j);
  await s.clear();
}
