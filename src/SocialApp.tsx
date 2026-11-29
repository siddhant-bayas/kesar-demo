import Inbox from "./Inbox";
import Landing from "./Landing";
import { Capacitor } from "@capacitor/core";
import {
  CalendarBlankIcon,
  CompassIcon,
  HouseIcon,
  UsersIcon,
  ChatCircleIcon,
} from "@phosphor-icons/react";
import { InviteEvent, Invitations } from "./Invitations";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  ChevronRight,
  Coffee,
  Heart,
  MapPin,
  MessageCircle,
  Plus,
  Send,
  Settings2,
  Shield,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { load, storageKey, between, matched, fresh } from "./lib/social";
import type { Person, Post, Social } from "./lib/social";
import { getMockDb } from "./lib/mock-db";
import {
  ChatView,
  EventView,
  HostView,
  MatchView,
  PodView,
  PulseView,
} from "./App";
import type { View } from "./App";
import Publish from "./Publish";
import Events from "./Events";
import EventCalendar from "./EventCalendar";
import Report from "./Report";
import Legal, { LegalLinks } from "./Legal";
import {
  AccountScreen,
  DeleteProfile,
  PhoneScreen,
  Settings,
  Skeleton,
} from "./Account";
import { useAccount } from "./lib/account";
import { supabase } from "./lib/supabase";
import ProfileOnboarding from "./ProfileOnboarding";
import People from "./People";
import AskKesar from "./AskKesar";
import NearbyEvents from "./NearbyEvents";
import Feed, { WritePost } from "./Feed";
import { StoryViewer, WriteStory } from "./MemberStories";
import MemberProfilePage from "./MemberProfile";
import { AgeGate, TeenExplore } from "./AgeAccess";
import { ageOnDate } from "./lib/age-access";
import { ChatLog, ChatWindow } from "./Chat";
import { ChatBackContext } from "./lib/chat-back";
import { ChatComposer } from "./EventTools";
import { profileFields } from "./lib/discovery";
import type { MemberProfile } from "./lib/discovery";
import { CreateEvent, MyEvents } from "./EventTools";
import { Drawer } from "vaul";
import Mascot from "./Mascot";
import { Notifications } from "./Notifications";
import { useNotifications } from "./lib/notifications";
import { watchNativePush } from "./lib/native-push";
import "./social.css";
import "./discovery.css";

const liveNav = [
  ["events", "Events", CompassIcon],
  ["feed", "Feed", HouseIcon],
  ["people", "People", UsersIcon],
  ["inbox", "Messages", ChatCircleIcon],
  ["calendar", "Calendar", CalendarBlankIcon],
  ["history", "My events", Coffee],
] as const;
const demoPages = new Set([
  "feed",
  "friends",
  "saved",
  "inbox",
  "dm",
  "profile",
  "introductions",
  "plans",
  "pod",
  "group",
  "host",
  "pulse",
  "match",
  "screen",
]);
const demoNav = [
  ["events", "Events", CompassIcon],
  ["feed", "Community", HouseIcon],
  ["people", "People", UsersIcon],
  ["inbox", "Messages", ChatCircleIcon],
  ["friends", "Friends", Users],
  ["saved", "Saved", Bookmark],
  ["history", "My events", Coffee],
] as const;
const photo = (n: number) =>
  import.meta.env.BASE_URL + "portraits/person-" + n + ".webp";
