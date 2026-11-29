export const tags = {
  creative: "Creative",
  outdoors: "Outdoors",
  quiet: "Low-key",
  music: "Music",
  food: "Food",
  fitness: "Fitness",
  games: "Games",
  learning: "Learning",
};
export type Tag = keyof typeof tags;
export type MemberProfile = {
  user_id: string;
  username: string;
  display_name: string;
  city: string;
  bio: string;
  prompt: string;
  answer: string;
  pace: string;
  intent: string;
  interests: Tag[];
  discoverable: boolean;
  avatar_path?: string | null;
  age?: number | null;
};
export const profileFields =
  "user_id,username,display_name,city,bio,prompt,answer,pace,intent,interests,discoverable,avatar_path,age";
export const intentions: Record<string, string> = {
  friends: "Friendship",
  dating: "Dating",
  both: "Friendship or dating",
  activity: "Shared activities",
};
export function eventTags(event: {
  topic: string;
  title: string;
  description: string;
}): Tag[] {
  const value = (event.title + " " + event.description).toLowerCase();
  const extra: [Tag, RegExp][] = [
    ["food", /café|coffee|food|eat|dinner/],
    ["fitness", /walk|hike|run|fitness/],
    ["games", /board game|trivia|chess/],
    ["learning", /beginners?|workshop|learn/],
  ];
  return [
    ...new Set([
      event.topic as Tag,
      ...extra.filter(([, pattern]) => pattern.test(value)).map(([tag]) => tag),
    ]),
  ];
}
export function rankEvents<T extends Parameters<typeof eventTags>[0]>(
  events: T[],
  interests: Tag[],
  related: T[],
) {
  return events
    .map((event) => {
      const labels = eventTags(event);
      const reasons = labels.filter((t) => interests.includes(t));
      const behavior = related.filter(
        (item) => item.topic === event.topic,
      ).length;
      return {
        event,
        reasons,
        behavior,
        score: reasons.length * 3 + Math.min(behavior, 3) * 2,
      };
    })
    .sort((a, b) => b.score - a.score);
}
