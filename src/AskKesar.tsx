import { InvitationPreview } from "./Invitations";
import type { InvitationPlan } from "./Invitations";
import { useEffect, useState } from "react";
import { ArrowUpRight, RotateCcw, Sparkles } from "lucide-react";
import { ChatLog, ChatWindow } from "./Chat";
import type { ChatMessage } from "./Chat";
import { ChatComposer } from "./EventTools";
import type { KesarEvent } from "./EventTools";
import { Skeleton } from "./Account";
import { answerKesar, eventFields } from "./lib/ask-kesar";
import type { Answer } from "./lib/ask-kesar";
import type { MemberProfile } from "./lib/discovery";
import { supabase } from "./lib/supabase";

type Entry = ChatMessage & {
  picks?: Answer["picks"];
  invitation?: InvitationPlan;
};
const starters = [
  "Free campus events",
  "Find a study group",
  "A quiet plan this week",
  "Give me an icebreaker",
];
const followUps = [
  "More options",
  "What should I bring?",
  "Give me an icebreaker",
  "Draft an invite",
];
const eventMessage = (sender: string, body: string): Entry => ({
  id: crypto.randomUUID(),
  sender,
  body,
  sent_at: new Date().toISOString(),
});

function loadConversation(key: string): Entry[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {
    /* The conversation still works when storage is unavailable. */
  }
  return [
    eventMessage(
      "kesar",
      "Hey, I’m Kesar. Tell me what you’d like to do, when you’re free, or how you’d like to meet people. I’ll look through upcoming events to help you make a plan.",
    ),
  ];
}

export default function AskKesar({
  profile,
  go,
  contextId,
}: {
  profile: MemberProfile;
  go: (path: string) => void;
  contextId?: string;
}) {
  const key = "kesar.assistant.v1." + profile.user_id;
  const [entries, setEntries] = useState(() => loadConversation(key));
  const [events, setEvents] = useState<KesarEvent[]>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [localMode, setLocalMode] = useState(false);
  useEffect(() => {
    let active = true;
    const catalog = supabase!
      .from("kesar_events")
      .select(eventFields)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(100);
    const focused = contextId
      ? supabase!
          .from("kesar_events")
          .select(eventFields)
          .eq("id", contextId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null });
    void Promise.all([catalog, focused]).then(([result, selected]) => {
      if (!active) return;
      if (result.error || selected.error)
        setError((result.error ?? selected.error)!.message);
      else {
        const items = result.data ?? [];
        const selectedEvent = selected.data;
        if (
          selectedEvent &&
          !items.some((event) => event.id === selectedEvent.id)
        )
          items.push(selectedEvent);
        setEvents(items);
      }
    });
    return () => {
      active = false;
    };
  }, [retry, contextId]);
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(entries));
    } catch {
      /* Storage is optional. */
    }
  }, [entries, key]);
  const previous = entries.findLast((entry) => entry.picks?.length)?.picks;
  const context = events?.find((event) => event.id === contextId);
  async function send(body: string) {
    if (!events || thinking) return;
    const conversation = [...entries, eventMessage("me", body)].slice(-40);
    setEntries(conversation);
    setThinking(true);
    try {
      const recent = conversation.slice(-12);
      const start = recent.findIndex((entry) => entry.sender === "me");
      const messages = recent.slice(start).map((entry) => ({
        role: entry.sender === "me" ? "user" : "assistant",
        content: (entry.body ?? "").slice(0, 600),
      }));
      const { data, error } = await supabase!.functions.invoke("ask-kesar", {
        body: { messages, contextId },
      });
      if (
        error ||
        !data ||
        typeof data.text !== "string" ||
        !Array.isArray(data.picks)
      )
        throw error ?? new Error("Invalid response");
      setLocalMode(false);
      setEntries((current) =>
        [
          ...current,
          {
            ...eventMessage("kesar", data.text),
            picks: data.picks,
            invitation: data.invitation,
          },
        ].slice(-40),
      );
    } catch {
      const answer = answerKesar(
        conversation
          .filter((item) => item.sender === "me")
          .map((item) => item.body ?? ""),
        events,
        profile.interests,
        previous?.map((item) => item.id),
        Date.now(),
        context?.id,
      );
      setLocalMode(true);
      setEntries((current) =>
        [
          ...current,
          { ...eventMessage("kesar", answer.text), picks: answer.picks },
        ].slice(-40),
      );
    } finally {
      setThinking(false);
    }
  }
  return (
    <ChatWindow
      title="Ask Kesar"
      subtitle={
        context
          ? "Planning for " + context.title
          : "AI event planner · uses the live event catalog"
      }
      avatar={<Sparkles size={22} />}
      action={
        <button
          type="button"
          className="round"
          aria-label="Start a new Ask Kesar chat"
          title="Start a new chat"
          disabled={entries.length <= 1 || thinking}
          onClick={() => {
            try {
              sessionStorage.removeItem(key);
            } catch {
              /* Storage is optional. */
            }
            setEntries(loadConversation(""));
          }}
        >
          <RotateCcw size={18} />
          <span className="new-chat-label">New chat</span>
        </button>
      }
      composer={
        events && (
          <>
            <div className="assistant-starters" aria-label="Suggested messages">
              {(previous
                ? followUps
                : context
                  ? followUps.slice(1)
                  : starters
              ).map((prompt) => (
                <button
                  type="button"
                  key={prompt}
                  className="soft"
                  disabled={thinking}
                  onClick={() => void send(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
            <ChatComposer
              disabled={thinking}
              attachments={false}
              enterToSend
              placeholder="Ask for a plan or follow up…"
              send={async (body) => {
                await send(body);
              }}
            />
          </>
        )
      }
    >
      {error ? (
        <p role="alert" className="conversation-note">
          {error}{" "}
          <button
            className="soft"
            onClick={() => {
              setError("");
              setRetry((r) => r + 1);
            }}
          >
            Retry
          </button>
        </p>
      ) : !events ? (
        <Skeleton label="Loading event catalog" />
      ) : null}
      <ChatLog
        me="me"
        messages={entries}
        pending={thinking}
        notice={
          localMode
            ? "Using the on-device planner. AI is temporarily unavailable."
            : "Messages and your interests may be sent to the AI provider. This conversation is kept in this tab."
        }
        renderExtra={(message) => {
          const picks = (message as Entry).picks;
          const invitation = (message as Entry).invitation;
          return (
            <>
              {invitation && <InvitationPreview plan={invitation} />}{" "}
              {picks?.length ? (
                <div className="assistant-results">
                  {picks.map((pick) => (
                    <button
                      key={pick.id}
                      onClick={() => go("events/" + pick.id)}
                    >
                      <b>
                        {pick.title} <ArrowUpRight size={13} />
                      </b>
                      <small>{pick.reason}</small>
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          );
        }}
      />
    </ChatWindow>
  );
}
