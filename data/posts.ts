export type Post = {
  id: string;
  title: string;
  body: string;
  // ISO date (YYYY-MM-DD) of the event on the poster; drives the Calendar tab
  date?: string;
  time?: string;
  location?: string;
  // poster picture (local file now, URL once the WhatsApp bot publishes) and its width / height
  image?: string;
  ratio?: number;
  // a plain link from the chat, shown as a sticky note
  url?: string;
  // the future WhatsApp bot will publish with "whatsapp"
  source: "manual" | "whatsapp" | "seed";
  createdAt: string; // ISO timestamp; Home shows newest first
};

export function isoDay(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

