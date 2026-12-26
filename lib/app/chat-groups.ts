/** Sorts chats into Today, Yesterday, Last 7 days, and Older, newest first. Empty groups are left out. */
export function chatGroups<T extends { updatedAt: number }>(chats: T[], now = Date.now()): { title: string; chats: T[] }[] {
  const date = new Date(now);
  /** The start of the day that many days ago, by the calendar, so clock changes don't matter. */
  const day = (ago: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - ago).getTime();
  const starts: [string, number][] = [["Today", day(0)], ["Yesterday", day(1)], ["Last 7 days", day(7)], ["Older", -Infinity]];
  const groups = Map.groupBy(chats.toSorted((a, b) => b.updatedAt - a.updatedAt), (c) => starts.find(([, from]) => c.updatedAt >= from)![0]);
  return [...groups].map(([title, chats]) => ({ title, chats }));
}
