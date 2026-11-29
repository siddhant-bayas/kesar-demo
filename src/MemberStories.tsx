import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import { Skeleton } from "./Account";
import ProfilePicture from "./ProfilePicture";
import ImagePicker from "./ImagePicker";
import { FileLink } from "./EventTools";
import { uploadMedia } from "./lib/media";
import { supabase } from "./lib/supabase";
import type { MemberProfile } from "./lib/discovery";
import stickers from "./assets/kesar-stickers.webp";
import "./member.css";

type Go = (path: string) => void;
const themes = { saffron: "Saffron", berry: "Berry", cream: "Cream" } as const;
type Story = {
  id: string;
  author: string;
  body: string;
  photo_path: string | null;
  theme: keyof typeof themes;
  created_at: string;
  expires_at: string;
  writer: Pick<
    MemberProfile,
    "username" | "display_name" | "avatar_path"
  > | null;
};

const storyFields =
  "id,author,body,photo_path,theme,created_at,expires_at,writer:kesar_people!kesar_member_stories_author_fkey(username,display_name,avatar_path)";
const storyQuery = () =>
  supabase!.from("kesar_member_stories").select(storyFields);
const isStoryId = (id: string) =>
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);

function useStories(id?: string) {
  const [stories, setStories] = useState<Story[]>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let pending = false;
    async function read() {
      if (pending) return;
      pending = true;
      try {
        const [recent, direct] = await Promise.all([
          storyQuery()
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(120),
          id && isStoryId(id)
            ? storyQuery().eq("id", id).maybeSingle()
            : Promise.resolve(null),
        ]);
        if (!active) return;
        if (recent.error || direct?.error) {
          setError(
            recent.error?.message ??
              direct?.error?.message ??
              "Stories are unavailable.",
          );
          return;
        }
        const items = recent.data as unknown as Story[];
        const current = direct?.data as unknown as Story | null;
        setStories(
          current && !items.some((story) => story.id === current.id)
            ? [...items, current]
            : items,
        );
        setError("");
      } finally {
        pending = false;
      }
    }
    void read();
    function refresh() {
      if (!document.hidden) void read();
    }
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [id, retry]);

  useEffect(() => {
    const next = Math.min(
      ...(stories ?? []).map((story) => Date.parse(story.expires_at)),
    );
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(
      () => {
        setStories((items) =>
          items?.filter((story) => Date.parse(story.expires_at) > Date.now()),
        );
      },
      Math.max(0, next - Date.now()) + 150,
    );
    return () => window.clearTimeout(timer);
  }, [stories]);

  return { stories, error, refresh: () => setRetry((value) => value + 1) };
}

function storyGroups(stories: Story[], user: string) {
  const groups = new Map<string, Story[]>();
  for (const story of stories) {
    const group = groups.get(story.author);
    if (group) group.unshift(story);
    else groups.set(story.author, [story]);
  }
  return [...groups.values()].sort(
    (a, b) => Number(b[0].author === user) - Number(a[0].author === user),
  );
}

