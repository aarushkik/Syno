import type { Connector } from "./types";

type Item = { id: string; title: string; detail: string; file: string; text: string };

/** A connector with made-up items, so the whole flow can be used before the real connection exists. */
function sample(info: Omit<Connector, "kind" | "search" | "open">, items: Item[]): Connector {
  return {
    ...info,
    kind: "sample",
    async search(query) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      return items.filter((i) => words.every((w) => `${i.title} ${i.detail} ${i.text}`.toLowerCase().includes(w))).map(({ id, title, detail }) => ({ id, title, detail }));
    },
    async open(id) {
      const item = items.find((i) => i.id === id);
      if (!item) throw new Error("This item no longer exists.");
      return { name: item.file, text: `[Sample from ${info.name}. This is made up.]\n\n${item.text}` };
    },
  };
}

export const samples: Connector[] = [
  sample({ id: "google-drive", name: "Google Drive", about: "Use your documents in a chat.", category: "Files", reads: ["Names of your files", "Text of the files you pick"] }, [
    { id: "d1", title: "History essay draft", detail: "Document, edited Monday", file: "history-essay-draft.md", text: "# Causes of the French Revolution\n\nThe crisis had money, hunger, and new ideas behind it. By 1789 the crown spent about half its income on debt.\n\nTo do: add a source for the bread prices." },
    { id: "d2", title: "Science fair budget", detail: "Sheet, edited last week", file: "science-fair-budget.csv", text: "item,cost\nposter board,12\nsensors,34\nbatteries,8" },
    { id: "d3", title: "Club meeting notes", detail: "Document, edited in November", file: "club-meeting-notes.md", text: "# Robotics club\n\n- Next meeting is Tuesday at 3:30.\n- Maya brings the spare wheels." },
  ]),
  sample({ id: "gmail", name: "Gmail", about: "Summarize or answer an email.", category: "Messages", reads: ["Subjects and senders", "Text of the emails you pick"] }, [
    { id: "g1", title: "Field trip form due Friday", detail: "From Ms. Alvarez", file: "email-field-trip.txt", text: "From: Ms. Alvarez\nSubject: Field trip form due Friday\n\nPlease bring the signed form by Friday. The bus leaves at 8:15, and lunch is not included." },
    { id: "g2", title: "Practice moved to 5 pm", detail: "From Coach Lee", file: "email-practice.txt", text: "From: Coach Lee\nSubject: Practice moved to 5 pm\n\nThe gym is booked, so Thursday's practice starts at 5 pm. Tell me if you can't come." },
  ]),
  sample({ id: "google-calendar", name: "Google Calendar", about: "Plan around your week.", category: "Work", reads: ["Event names, times, and places"] }, [
    { id: "c1", title: "This week", detail: "5 events", file: "calendar-this-week.md", text: "- Mon 3:30 pm: Robotics club\n- Tue 10:00 am: Math test, room 208\n- Wed 6:00 pm: Dentist\n- Thu 5:00 pm: Practice\n- Fri 8:15 am: Field trip" },
    { id: "c2", title: "Next week", detail: "2 events", file: "calendar-next-week.md", text: "- Tue 3:30 pm: Robotics club\n- Fri: Essay due" },
  ]),
  sample({ id: "notion", name: "Notion", about: "Bring in pages and notes.", category: "Work", reads: ["Titles of your pages", "Text of the pages you pick"] }, [
    { id: "n1", title: "Reading list", detail: "Page", file: "reading-list.md", text: "# Reading list\n\n- [x] The Great Gatsby\n- [ ] Things Fall Apart, by January 10\n- [ ] Pick one more" },
    { id: "n2", title: "App ideas", detail: "Page", file: "app-ideas.md", text: "# App ideas\n\n1. A bus tracker that works offline\n2. A shared grocery list with prices" },
  ]),
  sample({ id: "slack", name: "Slack", about: "Catch up on a conversation.", category: "Messages", reads: ["Names of your channels", "Messages in the threads you pick"] }, [
    { id: "s1", title: "#robotics: wheel problem", detail: "6 messages", file: "slack-wheel-problem.md", text: "**Maya:** The left wheel slips on turns.\n**Jo:** Is it the glue or the motor?\n**Maya:** The motor is fine. I think the tire is worn.\n**Jo:** Let's order two. $9 each." },
    { id: "s2", title: "#yearbook: photo deadline", detail: "3 messages", file: "slack-photo-deadline.md", text: "**Sam:** Photos are due on the 14th.\n**Ana:** Clubs too?\n**Sam:** Yes, everything." },
  ]),
  sample({ id: "linear", name: "Linear", about: "Look at tasks and bugs.", category: "Work", reads: ["Titles and states of your issues", "Text of the issues you pick"] }, [
    { id: "l1", title: "APP-12 Login button does nothing on phones", detail: "In progress", file: "app-12.md", text: "# APP-12 Login button does nothing on phones\n\nSteps: open the site on a phone, tap Log in. Nothing happens. It works on a computer." },
    { id: "l2", title: "APP-15 Add dark mode", detail: "To do", file: "app-15.md", text: "# APP-15 Add dark mode\n\nFollow the device setting, with a switch in Settings." },
  ]),
];
