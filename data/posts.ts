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

const dayOffset = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return isoDay(d);
};
const ago = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();

// Sample posts only; real posters arrive from the group.
export function seedPosts(): Post[] {
  return [
    {
      id: "seed-1",
      title: "Community Menorah Lighting",
      body: "Hot latkes, donuts and live music. All families welcome.",
      date: dayOffset(2),
      time: "5:30 PM",
      location: "Village Green, Great Neck Plaza",
      source: "seed",
      createdAt: ago(1),
    },
    {
      id: "seed-4",
      title: "Great Neck Zmanim",
      body: "Full minyan schedule for every shul.",
      url: "https://www.gnzmanim.com/",
      source: "seed",
      createdAt: ago(3),
    },
    {
      id: "seed-2",
      title: "Daf Yomi Shiur",
      body: "Daily shiur followed by coffee. Open to everyone.",
      date: dayOffset(0),
      time: "6:30 AM",
      location: "Great Neck Synagogue",
      source: "seed",
      createdAt: ago(20),
    },
    {
      id: "seed-3",
      title: "Winter Coat Drive",
      body: "Drop off gently used coats at the community center lobby all week.",
      date: dayOffset(4),
      time: "9 AM – 5 PM",
      location: "Great Neck Community Center",
      source: "seed",
      createdAt: ago(30),
    },
    {
      id: "seed-5",
      title: "Shabbat Dinner & Speaker",
      body: "Community dinner with a guest speaker. RSVP appreciated.",
      date: dayOffset(5),
      time: "6:15 PM",
      location: "Temple Israel of Great Neck",
      source: "seed",
      createdAt: ago(50),
    },
  ];
}
