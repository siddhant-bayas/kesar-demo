import { privateImage } from "./lib/image-cache";
import { FlagIcon } from "@phosphor-icons/react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  FileText,
  Paperclip,
  Send,
  Sparkles,
  Wallet,
} from "lucide-react";
import Dropdown from "./Dropdown";
import { eventDate } from "./lib/ask-kesar";
import { HostGuide } from "./EventDay";
import ImagePicker from "./ImagePicker";
import { supabase } from "./lib/supabase";
import { activityMatch } from "./lib/event-match";
import { Skeleton } from "./Account";
import { fileTypes, imageTypes, uploadMedia } from "./lib/media";
import type { MediaBucket } from "./lib/media";

export type KesarEvent = {
  id: string;
  title: string;
  topic: string;
  venue: string;
  description: string;
  access_notes: string;
  starts_at: string;
  cover: number;
  poster_path?: string | null;
  capacity: number;
  checkin_open: boolean;
  price: number;
  upi_id: string | null;
  host_id: string | null;
  kind?: "social" | "campus" | "study";
  latitude?: number | null;
  longitude?: number | null;
};
const MapPicker = lazy(() => import("./EventMap"));
type Payment = {
  payer: string;
  utr: string;
  name: string;
  state: "pending" | "confirmed" | "rejected";
};
type Go = (path: string) => void;
export function BlockAttendee({
  event,
  peer,
  go,
}: {
  event: KesarEvent;
  peer: string;
  go: Go;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="surface work-screen">
      <h1>Block this attendee?</h1>
      <p>
        Blocking hides private chats and prevents new private connections
        between you. You may still share an event group chat. You can undo this
        in Privacy.
      </p>
      <div className="event-filters">
        <button
          className="solid"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const { error } = await supabase!.rpc("kesar_block_peer", {
              e: event.id,
              peer,
            });
            setBusy(false);
            if (error) setError(error.message);
            else go("privacy");
          }}
        >
          Block attendee
        </button>
        <button className="soft" onClick={() => go("report/person/" + peer)}>
          <FlagIcon size={18} />{" "}
          <span className="sr-only">Report attendee</span>
        </button>
        <button
          className="soft"
          onClick={() => go("events/" + event.id + "/chat/" + peer)}
        >
          Return to chat
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
type InboxRow = {
  event_id: string;
  title: string;
  peer: string | null;
  display_name: string | null;
};
export function EventInbox({ user, go }: { user: string; go: Go }) {
  const [threads, setThreads] = useState<InboxRow[]>();
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let active = true;
    void supabase!.rpc("kesar_inbox").then(({ data, error }) => {
      if (!active) return;
      if (error) setProblem(error.message);
      else setThreads(data ?? []);
    });
    return () => {
      active = false;
    };
  }, [user]);
  return (
    <section className="surface work-screen">
      <h2>Event conversations</h2>
      {problem ? (
        <p role="alert">{problem}</p>
      ) : !threads ? (
        <Skeleton label="Loading conversations" />
      ) : !threads.length ? (
        <p>Reserve an event to join its group chat.</p>
      ) : (
        threads.map((t) => (
          <button
            className="history-item"
            key={t.event_id + "/" + t.peer}
            onClick={() =>
              go(
                "events/" + t.event_id + "/chat" + (t.peer ? "/" + t.peer : ""),
              )
            }
          >
            <b>{t.title}</b>
            <span>{t.display_name ?? "Group chat"}</span>
          </button>
        ))
      )}
    </section>
  );
}
const categories = ["creative", "outdoors", "quiet", "music"];

