import type { Project, Task } from "./model";
import { addWorkingDays, today, type Detail } from "./planning";
import { personIn, type readPeople } from "./people";
import type { Store } from "./store";

export function delegationDetail(
  previous: Detail,
  fields: Pick<Detail, "owner" | "reason" | "follow">,
  waiting: boolean,
  contacted: boolean,
  day: string,
): Detail {
  const detail = { ...previous, ...fields };
  if (waiting && !detail.since) detail.since = day;
  if (waiting && contacted) {
    if (!detail.contacts?.includes(day)) detail.contacts = [...(detail.contacts ?? []), day];
    if (detail.follow && detail.follow <= day) detail.follow = addWorkingDays(day, 3);
  }
  return detail;
}

export function delegationMeta(s: Store, p: Project, t: Task, index?: ReturnType<typeof readPeople>) {
  const { owner, follow } = s.plan.detail(p, t);
  return [
    owner && personIn(s, owner, p.path, index).label,
    follow && "follow up " + follow,
  ].filter(Boolean);
}

export function followStyle(follow: string | undefined, day = today()) {
  return !follow || follow > day ? "" : follow < day ? "emos-follow-overdue" : "emos-follow-due";
}
