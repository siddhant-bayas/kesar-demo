export type Person = {
  id: string;
  name: string;
  age: number;
  area: string;
  job: string;
  bio: string;
  intent: string;
  prompt: string;
  answer: string;
  photo: number;
  mascot: number;
};
export type Post = {
  id: string;
  author: string;
  text: string;
  photo?: number;
  image?: string;
  likes: string[];
  saved: string[];
  notes: { author: string; text: string }[];
};
export type Story = {
  id: string;
  author: string;
  text: string;
  image?: string;
  at: number;
  seen: string[];
};
type Pair = { from: string; to: string };
export type Social = {
  active: string;
  people: Person[];
  posts: Post[];
  stories: Story[];
  likes: (Pair & { note: string })[];
  friends: (Pair & { accepted: boolean })[];
  messages: (Pair & { id: string; text: string; at: number })[];
};
export const storageKey = "kesar.social.v1";
const day = 86400000;
export const fresh = (s: Story) => Date.now() - s.at < day;
export const other = (pair: Pair, me: string) =>
  pair.from === me ? pair.to : pair.from;
export const between = (pair: Pair, a: string, b: string) =>
  (pair.from === a && pair.to === b) || (pair.from === b && pair.to === a);
export function matched(db: Social, a: string, b: string) {
  return (
    db.likes.some((l) => l.from === a && l.to === b) &&
    db.likes.some((l) => l.from === b && l.to === a)
  );
}
const sampleCover = (index: number) =>
  import.meta.env.BASE_URL + "events/event-" + index + ".webp";
const sampleMoments = [
  [
    "maya",
    "Tested a new glaze at the pottery table. What colour should the next cup be?",
    0,
  ],
  [
    "arjun",
    "One pencil and ten minutes: the garden sketch challenge was harder than it looked.",
    1,
  ],
  [
    "kabir",
    "The study table finally cracked graph traversal. What topic should we bring next time?",
    2,
  ],
  ["dev", "Our listening club had one rule: bring a song with a story.", 3],
  ["maya", "Sunday clay table is back. Bring a friend and make something wonderfully imperfect.", 0],
  ["kabir", "A focused study hour followed by chai is my favourite kind of afternoon.", 2],
  ["isha", "We swapped books and left notes for the next reader. Which book would you bring?", 2],
  ["arjun", "A slow walk and a few quick sketches made the whole week feel lighter.", 1],
  ["dev", "Playlist theme for the next gathering: songs that remind you of home.", 3],
  ["ananya", "Made a tiny zine about the places in Pune that feel like a hug.", 0],
  [
    "isha",
    "A café, two spare seats, and a paperback swap. What’s in your reading pile?",
    2,
  ],
  [
    "ananya",
    "Today’s mini-zine prompt: draw your favourite corner of Pune.",
    1,
  ],
] as const;

function addSampleActivity(db: Social) {
  for (const [index, [author, text, cover]] of sampleMoments.entries()) {
    const id = "sample-moment-" + index;
    if (!db.posts.some((post) => post.id === id)) {
      db.posts.unshift({
        id,
        author,
        text,
        image: sampleCover(cover),
        likes: index % 2 ? ["isha"] : ["maya", "dev"],
        saved: [],
        notes:
          index === 2
            ? [
                {
                  author: "ananya",
                  text: "Let’s try dynamic programming next.",
                },
              ]
            : [],
      });
    }
    const storyId = "sample-story-" + index;
    const previous = db.stories.find((story) => story.id === storyId);
    if (!previous || !fresh(previous)) {
      db.stories = db.stories.filter((story) => story.id !== storyId);
      db.stories.push({
        id: storyId,
        author,
        text,
        image: sampleCover(cover),
        at: Date.now() - (index + 1) * 600000,
        seen: [],
      });
    }
  }
  return db;
}

