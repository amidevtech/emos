// Markdown list boundaries are significant only outside fenced code blocks.
export const bullet =
  /^([ \t]*)([-*+])(?:[ \t]+(?:\[([ xX])\](?:[ \t]+|$))?|$)(.*)$/;
const width = (indent: string) => indent.replace(/\t/g, "    ").length;

function linesWithMarkers(text: string) {
  let fence = "";
  return text.split(/\r?\n/).map((line) => {
    const mark = /^[ \t]*(\x60{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) fence = "";
      return { line, match: null };
    }
    if (mark) {
      fence = mark;
      return { line, match: null };
    }
    const match = bullet.exec(line);
    return { line, match };
  });
}

export function splitLog(text: string): string[] {
  const lines = linesWithMarkers(text);
  // Pasted lists can have a common left margin.
  let margin = Infinity;
  for (const { line, match } of lines) {
    if (line.trim()) {
      margin = match ? width(match[1]!) : 0;
      break;
    }
  }
  const entries: string[] = [];
  let block: string[] = [];
  function flush() {
    const value = block.join("\n").trim();
    if (value) entries.push(value);
    block = [];
  }
  for (const { line, match } of lines) {
    if (match && width(match[1]!) <= margin) {
      margin = width(match[1]!);
      flush();
    }
    if (match) {
      const cleaned = line.replace(/(?:&#(?:x20|32);[ \t]*)+$/i, "").trimEnd();
      if (!bullet.exec(cleaned)?.[4]?.trim()) continue;
      block.push(cleaned);
    } else block.push(line);
  }
  flush();
  return entries;
}

export type LogTask = { title: string; done: boolean };
export function taskInput(text: string): LogTask {
  const match = /^(?:[-*+]\s+)?\[([ xX])\]\s+(.+)$/.exec(text.trim());
  return match
    ? { title: match[2]!, done: match[1] !== " " }
    : { title: text.trim(), done: false };
}

export function outline(text: string) {
  const [head, ...rest] = linesWithMarkers(text);
  const title = (head?.match?.[4] ?? head?.line ?? "").trim();
  const checkbox = head?.match?.[3];
  const tasks: LogTask[] = [];
  const notes: string[] = [];
  for (const { line, match } of rest) {
    if (match && match[1] && match[3] !== undefined && match[4]?.trim()) {
      tasks.push({ title: match[4].trim(), done: match[3] !== " " });
    } else notes.push(line);
  }
  const kind = tasks.length
    ? "project"
    : checkbox !== undefined
      ? "task"
      : head?.match
        ? "note"
        : "plain";
  const note = notes
    .join("\n")
    .replace(/^\s*\n/, "")
    .trimEnd();
  return {
    title,
    kind,
    tasks,
    note,
    done: checkbox?.toLowerCase() === "x",
    body: rest.map((x) => x.line).join("\n"),
  };
}

export type Edit = { from: number; to: number; text: string };
export type ListAction = "continue" | "indent" | "outdent" | "task" | "note";
export function listEdit(
  value: string,
  start: number,
  end: number,
  action: ListAction,
): Edit | null {
  const from = value.slice(0, start).lastIndexOf("\n") + 1;
  const boundary = end > start && value[end - 1] === "\n" ? end - 1 : end;
  const next = value.indexOf("\n", boundary);
  const to = next < 0 ? value.length : next;
  const current = value.slice(from, to);
  const mark = bullet.exec(current);
  if (action === "continue") {
    if (
      !mark ||
      start !== end ||
      start < from + current.length - mark[4]!.length
    )
      return null;
    const indent = mark[1]!,
      symbol = mark[2]!;
    if (!mark[4]!.trim()) {
      return {
        from,
        to,
        text: indent
          ? indent.replace(/(?:\t| {1,2})$/, "") + current.slice(indent.length)
          : "",
      };
    }
    return {
      from: start,
      to: end,
      text: "\n" + indent + symbol + (mark[3] === undefined ? " " : " [ ] "),
    };
  }
  const text = current
    .split("\n")
    .map((line) => {
      if (action === "indent") return "  " + line;
      if (action === "outdent") return line.replace(/^(?:\t| {1,2})/, "");
      const m = bullet.exec(line);
      const indent = m?.[1] ?? /^\s*/.exec(line)![0];
      const prefix = action === "task" ? "- [ ] " : "- ";
      return indent + prefix + (m?.[4] ?? line.trimStart());
    })
    .join("\n");
  return { from, to, text };
}