function seenStories(user: string): string[] {
  try {
    const data = JSON.parse(
      sessionStorage.getItem("kesar.stories.seen." + user) ?? "[]",
    );
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function MemberAvatar({
  path,
  name,
}: {
  path?: string | null;
  name: string;
}) {
  return (
    <span className="member-avatar">
      <ProfilePicture
        path={path}
        name=""
        fallback={name.slice(0, 1).toUpperCase()}
      />
    </span>
  );
}

export function StoryRail({ profile, go }: { profile: MemberProfile; go: Go }) {
  const { stories, error, refresh } = useStories();
  const groups = storyGroups(stories ?? [], profile.user_id);
  const viewed = seenStories(profile.user_id);
  const mine = groups.find((group) => group[0].author === profile.user_id);
  function first(group: Story[]) {
    return group.find((story) => !viewed.includes(story.id)) ?? group[0];
  }
  return (
    <section className="member-stories" aria-labelledby="member-stories-title">
      <header>
        <h2 id="member-stories-title">Stories</h2>
      </header>
      <ul>
        <li>
          <button
            className="story-person"
            aria-label={mine ? "View your story" : "Add story"}
            onClick={() => go(mine ? "story/" + first(mine).id : "story/new")}
          >
            <span
              className={
                mine && mine.some((story) => !viewed.includes(story.id))
                  ? "member-story-ring"
                  : "member-story-ring seen"
              }
            >
              <MemberAvatar
                path={profile.avatar_path}
                name={profile.display_name}
              />
              {!mine && (
                <i>
                  <Plus size={12} />
                </i>
              )}
            </span>
            <span>Your story</span>
          </button>
        </li>
        {mine && (
          <li>
            <button className="story-person" onClick={() => go("story/new")}>
              <span className="member-story-ring seen">
                <span className="member-avatar">
                  <Plus size={22} />
                </span>
              </span>
              <span>Add story</span>
            </button>
          </li>
        )}
        {(stories ?? []).length > 0 &&
          groups
            .filter((group) => group[0].author !== profile.user_id)
            .map((group) => {
              const story = first(group);
              const name = story.writer?.display_name ?? "Kesar member";
              return (
                <li key={story.author}>
                  <button
                    className="story-person"
                    aria-label={"View " + name + "’s story"}
                    onClick={() => go("story/" + story.id)}
                  >
                    <span
                      className={
                        "member-story-ring" +
                        (group.every((item) => viewed.includes(item.id))
                          ? " seen"
                          : "")
                      }
                    >
                      <MemberAvatar
                        path={story.writer?.avatar_path}
                        name={name}
                      />
                    </span>
                    <span>{name}</span>
                  </button>
                </li>
              );
            })}
      </ul>
      {error && (
        <p role="alert">
          Couldn’t load stories.{" "}
          <button className="text-action" onClick={refresh}>
            Retry
          </button>
        </p>
      )}
    </section>
  );
}

function StoryArt({ theme, text }: { theme: Story["theme"]; text: string }) {
  return (
    <div className={"member-story-art " + theme}>
      <span
        aria-hidden="true"
        className="member-story-mascot"
        style={{ backgroundImage: `url(${stickers})` }}
      />
      <p>{text}</p>
    </div>
  );
}

export function WriteStory({ go, user }: { go: Go; user: string }) {
  const [photo, setPhoto] = useState<File>();
  const [text, setText] = useState("");
  const [theme, setTheme] = useState<Story["theme"]>("saffron");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="surface work-screen member-story-write">
      <h1>New story</h1>
      <p>
        Your story is visible for 24 hours to members who can see your profile.
      </p>
      {!photo && (
        <StoryArt theme={theme} text={text.trim() || "What are you up to?"} />
      )}
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || (!text.trim() && !photo)) return;
          setBusy(true);
          setError("");
          let upload: string | null = null;
          try {
            if (photo)
              upload = await uploadMedia("story-photos", user, null, photo);
            const { data, error } = await supabase!
              .from("kesar_member_stories")
              .insert({ body: text.trim(), theme, photo_path: upload })
              .select("id")
              .single();
            if (error) throw error;
            go("story/" + data.id);
          } catch (error) {
            if (upload)
              await supabase!.storage.from("story-photos").remove([upload]);
            setError(
              (error as { message?: string })?.message ??
                "Couldn’t share the story.",
            );
            setBusy(false);
          }
        }}
      >
        <ImagePicker
          label="Add a story photo"
          file={photo}
          onChange={setPhoto}
          disabled={busy}
        />
        {!photo && (
          <div className="event-filters" aria-label="Story colour">
            {Object.entries(themes).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={value === theme ? "solid" : "soft"}
                aria-pressed={value === theme}
                onClick={() => setTheme(value as Story["theme"])}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <label>
          {photo ? "Photo caption (optional)" : "Story text"}
          <textarea
            required={!photo}
            maxLength={220}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="solid" disabled={busy || (!text.trim() && !photo)}>
          {busy ? "Sharing…" : "Share story"}
        </button>
      </form>
    </section>
  );
}

export function StoryViewer({
  id,
  user,
  go,
}: {
  id: string;
  user: string;
  go: Go;
}) {
  const { stories, error, refresh } = useStories(id);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const story = stories?.find((item) => item.id === id);
  const author = story?.author;
  const groups = storyGroups(stories ?? [], user);
  const group = groups.find((list) => list[0].author === author) ?? [];
  const queue = groups.flat();
  const position = queue.findIndex((item) => item.id === id);
  useEffect(() => {
    if (!author) return;
    try {
      const viewed = seenStories(user);
      if (!viewed.includes(id))
        sessionStorage.setItem(
          "kesar.stories.seen." + user,
          JSON.stringify([...viewed.slice(-199), id]),
        );
    } catch {
      /* Story playback does not depend on local history. */
    }
  }, [author, id, user]);
  function move(direction: number) {
    const next = queue[position + direction];
    if (next) go("story/" + next.id);
    else if (direction > 0) go("feed");
  }

  if (error)
    return (
      <p role="alert">
        Couldn’t load the story.{" "}
        <button className="soft" onClick={refresh}>
          Retry
        </button>
      </p>
    );
  if (!stories) return <Skeleton label="Loading story" />;
  if (!story)
    return (
      <section className="surface work-screen">
        <h1>Story unavailable</h1>
        <p>It may have expired or been removed.</p>
        <button className="soft" onClick={() => go("feed")}>
          Back to Feed
        </button>
      </section>
    );
  const name = story.writer?.display_name ?? "Kesar member";
  const own = story.author === user;
  const target = own
    ? "you"
    : story.writer
      ? "people/" + story.writer.username
      : null;
  const index = group.findIndex((item) => item.id === id);

  return (
    <section className="member-story-view" aria-label={name + "’s story"}>
      <div
        className="member-story-progress"
        aria-label={`Story ${index + 1} of ${group.length}`}
      >
        {group.map((item, i) => (
          <span key={item.id} className={i <= index ? "active" : ""} />
        ))}
      </div>
      <header>
        {target ? (
          <button className="member-story-author" onClick={() => go(target)}>
            <MemberAvatar path={story.writer?.avatar_path} name={name} />
            <b>{name}</b>
          </button>
        ) : (
          <div className="member-story-author">
            <MemberAvatar name={name} />
            <b>{name}</b>
          </div>
        )}
        <button
          className="round"
          aria-label="Close story"
          onClick={() => go("feed")}
        >
          <X size={22} />
        </button>
      </header>
      {story.photo_path ? (
        <div className="member-story-photo">
          <FileLink
            bucket="story-photos"
            path={story.photo_path}
            name={name + "’s story photo"}
            photo
          />
          {story.body && <p>{story.body}</p>}
        </div>
      ) : (
        <StoryArt theme={story.theme} text={story.body} />
      )}
      <footer>
        <button
          className="soft"
          aria-label="Previous story"
          disabled={position <= 0}
          onClick={() => move(-1)}
        >
          <ArrowLeft size={18} />
        </button>
        {own &&
          (confirm ? (
            <div className="event-filters">
              <button
                className="text-action"
                disabled={busy}
                onClick={async () => {
                  if (busy) return;
                  setBusy(true);
                  const { error } = await supabase!
                    .from("kesar_member_stories")
                    .delete()
                    .eq("id", id)
                    .eq("author", user);
                  if (error) {
                    setRemoveError(error.message);
                    setBusy(false);
                  } else {
                    if (story.photo_path)
                      await supabase!.storage
                        .from("story-photos")
                        .remove([story.photo_path]);
                    go("feed");
                  }
                }}
              >
                Confirm removal
              </button>
              <button
                className="text-action"
                disabled={busy}
                onClick={() => setConfirm(false)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button className="text-action" onClick={() => setConfirm(true)}>
              Remove story
            </button>
          ))}
        <button
          className="soft"
          aria-label="Next story"
          onClick={() => move(1)}
        >
          <ArrowRight size={18} />
        </button>
      </footer>
      {removeError && <p role="alert">{removeError}</p>}
    </section>
  );
}
