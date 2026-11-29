import type { KesarEvent } from "../EventTools";
import { activityMatch } from "./event-match";
import { eventTags, tags } from "./discovery";
import type { Tag } from "./discovery";

type Preferences = {
  price?: "free" | "any";
  time?: "today" | "tomorrow" | "weekend" | "week";
  kind?: "campus" | "study" | "social";
  topic?: string;
  clues: string[];
  neighbourhood?: string;
};
export type Answer = {
  text: string;
  picks: { id: string; title: string; reason: string }[];
};
export const eventKinds = {
  social: "Social",
  campus: "Campus",
  study: "Study groups",
} as const;
export const eventFields =
  "id,title,topic,venue,description,access_notes,starts_at,cover,capacity,checkin_open,price,upi_id,host_id,kind,latitude,longitude,poster_path";
export const eventDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));

function readPreferences(prompts: string[]) {
  let prefs: Preferences = { clues: [] };
  for (const raw of prompts) {
    const value = raw.toLowerCase();
    if (/start over|clear filters|any plans/.test(value)) prefs = { clues: [] };
    if (/\b(free|no cost|without paying)\b/.test(value)) prefs.price = "free";
    if (/paid is fine|any price|any budget/.test(value)) prefs.price = "any";
    if (/\b(today|tonight)\b/.test(value)) prefs.time = "today";
    if (/\btomorrow\b/.test(value)) prefs.time = "tomorrow";
    if (/\bweekend\b/.test(value)) prefs.time = "weekend";
    if (/\b(next 7 days|this week|next seven days)\b/.test(value))
      prefs.time = "week";
    if (/\b(any date|any day)\b/.test(value)) prefs.time = undefined;
    if (/\b(study|exam|ds[aa]|interview prep|revision)\b/.test(value))
      prefs.kind = "study";
    else if (/\b(campus|college|students)\b/.test(value)) prefs.kind = "campus";
    else if (/\b(social events|social plans)\b/.test(value))
      prefs.kind = "social";
    if (/any kind|all events/.test(value)) prefs.kind = undefined;
    const match = activityMatch(value);
    if (match?.clues.length) {
      prefs.topic = match.topic;
      prefs.clues = match.clues;
    }
    if (/any activity/.test(value)) {
      prefs.topic = undefined;
      prefs.clues = [];
    }
    const area = value.match(
      /\b(aundh|deccan|shivajinagar|koregaon park|viman nagar|ganeshkhind)\b/,
    )?.[1];
    if (area) prefs.neighbourhood = area;
    else if (/anywhere|any neighbourhood/.test(value))
      prefs.neighbourhood = undefined;
  }
  return prefs;
}

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const weekdayFormat = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
});

