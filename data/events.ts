export type EventCategory =
  | "Library"
  | "Community Center"
  | "Synagogue"
  | "School"
  | "Town"
  | "Business";

export type Event = {
  id: string;
  title: string;
  date: string; // ISO date
  time: string; // display string, e.g. "7:00 PM"
  location: string;
  category: EventCategory;
  description: string;
};

export const EVENTS: Event[] = [
  {
    id: "1",
    title: "Great Neck Library Book Sale",
    date: "2026-12-06",
    time: "10:00 AM – 3:00 PM",
    location: "Great Neck Library, Main Branch",
    category: "Library",
    description:
      "Annual used book sale benefiting library programs. Cash and card accepted.",
  },
  {
    id: "2",
    title: "Menorah Lighting on the Village Green",
    date: "2026-12-07",
    time: "5:30 PM",
    location: "Village Green, Great Neck Plaza",
    category: "Town",
    description:
      "Community menorah lighting with hot cocoa and live music, hosted by Great Neck Plaza.",
  },
  {
    id: "3",
    title: "Parenting Center Toy Drive Drop-off",
    date: "2026-12-10",
    time: "9:00 AM – 5:00 PM",
    location: "Great Neck Community Center",
    category: "Community Center",
    description:
      "Drop off new, unwrapped toys for local families in need this winter.",
  },
  {
    id: "4",
    title: "Shabbat Dinner & Speaker Series",
    date: "2026-12-12",
    time: "6:15 PM",
    location: "Temple Israel of Great Neck",
    category: "Synagogue",
    description:
      "Community Shabbat dinner followed by a guest speaker. RSVP requested.",
  },
  {
    id: "5",
    title: "GNN PTA Winter Craft Fair",
    date: "2026-12-13",
    time: "11:00 AM – 2:00 PM",
    location: "Great Neck North High School Gym",
    category: "School",
    description:
      "Local vendors, student art, and baked goods. Proceeds support PTA programs.",
  },
  {
    id: "6",
    title: "Small Business Saturday Stroll",
    date: "2026-12-14",
    time: "12:00 PM – 6:00 PM",
    location: "Middle Neck Road shops",
    category: "Business",
    description:
      "Shop local with discounts and giveaways from Middle Neck Road merchants.",
  },
];
