import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { supabase } from "./lib/supabase";
import { eventFields, eventDate } from "./lib/ask-kesar";
import type { KesarEvent } from "./EventTools";
import { Skeleton } from "./Account";
import { downloadEvent } from "./lib/calendar";
import "./calendar.css";

const dayKey = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export default function EventCalendar({
  user,
  go,
}: {
  user: string;
  go: (route: string) => void;
}) {
  const [selected, setSelected] = useState(() => dayKey(new Date()));
  const [month, setMonth] = useState(() => selected.slice(0, 7));
  const [events, setEvents] = useState<KesarEvent[]>();
  const [mine, setMine] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const read = async () => {
      const first = new Date(month + "-01T00:00:00+05:30");
      const [year, monthNumber] = month.split("-").map(Number);
      const next = new Date(year, monthNumber, 1);
      const end = new Date(
        next.getFullYear() +
          "-" +
          String(next.getMonth() + 1).padStart(2, "0") +
          "-01T00:00:00+05:30",
      );
      const result = mine
        ? await supabase!
            .from("kesar_attendees")
            .select("kesar_events(*)")
            .eq("user_id", user)
        : await supabase!
            .from("kesar_events")
            .select(eventFields)
            .gte("starts_at", first.toISOString())
            .lt("starts_at", end.toISOString())
            .order("starts_at");
      if (!active) return;
      setError(result.error?.message ?? "");
      if (result.data)
        setEvents(
          mine
            ? result.data.flatMap((row) =>
                "kesar_events" in row && row.kesar_events
                  ? [row.kesar_events as unknown as KesarEvent]
                  : [],
              )
            : (result.data as KesarEvent[]),
        );
    };
    void read();
    return () => {
      active = false;
    };
  }, [month, mine, user]);
  const [year, num] = month.split("-").map(Number);
  const days = new Date(year, num, 0).getDate();
  const offset = (new Date(year, num - 1, 1).getDay() + 6) % 7;
  const listed = events
    ?.filter((e) => dayKey(new Date(e.starts_at)) === selected)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  function change(delta: number) {
    const date = new Date(year, num - 1 + delta, 1);
    const value =
      date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
    setMonth(value);
    setSelected(value + "-01");
  }
  return (
    <section className="event-calendar">
      <h1>Event calendar</h1>
      <div className="calendar-toolbar">
        <button
          className="soft"
          aria-label="Previous month"
          onClick={() => change(-1)}
        >
          <ChevronLeft />
        </button>
        <h2>
          {new Date(year, num - 1, 1).toLocaleDateString("en-IN", {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <button
          className="soft"
          aria-label="Next month"
          onClick={() => change(1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="event-filters">
        <button
          className={!mine ? "solid" : "soft"}
          onClick={() => setMine(false)}
        >
          All events
        </button>
        <button
          className={mine ? "solid" : "soft"}
          onClick={() => setMine(true)}
        >
          My events
        </button>
        <button
          className="soft"
          onClick={() => {
            const today = dayKey(new Date());
            setMonth(today.slice(0, 7));
            setSelected(today);
          }}
        >
          Today
        </button>
      </div>
      <div className="calendar-grid" aria-label="Choose an event date">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <b key={d}>{d}</b>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"empty" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = month + "-" + String(i + 1).padStart(2, "0");
          const count =
            events?.filter((e) => dayKey(new Date(e.starts_at)) === date)
              .length ?? 0;
          return (
            <button
              key={date}
              aria-pressed={selected === date}
              aria-label={date + (count ? ", " + count + " events" : "")}
              onClick={() => setSelected(date)}
            >
              {i + 1}
              {count > 0 && <i />}
            </button>
          );
        })}
      </div>
      <h2>
        {new Date(selected + "T12:00:00+05:30").toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "Asia/Kolkata",
        })}
      </h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : !listed ? (
        <Skeleton label="Loading calendar" />
      ) : !listed.length ? (
        <p>No events on this day.</p>
      ) : (
        listed.map((event) => (
          <article className="calendar-event" key={event.id}>
            <button onClick={() => go("events/" + event.id)}>
              <b>{event.title}</b>
              <span>
                {eventDate(event.starts_at)} · {event.venue}
              </span>
            </button>
            <button
              className="soft"
              aria-label={"Add " + event.title + " to calendar"}
              onClick={() => {
                void downloadEvent(event).catch((e) =>
                  setError((e as Error).message),
                );
              }}
            >
              <Download size={16} /> Add to calendar
            </button>
          </article>
        ))
      )}
    </section>
  );
}
