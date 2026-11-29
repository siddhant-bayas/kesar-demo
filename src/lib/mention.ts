import { supabase } from "./supabase";

export type MentionType = "people" | "event" | "comment";
export const mentionFields = {
  people: "people_message_id",
  event: "event_message_id",
  comment: "feed_reply_id",
} as const;

export async function askMention(type: MentionType, id: string) {
  const { error } = await supabase!.functions.invoke("kesar-mention", {
    body: { type, id },
  });
  if (error)
    throw new Error("Kesar couldn’t reply. You can retry from your message.");
}