function Face({ p, size = 42 }: { p: Person; size?: number }) {
  return (
    <img
      className="face"
      width={size}
      height={size}
      src={photo(p.photo)}
      alt={p.name}
    />
  );
}
function Compose({
  label,
  submit,
  button = "Send",
  initial = "",
}: {
  label: string;
  submit: (v: string) => void;
  button?: string;
  initial?: string;
}) {
  const [value, set] = useState(initial);
  function send(e: FormEvent) {
    e.preventDefault();
    if (value.trim()) {
      submit(value.trim());
      set("");
    }
  }
  return (
    <form className="s-compose" onSubmit={send}>
      <label>
        {label}
        <textarea
          maxLength={600}
          required
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button className="solid" disabled={!value.trim()}>
        {button}
        <Send size={15} />
      </button>
    </form>
  );
}
function Screen({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  if (title === "Comments")
    return (
      <Drawer.Root
        open
        modal={false}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Drawer.Portal>
          <Drawer.Content
            aria-describedby={undefined}
            className="comments-drawer"
          >
            <header>
              <Drawer.Title>Comments</Drawer.Title>
              <Drawer.Close asChild>
                <button className="round" aria-label="Close comments">
                  <X />
                </button>
              </Drawer.Close>
            </header>
            <div className="drawer-body">{children}</div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  return (
    <section className="surface work-screen">
      <header className="screen-heading">
        <Mascot n={1} size={42} />
        <h1>{title}</h1>
      </header>
      <button className="back-link" onClick={close}>
        <ArrowLeft size={16} /> Back
      </button>
      {children}
    </section>
  );
}
type Modal = {
  kind:
    | "create"
    | "story"
    | "comment"
    | "moment"
    | "like"
    | "edit"
    | "accounts"
    | "support";
  id?: string;
};
function route() {
  if (
    !location.hash &&
    !location.search &&
    !Capacitor.isNativePlatform() &&
    !matchMedia("(display-mode: standalone)").matches
  )
    return "welcome";
  return (
    location.hash
      .slice(1)
      .split("?")[0]
      .match(/^[a-z]+(?:\/[a-z0-9_-]+){0,4}$/)?.[0] || "events"
  );
}
export default function SocialApp() {
  const [db, setDb] = useState(load),
    [entry, setPath] = useState(route),
    [comment, setComment] = useState<Modal | null>(null);
  const path = entry === "welcome" ? "events" : entry;
  const previousScreen = useRef("events");
  const [previousRoute, setPreviousRoute] = useState("");
  const [next, setNext] = useState("events");
  const [reportTarget, setReportTarget] = useState<{
    kind: string;
    id: string;
  }>();
  const account = useAccount();
  const demo = path === "demo" || path.startsWith("demo/");
  const [page, id, screen, peer] = (
    demo ? path.slice(5) || "feed" : path
  ).split("/");
  const nav = demo ? demoNav : liveNav;
  const user = account.session?.user.id ?? "";
  const notificationState = useNotifications(user);
  useEffect(() => {
    if (!user) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void watchNativePush(user, (route) => {
      window.location.hash = route;
    })
      .then((stop) => {
        if (active) cleanup = stop;
        else stop();
      })
      .catch(() => {});
    return () => {
      active = false;
      cleanup?.();
    };
  }, [user]);
  const [member, setMember] = useState<{
    id: string;
    profile: MemberProfile | null;
    ageAtEntry?: number | null;
    error?: string;
  }>();
  const [profileRetry, setProfileRetry] = useState(0);
  const currentMember = member?.id === user ? member : undefined;
  const profile = currentMember?.profile;
  useEffect(() => {
    if (!user || !supabase) return;
    let active = true;
    void Promise.all([
      supabase
        .from("kesar_people")
        .select(profileFields)
        .eq("user_id", user)
        .maybeSingle(),
      supabase
        .from("kesar_age_access")
        .select("age_at_entry,birth_date")
        .eq("user_id", user)
        .maybeSingle(),
    ]).then(([profileResult, access]) => {
      if (active)
        setMember({
          id: user,
          profile: profileResult.data as MemberProfile | null,
          ageAtEntry: access.data?.birth_date
            ? ageOnDate(access.data.birth_date)
            : (access.data?.age_at_entry ?? null),
          error: (profileResult.error ?? access.error)?.message,
        });
    });
    return () => {
      active = false;
    };
  }, [user, profileRetry]);
  const modal =
    page === "screen" ? { kind: id as Modal["kind"], id: screen } : comment;
  function setModal(target: Modal | null) {
    if (!target || target.kind === "comment") {
      setComment(target);
      return;
    }
    if (page !== "screen") previousScreen.current = demo ? path.slice(5) : path;
    go("screen/" + target.kind + (target.id ? "/" + target.id : ""));
  }
  function authorize() {
    setNext(path);
    go("account");
  }
  const [filter, setFilter] = useState("For you"),
    [old, setOld] = useState(getMockDb),
    [toast, setToast] = useState("");
  useEffect(() => {
    const read = () => {
      setPath(route());
      setComment(null);
      window.scrollTo(0, 0);
    };
    const sync = (e: StorageEvent) => {
      if (e.key === storageKey) setDb(load());
    };
    window.addEventListener("hashchange", read);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hashchange", read);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(id);
  }, [toast]);
  function change(fn: (d: Social) => void) {
    const next = load();
    next.stories = next.stories.filter(fresh);
    fn(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
    setDb(next);
  }
  function go(p: string) {
    if (p.startsWith("report/")) {
      const [, kind, id] = p.split("/");
      if (kind && id) setReportTarget({ kind, id });
      return;
    }
    setComment(null);
    const destination =
      demo && demoPages.has(p.split("/")[0]) ? "demo/" + p : p;
    if (destination === path) {
      window.scrollTo(0, 0);
      return;
    }
    setPreviousRoute(path);
    window.location.assign("#" + destination);
  }
  const me = db.active,
    person = (id: string) => db.people.find((p) => p.id === id)!,
    self = person(me);
  const people = db.people.filter((p) => p.id !== me),
    connections = people.filter((p) => matched(db, me, p.id));
  const friendship = (pid: string) =>
    db.friends.find((f) => between(f, me, pid));
  const incoming = people.filter(
    (p) =>
      db.likes.some((l) => l.from === p.id && l.to === me) &&
      !matched(db, me, p.id),
  );
  const intro =
    incoming[0] ??
    people.find((p) => !db.likes.some((l) => l.from === me && l.to === p.id));
  const close = () =>
    page === "screen" ? go(previousScreen.current) : setComment(null);
  function like(pid: string, note: string) {
    change((d) => {
      if (d.likes.some((l) => l.from === me && l.to === pid)) return;
      d.likes.push({ from: me, to: pid, note });
      if (matched(d, me, pid)) {
        for (const l of d.likes.filter((l) => between(l, me, pid) && l.note)) {
          d.messages.push({
            id: crypto.randomUUID(),
            from: l.from,
            to: l.to,
            text: l.note,
            at: Date.now(),
          });
        }
      }
    });
    close();
    if (db.likes.some((l) => l.from === pid && l.to === me)) {
      go("dm/" + pid);
      setToast("You both liked each other!");
    } else setToast("Introduction sent");
  }
  function friend(pid: string) {
    change((d) => {
      const f = d.friends.find((r) => between(r, me, pid));
      if (!f) d.friends.push({ from: me, to: pid, accepted: false });
      else if (f.to === me && !f.accepted) f.accepted = true;
      else d.friends = d.friends.filter((r) => r !== f);
    });
  }
  function openStory(sid: string) {
    change((d) => {
      const s = d.stories.find((s) => s.id === sid);
      if (s && !s.seen.includes(me)) s.seen.push(me);
    });
    setModal({ kind: "story", id: sid });
  }
  const stories = db.stories.filter(fresh).sort((a, b) => b.at - a.at);
  useEffect(() => {
    const firstExpiry = Math.min(...db.stories.map((s) => s.at + 86400000));
    if (!Number.isFinite(firstExpiry)) return;
    const timer = window.setTimeout(
      () => {
        const next = load();
        next.stories = next.stories.filter(fresh);
        localStorage.setItem(storageKey, JSON.stringify(next));
        setDb(next);
      },
      Math.max(1, firstExpiry - Date.now() + 1),
    );
    return () => clearTimeout(timer);
  }, [db.stories]);
  function badge(p: Person) {
    return (
      <button className="person-link" onClick={() => go("profile/" + p.id)}>
        <Face p={p} />
        <span>
          <b>
            {p.name}, {p.age}
          </b>
          <small>{p.area} · Pune</small>
        </span>
      </button>
    );
  }
  function row(p: Person, action?: ReactNode) {
    return (
      <div key={p.id} className="person-row">
        {badge(p)}
        {action ?? (
          <button
            className="round"
            aria-label={"View " + p.name}
            onClick={() => go("profile/" + p.id)}
          >
            <ChevronRight size={17} />
          </button>
        )}
      </div>
    );
  }
  function promptLike(p: Person) {
    if (matched(db, me, p.id))
      return (
        <button className="solid" onClick={() => go("dm/" + p.id)}>
          <MessageCircle size={16} /> Message {p.name}
        </button>
      );
    const sent = db.likes.some((l) => l.from === me && l.to === p.id);
    return (
      <button
        disabled={sent}
        className="solid"
        onClick={() => setModal({ kind: "like", id: p.id })}
      >
        <Heart size={16} />
        {sent ? "Like sent" : "Like this answer"}
      </button>
    );
  }
  function toggle(post: Post, key: "likes" | "saved") {
    change((d) => {
      const item = d.posts.find((p) => p.id === post.id)!;
      item[key] = item[key].includes(me)
        ? item[key].filter((v) => v !== me)
        : [...item[key], me];
    });
  }
  function postCard(post: Post) {
    const p = person(post.author);
    return (
      <article className="moment" key={post.id}>
        <header>
          {badge(p)}
          <button
            className={"round " + (post.saved.includes(me) ? "hot" : "")}
            aria-label={
              post.saved.includes(me) ? "Unsave moment" : "Save moment"
            }
            onClick={() => toggle(post, "saved")}
          >
            <Bookmark
              size={20}
              fill={post.saved.includes(me) ? "currentColor" : "none"}
            />
          </button>
        </header>
        {(post.image || post.photo !== undefined) && (
          <button
            className="moment-img"
            onClick={() => go("profile/" + p.id)}
            aria-label={"Open profile for " + p.name}
          >
            <img
              src={post.image ?? photo(post.photo!)}
              alt={p.name + " in Pune"}
            />
          </button>
        )}
        <div className="moment-body">
          <div className="reactions">
            <button
              className={post.likes.includes(me) ? "hot" : ""}
              aria-pressed={post.likes.includes(me)}
              onClick={() => toggle(post, "likes")}
              aria-label="Like moment"
            >
              <Heart fill={post.likes.includes(me) ? "currentColor" : "none"} />
              {post.likes.length}
            </button>
            <button
              aria-label="Read comments"
              onClick={() => setModal({ kind: "comment", id: post.id })}
            >
              <MessageCircle />
              {post.notes.length}
            </button>
          </div>
          <p>
            <b>{p.name}</b> {post.text}
          </p>
        </div>
      </article>
    );
  }
  const rail = (
    <aside className="rail">
      <section className="spark-panel">
        <div className="spark-tag">
          <Sparkles size={14} /> DAILY SPARK
        </div>
        <Mascot n={3} size={115} />
        <h2>{intro ? "Meet " + intro.name + "." : "All caught up."}</h2>
        <p>
          {intro
            ? intro.answer
            : "Your introductions and mutual likes live here."}
        </p>
        <button
          onClick={() => go(intro ? "profile/" + intro.id : "introductions")}
        >
          {intro ? "See profile" : "Introductions"} <ArrowRight size={16} />
        </button>
      </section>
      <section className="rail-people">
        <h3>Your circle</h3>
        {people
          .filter((p) => friendship(p.id)?.accepted || matched(db, me, p.id))
          .map((p) => row(p))}
        <button className="text-action" onClick={() => go("friends")}>
          View friends <ArrowRight size={14} />
        </button>
      </section>
    </aside>
  );
  const oldGo = (v: View) =>
    v === "support"
      ? setModal({ kind: "support" })
      : go(
          (
            {
              home: "feed",
              event: "plans",
              chat: "group",
              profile: "profile/" + me,
              onboarding: "profile/" + me,
              discover: "introductions",
            } as Partial<Record<View, string>>
          )[v] ?? v,
        );
  function inviteMaya() {
    change((d) => {
      for (const [from, to] of [
        [me, "maya"],
        ["maya", me],
      ]) {
        if (!d.likes.some((l) => l.from === from && l.to === to))
          d.likes.push({ from, to, note: "" });
      }
      d.messages.push({
        id: crypto.randomUUID(),
        from: me,
        to: "maya",
        text: "Would you like to take a Sunday sketch walk together?",
        at: Date.now(),
      });
    });
    go("dm/maya");
  }
  const props = { db: old, go: oldGo, refresh: () => setOld(getMockDb()) };
  function heading(title: string, n: number) {
    return (
      <div className="screen-heading">
        <h1>{title}</h1>
        <Mascot n={n} size={54} />
      </div>
    );
  }
  function render() {
    if (demo && !demoPages.has(page))
      return (
        <section className="surface work-screen">
          <h1>Demo screen unavailable</h1>
          <button className="solid" onClick={() => go("feed")}>
            Demo community
          </button>
        </section>
      );
    if (!demo && page === "story")
      return id === "new" ? (
        <WriteStory go={go} user={user} />
      ) : (
        <StoryViewer id={id ?? ""} user={user} go={go} />
      );
    if (!demo && page === "feed" && profile)
      return id === "new" ? (
        <WritePost go={go} user={user} />
      ) : (
        <Feed profile={profile} go={go} postId={id || undefined} />
      );
    if (!demo && page !== "inbox" && demoPages.has(page))
      return (
        <section className="surface work-screen">
          <h1>Fictional demo</h1>
          <p>Sample profiles and conversations live in their own space.</p>
          <button className="solid" onClick={() => go("demo/" + path)}>
            Open demo
          </button>
        </section>
      );
    if (!demo && page === "calendar")
      return <EventCalendar user={user} go={go} />;
    if (!demo && page === "report" && id && screen)
      return <Report key={path} kind={id} target={screen} go={go} />;
    if (!demo && page === "notifications")
      return <Notifications user={user} go={go} state={notificationState} />;
    if (!demo && page === "ask" && profile)
      return (
        <AskKesar
          key={user + "/" + (id ?? "")}
          profile={profile}
          go={go}
          contextId={id}
        />
      );
    if (!demo && page === "invite" && id)
      return <InviteEvent eventId={id} go={go} />;
    if (!demo && page === "invitations")
      return <Invitations user={user} go={go} />;
    if (!demo && page === "nearby") return <NearbyEvents go={go} />;
    if (!demo && page === "deleteprofile" && profile)
      return (
        <DeleteProfile
          user={user}
          go={go}
          onDeleted={() => {
            setMember({
              id: user,
              profile: null,
              ageAtEntry: currentMember?.ageAtEntry,
            });
            go("events");
          }}
        />
      );
    if (account.recovering || page === "account")
      return (
        <AccountScreen
          key={path}
          account={account}
          mode={id}
          next={next}
          go={go}
        />
      );
    if (page === "settings" || page === "privacy")
      return (
        <Settings account={account} privacy={page === "privacy"} go={go} />
      );
    if (page === "editprofile" && profile)
      return (
        <ProfileOnboarding
          user={user}
          profile={profile}
          back={() => go("settings")}
          save={(p) => {
            setMember({
              id: user,
              profile: p,
              ageAtEntry: currentMember?.ageAtEntry,
            });
            go("you");
          }}
        />
      );
    if (page === "you" && profile)
      return <MemberProfilePage profile={profile} own go={go} />;
    if (page === "people" && profile)
      return <People profile={profile} go={go} username={id} mode={screen} />;
    if (page === "screen") return dialogs(modal);
    if (page === "events" || page === "campus" || page === "study")
      return (
        <Events
          key={user + "/" + page + "/" + (id ?? "")}
          initialKind={
            page === "campus"
              ? "campus"
              : page === "study"
                ? "study"
                : undefined
          }
          id={id}
          screen={screen}
          peer={peer}
          go={go}
          user={user}
          ready={account.ready}
          authorize={authorize}
          profile={profile ?? undefined}
        />
      );
    if (page === "history" || page === "createevent") {
      if (!account.ready) return <Skeleton label="Loading account" />;
      if (!user)
        return (
          <section className="surface work-screen">
            <h1>{page === "history" ? "My events" : "Create an event"}</h1>
            <p>Sign in to continue.</p>
            <button className="solid" onClick={authorize}>
              Sign in
            </button>
          </section>
        );
      return page === "history" ? (
        <MyEvents key={id} payments={id === "payments"} user={user} go={go} />
      ) : (
        <CreateEvent go={go} user={user} />
      );
    }
    if (page === "feed")
      return (
        <>
          {heading("The feed", 5)}
          <div className="stories">
            <button
              aria-label="Your story"
              onClick={() => {
                const s = stories.find((s) => s.author === me);
                if (s) openStory(s.id);
                else setModal({ kind: "create", id: "story" });
              }}
            >
              <span className="story-ring own">
                <Face p={self} size={61} />
                <i>+</i>
              </span>
              Your story
            </button>
            {people.map((p) => {
              const own = stories.filter((s) => s.author === p.id);
              if (!own.length) return null;
              const s = own.find((s) => !s.seen.includes(me));
              return (
                <button key={p.id} onClick={() => openStory((s ?? own[0]).id)}>
                  <span className={"story-ring " + (!s ? "seen" : "")}>
                    <Face p={p} size={61} />
                  </span>
                  {p.name}
                </button>
              );
            })}
          </div>
          {intro && (
            <button
              className="mobile-spark"
              onClick={() => go("profile/" + intro.id)}
            >
              <Mascot n={3} />
              <span>
                <small>DAILY SPARK</small>
                <b>
                  Meet {intro.name}, {intro.age}
                </b>
              </span>
              <ArrowRight size={18} />
            </button>
          )}
          <div className="feed-bar">
            <div>
              {["For you", "Friends"].map((f) => (
                <button
                  className={f === filter ? "chosen" : ""}
                  key={f}
                  onClick={() => setFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <button
              className="new-post"
              onClick={() => setModal({ kind: "create" })}
            >
              <Plus size={16} /> Post
            </button>
          </div>
          {db.posts
            .filter(
              (p) => filter === "For you" || friendship(p.author)?.accepted,
            )
            .map(postCard)}
          {filter === "Friends" &&
            !db.posts.some((p) => friendship(p.author)?.accepted) && (
              <p>Add friends to see their moments here.</p>
            )}
        </>
      );
    if (page === "introductions")
      return (
        <>
          {heading("Introductions", 3)}
          <h3>Likes you</h3>
          {incoming.length ? (
            incoming.map((p) => (
              <section key={p.id} className="surface">
                {row(p)}
                <blockquote>
                  {db.likes.find((l) => l.from === p.id && l.to === me)?.note ||
                    "Liked your profile"}
                </blockquote>
                {promptLike(p)}
              </section>
            ))
          ) : (
            <p>No new likes yet.</p>
          )}
          <h3>Meet someone in Pune</h3>
          <div className="profile-grid">
            {people.map((p) => (
              <button key={p.id} onClick={() => go("profile/" + p.id)}>
                <img src={photo(p.photo)} alt="" />
                <b>
                  {p.name}, {p.age}
                </b>
                <small>{p.area}</small>
              </button>
            ))}
          </div>
        </>
      );
    if (page === "profile" && person(id)) {
      const p = person(id),
        mine = p.id === me,
        f = friendship(p.id);
      return (
        <>
          {heading(mine ? "My profile" : "Profile", p.mascot)}
          <section className="profile-cover">
            <img src={photo(p.photo)} alt={p.name} />
            <div>
              <h2>
                {p.name}, {p.age}
              </h2>
              <span>
                <MapPin size={15} />
                {p.area} · {p.job}
              </span>
            </div>
          </section>
          <section className="surface">
            <small className="intent">
              <Heart size={15} />
              {p.intent}
            </small>
            <p>{p.bio}</p>
            {mine ? (
              <button
                className="soft"
                onClick={() => setModal({ kind: "edit" })}
              >
                Edit profile
              </button>
            ) : (
              <button className="soft" onClick={() => friend(p.id)}>
                {f?.accepted
                  ? "Remove friend"
                  : f?.to === me
                    ? "Accept friend request"
                    : f
                      ? "Cancel request"
                      : "Add friend"}
              </button>
            )}
          </section>
          <section className="answer">
            <Mascot n={p.mascot} />
            <small>{p.prompt}</small>
            <h2>{p.answer}</h2>
            {!mine && promptLike(p)}
          </section>
          <h3>Moments</h3>
          <div className="moment-grid">
            {db.posts
              .filter((post) => post.author === p.id)
              .map((post) => (
                <button
                  key={post.id}
                  aria-label={"Open moment by " + p.name}
                  onClick={() => setModal({ kind: "moment", id: post.id })}
                >
                  {post.image || post.photo !== undefined ? (
                    <img
                      src={post.image ?? photo(post.photo!)}
                      alt={post.text}
                    />
                  ) : (
                    <span>{post.text}</span>
                  )}
                </button>
              ))}
          </div>
        </>
      );
    }
    if (page === "friends")
      return (
        <>
          {heading("Friends", 6)}
          {["Requests", "My friends", "Find friends"].map((s, i) => (
            <section className="surface" key={s}>
              <h3>{s}</h3>
              {people
                .filter((p) => {
                  const f = friendship(p.id);
                  return i === 0
                    ? f && !f.accepted && f.to === me
                    : i === 1
                      ? f?.accepted
                      : !f || (!f.accepted && f.from === me);
                })
                .map((p) =>
                  row(
                    p,
                    <button className="soft" onClick={() => friend(p.id)}>
                      {i === 0
                        ? "Accept"
                        : i === 1
                          ? "Remove"
                          : friendship(p.id)
                            ? "Cancel"
                            : "Add"}
                    </button>,
                  ),
                )}
              {i === 0 &&
                !db.friends.some((f) => f.to === me && !f.accepted) && (
                  <p>No pending requests.</p>
                )}
            </section>
          ))}
        </>
      );
    if (page === "inbox")
      return (
        <>
          {demo && heading("Messages", 1)}
          {!demo && <Inbox user={user} go={go} />}
          {demo && (
            <>
              <h3>Fictional matches</h3>
              {connections.length ? (
                connections.map((p) => (
                  <button
                    key={p.id}
                    className="thread"
                    onClick={() => go("dm/" + p.id)}
                  >
                    <Face p={p} />
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {db.messages.filter((m) => between(m, me, p.id)).at(-1)
                          ?.text ?? "Say hello to your match"}
                      </small>
                    </span>
                    <ChevronRight size={18} />
                  </button>
                ))
              ) : (
                <p>Your mutual matches will appear here.</p>
              )}
            </>
          )}
        </>
      );
    if (page === "dm" && person(id) && matched(db, me, id)) {
      const p = person(id);
      return (
        <ChatWindow
          title={p.name}
          subtitle="Fictional demo"
          avatar={<Face p={p} />}
          action={
            <button className="soft" onClick={() => go("profile/" + id)}>
              View profile
            </button>
          }
          composer={
            <ChatComposer
              attachments={false}
              send={async (text) =>
                change((d) => {
                  if (matched(d, me, id))
                    d.messages.push({
                      id: crypto.randomUUID(),
                      from: me,
                      to: id,
                      text,
                      at: Date.now(),
                    });
                })
              }
            />
          }
        >
          <ChatLog
            me={me}
            notice="This sample chat is stored on this device."
            messages={db.messages
              .filter((message) => between(message, me, id))
              .map((message) => ({
                id: message.id,
                sender: message.from,
                body: message.text,
                sent_at: new Date(message.at).toISOString(),
              }))}
          />
        </ChatWindow>
      );
    }
    if (page === "saved")
      return (
        <>
          {heading("Saved moments", 4)}
          {db.posts.some((p) => p.saved.includes(me)) ? (
            db.posts.filter((p) => p.saved.includes(me)).map(postCard)
          ) : (
            <div className="surface">
              <Bookmark />
              <p>Tap the bookmark on any moment to keep it here.</p>
            </div>
          )}
        </>
      );
    if (
      page === "plans" ||
      ["pod", "group", "host", "pulse", "match"].includes(page)
    )
      return (
        <>
          {heading(
            {
              plans: "Your plans",
              pod: "Your pod",
              group: "Pod chat",
              host: "Host tools",
              pulse: "Private pulse",
              match: "Your match",
            }[page] ?? "Plans",
            4,
          )}
          {me !== "ananya" ? (
            <p>No group plans yet for {self.name}.</p>
          ) : (
            <div className="legacy">
              {page === "plans" ? (
                <>
                  <EventView {...props} />
                  <div className="plan-links">
                    {[
                      ["pod", "Meet your pod"],
                      ["host", "Host tools"],
                    ].map(([url, title]) => (
                      <button
                        className="soft"
                        onClick={() => go(url)}
                        key={url}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                </>
              ) : page === "pod" ? (
                <PodView {...props} />
              ) : page === "group" ? (
                <ChatView {...props} />
              ) : page === "pulse" ? (
                <PulseView {...props} />
              ) : page === "match" &&
                old.pulses.some(
                  (p) =>
                    p.profileId === "demo-ananya" &&
                    p.wouldSeeAgain.includes("demo-maya"),
                ) ? (
                <MatchView go={oldGo} invite={inviteMaya} />
              ) : (
                <HostView {...props} />
              )}
            </div>
          )}
        </>
      );
    return (
      <>
        <h1>Page unavailable</h1>
        <button className="solid" onClick={() => go("feed")}>
          Back to feed
        </button>
      </>
    );
  }
  function dialogs(modal: Modal | null) {
    if (!modal) return null;
    if (modal.kind === "moment") {
      const post = db.posts.find((p) => p.id === modal.id);
      return (
        post && (
          <Screen title="Moment" close={close}>
            {postCard(post)}
          </Screen>
        )
      );
    }
    if (modal.kind === "accounts")
      return (
        <Screen title="Demo profiles" close={close}>
          <p>
            Switch people to reply to a chat or accept a request on this device.
          </p>
          {db.people.map((p) =>
            row(
              p,
              <button
                className="soft"
                disabled={p.id === me}
                onClick={() => {
                  change((d) => {
                    d.active = p.id;
                  });
                  go("feed");
                }}
              >
                {p.id === me ? "Current" : "Switch"}
              </button>,
            ),
          )}
        </Screen>
      );
    if (modal.kind === "edit")
      return (
        <Screen title="Edit profile" close={close}>
          <form
            className="s-compose"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              change((d) => {
                const p = d.people.find((p) => p.id === me)!;
                for (const k of ["bio", "answer", "intent"] as const)
                  p[k] = String(data.get(k)).trim();
              });
              close();
            }}
          >
            {(["bio", "answer", "intent"] as const).map((k, i) => (
              <label key={k}>
                {["About me", self.prompt, "Dating intention"][i]}
                <textarea
                  name={k}
                  required
                  maxLength={240}
                  defaultValue={self[k]}
                />
              </label>
            ))}
            <button className="solid">Save profile</button>
          </form>
        </Screen>
      );
    if (modal.kind === "create") {
      const story = modal.id === "story";
      return (
        <Screen title={story ? "Add a story" : "Share a moment"} close={close}>
          <div className="compose-type">
            {["Moment", "Story"].map((t, i) => (
              <button
                className={!!i === story ? "solid" : "soft"}
                key={t}
                onClick={() =>
                  setModal({ kind: "create", id: i ? "story" : undefined })
                }
              >
                {t}
              </button>
            ))}
          </div>
          <Publish
            key={String(story)}
            story={story}
            publish={(text, image) => {
              change((d) => {
                const id = crypto.randomUUID();
                if (story)
                  d.stories.unshift({
                    id,
                    author: me,
                    text,
                    image,
                    at: Date.now(),
                    seen: [],
                  });
                else
                  d.posts.unshift({
                    id,
                    author: me,
                    text,
                    image,
                    likes: [],
                    saved: [],
                    notes: [],
                  });
              });
              setFilter("For you");
              go("feed");
              setToast(story ? "Story published" : "Moment published");
            }}
          />
        </Screen>
      );
    }
    if (modal.kind === "story") {
      const i = stories.findIndex((s) => s.id === modal.id),
        s = stories[i];
      if (!s)
        return (
          <Screen title="Story expired" close={close}>
            <p>This story is no longer available.</p>
          </Screen>
        );
      const p = person(s.author);
      return (
        <Screen title={p.name + "’s story"} close={close}>
          <div
            className="story-full"
            style={{
              backgroundImage: "url(" + (s.image ?? photo(p.photo)) + ")",
            }}
          >
            <Mascot n={p.mascot} />
            {s.text && <p>{s.text}</p>}
          </div>
          <div className="spread">
            <button className="soft" onClick={() => go("profile/" + p.id)}>
              View profile
            </button>
            <button
              className="solid"
              onClick={() =>
                stories[i + 1] ? openStory(stories[i + 1].id) : close()
              }
            >
              {stories[i + 1] ? "Next story" : "Done"} <ArrowRight size={16} />
            </button>
          </div>
        </Screen>
      );
    }
    if (modal.kind === "comment") {
      const p = db.posts.find((p) => p.id === modal.id);
      if (!p) return null;
      return (
        <Screen title="Comments" close={() => setComment(null)}>
          {p.notes.length ? (
            p.notes.map((n, i) => (
              <p key={i}>
                <b>{person(n.author).name}</b> {n.text}
              </p>
            ))
          ) : (
            <p>Leave the first comment.</p>
          )}
          <Compose
            label="Your comment"
            submit={(text) =>
              change((d) =>
                d.posts
                  .find((x) => x.id === p.id)!
                  .notes.push({ author: me, text }),
              )
            }
          />
        </Screen>
      );
    }
    if (modal.kind === "like") {
      const p = person(modal.id!);
      if (!p) return <p>Profile unavailable.</p>;
      return (
        <Screen title={"Like " + p.name + "’s prompt"} close={close}>
          <blockquote>{p.answer}</blockquote>
          <Compose
            label="Add a message"
            button="Send like"
            submit={(v) => like(p.id, v)}
          />
          <button className="text-action" onClick={() => like(p.id, "")}>
            Send like only
          </button>
        </Screen>
      );
    }
    return (
      <Screen title="Private support" close={close}>
        <Mascot n={6} />
        <p>This demo stores reports on this device. No person is notified.</p>
        <Compose
          label="What happened?"
          button="Save private report"
          submit={(text) => {
            const key = "kesar.social.reports";
            const reports = JSON.parse(localStorage.getItem(key) ?? "[]");
            reports.push({ author: me, text, at: Date.now() });
            localStorage.setItem(key, JSON.stringify(reports));
            close();
            setToast("Report saved on this device");
          }}
        />
      </Screen>
    );
  }
  if (
    entry === "welcome" &&
    account.ready &&
    (!user || location.hash === "#welcome") &&
    !account.recovering &&
    !account.callbackError
  )
    return <Landing />;
  if (page === "legal")
    return (
      <Legal
        page={id ?? "privacy"}
        back={() => go(user ? "settings" : "account")}
      />
    );
  if (
    account.ready &&
    user &&
    !account.recovering &&
    currentMember &&
    !currentMember.error &&
    currentMember.ageAtEntry != null &&
    currentMember.ageAtEntry < 18
  )
    return <TeenExplore id={page === "events" ? id : undefined} go={go} />;
  if (
    !account.ready ||
    !user ||
    account.recovering ||
    !currentMember ||
    currentMember.ageAtEntry == null ||
    !profile
  )
    return (
      <main className="auth-stage">
        <div className="auth-column">
          <div className="login-brand">
            <Mascot n={0} size={56} /> kesar<span>.</span>
          </div>
          {!account.ready ? (
            <Skeleton label="Loading account" />
          ) : !user || account.recovering ? (
            page === "account" && id === "phone" && !account.recovering ? (
              <PhoneScreen go={go} next={next} />
            ) : (
              <AccountScreen
                key={path}
                account={account}
                mode={page === "account" ? id : undefined}
                next={next}
                go={(destination) => {
                  if (page !== "account" && !user) setNext(path);
                  go(destination);
                }}
              />
            )
          ) : !currentMember ? (
            <Skeleton label="Loading profile" />
          ) : currentMember.error ? (
            <section className="surface work-screen">
              <h1>Could not load your profile</h1>
              <p role="alert">{currentMember.error}</p>
              <button
                className="solid"
                onClick={() => {
                  setMember(undefined);
                  setProfileRetry((r) => r + 1);
                }}
              >
                Retry
              </button>
            </section>
          ) : currentMember.ageAtEntry == null ? (
            <AgeGate
              done={(age) => {
                setMember({ id: user, profile: null, ageAtEntry: age });
                if (age < 18) go("events");
              }}
            />
          ) : (
            <>
              <ProfileOnboarding
                user={user}
                save={(p) => {
                  setMember({
                    id: user,
                    profile: p,
                    ageAtEntry: currentMember?.ageAtEntry,
                  });
                  go(page === "account" ? next : path);
                }}
              />
              <button
                className="back-link"
                onClick={() => void supabase?.auth.signOut({ scope: "local" })}
              >
                Sign out
              </button>
            </>
          )}
          <LegalLinks />
        </div>
      </main>
    );
  const fullChat =
    page === "ask" ||
    page === "dm" ||
    (page === "people" && screen === "chat") ||
    (page === "events" && screen === "chat");
  if (fullChat) {
    return (
      <div className="social-shell full-chat-shell">
        <ChatBackContext.Provider value={() => go("inbox")}>
          {render()}
          {reportTarget && (
            <Report
              kind={reportTarget.kind}
              target={reportTarget.id}
              go={() => setReportTarget(undefined)}
            />
          )}
        </ChatBackContext.Provider>
      </div>
    );
  }
  return (
    <div className="social-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => go("events")}>
          <Mascot size={46} />
          kesar<span>.</span>
        </button>
        <nav>
          {nav.map(([url, title, Icon]) => (
            <button
              key={url}
              className={
                page === url || (url === "inbox" && page === "dm")
                  ? "current"
                  : ""
              }
              onClick={() => go(url)}
            >
              <Icon size={21} />
              {title}
            </button>
          ))}
        </nav>
        <button
          className="side-create"
          onClick={() =>
            demo ? setModal({ kind: "create" }) : go("createevent")
          }
        >
          <Plus size={18} /> {demo ? "Create a moment" : "Create event"}
        </button>
        <footer>
          <button
            onClick={() =>
              demo ? setModal({ kind: "support" }) : go("privacy")
            }
          >
            <Shield size={17} /> Safety
          </button>
          <button onClick={() => go("settings")}>
            <Settings2 size={17} /> Settings
          </button>
          <button
            className="self"
            onClick={() => go(demo ? "profile/" + me : "you")}
          >
            {demo ? <Face p={self} size={39} /> : <Mascot n={4} size={39} />}
            <span>
              <b>{demo ? self.name : profile.display_name}</b>
              <small>{demo ? "Demo profile" : "My profile"}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        </footer>
      </aside>
      <main className="social-main">
        <header className="mast">
          <button className="mobile-brand brand" onClick={() => go("events")}>
            <Mascot size={35} />
            kesar.
          </button>
          <span className="location">
            <MapPin size={14} /> Pune, India
          </span>
          <div>
            {!demo && (
              <button
                className="round notification-bell"
                aria-label={
                  notificationState.items?.some((n) => !n.read_at)
                    ? "Notifications, unread"
                    : "Notifications"
                }
                onClick={() => go("notifications")}
              >
                <Bell size={19} />
                {notificationState.items?.some((n) => !n.read_at) && (
                  <span className="unread-badge" />
                )}
              </button>
            )}
            <button
              className="round"
              aria-label="Safety"
              onClick={() =>
                demo ? setModal({ kind: "support" }) : go("privacy")
              }
            >
              <Shield size={18} />
            </button>
            <button
              className="round"
              aria-label="Settings"
              onClick={() => go("settings")}
            >
              <Settings2 size={18} />
            </button>
            <button
              className="bare"
              aria-label="My profile"
              onClick={() => go(demo ? "profile/" + me : "you")}
            >
              <Mascot n={4} size={32} />
            </button>
          </div>
        </header>
        <div
          className={
            demo || page === "events" || page === "campus"
              ? "columns"
              : "columns single-column"
          }
        >
          <section className="stream" key={path}>
            {demo && (
              <div className="demo-banner">
                <b>Fictional demo</b>
                <button className="soft" onClick={() => go("settings")}>
                  Back to Kesar
                </button>
                <button
                  className="soft"
                  onClick={() => setModal({ kind: "accounts" })}
                >
                  Switch demo profile
                </button>
              </div>
            )}
            {page !== "inbox" &&
              (page !== "story" || id === "new") &&
              ((page !== "events" && (page !== "feed" || demo)) || id) && (
                <button
                  className="back-link"
                  onClick={() =>
                    go(
                      (page === "feed" && id) || page === "story"
                        ? "feed"
                        : page === "people" && id && !screen
                          ? /^(feed|story)(?:\/|$)/.test(previousRoute)
                            ? previousRoute
                            : "people"
                          : page === "ask" && id
                            ? "events/" + id
                            : page === "events" && screen
                              ? "events/" +
                                id +
                                (screen === "discussion" && peer === "new"
                                  ? "/discussion"
                                  : "")
                              : page === "dm" ||
                                  (page === "people" && screen === "chat")
                                ? "inbox"
                                : page === "privacy" || page === "deleteprofile"
                                  ? "settings"
                                  : demo
                                    ? "feed"
                                    : "events",
                    )
                  }
                >
                  <ArrowLeft size={15} />
                  {(page === "feed" && id) || page === "story"
                    ? "Feed"
                    : page === "people" && id && !screen
                      ? /^(feed|story)(?:\/|$)/.test(previousRoute)
                        ? "Back"
                        : "People"
                      : page === "events" &&
                          screen === "discussion" &&
                          peer === "new"
                        ? "Discussion"
                        : (page === "events" && screen) ||
                            (page === "ask" && id)
                          ? "Event details"
                          : page === "dm" ||
                              (page === "people" && screen === "chat")
                            ? "Messages"
                            : page === "privacy" || page === "deleteprofile"
                              ? "Settings"
                              : demo
                                ? "Demo community"
                                : "Events"}
                </button>
              )}
            {toast && (
              <p role="status" className="event-status">
                {toast}
              </p>
            )}
            {render()}
          </section>
          {!demo && (page === "events" || page === "campus") ? (
            <aside className="rail">
              <section className="spark-panel">
                <Mascot n={4} size={113} />
                <h2>Meet over something you enjoy</h2>
                <p>
                  Join a small event. If you both want to keep in touch, Kesar
                  opens a private chat.
                </p>
                <button onClick={() => go("people")}>
                  Explore People <ArrowRight size={16} />
                </button>
              </section>
            </aside>
          ) : demo ? (
            rail
          ) : null}
        </div>
      </main>
      <nav className="mobile-nav">
        {(demo
          ? nav.slice(0, 4)
          : nav.filter((item) => item[0] !== "history")
        ).map(([url, title, Icon]) => (
          <button
            className={page === url ? "current" : ""}
            onClick={() => go(url)}
            key={url}
          >
            <Icon size={20} />
            {title}
          </button>
        ))}
        {demo && (
          <button aria-label="Profile" onClick={() => go("profile/" + me)}>
            <Mascot n={4} size={21} />
            Profile
          </button>
        )}
      </nav>
      {page === "profile" && id === me && (
        <div className="mobile-tools">
          <button onClick={() => go("saved")}>Saved</button>
          <button onClick={() => go("history")}>My events</button>
        </div>
      )}
      {reportTarget && (
        <Report
          kind={reportTarget.kind}
          target={reportTarget.id}
          go={() => setReportTarget(undefined)}
        />
      )}
      {comment && dialogs(comment)}
    </div>
  );
}