export function seed(): Social {
  const data = [
    [
      "isha",
      "Isha",
      26,
      "Koregaon Park",
      "Art director",
      "Usually the one who orders one more coffee.",
      "A long-term relationship",
      "My simple pleasures",
      "A window table, a new paperback, and someone who forgets to check their phone.",
      5,
    ],
    [
      "kabir",
      "Kabir",
      28,
      "Aundh",
      "Architect",
      "I judge bookshops by their reading chairs.",
      "A long-term relationship",
      "Together, we could",
      "Pick a book for each other without reading the blurb.",
      7,
    ],
    [
      "maya",
      "Maya",
      27,
      "Baner",
      "Ceramic artist",
      "Making cups that fit both your hands.",
      "Open to exploring",
      "Teach me something about",
      "The one hobby that makes you lose track of time.",
      6,
    ],
    [
      "arjun",
      "Arjun",
      29,
      "Deccan",
      "Photographer",
      "Still developing my last roll of film.",
      "A long-term relationship",
      "My ideal Sunday",
      "A camera walk with no destination and breakfast for lunch.",
      4,
    ],
    [
      "ananya",
      "Ananya",
      26,
      "Kalyani Nagar",
      "Designer",
      "Collecting postcards and good company.",
      "A long-term relationship",
      "The way to win me over",
      "Make me a playlist for a rainy afternoon.",
      3,
    ],
    [
      "dev",
      "Dev",
      30,
      "Camp",
      "Record collector",
      "Always has a B-side recommendation.",
      "Friendship first",
      "My most irrational opinion",
      "Every dinner party needs a vinyl intermission.",
      1,
    ],
  ] as const;
  const people = data.map(
    (
      [id, name, age, area, job, bio, intent, prompt, answer, mascot],
      photo,
    ) => ({
      id,
      name,
      age,
      area,
      job,
      bio,
      intent,
      prompt,
      answer,
      photo,
      mascot,
    }),
  );
  const now = Date.now();
  return {
    active: "ananya",
    people,
    posts: [
      "Sunday coffee tastes better when the afternoon is wide open. Any hidden cafés I should try next?",
      "Found a first edition tucked behind the cookbooks.",
      "First cup out of the kiln. Keeping the wonky handle.",
      "An entire roll of film on one street.",
      "Caught the last five minutes of golden hour.",
      "The record that got me through this week.",
    ].map((text, i) => ({
      id: "post-" + i,
      author: people[i].id,
      text,
      photo: i,
      likes: i === 0 ? ["maya", "dev", "kabir"] : [],
      saved: [],
      notes:
        i === 0
          ? [{ author: "maya", text: "Try the courtyard on Lane 5!" }]
          : [],
    })),
    stories: people
      .filter((p) => p.id !== "ananya")
      .map((p, i) => ({
        id: "story-" + p.id,
        author: p.id,
        text: p.bio,
        at: now - (i + 1) * 3600000,
        seen: [],
      })),
    likes: [
      { from: "isha", to: "ananya", note: "I have just the playlist." },
      { from: "kabir", to: "ananya", note: "Bookshop coffee this weekend?" },
      { from: "ananya", to: "kabir", note: "Absolutely." },
    ],
    friends: [
      { from: "ananya", to: "maya", accepted: true },
      { from: "dev", to: "ananya", accepted: false },
    ],
    messages: [
      {
        id: "hello",
        from: "kabir",
        to: "ananya",
        text: "I found that little bookshop in Aundh. Coffee this weekend?",
        at: now - 3600000,
      },
    ],
  };
}
export function load(): Social {
  const raw = localStorage.getItem(storageKey);
  let saved: Social | undefined;
  try {
    if (raw) saved = JSON.parse(raw) as Social;
  } catch {
    /* Restore the sample feed if its local data is damaged. */
  }
  const db = addSampleActivity(saved ?? seed());
  const next = JSON.stringify(db);
  if (next !== raw) localStorage.setItem(storageKey, next);
  return db;
}
