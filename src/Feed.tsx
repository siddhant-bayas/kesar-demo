import { FlagIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  Heart,
  ImagePlus,
  CornerDownRight,
  MapPin,
  MessageCircle,
  Plus,
  Send,
  CalendarRange,
  Share2,
  X,
} from "lucide-react";
import KesarReply from "./KesarReply";
import { askMention } from "./lib/mention";
import { Drawer } from "vaul";
import { Skeleton } from "./Account";
import { FileLink } from "./EventTools";
import Dropdown from "./Dropdown";
import EventImage from "./EventImage";
import { imageTypes, uploadMedia } from "./lib/media";
import { supabase } from "./lib/supabase";
import { publicLink } from "./lib/share";
import { MemberAvatar, StoryRail } from "./MemberStories";
import type { MemberProfile } from "./lib/discovery";
import "./feed.css";

type Go = (path: string) => void;
type Listing = {
  id: string;
  title: string;
  starts_at: string;
  cover: number;
  poster_path: string | null;
};
type Author = {
  username: string;
  display_name: string;
  avatar_path: string | null;
} | null;
type Post = {
  id: string;
  author: string;
  body: string;
  photo_path: string | null;
  photo_alt: string;
  created_at: string;
  writer: Author;
  event: Listing | null;
  likes: { count: number }[];
  replies: { count: number }[];
  mine: { member_id: string }[];
};
type Reply = {
  id: string;
  body: string;
  parent_id: string | null;
  writer: Author;
  created_at: string;
  author: string;
};

const shortDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(
    new Date(value),
  );

function AuthorBadge({
  writer,
  date,
  onProfile,
}: {
  writer: Author;
  date: string;
  onProfile?: () => void;
}) {
  const name = writer?.display_name ?? "Kesar member";
  const info = (
    <>
      <MemberAvatar path={writer?.avatar_path} name={name} />
      <span>
        <b>{name}</b>
        <time dateTime={date}>{shortDate(date)}</time>
      </span>
    </>
  );
  return onProfile ? (
    <button
      className="feed-byline feed-author"
      aria-label={"View " + name + "’s profile"}
      onClick={onProfile}
    >
      {info}
    </button>
  ) : (
    <div className="feed-byline">{info}</div>
  );
}

