import { useCallback, useEffect, useRef, useState } from "react";
import {
  MagnifyingGlassIcon,
  EnvelopeSimpleIcon,
  SparkleIcon,
  ArrowUpRightIcon,
  ChatCircleIcon,
  ArrowRightIcon,
} from "@phosphor-icons/react";
import { supabase } from "./lib/supabase";
import { watchRefresh } from "./lib/live";
import { Skeleton } from "./Account";
import { MemberAvatar } from "./MemberStories";
import EventImage from "./EventImage";
import Mascot from "./Mascot";
import "./inbox.css";
type Thread = {
  thread_key: string;
  kind: string;
  title: string;
  subtitle: string;
  route: string;
  avatar_path: string | null;
  cover: number | null;
  poster_path: string | null;
  preview: string;
  activity_at: string;
  is_mine: boolean;
  unread: boolean;
};
function stamp(raw: string) {
  const date = new Date(raw);
  if (date.getFullYear() === 2000) return "";
  const now = new Date();
  return date.toDateString() === now.toDateString()
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}
const filters = [
  ["all", "All"],
  ["unread", "Unread"],
  ["events", "Events"],
  ["people", "People"],
] as const;
export default function Inbox({
  user,
  go,
}: {
  user: string;
  go: (p: string) => void;
}) {
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("all"),
    [rows, setRows] = useState<Thread[]>(),
    [more, setMore] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const requestKey = user + "/" + search + "/" + category;
  const currentKey = useRef(requestKey);
  useEffect(() => {
    currentKey.current = requestKey;
  }, [requestKey]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.trim() !== search) {
        setRows(undefined);
        setError("");
        setSearch(query.trim());
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, search]);
  const read = useCallback(
    async (cursor?: Thread) => {
      const { data, error } = await supabase!.rpc("kesar_conversations", {
        page_size: 31,
        query_text: search,
        category,
        before_at: cursor?.activity_at ?? null,
        before_key: cursor?.thread_key ?? "",
      });
      if (error) throw error;
      return data as Thread[];
    },
    [search, category],
  );
  useEffect(() => {
    let active = true;
    const stop = watchRefresh(async () => {
      try {
        const data = await read();
        if (active) {
          setRows(data.slice(0, 30));
          setMore(data.length > 30);
          setError("");
        }
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    });
    return () => {
      active = false;
      stop();
    };
  }, [read, user]);
  async function open(row: Thread) {
    go(row.route);
    void supabase!
      .from("kesar_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient", user)
      .eq("route", row.route)
      .is("read_at", null);
  }
  return (
    <section className="dm-inbox">
      <header className="dm-inbox-heading">
        <div>
          <p>Your people, your plans</p>
          <h1>
            Messages
            <span className="dm-heading-dot" />
          </h1>
        </div>
        <button
          className="dm-icon-button"
          aria-label="Event invitations"
          title="Event invitations"
          onClick={() => go("invitations")}
        >
          <EnvelopeSimpleIcon size={24} />
        </button>
      </header>
      <label className="dm-search">
        <MagnifyingGlassIcon size={21} />
        <input
          aria-label="Search conversations"
          placeholder="Search names, events or usernames"
          value={query}
          maxLength={80}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <button className="dm-assistant" onClick={() => go("ask")}>
        <span className="dm-kesar-avatar">
          <Mascot n={1} size={50} />
        </span>
        <span>
          <b>
            Ask Kesar <SparkleIcon size={14} weight="fill" />
          </b>
          <small>Find a plan. Bring your people.</small>
        </span>
        <ArrowUpRightIcon size={21} />
      </button>
      <nav className="dm-filters" aria-label="Conversation filters">
        {filters.map(([key, label]) => (
          <button
            key={key}
            className={category === key ? "selected" : ""}
            aria-pressed={category === key}
            onClick={() => {
              if (category !== key) {
                setRows(undefined);
                setError("");
                setCategory(key);
              }
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="dm-thread-list" aria-live="polite">
        {error ? (
          <div className="dm-empty">
            <p role="alert">{error}</p>
            <button
              className="soft"
              onClick={() => {
                setError("");
                setRows(undefined);
                setCategory("all");
                window.dispatchEvent(new Event("online"));
              }}
            >
              Show all conversations
            </button>
          </div>
        ) : !rows ? (
          <Skeleton label="Loading messages" />
        ) : !rows.length ? (
          <div className="dm-empty">
            <ChatCircleIcon size={34} />
            <h2>
              {search
                ? "No conversations found"
                : "Good plans start with a hello"}
            </h2>
            <p>
              {search
                ? "Try another name or event."
                : "Join an event or connect with someone in People. Your conversations will appear here."}
            </p>
            <button className="solid" onClick={() => go("events")}>
              Explore events <ArrowRightIcon size={17} />
            </button>
          </div>
        ) : (
          rows.map((row) => (
            <button
              key={row.thread_key}
              className={"dm-thread" + (row.unread ? " unread" : "")}
              onClick={() => void open(row)}
            >
              <span className={"dm-thread-avatar " + row.kind}>
                {row.kind === "events" ? (
                  <EventImage
                    event={{
                      cover: row.cover ?? 0,
                      poster_path: row.poster_path,
                    }}
                    lazy
                  />
                ) : (
                  <MemberAvatar path={row.avatar_path} name={row.title} />
                )}
              </span>
              <span className="dm-thread-copy">
                <span className="dm-thread-top">
                  <b>{row.title}</b>
                  <time dateTime={row.activity_at}>
                    {stamp(row.activity_at)}
                  </time>
                </span>
                <span className="dm-thread-kind">{row.subtitle}</span>
                <span className="dm-thread-preview">
                  {row.is_mine ? "You: " : ""}
                  {row.preview.replace(/[*_`#]/g, "")}
                </span>
              </span>
              {row.unread && (
                <span className="dm-unread" aria-label="Unread messages" />
              )}
            </button>
          ))
        )}
      </div>
      {more && rows && (
        <button
          className="soft dm-load-more"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const key = requestKey;
              const next = await read(rows.at(-1));
              if (currentKey.current !== key) return;
              setRows((current) => [
                ...(current ?? []),
                ...next
                  .slice(0, 30)
                  .filter(
                    (n) => !current?.some((r) => r.thread_key === n.thread_key),
                  ),
              ]);
              setMore(next.length > 30);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Loading…" : "More conversations"}
        </button>
      )}
    </section>
  );
}