export function answerKesar(
  prompts: string[],
  events: KesarEvent[],
  interests: Tag[],
  previous: string[] = [],
  now = Date.now(),
  contextId?: string,
): Answer {
  const current = prompts.at(-1) ?? "";
  const wantsPrep =
    /\b(prepare|prep me|what should i bring|before i go|accessibility)\b/i.test(
      current,
    );
  const wantsStarter =
    /\b(icebreakers?|conversation starters?|start a conversation|first message|say hello)\b/i.test(
      current,
    );
  const wantsInvite = /\b(invite|invitation|draft a message)\b/i.test(current);
  const wantsMore =
    /\b(more options|another option|something else|other options)\b/i.test(
      current,
    );
  const target =
    events.find((event) =>
      current.toLowerCase().includes(event.title.toLowerCase()),
    ) ?? events.find((event) => event.id === (contextId ?? previous[0]));
  if (wantsPrep || wantsStarter || wantsInvite) {
    if (!target && (wantsPrep || wantsInvite))
      return {
        text: "Pick a plan first or ask using its event name, then I can pull up the venue and access notes.",
        picks: [],
      };
    if (wantsInvite && target)
      return {
        text: `Here’s a draft you can copy:\n\n“Hey! I’m thinking of going to ${target.title} at ${target.venue} on ${eventDate(target.starts_at)}. Want to join me?”`,
        picks: [],
      };
    if (wantsPrep && target)
      return {
        text: `${target.title}\n${eventDate(target.starts_at)} · ${target.venue}\n\nFrom the listing: ${target.description}\n\nAccess notes: ${target.access_notes || "The listing has no access notes. Check with the host before travelling."}`,
        picks: [],
      };
    const question =
      target?.kind === "study"
        ? "What’s one topic you’d like us to work through together?"
        : target?.topic === "creative"
          ? "Is there anything you’ve made recently that surprised you?"
          : target?.topic === "outdoors"
            ? "Do you have a favourite quiet spot in Pune?"
            : target?.topic === "music"
              ? "What’s a song you wish you could hear again for the first time?"
              : "What brought you here today?";
    return {
      text: `Try a low-pressure opener:\n\n“${question}”\n\nIf they’d rather listen, give them space to join when they’re ready.`,
      picks: [],
    };
  }
  if (/^\s*(hi|hey|hello|help|what can you do)[?! .]*$/i.test(current))
    return {
      text: "Tell me what you’re up for, such as a free study group this week or a quiet plan in Aundh. I can also pull up access notes, suggest an icebreaker, or draft an invitation after you pick a plan.",
      picks: [],
    };

  const filters = readPreferences(prompts);
  const radiusHint = /\b(near me|nearby|closest)\b/i.test(current);
  const today = dayFormat.format(now);
  const tomorrow = dayFormat.format(now + 86400000);
  const endOfWeek = dayFormat.format(now + 6 * 86400000);
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    weekdayFormat.format(now),
  );
  const saturday = dayFormat.format(now + ((6 - weekday + 7) % 7) * 86400000);
  const sunday = dayFormat.format(now + ((7 - weekday) % 7) * 86400000);
  const options = events
    .filter((event) => {
      if (
        Date.parse(event.starts_at) < now ||
        (wantsMore && previous.includes(event.id))
      )
        return false;
      const date = dayFormat.format(new Date(event.starts_at));
      const timeMatches =
        filters.time === "today"
          ? date === today
          : filters.time === "tomorrow"
            ? date === tomorrow
            : filters.time === "weekend"
              ? weekday === 0
                ? date === today
                : date === saturday || date === sunday
              : filters.time === "week"
                ? date <= endOfWeek
                : true;
      return (
        timeMatches &&
        (filters.price !== "free" || event.price === 0) &&
        (!filters.kind || (event.kind ?? "social") === filters.kind) &&
        (!filters.neighbourhood ||
          event.venue.toLowerCase().includes(filters.neighbourhood))
      );
    })
    .map((event) => {
      const shared = eventTags(event).filter((tag) => interests.includes(tag));
      const words = (
        event.title +
        " " +
        event.description +
        " " +
        event.access_notes
      ).toLowerCase();
      const matchedWords = filters.clues.filter((clue) => words.includes(clue));
      const topicMatch = event.topic === filters.topic;
      return {
        event,
        score:
          matchedWords.length * 5 + Number(topicMatch) * 6 + shared.length * 2,
        reason: [
          filters.kind ? eventKinds[filters.kind] : "",
          matchedWords.length
            ? "Mentions " + matchedWords.slice(0, 2).join(" and ")
            : topicMatch
              ? tags[event.topic as Tag]
              : "",
          event.price ? "₹" + event.price : "Free",
          !matchedWords.length && shared.length
            ? "Matches " + shared.map((tag) => tags[tag]).join(", ")
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Date.parse(a.event.starts_at) - Date.parse(b.event.starts_at),
    );

  const focused =
    filters.topic && !wantsMore
      ? options.filter(
          ({ event, score }) =>
            event.topic === filters.topic ||
            score >
              eventTags(event).filter((tag) => interests.includes(tag)).length *
                2,
        )
      : options;
  const picks = focused
    .slice(0, 3)
    .map(({ event, reason }) => ({ id: event.id, title: event.title, reason }));
  const summary = [
    filters.price === "free" ? "free" : "",
    filters.kind ? eventKinds[filters.kind].toLowerCase() : "",
    filters.time === "week" ? "next seven days" : filters.time,
    filters.neighbourhood,
  ]
    .filter(Boolean)
    .join(" · ");
  if (!picks.length)
    return {
      text: `I couldn’t find an upcoming ${wantsMore ? "alternative" : "match"}${summary ? " for " + summary : ""}. Try another activity, a wider date range, or say “clear filters.”`,
      picks,
    };
  return {
    text: [
      wantsMore
        ? "Here are other listings that fit your filters."
        : "Here are upcoming plans from Kesar’s event listings.",
      summary ? "Filters: " + summary + "." : "",
      radiusHint
        ? "Use Events near me to sort these venues by distance from your location."
        : "",
      "Open a plan to check the details and reserve a place.",
    ]
      .filter(Boolean)
      .join(" "),
    picks,
  };
}
