import { watchRefresh } from "./lib/live";
import {
  MagnifyingGlassIcon as Search,
  FlagIcon,
  UserPlusIcon,
  SlidersHorizontalIcon,
  CaretDownIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Camera,
  MapPin,
  Shield,
  Heart,
  MessageCircle,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import Feed, { WritePost } from "./Feed";
import Dropdown from "./Dropdown";
import { askMention } from "./lib/mention";
import { EventPass, Reflection } from "./EventDay";
import { publicLink } from "./lib/share";
import EventImage from "./EventImage";
import { downloadEvent } from "./lib/calendar";
import { supabase } from "./lib/supabase";
import { ChatLog, ChatWindow } from "./Chat";
import type { ChatMessage } from "./Chat";
import { eventDate, eventFields, eventKinds } from "./lib/ask-kesar";
import { directions } from "./lib/locations";
import { Skeleton } from "./Account";
import {
  ChatComposer,
  Checkout,
  Gallery,
  HostEvent,
  IntentField,
} from "./EventTools";
import { uploadMedia } from "./lib/media";
import { BlockAttendee } from "./EventTools";
import type { KesarEvent as Event } from "./EventTools";
import "./events.css";
import { eventTags, rankEvents, tags } from "./lib/discovery";
import type { MemberProfile, Tag } from "./lib/discovery";

type Guest = { user_id: string; name: string; checked_in: boolean };
const categories: Record<string, string> = {
  All: "All",
  creative: "Make something",
  outdoors: "Get outside",
  quiet: "Slow & social",
  music: "Listen together",
};
type Access = {
  go: (path: string) => void;
  user: string;
  authorize: () => void;
};

export default function Events({
  id,
  go,
  user,
  ready,
  authorize,
  screen,
  peer,
  profile,
  initialKind,
}: Access & {
  id?: string;
  ready: boolean;
  screen?: string;
  peer?: string;
  profile?: MemberProfile;
  initialKind?: "campus" | "study";
}) {
  const [events, setEvents] = useState<Event[]>();
  const [topic, setTopic] = useState("All");
  const [kind, setKind] = useState(initialKind ?? "");
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<Event[]>();
  const [searchError, setSearchError] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [interest, setInterest] = useState<Tag | "">("");
  const [price, setPrice] = useState("");
  const [time, setTime] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [related, setRelated] = useState<Event[]>([]);
  const [saveError, setSaveError] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [now] = useState(Date.now);

  useEffect(() => {
    if (!user || !supabase) return;
    let active = true;
    void Promise.all([
      supabase
        .from("kesar_event_saves")
        .select("event_id,kesar_events(topic,title,description)")
        .eq("user_id", user),
      supabase
        .from("kesar_attendees")
        .select("kesar_events(topic,title,description)")
        .eq("user_id", user)
        .eq("checked_in", true),
    ]).then(([s, a]) => {
      if (!active) return;
      if (s.error) setSaveError(s.error.message);
      setSaved((s.data ?? []).map((row) => row.event_id));
      setRelated(
        [...(s.data ?? []), ...(a.data ?? [])].flatMap((row) =>
          row.kesar_events ? [row.kesar_events as unknown as Event] : [],
        ),
      );
    });
    return () => {
      active = false;
    };
  }, [user]);
  useEffect(() => {
    let active = true;
    async function read() {
      const query = supabase?.from("kesar_events").select(eventFields);
      const result = await (id
        ? query?.eq("id", id)
        : query
            ?.gte("starts_at", new Date().toISOString())
            .order("starts_at")
            .limit(80));
      if (!active) return;
      if (result?.data) setEvents(result.data);
      else
        setError(
          result?.error?.message ?? "Supabase configuration is required.",
        );
    }
    void read();
    return () => {
      active = false;
    };
  }, [id, retry]);
  useEffect(() => {
    if (!search.trim() || id || !supabase) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void supabase!
        .rpc("kesar_search", {
          term: search.trim(),
          category: topic === "All" ? null : topic,
        })
        .then(({ data, error }) => {
          if (!active) return;
          if (error) setSearchError(error.message);
          else setHits(data ?? []);
        });
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, topic, id]);
  if (error)
    return (
      <section className="surface work-screen">
        <h1>Events unavailable</h1>
        <p role="alert">{error}</p>
        <button
          className="solid"
          onClick={() => {
            setError("");
            setRetry((n) => n + 1);
          }}
        >
          Try again
        </button>
      </section>
    );
  if (!events) return <Skeleton />;
  if (id) {
    const event = events[0];
    if (!event) return <p>Event unavailable.</p>;
    if (!ready) return <Skeleton />;
    if (screen === "reflection" && user)
      return (
        <Reflection key={event.id + user} event={event} user={user} go={go} />
      );
    if (screen === "discussion" && profile) {
      const eventContext = { id: event.id, title: event.title };
      return peer === "new" ? (
        <WritePost go={go} user={user} eventContext={eventContext} />
      ) : (
        <Feed profile={profile} go={go} eventContext={eventContext} />
      );
    }
    if (
      screen === "gallery" ||
      screen === "checkout" ||
      screen === "host" ||
      screen === "block"
    ) {
      if (!user)
        return (
          <section className="surface work-screen">
            <h1>Sign in to continue</h1>
            <button className="solid" onClick={authorize}>
              Sign in
            </button>
          </section>
        );
      if (screen === "gallery") return <Gallery event={event} user={user} />;
      if (screen === "block" && peer)
        return <BlockAttendee event={event} peer={peer} go={go} />;
      if (screen === "checkout")
        return (
          <Checkout
            event={event}
            user={user}
            go={go}
            displayName={profile?.display_name ?? ""}
          />
        );
      return event.host_id === user ? (
        <HostEvent event={event} />
      ) : (
        <p>This screen is for the event host.</p>
      );
    }
    return (
      <>
        {!screen && user && (
          <div className="save-row">
            <button
              className="soft"
              aria-pressed={saved.includes(event.id)}
              disabled={saveBusy}
              onClick={async () => {
                setSaveBusy(true);
                setSaveError("");
                const already = saved.includes(event.id);
                const result = already
                  ? await supabase!
                      .from("kesar_event_saves")
                      .delete()
                      .eq("user_id", user)
                      .eq("event_id", event.id)
                  : await supabase!
                      .from("kesar_event_saves")
                      .insert({ event_id: event.id });
                setSaveBusy(false);
                if (result.error) setSaveError(result.error.message);
                else
                  setSaved((s) =>
                    already
                      ? s.filter((v) => v !== event.id)
                      : [...s, event.id],
                  );
              }}
            >
              {saved.includes(event.id) ? "Saved · Remove" : "Save event"}
            </button>
            {saveError && <span role="alert">{saveError}</span>}
          </div>
        )}
        <EventDetail
          key={id + user}
          event={event}
          user={user}
          authorize={authorize}
          go={go}
          pass={screen === "pass"}
          profileName={profile?.display_name ?? ""}
          chat={screen === "chat"}
          peer={peer}
        />
      </>
    );
  }
  const searching = Boolean(search.trim());
  const available = searching
    ? hits
    : events.filter((e) => topic === "All" || e.topic === topic);
  const cards = available?.filter(
    (e) =>
      (!kind || (e.kind ?? "social") === kind) &&
      (!interest || eventTags(e).includes(interest)) &&
      (!price || (price === "free" ? e.price === 0 : e.price > 0)) &&
      (!time ||
        (+new Date(e.starts_at) <= now + 7 * 86400000 &&
          +new Date(e.starts_at) >= now)) &&
      (!savedOnly || saved.includes(e.id)),
  );
  const recommended =
    !searching && cards?.length
      ? rankEvents(cards, profile?.interests ?? [], related)[0]
      : undefined;
  const featured = recommended?.event;
  function clearSearchResults() {
    setHits(undefined);
    setSearchError("");
  }
  return (
    <div className="events-page">
      <div className="event-toolbar">
        <h1>Find your next plan</h1>
        <div className="event-filters">
          <button className="soft" onClick={() => go("nearby")}>
            <MapPin size={16} /> Near me
          </button>
          <button className="solid" onClick={() => go("createevent")}>
            <PlusIcon size={18} /> Create event
          </button>
        </div>
      </div>
      <p>
        Small-group experiences around Pune. Come for something you enjoy and
        see who you meet.
      </p>
      <div className="event-lanes" aria-label="Event types">
        {[["", "All events"], ...Object.entries(eventKinds)].map(
          ([value, label]) => (
            <button
              key={value}
              className={kind === value ? "solid" : "soft"}
              aria-pressed={kind === value}
              onClick={() => setKind(value as typeof kind)}
            >
              {label}
            </button>
          ),
        )}
      </div>
      <label className="event-search">
        <Search size={21} />
        <span className="sr-only">Search events</span>
        <input
          placeholder="Search events, venues, or activities"
          type="search"
          maxLength={120}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            clearSearchResults();
          }}
        />
      </label>
      {!searching && (
        <>
          <button className="ask-launch" onClick={() => go("ask")}>
            <span className="work-icon">
              <Sparkles size={20} />
            </span>
            <span>
              <b>Ask Kesar</b>
              <small>Find a plan, get ready, or draft an invitation.</small>
            </span>
            <ArrowRight size={19} />
          </button>
          {featured && (
            <button
              className="event-feature"
              onClick={() => go("events/" + featured.id)}
            >
              <EventImage event={featured} />
              <span>
                <small>
                  {recommended?.score ? "PICKED FOR YOU" : "FEATURED IN PUNE"}
                </small>
                <b>{featured.title}</b>
                <span>{eventDate(featured.starts_at)}</span>
                {recommended && recommended.score > 0 && (
                  <span>
                    {recommended.reasons.length
                      ? "Matches " +
                        recommended.reasons.map((t) => tags[t]).join(", ")
                      : "Similar to events you saved or attended"}
                  </span>
                )}
                <span className="feature-link">
                  View event <ArrowRight size={16} />
                </span>
              </span>
            </button>
          )}
        </>
      )}
      <h2>{searching ? "Search results" : "Upcoming events"}</h2>
      <details className="event-filter-panel">
        <summary>
          <SlidersHorizontalIcon size={18} /> Filters
          {interest || time || price || savedOnly || topic !== "All" ? (
            <span className="filter-active">Active</span>
          ) : null}
          <CaretDownIcon className="filter-caret" size={18} />
        </summary>
        <div className="discovery-filters">
          <Dropdown
            label="When"
            value={time}
            onChange={setTime}
            options={[
              { value: "", label: "Any date" },
              { value: "week", label: "Next 7 days" },
            ]}
          />
          <Dropdown
            label="Price"
            value={price}
            onChange={setPrice}
            options={[
              { value: "", label: "Any price" },
              { value: "free", label: "Free" },
              { value: "paid", label: "Paid" },
            ]}
          />
          <Dropdown
            label="Tag"
            value={interest}
            onChange={setInterest}
            options={[
              { value: "", label: "All tags" },
              ...(Object.entries(tags) as [Tag, string][]).map(
                ([value, label]) => ({ value, label }),
              ),
            ]}
          />
          <button
            className={savedOnly ? "solid" : "soft"}
            aria-pressed={savedOnly}
            onClick={() => setSavedOnly(!savedOnly)}
          >
            Saved
          </button>
        </div>
        <div className="event-filters">
          {Object.entries(categories).map(([t, name]) => (
            <button
              key={t}
              className={t === topic ? "solid" : "soft"}
              aria-pressed={t === topic}
              onClick={() => {
                if (t !== topic) {
                  setTopic(t);
                  clearSearchResults();
                }
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </details>
      {searching && searchError ? (
        <p role="alert">{searchError}</p>
      ) : !cards ? (
        <Skeleton label="Searching events" />
      ) : !cards.length ? (
        <p>No events found. Try an activity or venue.</p>
      ) : (
        <div className="event-tiles">
          {cards.map((e) => (
            <button key={e.id} onClick={() => go("events/" + e.id)}>
              <EventImage event={e} lazy />
              <span>
                <small>
                  {e.kind && e.kind !== "social"
                    ? eventKinds[e.kind]
                    : categories[e.topic]}
                  {!e.host_id ? " · Sample" : ""}
                </small>
                <b>{e.title}</b>
                <span>{eventDate(e.starts_at)}</span>
                <span>{e.venue}</span>
                <span>{e.price ? "₹" + e.price : "Free"}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EventDetail({
  event,
  user,
  authorize,
  go,
  chat,
  pass,
  profileName,
  peer,
}: Access & {
  event: Event;
  pass: boolean;
  profileName: string;
  chat: boolean;
  peer?: string;
}) {
  const [guests, setGuests] = useState<Guest[]>();
  const [messages, setMessages] = useState<ChatMessage[]>();
  const [signals, setSignals] = useState<{ recipient: string; kind: string }[]>(
    [],
  );
  const [connections, setConnections] = useState<string[]>([]);
  const [options, setOptions] = useState<{ peer: string; kind: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [actionError, setProblem] = useState("");
  const problem = actionError || refreshError;
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [showLink, setShowLink] = useState(false);
  const [hostOpened, setCheckinOpen] = useState(event.checkin_open);
  const expired = now >= Date.parse(event.starts_at) + 86400000;
  const checkinOpen = !expired && hostOpened;
  const e = event.id;
  const client = supabase!;
  useEffect(() => {
    if (!user) return;
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const q = client
          .from("kesar_messages")
          .select(
            "id,sender,recipient,body,attachment_path,attachment_name,sent_at",
          )
          .eq("event_id", e);
        const [guests, signals, chatResult, choices, currentCheckin] =
          await Promise.all([
            client
              .from("kesar_attendees")
              .select("user_id,name,checked_in")
              .eq("event_id", e),
            client
              .from("kesar_invites")
              .select("recipient,kind")
              .eq("event_id", e),
            !chat
              ? Promise.resolve(null)
              : (peer
                  ? q.or(
                      `and(sender.eq.${user},recipient.eq.${peer}),and(sender.eq.${peer},recipient.eq.${user})`,
                    )
                  : q.is("recipient", null)
                )
                  .order("sent_at", { ascending: false })
                  .order("id", { ascending: false })
                  .limit(100),
            chat
              ? Promise.resolve(null)
              : client.rpc("kesar_connection_options", { e }),
            chat || event.checkin_open
              ? Promise.resolve(null)
              : client
                  .from("kesar_events")
                  .select("checkin_open")
                  .eq("id", e)
                  .single(),
          ]);
        const error =
          guests.error ??
          signals.error ??
          chatResult?.error ??
          choices?.error ??
          currentCheckin?.error;
        if (error) throw error;
        const ids = chat
          ? peer
            ? [peer]
            : []
          : [...new Set((signals.data ?? []).map((row) => row.recipient))];
        const checks = await Promise.all(
          ids.map(async (id) =>
            (await client.rpc("kesar_connected", { e, peer: id })).data
              ? id
              : "",
          ),
        );
        if (!active) return;
        setCheckinOpen(
          currentCheckin?.data?.checkin_open ?? event.checkin_open,
        );
        setRefreshError("");
        setNow(Date.now());
        setGuests(guests.data ?? []);
        setSignals(signals.data ?? []);
        setConnections(checks.filter(Boolean));
        setMessages((chatResult?.data ?? []).reverse());
        setOptions(choices?.data ?? []);
      } catch (err) {
        if (active)
          setRefreshError(
            (err as { message?: string })?.message ??
              "Could not refresh. Try again.",
          );
      } finally {
        pending = false;
      }
    }
    const stop = watchRefresh(
      refresh,
      (d) =>
        d.kind === "event_message" &&
        !!d.route?.startsWith("events/" + e + "/"),
    );
    return () => {
      active = false;
      stop();
    };
  }, [client, e, user, revision, chat, peer, event.checkin_open]);
  const me = guests?.find((g) => g.user_id === user);
  async function act(
    work: () => PromiseLike<{ error: { message: string } | null }>,
    success: string,
  ) {
    setProblem("");
    setNotice("");
    setBusy(true);
    try {
      const result = await work();
      if (result.error) throw result.error;
      setNotice(success);
      setRevision((n) => n + 1);
    } catch (err) {
      setProblem(
        (err as { message?: string })?.message ?? "Could not save. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const checkIn = () =>
    void act(() => client.rpc("kesar_checkin", { e }), "Checked in");
  if (pass) {
    if (!guests && !problem)
      return <Skeleton label="Loading your event pass" />;
    return (
      <>
        {problem && <p role="alert">{problem}</p>}
        {me ? (
          <EventPass
            event={event}
            name={me.name}
            checkedIn={me.checked_in}
            open={checkinOpen}
            expired={expired}
            isHost={user === event.host_id}
            checkIn={checkIn}
            busy={busy}
            go={go}
          />
        ) : (
          <section className="surface work-screen">
            <h1>Event pass unavailable</h1>
            <p>Your pass appears after your reservation is confirmed.</p>
            <button className="soft" onClick={() => go("events/" + e)}>
              Event details
            </button>
          </section>
        )}
      </>
    );
  }
  if (chat) {
    if (!user)
      return (
        <section className="surface work-screen">
          <h1>Sign in to chat</h1>
          <button className="solid" onClick={authorize}>
            Sign in
          </button>
        </section>
      );
    if (!guests || !messages)
      return problem ? (
        <p role="alert">{problem}</p>
      ) : (
        <Skeleton label="Loading conversation" />
      );
    if (!me || (peer && !connections.includes(peer)))
      return (
        <section className="surface work-screen">
          <h1>Conversation unavailable</h1>
          <p>
            Reserve a place to join the group. Private chats require a mutual
            connection.
          </p>
        </section>
      );
    const displayName = (sender: string) =>
      guests.find((guest) => guest.user_id === sender)?.name ?? "Attendee";
    return (
      <ChatWindow
        title={event.title}
        subtitle={peer ? displayName(peer) : "Group chat"}
        avatar={peer ? displayName(peer).charAt(0) : <Users size={22} />}
        action={
          peer && (
            <button
              className="round"
              aria-label="Privacy controls"
              onClick={() => go("events/" + e + "/block/" + peer)}
            >
              <Shield size={18} />
            </button>
          )
        }
        composer={
          <ChatComposer
            send={async (body, file) => {
              const attachment = file
                ? await uploadMedia("event-files", e, user, file)
                : null;
              const { data: sent, error } = await client
                .from("kesar_messages")
                .insert({
                  event_id: e,
                  sender: user,
                  recipient: peer ?? null,
                  body: body || null,
                  attachment_path: attachment,
                  attachment_name: file?.name.slice(0, 120) ?? null,
                })
                .select("id")
                .single();
              if (error) {
                if (attachment)
                  await client.storage.from("event-files").remove([attachment]);
                throw error;
              }
              setProblem("");
              setRevision((n) => n + 1);
              if (/@kesar\b/i.test(body)) {
                void askMention("event", sent.id)
                  .then(() => setRevision((n) => n + 1))
                  .catch(() => {});
              }
            }}
          />
        }
      >
        <ChatLog
          messages={messages}
          me={user}
          name={peer ? undefined : displayName}
          bucket="event-files"
          mentionType="event"
          error={problem}
          notice={
            peer
              ? "Only you and this attendee can read this chat. Messages mentioning @kesar are sent to the AI provider."
              : "Only people with a reservation can read this chat. Messages mentioning @kesar are sent to the AI provider."
          }
        />
      </ChatWindow>
    );
  }
  return (
    <div className="events-page event-detail">
      <EventImage className="event-detail-cover" event={event} />
      <h1>{event.title}</h1>
      <div className="event-meta-line">
        <span>{eventDate(event.starts_at)}</span>
        <a
          href={directions(event.venue, event.latitude, event.longitude)}
          target="_blank"
          rel="noreferrer"
        >
          <MapPin size={14} /> {event.venue}
        </a>
        {event.kind && event.kind !== "social" && (
          <span>{eventKinds[event.kind]}</span>
        )}
        <span>Up to {event.capacity} people</span>
        <span>{event.price ? "₹" + event.price : "Free"}</span>
      </div>
      <p>{event.description}</p>
      {!event.host_id && (
        <p>
          <small>Sample listing for the Kesar demo.</small>
        </p>
      )}
      <div className="event-filters">
        <button
          className="soft"
          onClick={() => {
            void downloadEvent(event).catch((e) =>
              setProblem((e as Error).message),
            );
          }}
        >
          Add to calendar
        </button>
        <button className="soft" onClick={() => go("invite/" + e)}>
          <UserPlusIcon size={18} /> Invite
        </button>
        <button className="soft" onClick={() => go("report/event/" + e)}>
          <FlagIcon size={18} /> <span className="sr-only">Report event</span>
        </button>
        <button className="soft" onClick={() => go("ask/" + e)}>
          <Sparkles size={16} /> Ask Kesar about this event
        </button>
        <button
          className="soft"
          onClick={async () => {
            const url = publicLink("events/" + e);
            try {
              if (navigator.share)
                await navigator.share({ title: event.title, url });
              else {
                await navigator.clipboard.writeText(url);
                setNotice("Event link copied.");
              }
            } catch (error) {
              if (
                !(error instanceof DOMException && error.name === "AbortError")
              )
                setShowLink(true);
            }
          }}
        >
          <Share2 size={16} /> Share event
        </button>
      </div>
      {showLink && (
        <label>
          Event link
          <input
            readOnly
            value={publicLink("events/" + e)}
            onFocus={(ev) => ev.currentTarget.select()}
          />
        </label>
      )}
      <p>
        <b>Accessibility</b> {event.access_notes}
      </p>
      {problem && (
        <p role="alert" className="event-problem">
          {problem}
        </p>
      )}
      {notice && (
        <p role="status" className="event-status">
          {notice}
        </p>
      )}
      <div className="event-filters">
        <button
          className="soft"
          onClick={() => go("events/" + e + "/discussion")}
        >
          <MessageCircle size={17} /> Discussion
        </button>

        {event.host_id && event.host_id === user && (
          <button className="soft" onClick={() => go("events/" + e + "/host")}>
            Host tools
          </button>
        )}
        {me && (
          <button className="soft" onClick={() => go("events/" + e + "/chat")}>
            <MessageCircle size={17} /> Group chat
          </button>
        )}
        {me?.checked_in && (
          <button
            className="soft"
            onClick={() => go("events/" + e + "/gallery")}
          >
            <Camera size={17} /> Event gallery
          </button>
        )}
      </div>
      {!user ? (
        <section className="surface work-screen">
          <h2>Sign in to reserve a place</h2>
          <button className="solid" onClick={authorize}>
            Sign in
          </button>
        </section>
      ) : !guests ? (
        problem ? (
          <button className="soft" onClick={() => setRevision((n) => n + 1)}>
            Try again
          </button>
        ) : (
          <Skeleton label="Loading your reservation" />
        )
      ) : !me && Date.parse(event.starts_at) <= now ? (
        <section className="surface work-screen">
          <h2>Reservations are closed</h2>
          <button className="soft" onClick={() => go("events")}>
            See upcoming events
          </button>
        </section>
      ) : !me && event.price ? (
        <section className="surface work-screen">
          <h2>₹{event.price} per person</h2>
          <button
            className="solid"
            onClick={() => go("events/" + e + "/checkout")}
          >
            UPI checkout
          </button>
        </section>
      ) : !me ? (
        <form
          className="surface event-form work-screen"
          onSubmit={(ev) => {
            ev.preventDefault();
            const f = new FormData(ev.currentTarget);
            void act(
              () =>
                client.rpc("kesar_reserve", {
                  e,
                  display_name: f.get("name"),
                  connection_intent: f.get("intent"),
                }),
              "Your place is reserved",
            );
          }}
        >
          <h2>Reserve your place</h2>
          <label>
            Display name
            <input
              required
              minLength={2}
              maxLength={40}
              name="name"
              defaultValue={profileName.slice(0, 40)}
            />
          </label>
          <IntentField />
          <button className="solid" disabled={busy}>
            Reserve free place
          </button>
        </form>
      ) : (
        <>
          <section className="surface work-screen">
            <h2>
              {me.checked_in ? "You’re checked in" : "Your place is reserved"}
            </h2>
            <div className="event-filters">
              <button
                className="soft"
                onClick={() => go("events/" + e + "/pass")}
              >
                View event pass
              </button>
              {me.checked_in && user !== event.host_id && (
                <button
                  className="soft"
                  onClick={() => go("events/" + e + "/reflection")}
                >
                  Your reflection
                </button>
              )}
            </div>
            {!me.checked_in && checkinOpen && (
              <button className="solid" disabled={busy} onClick={checkIn}>
                {event.host_id ? "Check in" : "Sample event check-in"}
              </button>
            )}
            <p>
              <b>Conversation starter</b> What drew you to this activity?
            </p>
          </section>
          {me.checked_in && (
            <section className="surface work-screen">
              <h2>Keep in touch</h2>
              <p>
                Your choice stays private. Chat opens when you both choose the
                same option.
              </p>
              {guests
                .filter(
                  (g) =>
                    options.some((option) => option.peer === g.user_id) ||
                    connections.includes(g.user_id),
                )
                .map((g) => (
                  <div className="event-peer" key={g.user_id}>
                    <b>{g.name}</b>
                    <div className="event-filters">
                      {options
                        .filter((option) => option.peer === g.user_id)
                        .map(({ kind: k }) => {
                          const sent = signals.some(
                            (s) => s.recipient === g.user_id && s.kind === k,
                          );
                          return (
                            <button
                              className="soft"
                              key={k}
                              disabled={busy || sent}
                              onClick={() =>
                                void act(
                                  () =>
                                    client.rpc("kesar_signal", {
                                      e,
                                      peer: g.user_id,
                                      connection_kind: k,
                                    }),
                                  "Private interest saved",
                                )
                              }
                            >
                              {k === "dating" ? (
                                <Heart size={15} />
                              ) : (
                                <Users size={15} />
                              )}{" "}
                              {sent
                                ? "Interest sent"
                                : k === "dating"
                                  ? "Interested in a date"
                                  : "Connect as friends"}
                            </button>
                          );
                        })}
                      {connections.includes(g.user_id) && (
                        <button
                          className="solid"
                          onClick={() =>
                            go("events/" + e + "/chat/" + g.user_id)
                          }
                        >
                          Chat with {g.name}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              {!options.length && !connections.length && (
                <p>
                  People appear here after you both check in and choose a shared
                  connection preference. You can also catch up in the group
                  chat.
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