export default function Feed({
  profile,
  go,
  postId,
  eventContext,
}: {
  profile: MemberProfile;
  go: Go;
  postId?: string;
  eventContext?: { id: string; title: string };
}) {
  const [posts, setPosts] = useState<Post[]>();
  const [postError, setPostError] = useState("");
  const [notice, setNotice] = useState("");
  const [shareStatus, setShareStatus] = useState<{
    post: string;
    text: string;
    failed?: boolean;
  }>();
  const [onlyEvents, setOnlyEvents] = useState(false);
  const [sort, setSort] = useState<"top" | "new">("top");
  const [limit, setLimit] = useState(15);
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState<Post>();
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState("");
  const user = profile.user_id;
  const eventId = eventContext?.id;
  const discussionPath = eventId ? "events/" + eventId + "/discussion" : null;
  const composePath = discussionPath ? discussionPath + "/new" : "feed/new";

  useEffect(() => {
    let active = true;
    async function read() {
      let query = supabase!
        .from("kesar_feed_posts")
        .select(
          "id,author,body,photo_path,photo_alt,created_at,writer:kesar_people!kesar_feed_posts_author_fkey(username,display_name,avatar_path),event:kesar_events(id,title,starts_at,cover,poster_path),likes:kesar_feed_likes(count),replies:kesar_feed_replies(count),mine:kesar_feed_likes(member_id)",
        )
        .eq("mine.member_id", user);
      if (postId) query = query.eq("id", postId);
      if (eventId) query = query.eq("event_id", eventId);
      else if (onlyEvents) query = query.not("event_id", "is", null);
      const top =
        eventId && sort === "top"
          ? await supabase!.rpc("kesar_event_top_threads", {
              event_key: eventId,
              max_rows: limit + 1,
            })
          : null;
      if (!active) return;
      if (top?.error) {
        setPostError(top.error.message);
        return;
      }
      const ranked = top?.data?.map((row: { id: string }) => row.id) as
        | string[]
        | undefined;
      if (ranked && !ranked.length) {
        setPostError("");
        setPosts([]);
        return;
      }
      if (ranked) query = query.in("id", ranked);
      const { data, error } = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit + 1);
      if (!active) return;
      if (error) setPostError(error.message);
      else {
        setPostError("");
        const rows = data as unknown as Post[];
        const byId = ranked && new Map(rows.map((row) => [row.id, row]));
        setPosts(
          byId
            ? ranked!.flatMap((id) => {
                const row = byId.get(id);
                return row ? [row] : [];
              })
            : rows,
        );
      }
    }
    void read();
    return () => {
      active = false;
    };
  }, [user, onlyEvents, limit, revision, postId, eventId, sort]);

  async function update(post: Post, remove = false) {
    if (busy) return;
    setBusy(post.id);
    setNotice("");
    const liked = post.mine.length > 0;
    const client = supabase!;
    const { error } = await (remove
      ? client
          .from("kesar_feed_posts")
          .delete()
          .eq("id", post.id)
          .eq("author", user)
      : liked
        ? client
            .from("kesar_feed_likes")
            .delete()
            .eq("post_id", post.id)
            .eq("member_id", user)
        : client.from("kesar_feed_likes").insert({ post_id: post.id }));
    if (error && !(error.code === "23505" && !remove && !liked))
      setNotice(error.message);
    else {
      if (remove && post.photo_path) {
        const cleanup = await client.storage
          .from("feed-photos")
          .remove([post.photo_path]);
        if (cleanup.error)
          setNotice(
            "Post removed. Its photo could not be cleared from storage.",
          );
      }
      setConfirm("");
      setRevision((n) => n + 1);
    }
    setBusy("");
  }

  async function share(post: Post) {
    setShareStatus(undefined);
    const url = publicLink("feed/" + post.id);
    try {
      if (navigator.share)
        await navigator.share({ title: "Kesar community post", url });
      else {
        await navigator.clipboard.writeText(url);
        setShareStatus({ post: post.id, text: "Post link copied." });
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setShareStatus({
          post: post.id,
          text: "Couldn’t share the post. Try again.",
          failed: true,
        });
    }
  }

  return (
    <div className="community-feed">
      <header className="feed-title">
        <div>
          <p className="feed-kicker">
            <MapPin size={14} /> {eventContext?.title ?? profile.city}
          </p>
          <h1>
            {eventContext
              ? "Discussion"
              : postId
                ? "Community post"
                : "Community"}
          </h1>
        </div>
        {!postId && (
          <button className="solid" onClick={() => go(composePath)}>
            <Plus size={17} /> {eventId ? "Start a thread" : "Write a post"}
          </button>
        )}
      </header>

      {!postId && !eventId && <StoryRail profile={profile} go={go} />}
      <section
        className="feed-discussion"
        aria-label={eventId ? "Event threads" : "Community posts"}
      >
        {eventId && (
          <div className="discussion-sort">
            <Dropdown
              label="Sort threads"
              value={sort}
              options={[
                { value: "top", label: "Top voted" },
                { value: "new", label: "Newest" },
              ]}
              onChange={(value) => {
                if (value !== sort) {
                  setPosts(undefined);
                  setLimit(15);
                  setSort(value);
                }
              }}
            />
          </div>
        )}
        {!postId && !eventId && (
          <div className="feed-filters" aria-label="Filter community posts">
            {(
              [
                ["Latest", false],
                ["Event posts", true],
              ] as const
            ).map(([label, linked]) => (
              <button
                key={label}
                aria-pressed={onlyEvents === linked}
                onClick={() => {
                  if (onlyEvents !== linked) {
                    setPosts(undefined);
                    setPostError("");
                    setLimit(15);
                    setOnlyEvents(linked);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {notice && <p role="alert">{notice}</p>}
        {postError ? (
          <p role="alert">
            Couldn’t load posts.{" "}
            <button
              className="soft"
              onClick={() => {
                setPostError("");
                setRevision((n) => n + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : !posts ? (
          <Skeleton label="Loading community posts" />
        ) : !posts.length ? (
          <div className="feed-empty">
            <MessageCircle size={24} />
            <h3>
              {postId
                ? "Post unavailable"
                : onlyEvents
                  ? "No event posts yet"
                  : eventId
                    ? "No threads yet"
                    : "Start the conversation"}
            </h3>
            <p>
              {postId
                ? "It may have been removed or shared by someone outside your view."
                : "Ask a question, make a plan, or tell people how an event went."}
            </p>
            <button
              className="soft"
              onClick={() => go(postId ? "feed" : composePath)}
            >
              {postId
                ? "Back to Feed"
                : eventId
                  ? "Start a thread"
                  : "Write a post"}
            </button>
            {!postId && !eventId && (
              <button
                className="text-action feed-sample-link"
                onClick={() => go("demo/feed")}
              >
                Preview sample posts and stories <ArrowRight size={15} />
              </button>
            )}
          </div>
        ) : (
          <>
            {posts.slice(0, limit).map((post) => (
              <article
                className={eventId ? "feed-post event-thread" : "feed-post"}
                key={post.id}
              >
                <header>
                  <AuthorBadge
                    writer={post.writer}
                    date={post.created_at}
                    onProfile={
                      post.author === user
                        ? () => go("you")
                        : post.writer
                          ? () => go("people/" + post.writer!.username)
                          : undefined
                    }
                  />
                  {post.author === user &&
                    (confirm === post.id ? (
                      <div className="feed-remove">
                        <button
                          className="text-action"
                          disabled={Boolean(busy)}
                          onClick={() => void update(post, true)}
                        >
                          Confirm removal
                        </button>
                        <button
                          className="text-action"
                          onClick={() => setConfirm("")}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        className="text-action feed-remove"
                        onClick={() => setConfirm(post.id)}
                      >
                        Remove
                      </button>
                    ))}
                </header>
                {eventId && post.body && (
                  <p className="thread-body">{post.body}</p>
                )}
                {post.photo_path && (
                  <div className="feed-uploaded-photo">
                    <FileLink
                      key={post.photo_path}
                      bucket="feed-photos"
                      path={post.photo_path}
                      name={
                        post.photo_alt ||
                        "Photo shared by " +
                          (post.writer?.display_name ?? "a Kesar member")
                      }
                      photo
                    />
                  </div>
                )}
                {post.event && !eventId && !post.photo_path && (
                  <button
                    className="feed-post-cover"
                    aria-label={"View event: " + post.event.title}
                    onClick={() => go("events/" + post.event!.id)}
                  >
                    <EventImage event={post.event} lazy />
                    <span>
                      <CalendarRange size={14} /> {post.event.title}{" "}
                      <ArrowRight size={14} />
                    </span>
                  </button>
                )}
                <div className="feed-post-actions">
                  <button
                    aria-pressed={Boolean(post.mine.length)}
                    aria-label={
                      eventId
                        ? post.mine.length
                          ? "Remove upvote"
                          : "Upvote thread"
                        : post.mine.length
                          ? "Unlike post"
                          : "Like post"
                    }
                    disabled={Boolean(busy)}
                    onClick={() => void update(post)}
                  >
                    {eventId ? (
                      <ArrowUp size={22} />
                    ) : (
                      <Heart
                        size={23}
                        fill={post.mine.length ? "currentColor" : "none"}
                      />
                    )}
                    {post.likes[0]?.count ?? 0}
                  </button>
                  <button
                    onClick={() => setOpen(post)}
                    aria-label="Read comments"
                  >
                    <MessageCircle size={23} /> {post.replies[0]?.count ?? 0}
                  </button>
                  <button
                    aria-label="Report post"
                    onClick={() => go("report/post/" + post.id)}
                  >
                    <FlagIcon size={21} />
                  </button>
                  <button
                    onClick={() => void share(post)}
                    aria-label="Share post"
                  >
                    <Share2 size={21} />
                  </button>
                </div>
                {!eventId && post.body && (
                  <p className="feed-caption">
                    <b>{post.writer?.display_name ?? "Kesar member"}</b>{" "}
                    {post.body}
                  </p>
                )}
                {post.photo_path && post.event && !eventId && (
                  <button
                    className="text-action feed-linked-event"
                    onClick={() => go("events/" + post.event!.id)}
                  >
                    <CalendarRange size={14} /> {post.event.title}{" "}
                    <ArrowRight size={14} />
                  </button>
                )}
                {shareStatus?.post === post.id && (
                  <p
                    className="feed-feedback"
                    role={shareStatus.failed ? "alert" : "status"}
                  >
                    {shareStatus.text}
                  </p>
                )}
              </article>
            ))}
            {posts.length > limit &&
              (!eventId || sort === "new" || limit < 99) && (
                <button
                  className="soft"
                  onClick={() =>
                    setLimit((n) =>
                      eventId && sort === "top" ? Math.min(n + 15, 99) : n + 15,
                    )
                  }
                >
                  Show more posts
                </button>
              )}
          </>
        )}
      </section>
      <Drawer.Root
        open={Boolean(open)}
        onOpenChange={(value) => {
          if (!value) setOpen(undefined);
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="feed-drawer-overlay" />
          {open && (
            <Comments
              key={open.id}
              post={open}
              user={user}
              refresh={() => setRevision((n) => n + 1)}
            />
          )}
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}

export function WritePost({
  go,
  user,
  eventContext,
}: {
  go: Go;
  user: string;
  eventContext?: { id: string; title: string };
}) {
  const back = eventContext
    ? "events/" + eventContext.id + "/discussion"
    : "feed";
  const [text, setText] = useState("");
  const [event, setEvent] = useState(eventContext?.id ?? "");
  const [options, setOptions] = useState<{ id: string; title: string }[]>();
  const [photo, setPhoto] = useState<{ file: File; preview: string }>();
  const [alt, setAlt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (eventContext) return;
    let active = true;
    void supabase!
      .from("kesar_events")
      .select("id,title")
      .order("starts_at", { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (active) setOptions(data ?? []);
      });
    return () => {
      active = false;
    };
  }, [eventContext]);
  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.preview);
  }, [photo]);
  return (
    <section className="surface work-screen feed-compose">
      <h1>{eventContext ? "Start a thread" : "Write a post"}</h1>
      {eventContext && <p>{eventContext.title}</p>}
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if ((!text.trim() && !photo) || busy) return;
          setBusy(true);
          setError("");
          let path: string | null = null;
          try {
            if (photo)
              path = await uploadMedia("feed-photos", user, null, photo.file);
            const { error } = await supabase!.from("kesar_feed_posts").insert({
              body: text.trim(),
              event_id: event || null,
              photo_path: path,
              photo_alt: path ? alt.trim() : "",
            });
            if (error) throw error;
            go(back);
          } catch (error) {
            if (path)
              await supabase!.storage.from("feed-photos").remove([path]);
            setError(
              (error as { message?: string })?.message ??
                "Couldn’t publish your post.",
            );
            setBusy(false);
          }
        }}
      >
        <label className="feed-photo-picker">
          <ImagePlus size={20} />
          <span>{photo ? "Replace photo" : "Add a photo"}</span>
          <input
            type="file"
            aria-label="Add a photo"
            accept={imageTypes.join(",")}
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (
                !imageTypes.includes(file.type) ||
                !file.size ||
                file.size > 10 * 1024 * 1024
              ) {
                setError("Choose a JPEG, PNG, or WebP image under 10 MB.");
                return;
              }
              setError("");
              setPhoto({ file, preview: URL.createObjectURL(file) });
            }}
          />
        </label>
        {photo && (
          <>
            <img
              className="feed-compose-preview"
              src={photo.preview}
              alt="Post preview"
            />
            <button
              type="button"
              className="soft"
              disabled={busy}
              onClick={() => {
                setPhoto(undefined);
                setAlt("");
              }}
            >
              Remove photo
            </button>
            <label>
              Photo description (optional)
              <input
                value={alt}
                maxLength={160}
                onChange={(e) => setAlt(e.target.value)}
                disabled={busy}
              />
            </label>
          </>
        )}
        <label>
          {photo ? "Caption (optional)" : "Post"}
          <textarea
            rows={photo ? 3 : 5}
            maxLength={600}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What’s on your mind?"
            disabled={busy}
          />
        </label>
        {!eventContext && (
          <Dropdown
            label="Link an event (optional)"
            value={event}
            onChange={setEvent}
            disabled={busy}
            options={[
              { value: "", label: "No event" },
              ...(options ?? []).map(({ id, title }) => ({
                value: id,
                label: title,
              })),
            ]}
          />
        )}
        {error && <p role="alert">{error}</p>}
        <div className="event-filters">
          <button className="solid" disabled={busy || (!text.trim() && !photo)}>
            <Send size={17} />{" "}
            {busy
              ? "Posting…"
              : eventContext
                ? "Publish thread"
                : "Publish post"}
          </button>
          <button
            type="button"
            className="soft"
            disabled={busy}
            onClick={() => go(back)}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

function Comments({
  post,
  user,
  refresh,
}: {
  post: Post;
  user: string;
  refresh: () => void;
}) {
  const [replies, setReplies] = useState<Reply[]>();
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState("");
  const [parent, setParent] = useState<Reply>();
  const [limit, setLimit] = useState(50);
  const input = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_feed_replies")
      .select(
        "id,body,author,created_at,parent_id,writer:kesar_people!kesar_feed_replies_author_fkey(username,display_name,avatar_path)",
      )
      .eq("post_id", post.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(limit + 1)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else setReplies((data as unknown as Reply[]).reverse());
      });
    return () => {
      active = false;
    };
  }, [post.id, version, limit]);

  async function change(removeId?: string) {
    if (busy || (!removeId && !body.trim())) return;
    setError("");
    setBusy(true);
    const client = supabase!;
    const result = removeId
      ? await client
          .from("kesar_feed_replies")
          .delete()
          .eq("id", removeId)
          .eq("author", user)
      : await client
          .from("kesar_feed_replies")
          .insert({
            post_id: post.id,
            body: body.trim(),
            parent_id: parent?.id ?? null,
          })
          .select("id")
          .single();
    const error = result.error;
    if (
      !error &&
      !removeId &&
      /@kesar\b/i.test(body) &&
      result.data &&
      "id" in result.data
    ) {
      void askMention("comment", result.data.id as string)
        .then(() => setVersion((n) => n + 1))
        .catch(() => {});
    }
    setBusy(false);
    if (error) setError(error.message);
    else {
      if (!removeId) {
        setBody("");
        setParent(undefined);
      } else if (parent?.id === removeId) setParent(undefined);
      setRemove("");
      setVersion((n) => n + 1);
      refresh();
    }
  }

  const slice = replies?.slice(-limit) ?? [];
  const ids = new Set(slice.map((reply) => reply.id));
  const children = new Map<string | null, Reply[]>();
  for (const reply of slice) {
    const parentId =
      reply.parent_id && ids.has(reply.parent_id) ? reply.parent_id : null;
    const siblings = children.get(parentId) ?? [];
    siblings.push(reply);
    children.set(parentId, siblings);
  }
  function ordered(
    parentId: string | null,
    depth: number,
  ): { reply: Reply; depth: number }[] {
    return (children.get(parentId) ?? []).flatMap((reply) => [
      { reply, depth },
      ...ordered(reply.id, depth + 1),
    ]);
  }
  return (
    <Drawer.Content
      className="comments-drawer feed-drawer"
      aria-describedby={undefined}
    >
      <header>
        <Drawer.Title>Comments</Drawer.Title>
        <Drawer.Close asChild>
          <button className="round" aria-label="Close comments">
            <X size={20} />
          </button>
        </Drawer.Close>
      </header>
      <div className="drawer-body">
        <blockquote>{post.body || "Photo post"}</blockquote>
        {!replies && !error && <Skeleton label="Loading comments" />}
        {replies?.length === 0 && <p>Be the first to reply.</p>}
        {(replies?.length ?? 0) > limit && (
          <button
            className="text-action"
            onClick={() => setLimit((n) => n + 50)}
          >
            Show earlier comments
          </button>
        )}
        {ordered(null, 0).map(({ reply, depth }) => (
          <article
            className={"feed-reply" + (depth ? " nested" : "")}
            style={{ marginInlineStart: Math.min(depth, 3) * 14 }}
            key={reply.id}
          >
            <header>
              <AuthorBadge writer={reply.writer} date={reply.created_at} />
              {reply.author === user &&
                (remove === reply.id ? (
                  <div className="feed-remove">
                    <button
                      className="text-action"
                      disabled={busy}
                      onClick={() => void change(reply.id)}
                    >
                      Confirm removal
                    </button>
                    <button
                      className="text-action"
                      onClick={() => setRemove("")}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    className="text-action"
                    onClick={() => setRemove(reply.id)}
                  >
                    Remove
                  </button>
                ))}
            </header>
            <p>{reply.body}</p>
            {/@kesar\b/i.test(reply.body) && (
              <KesarReply
                type="comment"
                id={reply.id}
                mine={reply.author === user}
              />
            )}
            <button
              className="text-action feed-reply-button"
              aria-label={
                "Reply to " + (reply.writer?.display_name ?? "Kesar member")
              }
              onClick={() => {
                setParent(reply);
                input.current?.focus();
              }}
            >
              <CornerDownRight size={14} /> Reply
            </button>
          </article>
        ))}
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              className="text-action"
              onClick={() => {
                setError("");
                setVersion((n) => n + 1);
              }}
            >
              Refresh comments
            </button>
          </p>
        )}
      </div>
      {parent && (
        <div className="feed-replying">
          <span>
            Replying to {parent.writer?.display_name ?? "Kesar member"}
          </span>
          <button className="text-action" onClick={() => setParent(undefined)}>
            Cancel reply
          </button>
        </div>
      )}
      <p className="mention-hint">
        Mention @kesar to ask AI about this post. Your comment and post text are
        sent to the AI provider.
      </p>
      <form
        className="feed-comment-form"
        onSubmit={(e) => {
          e.preventDefault();
          void change();
        }}
      >
        <input
          ref={input}
          aria-label={parent ? "Write a reply" : "Write a comment"}
          placeholder={parent ? "Write a reply…" : "Write a comment…"}
          maxLength={400}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button
          className="solid"
          aria-label="Post comment"
          disabled={busy || !body.trim()}
        >
          <Send size={17} />
        </button>
      </form>
    </Drawer.Content>
  );
}
