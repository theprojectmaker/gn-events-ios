export type PostKind = "event" | "shiur" | "news" | "tzedaka";

export type Post = {
  id: string;
  kind: PostKind;
  title: string;
  body: string;
  // event/shiur only: ISO date (YYYY-MM-DD) and a display time
  date?: string;
  time?: string;
  location?: string;
  // where it came from; the future WhatsApp bot will publish with "whatsapp"
  source: "manual" | "whatsapp" | "seed";
  createdAt: string; // ISO timestamp
};

export const KIND_LABEL: Record<PostKind, string> = {
  event: "Event",
  shiur: "Shiur",
  news: "Community News",
  tzedaka: "Tzedaka",
};

export const KIND_COLOR: Record<PostKind, string> = {
  event: "#0B3D91",
  shiur: "#7A3E9D",
  news: "#C26A00",
  tzedaka: "#1E7A4C",
};

function dayOffset(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function seedPosts(): Post[] {
  const now = new Date().toISOString();
  return [
    {
      id: "seed-1",
      kind: "event",
      title: "Community Menorah Lighting",
      body: "Hot latkes, donuts and live music. All families welcome.",
      date: dayOffset(1),
      time: "5:30 PM",
      location: "Village Green, Great Neck Plaza",
      source: "seed",
      createdAt: now,
    },
    {
      id: "seed-2",
      kind: "shiur",
      title: "Daf Yomi Shiur",
      body: "Daily shiur followed by coffee. Open to everyone.",
      date: dayOffset(0),
      time: "6:30 AM",
      location: "Great Neck Synagogue",
      source: "seed",
      createdAt: now,
    },
    {
      id: "seed-3",
      kind: "tzedaka",
      title: "Winter Coat Drive",
      body: "Drop off gently used coats at the community center lobby all week.",
      date: dayOffset(3),
      time: "9 AM – 5 PM",
      location: "Great Neck Community Center",
      source: "seed",
      createdAt: now,
    },
    {
      id: "seed-4",
      kind: "news",
      title: "Eruv checked and kosher this week",
      body: "The Great Neck eruv was inspected and is fully up.",
      source: "seed",
      createdAt: now,
    },
    {
      id: "seed-5",
      kind: "event",
      title: "Shabbat Dinner & Speaker",
      body: "Community dinner with a guest speaker. RSVP appreciated.",
      date: dayOffset(5),
      time: "6:15 PM",
      location: "Temple Israel of Great Neck",
      source: "seed",
      createdAt: now,
    },
  ];
}