export function FileLink({
  bucket,
  path,
  name,
  photo = false,
  inline = false,
  refreshKey = "",
}: {
  bucket: MediaBucket;
  path: string;
  name: string;
  photo?: boolean;
  inline?: boolean;
  refreshKey?: string;
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  const cacheKey = bucket + "/" + path + "/" + refreshKey;
  const frame = useRef<HTMLElement | null>(null);
  const [near, setNear] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  const preview =
    photo || (inline && !/\.pdf$/i.test(path) && !/\.pdf$/i.test(name));
  useEffect(() => {
    if (!preview || near || !frame.current) return;
    if (typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setNear(true));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [preview, near]);
  useEffect(() => {
    if (!preview || !near) return;
    let active = true;
    let object = "";
    void privateImage(bucket, path)
      .then((data) => {
        if (!active) return;
        object = URL.createObjectURL(data);
        setLoadedKey(cacheKey);
        setUrl(object);
        setError(false);
      })
      .catch(() => {
        if (active) {
          setLoadedKey(cacheKey);
          setError(true);
        }
      });
    return () => {
      active = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [bucket, path, preview, refreshKey, cacheKey, near]);
  if (preview && url && loadedKey === cacheKey)
    return (
      <img
        ref={(node) => {
          frame.current = node;
        }}
        className="media-image"
        src={url}
        alt={name}
        loading="lazy"
        decoding="async"
      />
    );
  if (photo || (preview && !error))
    return (
      <div
        ref={(node) => {
          frame.current = node;
        }}
        className="media-placeholder"
        aria-label={error ? "Photo unavailable" : "Loading photo"}
      >
        <Camera size={22} />
      </div>
    );
  return (
    <>
      <button
        className="attachment-link"
        onClick={async () => {
          const { data, error } = await supabase!.storage
            .from(bucket)
            .createSignedUrl(path, 45, { download: name });
          if (error || !data) {
            setError(true);
            return;
          }
          if (ref.current) {
            ref.current.href = data.signedUrl;
            ref.current.click();
          }
        }}
      >
        <FileText size={17} />
        {name}
      </button>
      <a ref={ref} hidden download={name} />
      {error && <small role="alert">Attachment unavailable. Try again.</small>}
    </>
  );
}

export function CreateEvent({ go, user }: { go: Go; user: string }) {
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("creative");
  const [posterIndex, setPosterIndex] = useState<number>();
  const [poster, setPoster] = useState<File>();
  const [kind, setKind] = useState("social");
  const [mapOpen, setMapOpen] = useState(false);
  const [pin, setPin] = useState<
    { id: string; label: string; lat: number; lng: number }[]
  >([]);
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tip, setTip] = useState("");
  return (
    <section className="surface work-screen">
      <h1>Create an event</h1>
      <p>
        Publish a small-group activity with a clear plan, venue and capacity.
      </p>
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const fields = new FormData(e.currentTarget);
          const date = new Date(String(fields.get("start")));
          if (!Number.isFinite(+date) || +date <= Date.now()) {
            setError("Choose a future date and time.");
            return;
          }
          setBusy(true);
          setError("");
          let uploaded: string | null = null;
          try {
            if (poster)
              uploaded = await uploadMedia("event-posters", user, null, poster);
            const { data, error } = await supabase!.rpc(
              "kesar_publish_with_poster",
              {
                title,
                topic,
                venue: fields.get("venue"),
                description,
                access_notes: fields.get("access"),
                starts_at: date.toISOString(),
                cover: posterIndex ?? categories.indexOf(topic),
                capacity: Number(fields.get("capacity")),
                price,
                upi_id: fields.get("upi") ?? "",
                event_kind: kind,
                lat: pin[0]?.lat ?? null,
                lng: pin[0]?.lng ?? null,
                poster: uploaded,
              },
            );
            if (error) throw error;
            go("events/" + data);
          } catch (error) {
            if (uploaded)
              await supabase!.storage.from("event-posters").remove([uploaded]);
            setError(
              (error as { message?: string })?.message ??
                "Couldn’t publish this event.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Event name
          <input
            required
            minLength={3}
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Description
          <textarea
            required
            minLength={10}
            maxLength={1200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <button
          className="soft"
          type="button"
          onClick={() => {
            const recommendation = activityMatch(title + " " + description);
            if (!recommendation) {
              setTip(
                "Describe the main activity first and Kesar will suggest a category.",
              );
              return;
            }
            setTopic(recommendation.topic);
            setTip(
              "Suggested " +
                recommendation.topic +
                " from " +
                recommendation.clues.join(", ") +
                ".",
            );
          }}
        >
          <Sparkles size={16} /> Suggest category
        </button>
        {tip && <p role="status">{tip}</p>}
        <Dropdown
          label="Event type"
          value={kind}
          onChange={(next) => {
            setKind(next);
            if (next === "study") setPrice(0);
          }}
          options={[
            { value: "social", label: "Social event" },
            { value: "campus", label: "Campus event" },
            { value: "study", label: "Study group" },
          ]}
        />
        <Dropdown
          label="Category"
          value={topic}
          onChange={setTopic}
          options={categories.map((value) => ({
            value,
            label: value.charAt(0).toUpperCase() + value.slice(1),
          }))}
        />
        <fieldset>
          <legend>Event poster</legend>
          <div className="poster-options">
            {["Pottery", "Outdoors", "Coffee", "Music"].map((label, index) => (
              <button
                key={label}
                type="button"
                className="poster-option"
                aria-label={"Choose " + label + " poster"}
                aria-pressed={
                  !poster &&
                  (posterIndex ?? categories.indexOf(topic)) === index
                }
                disabled={busy}
                onClick={() => {
                  setPosterIndex(index);
                  setPoster(undefined);
                }}
              >
                <img
                  src={
                    import.meta.env.BASE_URL + "events/event-" + index + ".webp"
                  }
                  alt=""
                />
              </button>
            ))}
          </div>
          <ImagePicker
            label="Upload a poster"
            file={poster}
            onChange={setPoster}
            disabled={busy}
          />
        </fieldset>
        <label>
          Venue
          <input name="venue" required minLength={3} maxLength={100} />
        </label>
        <div>
          <button
            type="button"
            className="soft"
            onClick={() => setMapOpen(!mapOpen)}
          >
            {mapOpen ? "Hide map" : "Add venue pin"}
          </button>
          {pin.length > 0 && (
            <button
              type="button"
              className="back-link"
              onClick={() => setPin([])}
            >
              Remove pin
            </button>
          )}
          {mapOpen && (
            <Suspense fallback={<p>Loading map…</p>}>
              <p>Tap the map to set the venue pin.</p>
              <MapPicker
                pins={pin}
                onPoint={(point) =>
                  setPin([{ ...point, id: "venue", label: "Venue" }])
                }
              />
            </Suspense>
          )}
          {pin[0] && (
            <small role="status">
              Venue pin set at {pin[0].lat.toFixed(4)}, {pin[0].lng.toFixed(4)}
            </small>
          )}
        </div>
        <label>
          Accessibility notes
          <input
            name="access"
            required
            maxLength={350}
            placeholder="Step-free entry, seating, noise level"
          />
        </label>
        <label>
          Start time in your device’s timezone
          <input type="datetime-local" name="start" required />
        </label>
        <label>
          Total capacity, including host
          <input
            type="number"
            name="capacity"
            min={2}
            max={60}
            defaultValue={8}
            required
          />
        </label>
        <label>
          Ticket price in rupees
          <input
            type="number"
            min={0}
            max={50000}
            required
            value={price}
            disabled={kind === "study"}
            onChange={(e) => setPrice(Number(e.target.value))}
          />
        </label>
        {price > 0 && (
          <label>
            Host UPI ID
            <input
              name="upi"
              required
              pattern="[A-Za-z0-9._\-]+@[A-Za-z0-9.\-]+"
              placeholder="your-id@bank"
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="solid" disabled={busy}>
          {busy ? "Publishing…" : "Publish event"}
        </button>
      </form>
    </section>
  );
}

function MyPayments({ user, go }: { user: string; go: Go }) {
  type Receipt = {
    state: Payment["state"];
    utr: string;
    kesar_events: Pick<KesarEvent, "id" | "title" | "price">;
  };
  const [receipts, setReceipts] = useState<Receipt[]>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_payment_refs")
      .select("state,utr,kesar_events!inner(id,title,price)")
      .eq("payer", user)
      .order("created_at", { ascending: false })
      .returns<Receipt[]>()
      .then((result) => {
        if (!active) return;
        setError(result.error?.message ?? "");
        if (result.data) setReceipts(result.data);
      });
    return () => {
      active = false;
    };
  }, [user, revision]);
  return (
    <section aria-label="My payments">
      {error ? (
        <p role="alert">{error}</p>
      ) : !receipts ? (
        <Skeleton label="Loading payments" />
      ) : receipts.length ? (
        receipts.map(({ state, utr, kesar_events: event }) => (
          <button
            className="history-item"
            key={event.id}
            onClick={() => go("events/" + event.id + "/checkout")}
          >
            <b>{event.title}</b>
            <span>
              ₹{event.price} ·{" "}
              {state === "pending"
                ? "Awaiting host verification"
                : state === "rejected"
                  ? "Reference needs attention"
                  : "Confirmed"}
            </span>
            <small>Reference ending in {utr.slice(-4)}</small>
          </button>
        ))
      ) : (
        <p>
          Your paid event references will appear here after you submit them.
        </p>
      )}
      <button className="soft" onClick={() => setRevision((n) => n + 1)}>
        Refresh payments
      </button>
    </section>
  );
}

export function MyEvents({
  user,
  go,
  payments,
}: {
  user: string;
  go: Go;
  payments: boolean;
}) {
  const [today] = useState(Date.now);
  const [events, setEvents] = useState<KesarEvent[]>();
  const [view, setView] = useState(payments ? "Payments" : "Upcoming");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_attendees")
      .select("kesar_events(*)")
      .eq("user_id", user)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else
          setEvents(
            (data ?? []).flatMap((row) =>
              row.kesar_events
                ? [row.kesar_events as unknown as KesarEvent]
                : [],
            ),
          );
      });
    return () => {
      active = false;
    };
  }, [user]);
  const list = (events ?? [])
    .filter((e) =>
      view === "Hosting"
        ? e.host_id === user
        : view === "Past"
          ? +new Date(e.starts_at) <= today
          : +new Date(e.starts_at) > today,
    )
    .sort((a, b) =>
      view === "Past"
        ? b.starts_at.localeCompare(a.starts_at)
        : a.starts_at.localeCompare(b.starts_at),
    );
  return (
    <section className="surface work-screen">
      <h1>My events</h1>
      <div className="event-filters">
        {["Upcoming", "Past", "Hosting", "Payments"].map((v) => (
          <button
            key={v}
            aria-pressed={view === v}
            className={view === v ? "solid" : "soft"}
            onClick={() => setView(v)}
          >
            {v}
          </button>
        ))}
      </div>
      {view === "Payments" ? (
        <MyPayments user={user} go={go} />
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !events ? (
        <Skeleton label="Loading your events" />
      ) : list.length ? (
        list.map((e) => (
          <button
            key={e.id}
            className="history-item"
            onClick={() =>
              go("events/" + e.id + (view === "Hosting" ? "/host" : "/pass"))
            }
          >
            <b>{e.title}</b>
            <span>
              {new Date(e.starts_at).toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              · {e.venue}
            </span>
          </button>
        ))
      ) : (
        <div>
          <p>No {view.toLowerCase()} events yet.</p>
          <button
            className="soft"
            onClick={() => go(view === "Hosting" ? "createevent" : "events")}
          >
            {view === "Hosting" ? "Host an event" : "Explore events"}
          </button>
        </div>
      )}
    </section>
  );
}

export function Gallery({ event, user }: { event: KesarEvent; user: string }) {
  type Photo = {
    id: string;
    uploader: string;
    object_path: string;
    caption: string;
  };
  const [items, setItems] = useState<Photo[]>();
  const [photo, setPhoto] = useState<File>();
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase!.rpc("kesar_checked_in", { e: event.id }),
      supabase!
        .from("kesar_gallery")
        .select("id,uploader,object_path,caption")
        .eq("event_id", event.id)
        .order("created_at", { ascending: false })
        .limit(80),
    ]).then(([access, result]) => {
      if (!active) return;
      setReady(Boolean(access.data));
      if (access.error || result.error)
        setError(access.error?.message ?? result.error!.message);
      setItems(result.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [event.id, revision]);
  async function perform(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
      setRevision((n) => n + 1);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : ((e as { message?: string })?.message ?? "Try again."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="work-screen">
      <h1>Event gallery</h1>
      <p>{event.title}</p>
      {error && <p role="alert">{error}</p>}
      {!items ? (
        <Skeleton label="Loading gallery" />
      ) : !ready ? (
        <p>Check in to this event to view the gallery or share photos.</p>
      ) : (
        <>
          <form
            className="surface event-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!photo || busy) return;
              void perform(async () => {
                const path = await uploadMedia(
                  "event-gallery",
                  event.id,
                  user,
                  photo,
                );
                const { error } = await supabase!.from("kesar_gallery").insert({
                  event_id: event.id,
                  uploader: user,
                  object_path: path,
                  caption: caption.trim(),
                });
                if (error) {
                  await supabase!.storage.from("event-gallery").remove([path]);
                  throw error;
                }
                setPhoto(undefined);
                setCaption("");
                if (input.current) input.current.value = "";
              });
            }}
          >
            <label>
              Photo
              <input
                ref={input}
                type="file"
                accept={imageTypes.join(",")}
                onChange={(e) => setPhoto(e.target.files?.[0])}
              />
            </label>
            <label>
              Caption
              <input
                maxLength={300}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />
            </label>
            <p className="muted">
              Share photos only with permission from people in them.
            </p>
            <button className="solid" disabled={!photo || busy}>
              <Camera size={17} /> {busy ? "Saving…" : "Share photo"}
            </button>
          </form>
          {items.length ? (
            <div className="gallery-grid">
              {items.map((p) => (
                <figure key={p.id}>
                  <FileLink
                    bucket="event-gallery"
                    path={p.object_path}
                    name={p.caption || "Shared event photo"}
                    photo
                  />
                  <figcaption>
                    {p.caption}
                    {p.uploader === user && (
                      <button
                        className="soft"
                        disabled={busy}
                        onClick={() =>
                          void perform(async () => {
                            const file = await supabase!.storage
                              .from("event-gallery")
                              .remove([p.object_path]);
                            if (file.error) throw file.error;
                            const { error } = await supabase!
                              .from("kesar_gallery")
                              .delete()
                              .eq("id", p.id);
                            if (error) throw error;
                          })
                        }
                      >
                        Remove photo
                      </button>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <p>Be the first to share a moment from the event.</p>
          )}
        </>
      )}
    </section>
  );
}

export function Checkout({
  event,
  user,
  go,
  displayName,
}: {
  event: KesarEvent;
  user: string;
  go: Go;
  displayName: string;
}) {
  const [existing, setExisting] = useState<Payment | null>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [checkedAt, setCheckedAt] = useState(Date.now);
  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_payment_refs")
      .select("payer,utr,name,state")
      .eq("event_id", event.id)
      .eq("payer", user)
      .maybeSingle()
      .then((result) => {
        if (!active) return;
        setCheckedAt(Date.now());
        setError(result.error?.message ?? "");
        if (!result.error) setExisting(result.data as Payment | null);
      });
    return () => {
      active = false;
    };
  }, [event.id, user, revision]);
  const reload = () => setRevision((n) => n + 1);
  const upi =
    "upi://pay?" +
    new URLSearchParams({
      pa: event.upi_id ?? "",
      pn: event.title,
      am: event.price.toFixed(2),
      cu: "INR",
      tn: "Kesar " + event.title,
    });
  return (
    <section className="surface work-screen">
      <div className="work-icon">
        <Wallet />
      </div>
      <h1>UPI checkout</h1>
      <p>
        {event.title} · ₹{event.price}
      </p>
      {!event.upi_id || !event.price ? (
        <p>This event has no UPI checkout.</p>
      ) : existing === undefined ? (
        error ? (
          <button className="soft" onClick={reload}>
            Retry payment status
          </button>
        ) : (
          <Skeleton label="Loading payment status" />
        )
      ) : existing && existing.state !== "rejected" ? (
        <>
          <p role="status">
            {existing.state === "confirmed"
              ? "Payment confirmed. Your place is reserved."
              : "Reference submitted. Your place is pending host verification."}
          </p>
          <p>Transaction reference · {existing.utr}</p>
          {existing.state === "confirmed" ? (
            <button
              className="solid"
              onClick={() => go("events/" + event.id + "/pass")}
            >
              View event pass
            </button>
          ) : (
            <button className="soft" onClick={reload}>
              Refresh status
            </button>
          )}
          <button className="soft" onClick={() => go("history/payments")}>
            My payments
          </button>
        </>
      ) : Date.parse(event.starts_at) <= checkedAt ? (
        <p>
          Checkout has closed for this event.
          {existing?.state === "rejected" &&
            " The host could not verify your reference."}
        </p>
      ) : (
        <>
          {existing?.state === "rejected" && (
            <p role="status">
              The host couldn’t verify your last reference. Check it before
              submitting again.
            </p>
          )}
          <p>
            Pay <b>{event.upi_id}</b> in your UPI app. Enter the 12-digit
            transaction reference after paying. Your place is reserved after the
            host verifies the transfer.
          </p>
          <a className="solid event-link" href={upi}>
            Open UPI app
          </a>
          <form
            className="event-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              const fields = new FormData(e.currentTarget);
              const { error } = await supabase!.rpc("kesar_submit_payment", {
                e: event.id,
                reference: fields.get("reference"),
                display_name: fields.get("name"),
                connection_intent: fields.get("intent"),
              });
              if (error) setError(error.message);
              else reload();
              setBusy(false);
            }}
          >
            <label>
              Display name
              <input
                name="name"
                defaultValue={displayName.slice(0, 40)}
                required
                minLength={2}
                maxLength={40}
              />
            </label>
            <IntentField />
            <label>
              UPI transaction reference
              <input
                name="reference"
                inputMode="numeric"
                pattern="[0-9]{12}"
                maxLength={12}
                required
              />
            </label>
            <button className="solid" disabled={busy}>
              Submit reference
            </button>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function IntentField() {
  const [intent, setIntent] = useState("activity");
  return (
    <>
      <Dropdown
        label="What are you open to?"
        value={intent}
        onChange={setIntent}
        options={[
          { value: "activity", label: "Just the activity" },
          { value: "friends", label: "Making friends" },
          { value: "dating", label: "Dating" },
          { value: "both", label: "Friendship and dating" },
        ]}
      />
      <input type="hidden" name="intent" value={intent} />
    </>
  );
}

export function HostEvent({ event }: { event: KesarEvent }) {
  const [payments, setPayments] = useState<Payment[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(event.checkin_open);
  const [roster, setRoster] =
    useState<{ user_id: string; name: string; checked_in: boolean }[]>();
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now);
  const checkinStarts = Date.parse(event.starts_at) - 2 * 3600000;
  const checkinEnds = Date.parse(event.starts_at) + 86400000;
  const nextChange = now < checkinStarts ? checkinStarts : checkinEnds;
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const [guests, refs] = await Promise.all([
        supabase!
          .from("kesar_attendees")
          .select("user_id,name,checked_in")
          .eq("event_id", event.id)
          .order("name"),
        event.price
          ? supabase!
              .from("kesar_payment_refs")
              .select("payer,utr,name,state")
              .eq("event_id", event.id)
              .eq("state", "pending")
          : null,
      ]);
      if (!active) return;
      const error = guests.error ?? refs?.error;
      setError(error?.message ?? "");
      if (guests.data) setRoster(guests.data);
      if (refs?.data) setPayments(refs.data);
      setNow(Date.now());
    };
    void refresh();
    return () => {
      active = false;
    };
  }, [event.id, event.price, revision]);
  useEffect(() => {
    if (now >= nextChange) return;
    const id = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(nextChange - now, 2147483647),
    );
    return () => clearTimeout(id);
  }, [now, nextChange]);
  return (
    <section className="surface work-screen">
      <h1>Host tools</h1>
      <p>{event.title}</p>
      <button
        className="soft"
        disabled={busy || opened || now < checkinStarts || now >= checkinEnds}
        onClick={async () => {
          setBusy(true);
          const { error } = await supabase!.rpc("kesar_open_checkin", {
            e: event.id,
          });
          setBusy(false);
          if (error) setError(error.message);
          else setOpened(true);
        }}
      >
        {now >= checkinEnds
          ? "Check-in closed"
          : opened
            ? "Check-in is open"
            : "Open check-in"}
      </button>
      {!opened && now < checkinStarts && (
        <p>
          Check-in opens from {eventDate(new Date(checkinStarts).toISOString())}{" "}
          IST.
        </p>
      )}
      <section className="host-roster">
        <h2>Guest list</h2>
        {roster ? (
          <>
            <p>
              {roster.length} of {event.capacity} places reserved ·{" "}
              {roster.filter((r) => r.checked_in).length} checked in
            </p>
            <ul>
              {roster.map((r) => (
                <li key={r.user_id}>
                  <b>{r.name}</b>
                  <span>{r.checked_in ? "Checked in" : "Reserved"}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          !error && <Skeleton label="Loading guest list" />
        )}
        <button className="soft" onClick={() => setRevision((n) => n + 1)}>
          Refresh guest list{event.price ? " and payments" : ""}
        </button>
      </section>
      <HostGuide event={event} />
      {event.price > 0 && (
        <>
          <h2>UPI references</h2>
          <p>
            Look up the reference in your bank or UPI app and check the amount
            and recipient before confirming.
          </p>
          {!payments ? (
            <Skeleton label="Loading payment references" />
          ) : payments.length ? (
            payments.map((p) => (
              <article className="history-item" key={p.payer}>
                <b>{p.name}</b>
                <span>
                  {p.utr} · ₹{event.price}
                </span>
                <div className="event-filters">
                  {[true, false].map((accepted) => (
                    <button
                      key={String(accepted)}
                      className={accepted ? "solid" : "soft"}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        setError("");
                        const { error } = await supabase!.rpc(
                          "kesar_review_payment",
                          { e: event.id, member: p.payer, accepted },
                        );
                        if (error) setError(error.message);
                        else setRevision((n) => n + 1);
                        setBusy(false);
                      }}
                    >
                      {accepted ? (
                        <>
                          <Check size={16} /> Confirm received
                        </>
                      ) : (
                        "Reject reference"
                      )}
                    </button>
                  ))}
                </div>
              </article>
            ))
          ) : (
            <p>No references awaiting review.</p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function ChatComposer({
  send,
  attachments = true,
  placeholder = "Write a message",
  enterToSend = true,
  disabled = false,
}: {
  send: (body: string, file?: File) => Promise<void>;
  attachments?: boolean;
  placeholder?: string;
  enterToSend?: boolean;
  disabled?: boolean;
}) {
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="chat-compose"
      onSubmit={async (e) => {
        e.preventDefault();
        if (disabled || busy || (!body.trim() && !file)) return;
        setBusy(true);
        setError("");
        const submittedBody = body;
        const submittedFile = file;
        try {
          await send(submittedBody.trim(), submittedFile);
          setBody((current) => (current === submittedBody ? "" : current));
          setFile((current) =>
            current === submittedFile ? undefined : current,
          );
          if (input.current && input.current.files?.[0] === submittedFile)
            input.current.value = "";
        } catch (e) {
          setError(
            (e as { message?: string })?.message ??
              "Could not send. Try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      {error && <p role="alert">{error}</p>}
      {file && (
        <p>
          {file.name}{" "}
          <button
            type="button"
            className="soft"
            onClick={() => {
              setFile(undefined);
              if (input.current) input.current.value = "";
            }}
          >
            Remove
          </button>
        </p>
      )}
      <div className="compose-row">
        {attachments && (
          <label className="file-control">
            <Paperclip size={22} />
            <span className="sr-only">Attach photo or PDF</span>
            <input
              ref={input}
              type="file"
              accept={fileTypes.join(",")}
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
        )}
        <textarea
          aria-label="Message"
          placeholder={placeholder}
          rows={1}
          maxLength={600}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (
              enterToSend &&
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              e.nativeEvent.keyCode !== 229
            ) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button
          className="solid"
          aria-label="Send"
          disabled={disabled || busy || (!body.trim() && !file)}
        >
          <Send size={19} />
        </button>
      </div>
    </form>
  );
}
