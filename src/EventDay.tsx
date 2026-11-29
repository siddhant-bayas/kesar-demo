import { useEffect, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  Clock,
  MapPin,
  MessageCircle,
  Ticket,
} from "lucide-react";
import Mascot from "./Mascot";
import { Skeleton } from "./Account";
import { eventDate } from "./lib/ask-kesar";
import { activityMatch } from "./lib/event-match";
import { directions } from "./lib/locations";
import { supabase } from "./lib/supabase";
import type { KesarEvent } from "./EventTools";
import "./event-day.css";

type EventPage = { event: KesarEvent; go: (path: string) => void };
const day = 86_400_000;

export function EventPass({
  event,
  go,
  name,
  checkedIn,
  open,
  expired,
  checkIn,
  busy,
  isHost,
}: EventPage & {
  isHost: boolean;
  name: string;
  checkedIn: boolean;
  open: boolean;
  expired: boolean;
  checkIn: () => void;
  busy: boolean;
}) {
  const route = "events/" + event.id;
  return (
    <section className="pass-page">
      <h1>Your event pass</h1>
      <article className="event-pass">
        <header>
          <span>
            <Ticket size={18} />{" "}
            {event.host_id ? "Kesar events" : "Sample event"}
          </span>
          <Mascot n={4} size={70} />
        </header>
        <h2>{event.title}</h2>
        <p>
          <Clock size={16} /> {eventDate(event.starts_at)} IST
        </p>
        <p>
          <MapPin size={16} /> {event.venue}
        </p>
        <footer>
          <div>
            <small>Reserved for</small>
            <b>{name}</b>
          </div>
          <strong>{checkedIn ? "Checked in" : "Reserved"}</strong>
        </footer>
      </article>
      {!checkedIn &&
        (open ? (
          <button className="solid" disabled={busy} onClick={checkIn}>
            {event.host_id ? "Check in" : "Sample event check-in"}
          </button>
        ) : (
          <p>
            {expired
              ? "Check-in has closed for this event."
              : "The check-in button appears here when your host opens it."}
          </p>
        ))}
      <div className="pass-actions">
        <a
          href={directions(event.venue, event.latitude, event.longitude)}
          target="_blank"
          rel="noreferrer"
        >
          <MapPin /> Get directions <ArrowRight />
        </a>
        <button onClick={() => go(route + "/chat")}>
          <MessageCircle /> Group chat <ArrowRight />
        </button>
        {checkedIn && (
          <button onClick={() => go(route + "/gallery")}>
            <Camera /> Event gallery <ArrowRight />
          </button>
        )}
        {checkedIn && !isHost && (
          <button onClick={() => go(route + "/reflection")}>
            <Check /> Your reflection <ArrowRight />
          </button>
        )}
        {isHost && (
          <button onClick={() => go(route + "/host")}>
            <Ticket /> Host tools <ArrowRight />
          </button>
        )}
        <button onClick={() => go(route)}>
          <Ticket /> Event details <ArrowRight />
        </button>
      </div>
    </section>
  );
}

type Ratings = { pace: number; inclusion: number };
const questions = [
  {
    key: "pace",
    label: "How did the pace feel?",
    answers: ["Too slow", "About right", "Too fast"],
  },
  {
    key: "inclusion",
    label: "Did you feel included?",
    answers: ["Rarely", "Sometimes", "Most of the time"],
  },
] as const;

export function Reflection({ event, user, go }: EventPage & { user: string }) {
  const [values, setValues] = useState<Ratings>({ pace: 0, inclusion: 0 });
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<boolean>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase!.rpc("kesar_reflection_open", { e: event.id }),
      supabase!
        .from("kesar_event_reflections")
        .select("pace,inclusion")
        .eq("event_id", event.id)
        .eq("member", user)
        .maybeSingle(),
    ]).then(([window, row]) => {
      if (!active) return;
      const problem = window.error ?? row.error;
      if (problem) {
        setError(problem.message);
        return;
      }
      setOpen(window.data === true);
      if (row.data) {
        setValues(row.data);
        setSaved(true);
      }
    });
    return () => {
      active = false;
    };
  }, [event.id, user, retry]);
  const deadline = eventDate(
    new Date(Date.parse(event.starts_at) + day).toISOString(),
  );
  return (
    <section className="surface work-screen reflection-page">
      <Mascot n={3} size={65} />
      <h1>Your reflection</h1>
      <p>{event.title}</p>
      {error && <p role="alert">{error}</p>}
      {open === undefined ? (
        error ? (
          <button
            className="soft"
            onClick={() => {
              setError("");
              setRetry((n) => n + 1);
            }}
          >
            Try again
          </button>
        ) : (
          <Skeleton label="Loading your reflection" />
        )
      ) : saved && !editing ? (
        <>
          <h2>
            <Check size={20} /> Reflection saved
          </h2>
          {questions.map((q) => (
            <p key={q.key}>
              <b>{q.label}</b> {q.answers[values[q.key] - 1]}
            </p>
          ))}
          <div className="event-filters">
            {open && (
              <button className="soft" onClick={() => setEditing(true)}>
                Edit reflection
              </button>
            )}
            <button className="solid" onClick={() => go("events/" + event.id)}>
              Back to event
            </button>
          </div>
        </>
      ) : !open ? (
        <p>
          Reflections are available to checked-in guests from the start of the
          activity until {deadline} IST. Sample listings open after sample
          check-in.
        </p>
      ) : (
        <form
          className="event-form"
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (busy || !values.pace || !values.inclusion) return;
            setBusy(true);
            setError("");
            const table = supabase!.from("kesar_event_reflections");
            const result = saved
              ? await table
                  .update(values)
                  .eq("event_id", event.id)
                  .eq("member", user)
                  .select("pace,inclusion")
                  .single()
              : await table
                  .insert({ event_id: event.id, ...values })
                  .select("pace,inclusion")
                  .single();
            setBusy(false);
            if (result.error) {
              setError(
                "Couldn’t save your answers. Reload the reflection and try again.",
              );
              setRetry((n) => n + 1);
              return;
            }
            setSaved(true);
            setEditing(false);
          }}
        >
          <p>
            Your individual answers stay private. Hosts can see a group summary
            after three or more guests respond and the feedback window closes.
          </p>
          {questions.map((q) => (
            <fieldset key={q.key}>
              <legend>{q.label}</legend>
              {q.answers.map((answer, i) => (
                <label key={answer}>
                  <input
                    type="radio"
                    name={q.key}
                    required
                    checked={values[q.key] === i + 1}
                    onChange={() =>
                      setValues((v) => ({ ...v, [q.key]: i + 1 }))
                    }
                  />
                  {answer}
                </label>
              ))}
            </fieldset>
          ))}
          <small>Open until {deadline} IST.</small>
          <button
            className="solid"
            disabled={busy || !values.pace || !values.inclusion}
          >
            {busy ? "Saving…" : "Save reflection"}
          </button>
        </form>
      )}
    </section>
  );
}

