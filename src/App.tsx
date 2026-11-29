import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Heart,
  LockKeyhole,
  MapPin,
  Send,
  ShieldAlert,
  Sparkles,
  UsersRound,
} from "lucide-react";
import sprites from "./assets/kesar-stickers.webp";
import {
  addMockMessage,
  addMockPulse,
  submitMockVibeCheck,
  updateMockRsvp,
  type MockDb,
  type MockEvent,
} from "./lib/mock-db";
import "./App.css";

type View =
  | "home"
  | "discover"
  | "ask"
  | "pod"
  | "event"
  | "chat"
  | "host"
  | "pulse"
  | "match"
  | "profile"
  | "support"
  | "onboarding";

function Sprite({
  index = 0,
  className = "",
}: {
  index?: number;
  className?: string;
}) {
  const x = (index % 4) * 33.333;
  const y = Math.floor(index / 4) * 100;
  return (
    <div
      role="img"
      aria-label="Kesar"
      className={`sprite ${className}`}
      style={{
        backgroundImage: `url(${sprites})`,
        backgroundPosition: `${x}% ${y}%`,
      }}
    />
  );
}
function Avatar({
  name,
  tone = 0,
  image,
}: {
  name: string;
  tone?: number;
  image?: boolean;
}) {
  return image ? (
    <Sprite index={0} className="avatar avatar--mascot" />
  ) : (
    <span className={`avatar avatar--${tone % 4}`}>{name[0]}</span>
  );
}
function Button({
  children,
  onClick,
  secondary = false,
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  secondary?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      className={`button ${secondary ? "button--secondary" : ""}`}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function SectionTitle({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {action && (
        <button onClick={onAction}>
          {action} <ArrowRight size={13} />
        </button>
      )}
    </div>
  );
}

function EventArt({
  event,
  hero = false,
}: {
  event: MockEvent;
  hero?: boolean;
}) {
  return (
    <div className={hero ? "event-art event-art--hero" : "event-art"}>
      <span>{event.category}</span>
      <Sprite index={event.sprite} />
    </div>
  );
}

function AskView({ go }: { go: (view: View) => void }) {
  const [prompt, setPrompt] = useState(
    "I want to meet creative people, but I’m not into loud crowds.",
  );
  const [picked, setPicked] = useState("Something chill");
  const chips = [
    "Something chill",
    "Try a hobby",
    "Meet new people",
    "Make something",
  ];
  const choose = (chip: string) => {
    setPicked(chip);
    setPrompt(
      chip === "Something chill"
        ? "I want to meet creative people, but I’m not into loud crowds."
        : `I’m looking for ${chip.toLowerCase()} around Pune.`,
    );
  };
  return (
    <div className="view ask-view">
      <span className="eyebrow">Your matchmaker, minus the assumptions</span>
      <h1>
        What are you
        <br />
        feeling today?
      </h1>
      <div className="ask-mascot">
        <Sprite index={1} />
        <span>I’m listening.</span>
      </div>
      <label className="prompt-label" htmlFor="matching-prompt">
        Tell Kesar in your own words
      </label>
      <textarea
        id="matching-prompt"
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
      />
      <div className="chip-row">
        {chips.map((chip) => (
          <button
            onClick={() => choose(chip)}
            className={picked === chip ? "chip selected" : "chip"}
            key={chip}
          >
            {chip}
          </button>
        ))}
      </div>
      <div className="sticky-action">
        <p>
          <LockKeyhole size={13} /> Your answers shape rooms, never your
          ranking.
        </p>
        <Button onClick={() => go("pod")}>
          Find my people <ArrowRight size={17} />
        </Button>
      </div>
    </div>
  );
}
function PodView({ db, go }: { db: MockDb; go: (view: View) => void }) {
  const pod = db.pods[0];
  const members = pod.memberIds
    .map((id) => db.profiles.find((profile) => profile.id === id)!)
    .filter(Boolean);
  return (
    <div className="view pod-view">
      <span className="eyebrow">Your sidequest is ready</span>
      <h1>
        This room feels
        <br />
        like you.
      </h1>
      <p className="lede">
        A small group built around your pace—not an algorithmic pile-up.
      </p>
      <section className="pod-reason">
        <Sparkles size={18} />
        <div>
          <span>Why this pod</span>
          <p>{pod.rationale} You all chose a slower, creative way to meet.</p>
        </div>
      </section>
      <SectionTitle
        title="Your pod"
        action="How it works"
        onAction={() => go("ask")}
      />
      <div className="member-list">
        {members.map((member, index) => (
          <article key={member.id}>
            <Avatar name={member.displayName} tone={index} />
            <span>
              <b>
                {member.displayName}
                {member.id === "demo-ananya" ? <em> you</em> : ""}
              </b>
              <small>
                {member.id === "demo-maya"
                  ? "Makes tiny ceramics · hosting"
                  : member.id === "demo-arjun"
                    ? "Brings good questions"
                    : member.id === "demo-tara"
                      ? "Warm, curious, low-key"
                      : "Creative and thoughtful"}
              </small>
            </span>
            {member.isHost && <i>host</i>}
          </article>
        ))}
      </div>
      <section className="pod-boundary">
        <LockKeyhole size={15} />
        <span>
          Contact details stay private until a mutual yes after the event.
        </span>
      </section>
      <div className="sticky-action">
        <Button onClick={() => go("event")}>
          See the plan <ArrowRight size={17} />
        </Button>
      </div>
    </div>
  );
}
function EventView({
  db,
  go,
  refresh,
}: {
  db: MockDb;
  go: (view: View) => void;
  refresh: () => void;
}) {
  const event = db.events[0];
  const rsvp =
    db.attendance.find(
      (item) => item.eventId === event.id && item.profileId === "demo-ananya",
    )?.status ?? "invited";
  const action =
    rsvp === "invited"
      ? () => {
          updateMockRsvp("confirmed");
          refresh();
        }
      : rsvp === "confirmed"
        ? () => {
            updateMockRsvp("checked_in");
            refresh();
          }
        : undefined;
  return (
    <div className="view event-view">
      <EventArt event={event} hero />
      <div className="event-detail-head">
        <span className="eyebrow">Sunday, November 29</span>
        <h1>{event.title}</h1>
        <p>
          A gentle hands-on afternoon at Kala Studio. No pottery experience
          required—just curiosity.
        </p>
      </div>
      <section className="event-facts">
        <div>
          <CalendarDays size={17} />
          <span>
            <b>Sunday · 4:00 pm</b>
            <small>90 minutes · materials included</small>
          </span>
        </div>
        <div>
          <MapPin size={17} />
          <span>
            <b>Kala Studio</b>
            <small>Koregaon Park · Pune</small>
          </span>
        </div>
        <div>
          <UsersRound size={17} />
          <span>
            <b>Your pod of four</b>
            <small>Thoughtfully matched for this room</small>
          </span>
        </div>
      </section>
      <section className="rsvp-status">
        <span
          className={
            rsvp === "invited" ? "status-dot status-dot--pending" : "status-dot"
          }
        />
        {rsvp === "invited"
          ? "Your spot is waiting for you"
          : rsvp === "confirmed"
            ? "You’re confirmed for this plan"
            : "You’re checked in — enjoy the room"}
      </section>
      {rsvp === "checked_in" ? (
        <Button onClick={() => go("pulse")}>
          Share a private pulse <Heart size={16} />
        </Button>
      ) : (
        <Button onClick={action}>
          {rsvp === "invited" ? "Confirm my spot" : "Check in at the studio"}{" "}
          <Check size={17} />
        </Button>
      )}
      <button className="quiet-link" onClick={() => go("chat")}>
        Open your pod chat <ChevronRight size={15} />
      </button>
    </div>
  );
}
function ChatView({ db, refresh }: { db: MockDb; refresh: () => void }) {
  const [message, setMessage] = useState("");
  const eventId = db.events[0].id;
  const messages = db.messages.filter((item) => item.eventId === eventId);
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!message.trim()) return;
    addMockMessage(message.trim());
    setMessage("");
    refresh();
  };
  return (
    <div className="view chat-view">
      <div className="chat-title">
        <div className="chat-avatars">
          <Avatar name="Maya" tone={1} />
          <Avatar name="Arjun" tone={2} />
          <Avatar name="Tara" tone={3} />
        </div>
        <span>
          <b>Clay & conversations</b>
          <small>4 people · Sunday at 4</small>
        </span>
      </div>
      <section className="chat-notice">
        <LockKeyhole size={15} />
        <span>
          Keep it kind. Contact details only unlock after a mutual follow-up.
        </span>
      </section>
      <div className="messages">
        {messages.map((message) => {
          const sender = db.profiles.find(
            (profile) => profile.id === message.senderId,
          );
          const mine = message.senderId === "demo-ananya";
          return (
            <article
              className={mine ? "message mine" : "message"}
              key={message.id}
            >
              <b>{mine ? "You" : sender?.displayName}</b>
              <p>{message.body}</p>
            </article>
          );
        })}
      </div>
      <form onSubmit={send} className="composer">
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Say something kind…"
          aria-label="Message your pod"
        />
        <button aria-label="Send message">
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}
function HostView({ db, go }: { db: MockDb; go: (view: View) => void }) {
  const [tip, setTip] = useState(0);
  const tips = [
    "Ask what they are making space for.",
    "Invite everyone to name their clay creature.",
    "Trade pieces and tell a story about the one you received.",
  ];
  const responses = db.vibeChecks.filter(
    (item) => item.eventId === "demo-clay-event",
  );
  const ready = responses.length >= 3;
  const energy =
    responses.reduce((sum, item) => sum + item.energy, 0) /
    Math.max(1, responses.length);
  return (
    <div className="view host-view">
      <span className="eyebrow">Host Copilot · clay & conversations</span>
      <h1>
        Hold the room,
        <br />
        not a clipboard.
      </h1>
      <section className="host-flow">
        <div>
          <span>Today’s flow</span>
          <b>01 · Arrival & settle</b>
          <p>
            Welcome → paired clay prompt → table trade → a low-pressure close.
          </p>
        </div>
        <button onClick={() => setTip((tip + 1) % tips.length)}>
          Next icebreaker <ChevronRight size={15} />
        </button>
      </section>
      <section className="signal-card">
        <div className="signal-card__head">
          <span>Anonymous room signal</span>
          <span className="live-dot">live</span>
        </div>
        {ready ? (
          <>
            <b>Mostly comfortable</b>
            <p>
              {energy < 3 ? "Energy is dipping" : "Energy feels steady"} · never
              individual responses
            </p>
            <div className="signal">
              <i style={{ width: `${Math.min(100, (energy / 5) * 100)}%` }} />
            </div>
            <small>Visible only after 3 people respond</small>
          </>
        ) : (
          <>
            <b>Still listening</b>
            <p>Vibe themes unlock only after three responses.</p>
          </>
        )}
      </section>
      <section className="host-tip">
        <Sparkles size={18} />
        <p>
          <b>Try this:</b> {tips[tip]}
        </p>
      </section>
      <div className="sticky-action">
        <Button onClick={() => go("pulse")}>
          Preview participant pulse <ArrowRight size={17} />
        </Button>
      </div>
    </div>
  );
}
function PulseView({
  db,
  go,
  refresh,
}: {
  db: MockDb;
  go: (view: View) => void;
  refresh: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const people = db.profiles.filter((profile) => profile.id !== "demo-ananya");
  const submit = () => {
    addMockPulse(selected);
    submitMockVibeCheck(5, 3, 4);
    refresh();
    setSent(true);
  };
  if (sent)
    return (
      <div className="view success-view">
        <Sprite index={2} className="success-sprite" />
        <span className="eyebrow">Private pulse sent</span>
        <h1>Thanks for telling us.</h1>
        <p>
          Your answers are private. Hosts see only coarse group themes once at
          least three people respond.
        </p>
        {selected.includes("demo-maya") ? (
          <Button onClick={() => go("match")}>
            See your mutual match <ArrowRight size={17} />
          </Button>
        ) : (
          <Button onClick={() => go("home")}>Back to home</Button>
        )}
      </div>
    );
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((person) => person !== id)
        : [...current, id],
    );
  return (
    <div className="view pulse-view">
      <span className="eyebrow">Private post-event pulse</span>
      <h1>Would you see anyone again?</h1>
      <p>
        Your answer is never a public score. Only mutual yeses unlock a
        follow-up.
      </p>
      <div className="person-picks">
        {people.map((person, index) => (
          <button
            className={selected.includes(person.id) ? "picked" : ""}
            onClick={() => toggle(person.id)}
            aria-pressed={selected.includes(person.id)}
            key={person.id}
          >
            <Avatar name={person.displayName} tone={index + 1} />
            <span>
              {person.displayName}
              <small>Keep it private</small>
            </span>
            {selected.includes(person.id) && <Check size={17} />}
          </button>
        ))}
      </div>
      <button className="pulse-safety" onClick={() => go("support")}>
        <ShieldAlert size={16} /> I need support or want to report something
      </button>
      <div className="sticky-action">
        <Button onClick={submit}>
          Send privately <LockKeyhole size={16} />
        </Button>
      </div>
    </div>
  );
}
function MatchView({
  go,
  invite,
}: {
  go: (view: View) => void;
  invite: () => void;
}) {
  return (
    <div className="view success-view match-view">
      <div className="match-people">
        <Avatar name="Ananya" image />
        <span>+</span>
        <Avatar name="Maya" tone={1} />
      </div>
      <Sprite index={2} className="success-sprite" />
      <span className="eyebrow">A mutual yes</span>
      <h1>Maya would like to see you again too.</h1>
      <p>
        Kesar can offer a gentle next step. Contact details stay private until
        you both choose to share them.
      </p>
      <section className="date-idea">
        <span>Made for your shared pace</span>
        <b>Sunday sketch walk</b>
        <small>Low stakes · outdoors · 60 min</small>
      </section>
      <Button onClick={invite}>
        Send Maya this idea <Send size={16} />
      </Button>
      <Button secondary onClick={() => go("home")}>
        Not right now
      </Button>
    </div>
  );
}
export {
  AskView,
  PodView,
  EventView,
  ChatView,
  HostView,
  PulseView,
  MatchView,
};
export type { View };
