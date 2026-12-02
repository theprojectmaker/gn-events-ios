export type Post = {
  id: string;
  title: string;
  body: string;
  // ISO date (YYYY-MM-DD) the flyer's event happens; flyers are shown in this order
  date?: string;
  time?: string;
  location?: string;
  // flyer picture: a local file now, a URL once the WhatsApp bot publishes
  image?: string;
  // the future WhatsApp bot will publish with "whatsapp"
  source: "manual" | "whatsapp" | "seed";
  createdAt: string; // ISO timestamp
};

function dayOffset(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// Sample posts only, replaced by real flyers.
export function seedPosts(): Post[] {
  const now = new Date().toISOString();
  return [
    {
      id: "seed-1",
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
      title: "Winter Coat Drive",
      body: "Drop off gently used coats at the community center lobby all week.",
      date: dayOffset(3),
      time: "9 AM – 5 PM",
      location: "Great Neck Community Center",
      source: "seed",
      createdAt: now,
    },
    {
      id: "seed-5",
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
