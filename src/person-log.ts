import { visible } from "./model";

export function appendPersonLog(raw: string, agenda: string) {
  const nl = raw.includes("\r\n") ? "\r\n" : "\n";
  const lines = raw.split(/\r?\n/u);
  const frontmatter = /^(?:\uFEFF)?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/u.exec(raw);
  const start = frontmatter?.[0].split(/\r?\n/u).length ?? 0;
  const headings = visible(lines);
  const log = headings.findIndex((line, i) => i >= start && /^##[ \t]+Log[ \t]*$/u.test(line));
  const entry = agenda.trim().split(/\r?\n/u).map((line) => /^(?:##|###) /u.test(line) ? "#" + line : line);
  if (log < 0) {
    const prefix = raw.trim() ? raw.replace(/(?:\r?\n)*$/u, "") + nl + nl : "";
    return prefix + ["## Log", "", ...entry, ""].join(nl);
  }
  const end = headings.findIndex((line, i) => i > log && /^#{1,2}[ \t]/u.test(line));
  let at = end < 0 ? lines.length : end;
  while (at > log + 1 && !lines[at - 1]?.trim()) at--;
  const separator = lines[at]?.trim() || at === lines.length ? [""] : [];
  lines.splice(at, 0, "", ...entry, ...separator);
  return lines.join(nl);
}
