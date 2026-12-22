import type { Store } from "./store";

export type Person = { key: string; label: string; path?: string };
type PersonNote = Person & { path: string; aliases: string[] };
type LinkTarget = (link: string) => string | undefined;
const basename = (path: string) => path.split("/").at(-1)!.replace(/\.md$/i, "");
const normal = (text: string) =>
  text.trim().normalize("NFC").replace(/\s+/gu, " ").toLowerCase();

export function ownerFromText(text: string): string | undefined {
  for (const [mention] of text.matchAll(/(?<![^\s(])@(?:\[\[[^\]\n]+\]\]|[\p{L}\p{N}_.-]+)/gu)) {
    const owner = mention.replace(/[.,:]+$/u, "");
    if (owner.length > 1) return owner;
  }
  return undefined;
}

export function peopleIndex(entries: { path: string; aliases: string[] }[]): PersonNote[] {
  return entries
    .map(({ path, aliases }) => ({
      key: "note:" + path,
      label: basename(path),
      path,
      aliases: aliases.filter((alias) => alias.trim()),
    }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.path.localeCompare(b.path));
}

export function resolvePerson(value: string, index: PersonNote[], linkTarget?: LinkTarget): Person {
  const text = value.trim().replace(/^@/u, "");
  const link = /^\[\[([^\]]+)\]\]$/u.exec(text)?.[1]?.split(/[|#]/u)[0]?.trim();
  const label = link ? basename(link) : value.trim().startsWith("@") ? text.replace(/_/gu, " ") : text;
  const key = normal(label);
  if (link) {
    const path = linkTarget?.(link);
    const matches = path
      ? index.filter((p) => p.path === path)
      : index.filter((p) => normal(p.path.replace(/\.md$/i, "")) === normal(link.replace(/\.md$/i, "")));
    if (matches.length === 1) return matches[0]!;
    if (!path) {
      const byName = index.filter((p) => normal(p.label) === key);
      if (byName.length === 1) return byName[0]!;
    }
  } else if (key) {
    for (const match of [
      (p: PersonNote) => normal(p.label) === key,
      (p: PersonNote) => p.aliases.some((alias) => normal(alias) === key),
      (p: PersonNote) => normal(p.label).split(" ")[0] === key,
    ]) {
      const matches = index.filter(match);
      if (matches.length === 1) return matches[0]!;
      if (matches.length > 1) break;
    }
  }
  return { key: "text:" + key, label: value.trim() };
}

export function readPeople(s: Store) {
  return peopleIndex((s.vault.getMarkdownFiles?.() ?? [])
    .filter((f) => f.path.startsWith(s.c.people + "/"))
    .map((f) => {
      const aliases: unknown = s.app.metadataCache?.getFileCache(f)?.frontmatter?.aliases;
      return {
        path: f.path,
        aliases: typeof aliases === "string" ? [aliases] :
          Array.isArray(aliases) ? aliases.filter((v): v is string => typeof v === "string") : [],
      };
    }));
}

export function personIn(s: Store, value: string, sourcePath: string, index = readPeople(s)) {
  return resolvePerson(value, index,
    (link) => s.app.metadataCache?.getFirstLinkpathDest(link, sourcePath)?.path);
}

export function storeOwner(value: string, person: Person, linkText?: (path: string) => string | undefined) {
  return person.path ? "[[" + (linkText?.(person.path) || person.label) + "]]" : value;
}

export function ownerValue(s: Store, value: string, sourcePath: string, destination = sourcePath, index = readPeople(s)) {
  return storeOwner(value, personIn(s, value, sourcePath, index), (path) => {
    const file = s.file(path);
    return file && s.app.metadataCache?.fileToLinktext(file, destination, true) || undefined;
  });
}

export function knownPeople(s: Store, index = readPeople(s)): Person[] {
  const text = new Map<string, Person>();
  for (const p of s.kanbanItems)
    for (const t of p.tasks) {
      const owner = !t.done && s.plan.detail(p, t).owner;
      if (!owner || !owner.trim()) continue;
      const person = personIn(s, owner, p.path, index);
      if (!person.path && !text.has(person.key)) text.set(person.key, person);
    }
  return [...index, ...[...text.values()].sort((a, b) => a.label.localeCompare(b.label))];
}