const activityPrompts: Record<string, string> = {
  study:
    "Ask each person to pick one question. Pair up to try one together, then swap who explains the answer.",
  creative:
    "Ask everyone to try one small sketch or first draft, then invite volunteers to show a detail they like.",
  outdoors:
    "Choose a meeting point, agree on a comfortable pace, and invite pairs to spot one detail on the way.",
  music:
    "Invite each person to suggest a track. Listen to a short selection and ask what stood out.",
  quiet:
    "Give everyone a minute to think of a recommendation. Invite them to share it with one neighbour.",
};

type Recap = {
  state: "collecting" | "private" | "ready";
  pace?: "slower" | "balanced" | "faster";
  inclusion?: "included" | "mixed";
};
export function HostGuide({ event }: { event: KesarEvent }) {
  const [recap, setRecap] = useState<Recap>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void supabase!
      .rpc("kesar_host_recap", { e: event.id })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else setRecap(data);
      });
    return () => {
      active = false;
    };
  }, [event.id, retry]);
  const match = activityMatch(event.title + " " + event.description);
  const topic =
    event.kind === "study" ? "study" : (match?.topic ?? event.topic);
  return (
    <div className="host-guide">
      <header>
        <div>
          <h2>Host guide</h2>
          <p>A suggested opening for {event.title}.</p>
        </div>
        <Mascot n={5} size={62} />
      </header>
      <ol>
        <li>
          <b>Welcome the room</b>
          <p>
            Show people where to meet at {event.venue}. Invite them to pass on
            introductions or take a break.
          </p>
          {event.access_notes && (
            <small>Access notes · {event.access_notes}</small>
          )}
        </li>
        <li>
          <b>Start the activity</b>
          <p>{activityPrompts[topic] ?? activityPrompts.quiet}</p>
        </li>
        <li>
          <b>Make room for everyone</b>
          <p>
            {event.capacity > 8
              ? "Split into groups of three or four and invite each group to share one idea."
              : "Offer a quiet minute before the next round. Invite someone new to go first if they want to."}
          </p>
        </li>
        <li>
          <b>Close together</b>
          <p>
            Ask what people would do again. Point guests to their event pass for
            photos and a private reflection.
          </p>
        </li>
      </ol>
      <section className="host-recap">
        <h2>Group recap</h2>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              className="soft"
              onClick={() => {
                setError("");
                setRetry((n) => n + 1);
              }}
            >
              Try again
            </button>
          </>
        ) : !recap ? (
          <Skeleton label="Loading group recap" />
        ) : recap.state === "collecting" ? (
          <p>
            Feedback closes{" "}
            {eventDate(
              new Date(Date.parse(event.starts_at) + day).toISOString(),
            )}{" "}
            IST. A recap needs at least three guests’ reflections.
          </p>
        ) : recap.state === "private" ? (
          <p>
            The feedback window closed with fewer than three reflections. The
            group’s answers stay private.
          </p>
        ) : (
          <>
            <p>
              <b>Pace</b> ·{" "}
              {recap.pace === "slower"
                ? "The activity felt slow overall. Try a shorter opening round."
                : recap.pace === "faster"
                  ? "The activity felt fast overall. Leave more time between rounds."
                  : "The pace felt balanced overall."}
            </p>
            <p>
              <b>Participation</b> ·{" "}
              {recap.inclusion === "included"
                ? "Guests generally felt included."
                : "Guests had mixed experiences. Try smaller groups and offer more ways to take part."}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
