import { watchRefresh } from "./lib/live";
import { FlagIcon } from "@phosphor-icons/react";
import { MagnifyingGlassIcon as Search } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { ArrowRight, Heart, Shield } from "lucide-react";
import { Skeleton } from "./Account";
import { intentions, profileFields, tags } from "./lib/discovery";
import type { MemberProfile, Tag } from "./lib/discovery";
import { supabase } from "./lib/supabase";
import stickers from "./assets/kesar-stickers.webp";
import ProfilePicture from "./ProfilePicture";
import MemberProfilePage from "./MemberProfile";
import Dropdown from "./Dropdown";
import { ChatLog, ChatWindow } from "./Chat";
import type { ChatMessage } from "./Chat";
import { askMention } from "./lib/mention";
import { ChatComposer } from "./EventTools";
import { uploadMedia } from "./lib/media";

type Like = { sender: string; recipient: string; note: string };
type Go = (path: string) => void;
function TagList({ interests }: { interests: Tag[] }) {
  return (
    <div className="discovery-tags">
      {interests.map((tag) => (
        <span key={tag}>{tags[tag]}</span>
      ))}
    </div>
  );
}
function PersonArt({ name }: { name: string }) {
  const index = [...name].reduce((v, c) => v + c.charCodeAt(0), 0) % 8;
  return (
    <div className="person-art">
      <span
        aria-hidden="true"
        style={{
          backgroundImage: "url(" + stickers + ")",
          backgroundPosition:
            ((index % 4) * 100) / 3 + "% " + (index < 4 ? 0 : 100) + "%",
        }}
      />
    </div>
  );
}
export default function People({
  profile,
  go,
  username,
  mode,
}: {
  profile: MemberProfile;
  go: Go;
  username?: string;
  mode?: string;
}) {
  const [people, setPeople] = useState<MemberProfile[]>();
  const [likes, setLikes] = useState<Like[]>([]);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<Tag | "">("");
  const [intent, setIntent] = useState("");
  const [ageRange, setAgeRange] = useState("");
  const [tab, setTab] = useState("Discover");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const me = profile.user_id;
  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(
      async () => {
        let query = supabase!
          .from("kesar_people")
          .select(profileFields)
          .neq("user_id", me)
          .limit(80);
        const term = search
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N} _]/gu, "");
        if (username) query = query.eq("username", username);
        else if (tab === "Discover") query = query.eq("discoverable", true);
        if (!username && term)
          query = query.or(
            "username.ilike.%" +
              term +
              "%,display_name.ilike.%" +
              term +
              "%,city.ilike.%" +
              term +
              "%",
          );
        if (!username && ageRange) {
          const [minimum, maximum] = ageRange.split("-").map(Number);
          query = query.gte("age", minimum).lte("age", maximum);
        }
        if (!username && tag) query = query.contains("interests", [tag]);
        if (!username && intent)
          query = query.in(
            "intent",
            intent === "activity" ? ["activity"] : [intent, "both"],
          );
        const [list, signals] = await Promise.all([
          query,
          supabase!.from("kesar_people_likes").select("sender,recipient,note"),
        ]);
        if (!active) return;
        if (list.error || signals.error)
          setError(list.error?.message ?? signals.error!.message);
        else {
          setPeople(list.data as MemberProfile[]);
          setLikes(signals.data);
        }
      },
      search ? 220 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [me, username, search, tag, intent, ageRange, tab, version]);
  const incoming = (person: string) =>
    likes.find((l) => l.sender === person && l.recipient === me);
  const outgoing = (person: string) =>
    likes.find((l) => l.recipient === person && l.sender === me);
  const person = people?.[0];
  if (username && error) return <p role="alert">{error}</p>;
  if (username && !people) return <Skeleton label="Loading profile" />;
  if (username && !person)
    return <p>This profile isn’t available in People.</p>;
  if (username && person && mode === "chat")
    return (
      <PeopleChat
        me={me}
        person={person}
        go={go}
        matched={Boolean(incoming(person.user_id) && outgoing(person.user_id))}
      />
    );
  if (username && person && mode === "block")
    return (
      <section className="surface work-screen">
        <h1>Block {person.display_name}?</h1>
        <p>
          This hides your People profiles and private conversations from each
          other. You can undo it in Privacy.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="event-filters">
          <button
            className="solid"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const { error } = await supabase!
                .from("kesar_blocks")
                .insert({ blocked: person.user_id });
              setBusy(false);
              if (error) setError(error.message);
              else go("privacy");
            }}
          >
            Block profile
          </button>
          <button
            className="soft"
            onClick={() => go("report/person/" + person.user_id)}
          >
            <FlagIcon size={18} />{" "}
            <span className="sr-only">Report profile</span>
          </button>
          <button
            className="soft"
            onClick={() => go("people/" + person.username + "/chat")}
          >
            Back to chat
          </button>
        </div>
      </section>
    );
  if (username && person && mode === "like")
    return (
      <section className="surface work-screen">
        <h1>Like {person.display_name}’s prompt</h1>
        <blockquote>{person.answer || person.prompt}</blockquote>
        {!profile.discoverable ? (
          <>
            <p>Enable visibility in your profile to send likes.</p>
            <button className="solid" onClick={() => go("editprofile")}>
              Edit visibility
            </button>
          </>
        ) : (
          <form
            className="event-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              const { error } = await supabase!
                .from("kesar_people_likes")
                .insert({
                  sender: me,
                  recipient: person.user_id,
                  note: note.trim(),
                });
              setBusy(false);
              if (error) setError(error.message);
              else
                go(
                  "people/" +
                    person.username +
                    (incoming(person.user_id) ? "/chat" : ""),
                );
            }}
          >
            <label>
              Add a note (optional)
              <textarea
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button
              className="solid"
              disabled={busy || Boolean(outgoing(person.user_id))}
            >
              <Heart size={16} />{" "}
              {outgoing(person.user_id) ? "Already sent" : "Send like"}
            </button>
          </form>
        )}
      </section>
    );
  if (username && person)
    return (
      <MemberProfilePage
        profile={person}
        go={go}
        actions={
          <>
            {incoming(person.user_id)?.note && (
              <blockquote>{incoming(person.user_id)?.note}</blockquote>
            )}
            {incoming(person.user_id) && outgoing(person.user_id) ? (
              <button
                className="solid"
                onClick={() => go("people/" + person.username + "/chat")}
              >
                Open chat <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className="solid"
                disabled={Boolean(outgoing(person.user_id))}
                onClick={() => go("people/" + person.username + "/like")}
              >
                <Heart size={16} />{" "}
                {outgoing(person.user_id) ? "Like sent" : "Like this prompt"}
              </button>
            )}
          </>
        }
      />
    );
  const ranked = people
    ?.map((p) => ({
      p,
      common: p.interests.filter((tag) => profile.interests.includes(tag)),
    }))
    .filter(
      ({ p }) =>
        tab === "Discover" ||
        (incoming(p.user_id) && (tab !== "Mutual" || outgoing(p.user_id))),
    )
    .sort(
      (a, b) =>
        b.common.length * 2 +
        Number(b.p.pace === profile.pace) -
        (a.common.length * 2 + Number(a.p.pace === profile.pace)),
    );
  return (
    <div className="people-page">
      <h1>People</h1>
      <p>Find someone to share a hobby, a coffee, or a first date.</p>
      <label className="event-search">
        <Search size={20} />
        <span className="sr-only">Search people</span>
        <input
          type="search"
          placeholder="Name, @username or city"
          maxLength={60}
          value={search}
          onChange={(e) => {
            setPeople(undefined);
            setSearch(e.target.value);
          }}
        />
      </label>
      <div className="discovery-filters">
        <Dropdown
          label="Interest"
          value={tag}
          options={[
            { value: "", label: "All interests" },
            ...(Object.entries(tags) as [Tag, string][]).map(
              ([value, label]) => ({ value, label }),
            ),
          ]}
          onChange={(value) => {
            if (value !== tag) {
              setPeople(undefined);
              setTag(value);
            }
          }}
        />
        <Dropdown
          label="Open to"
          value={intent}
          options={[
            { value: "", label: "Anyone" },
            { value: "friends", label: "Friendship" },
            { value: "dating", label: "Dating" },
            { value: "activity", label: "Shared activities" },
          ]}
          onChange={(value) => {
            if (value !== intent) {
              setPeople(undefined);
              setIntent(value);
            }
          }}
        />
        <Dropdown
          label="Age range"
          value={ageRange}
          options={[
            { value: "", label: "Any adult age" },
            { value: "18-24", label: "18–24" },
            { value: "25-34", label: "25–34" },
            { value: "35-44", label: "35–44" },
            { value: "45-54", label: "45–54" },
            { value: "55-120", label: "55+" },
          ]}
          onChange={(value) => {
            if (value !== ageRange) {
              setPeople(undefined);
              setAgeRange(value);
            }
          }}
        />
      </div>
      <div className="event-filters">
        {["Discover", "Likes you", "Mutual"].map((name) => (
          <button
            key={name}
            className={tab === name ? "solid" : "soft"}
            aria-pressed={tab === name}
            onClick={() => {
              if (name !== tab) {
                setPeople(undefined);
                setTab(name);
              }
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button
            className="soft"
            onClick={() => {
              setError("");
              setVersion((v) => v + 1);
            }}
          >
            Retry
          </button>
        </p>
      ) : !ranked ? (
        <Skeleton label="Finding people" />
      ) : !ranked.length ? (
        <p>No profiles here yet.</p>
      ) : (
        <div className="people-grid">
          {ranked.map(({ p, common }) => (
            <article key={p.user_id} className="surface person-prompt">
              <ProfilePicture
                path={p.avatar_path}
                name={p.display_name}
                fallback={<PersonArt name={p.display_name} />}
              />
              <div>
                <h2>
                  {p.display_name}
                  {p.age ? ", " + p.age : ""}
                </h2>
                <span>
                  @{p.username} · {p.city}
                </span>
              </div>
              <div className="prompt-card">
                <small>{p.prompt}</small>
                <h3>
                  {p.answer || "Open to " + intentions[p.intent].toLowerCase()}
                </h3>
              </div>
              <TagList interests={common.length ? common : p.interests} />
              <button
                className="soft"
                onClick={() => go("people/" + p.username)}
              >
                View profile <ArrowRight size={15} />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function PeopleInbox({ user, go }: { user: string; go: Go }) {
  const [threads, setThreads] = useState<MemberProfile[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function read() {
      const signals = await supabase!
        .from("kesar_people_likes")
        .select("sender,recipient")
        .or(`sender.eq.${user},recipient.eq.${user}`);
      if (!active) return;
      if (signals.error) {
        setError(signals.error.message);
        return;
      }
      const incoming = new Set(
        signals.data
          .filter((row) => row.recipient === user)
          .map((row) => row.sender),
      );
      const ids = signals.data
        .filter((row) => row.sender === user && incoming.has(row.recipient))
        .map((row) => row.recipient);
      if (!ids.length) {
        setError("");
        setThreads([]);
        return;
      }
      const result = await supabase!
        .from("kesar_people")
        .select(profileFields)
        .in("user_id", ids)
        .order("display_name");
      if (!active) return;
      if (result.error) setError(result.error.message);
      else {
        setError("");
        setThreads(result.data as MemberProfile[]);
      }
    }
    void read();
    function resume() {
      if (!document.hidden) void read();
    }
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", resume);
    };
  }, [user]);
  return (
    <section className="surface work-screen">
      <h2>People conversations</h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : !threads ? (
        <Skeleton label="Loading People conversations" />
      ) : !threads.length ? (
        <p>Chats appear here after a mutual like in People.</p>
      ) : (
        threads.map((person) => (
          <button
            className="history-item"
            key={person.user_id}
            onClick={() => go("people/" + person.username + "/chat")}
          >
            <b>{person.display_name}</b>
            <span>@{person.username}</span>
          </button>
        ))
      )}
    </section>
  );
}

function PeopleChat({
  me,
  person,
  matched,
  go,
}: {
  me: string;
  person: MemberProfile;
  matched: boolean;
  go: Go;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>();
  const [problem, setProblem] = useState("");
  const [revision, setRevision] = useState(0);
  const peer = person.user_id;
  useEffect(() => {
    if (!matched) return;
    let active = true;
    let pending = false;
    async function read() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const [access, result] = await Promise.all([
          supabase!.rpc("kesar_people_matched", { peer }),
          supabase!
            .from("kesar_people_messages")
            .select("id,sender,body,sent_at,attachment_path,attachment_name")
            .or(
              `and(sender.eq.${me},recipient.eq.${peer}),and(sender.eq.${peer},recipient.eq.${me})`,
            )
            .order("sent_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(100),
        ]);
        if (!active) return;
        if (access.error || result.error) {
          setProblem(access.error?.message ?? result.error!.message);
          return;
        }
        if (!access.data) {
          setMessages(undefined);
          setProblem("This conversation is no longer available.");
          return;
        }
        setProblem("");
        setMessages(result.data!.reverse());
      } finally {
        pending = false;
      }
    }
    const stop = watchRefresh(read, (d) => d.kind === "people_message");
    return () => {
      active = false;
      stop();
    };
  }, [me, peer, matched, revision]);
  if (!matched) return <p>A mutual like is required to chat.</p>;
  return (
    <ChatWindow
      title={person.display_name}
      subtitle={"@" + person.username + " · People"}
      avatar={
        <ProfilePicture
          path={person.avatar_path}
          name={person.display_name}
          fallback={person.display_name.slice(0, 1)}
        />
      }
      action={
        <button
          className="round"
          aria-label="Privacy controls"
          onClick={() => go("people/" + person.username + "/block")}
        >
          <Shield size={18} />
        </button>
      }
      composer={
        messages && (
          <ChatComposer
            send={async (body, file) => {
              const attachment = file
                ? await uploadMedia("people-files", me, peer, file)
                : null;
              const { data: sent, error } = await supabase!
                .from("kesar_people_messages")
                .insert({
                  recipient: peer,
                  body: body || null,
                  attachment_path: attachment,
                  attachment_name: file?.name.slice(0, 120) ?? null,
                })
                .select("id")
                .single();
              if (error) {
                if (attachment)
                  await supabase!.storage
                    .from("people-files")
                    .remove([attachment]);
                throw error;
              }
              setRevision((r) => r + 1);
              if (/@kesar\b/i.test(body)) {
                void askMention("people", sent.id)
                  .then(() => setRevision((r) => r + 1))
                  .catch(() => {});
              }
            }}
          />
        )
      }
    >
      {messages ? (
        <ChatLog
          messages={messages}
          me={me}
          bucket="people-files"
          mentionType="people"
          error={problem}
          notice="Only you and this person can read this chat. Messages mentioning @kesar are sent to the AI provider."
        />
      ) : problem ? (
        <p className="conversation-note" role="alert">
          {problem}
        </p>
      ) : (
        <Skeleton label="Loading messages" />
      )}
    </ChatWindow>
  );
}
