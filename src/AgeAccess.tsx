import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, CalendarDays, LogOut } from "lucide-react";
import { Skeleton } from "./Account";
import { supabase } from "./lib/supabase";
import { ageOnDate } from "./lib/age-access";
import { eventDate } from "./lib/ask-kesar";
import "./finish.css";

export function AgeGate({ done }: { done: (age: number) => void }) {
  const [value, setValue] = useState("");
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <section className="surface work-screen">
      <h1>How old are you?</h1>
      <p>
        Kesar is for ages 13 and up. Ages 13–17 can browse curated sample
        activities. Live profiles, messaging, community posting, and dating are
        for adults.
      </p>
      <form
        className="event-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const age = ageOnDate(value);
          if (busy) return;
          if (!Number.isInteger(age) || age < 13 || age > 120) {
            setProblem(
              "Enter a valid date of birth. Kesar is available from age 13.",
            );
            return;
          }
          setBusy(true);
          setProblem("");
          const { error } = await supabase!
            .from("kesar_age_access")
            .insert({ age_at_entry: age, birth_date: value });
          if (error?.code === "23505") {
            const result = await supabase!
              .from("kesar_age_access")
              .select("age_at_entry,birth_date")
              .single();
            if (result.data) {
              done(
                result.data.birth_date
                  ? ageOnDate(result.data.birth_date)
                  : result.data.age_at_entry,
              );
              return;
            }
          }
          if (error) {
            setProblem(error.message);
            setBusy(false);
          } else done(age);
        }}
      >
        <label>
          Date of birth
          <input
            type="date"
            max={today}
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <p>
          <small>
            Your date of birth stays private and determines which experience
            opens for your account.
          </small>
        </p>
        {problem && <p role="alert">{problem}</p>}
        <div className="event-filters">
          <button className="solid" disabled={busy || !value}>
            {busy ? "Checking…" : "Continue"}
          </button>
          <button
            type="button"
            className="soft"
            onClick={() => void supabase!.auth.signOut({ scope: "local" })}
          >
            Sign out
          </button>
        </div>
      </form>
    </section>
  );
}

type Sample = {
  id: string;
  title: string;
  venue: string;
  starts_at: string;
  kind: string;
  description: string;
  access_notes: string;
  cover: number;
};
export function TeenExplore({
  id,
  go,
}: {
  id?: string;
  go: (path: string) => void;
}) {
  const [events, setEvents] = useState<Sample[]>();
  const [section, setSection] = useState("All");
  const [problem, setProblem] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_events")
      .select("id,title,venue,starts_at,kind,description,access_notes,cover")
      .eq("teen_sample", true)
      .order("starts_at")
      .limit(35)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setProblem(error.message);
        else setEvents(data);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  const selected = events?.find((event) => event.id === id);
  const cover = (event: Sample) =>
    import.meta.env.BASE_URL + "events/event-" + event.cover + ".webp";
  return (
    <div className="social-shell youth-shell">
      <main className="teen-explore">
        <header>
          <button className="brand" onClick={() => go("events")}>
            kesar<span>.</span>
          </button>
          <button
            className="soft"
            onClick={() => void supabase!.auth.signOut({ scope: "local" })}
          >
            <LogOut size={15} /> Sign out
          </button>
        </header>
        <h1>{selected?.title ?? "Explore activities"}</h1>
        <p>Sample study, campus, and creative ideas for ages 13–17.</p>
        {problem ? (
          <p role="alert">
            {problem}{" "}
            <button
              className="soft"
              onClick={() => {
                setProblem("");
                setRetry((n) => n + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : !events ? (
          <Skeleton label="Loading activities" />
        ) : selected ? (
          <section className="surface work-screen">
            <button className="back-link" onClick={() => go("events")}>
              <ArrowLeft size={15} /> Activities
            </button>
            <img className="teen-cover" src={cover(selected)} alt="" />
            <p>{selected.description}</p>
            <p>{selected.access_notes}</p>
            <p>
              <CalendarDays size={15} /> {eventDate(selected.starts_at)} ·{" "}
              {selected.venue}
            </p>
            <p>
              <small>This is a sample listing for exploring Kesar.</small>
            </p>
          </section>
        ) : (
          <>
            <div className="event-filters">
              {[
                ["All", "All activities"],
                ["study", "Study"],
                ["campus", "Campus"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  className={section === value ? "solid" : "soft"}
                  aria-pressed={section === value}
                  onClick={() => setSection(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="event-tiles">
              {events
                .filter((event) => section === "All" || event.kind === section)
                .map((event) => (
                  <button
                    key={event.id}
                    onClick={() => go("events/" + event.id)}
                  >
                    <img src={cover(event)} alt="" loading="lazy" />
                    <span>
                      <small>
                        <BookOpen size={13} /> Sample activity
                      </small>
                      <b>{event.title}</b>
                      <span>{event.venue}</span>
                    </span>
                  </button>
                ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
