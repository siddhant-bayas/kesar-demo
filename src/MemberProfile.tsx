import { FlagIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ArrowUpRight, CirclePlus, Grid2X2, MapPin } from "lucide-react";
import { FileLink } from "./EventTools";
import EventImage from "./EventImage";
import { MemberAvatar } from "./MemberStories";
import { supabase } from "./lib/supabase";
import { intentions, tags } from "./lib/discovery";
import type { MemberProfile } from "./lib/discovery";

type Props = {
  profile: MemberProfile;
  own?: boolean;
  go: (path: string) => void;
  actions?: ReactNode;
};
type ProfilePost = {
  id: string;
  body: string;
  photo_path: string | null;
  photo_alt: string;
  event: { title: string; cover: number; poster_path: string | null } | null;
};

export default function MemberProfilePage({
  profile,
  own,
  go,
  actions,
}: Props) {
  const [posts, setPosts] = useState<ProfilePost[]>();
  const [story, setStory] = useState<{ id: string } | null>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const user = profile.user_id;

  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase!
        .from("kesar_feed_posts")
        .select(
          "id,body,photo_path,photo_alt,event:kesar_events(title,cover,poster_path)",
        )
        .eq("author", user)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(12),
      supabase!
        .from("kesar_member_stories")
        .select("id")
        .eq("author", user)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]).then(([feed, stories]) => {
      if (!active) return;
      setError(Boolean(feed.error || stories.error));
      if (!feed.error) setPosts(feed.data as unknown as ProfilePost[]);
      if (!stories.error) setStory(stories.data);
    });
    return () => {
      active = false;
    };
  }, [user, retry]);

  const avatar = (
    <MemberAvatar path={profile.avatar_path} name={profile.display_name} />
  );
  return (
    <div className="member-profile">
      <section className="member-profile-header">
        <div className="member-profile-identity">
          {story ? (
            <button
              className="member-story-ring profile-story-ring"
              aria-label="View profile story"
              onClick={() => go("story/" + story.id)}
            >
              {avatar}
            </button>
          ) : (
            avatar
          )}
          <div>
            <h1>
              {profile.display_name}
              {profile.age ? ", " + profile.age : ""}
            </h1>
            <p className="profile-handle">@{profile.username}</p>
            <p className="member-profile-location">
              <MapPin size={14} /> {profile.city} · {intentions[profile.intent]}
            </p>
          </div>
        </div>
        {profile.bio && <p className="member-profile-bio">{profile.bio}</p>}
        <div className="discovery-tags">
          {profile.interests.map((tag) => (
            <span key={tag}>{tags[tag]}</span>
          ))}
        </div>
        {!own && (
          <button
            className="soft"
            onClick={() => go("report/person/" + profile.user_id)}
          >
            <FlagIcon size={18} />{" "}
            <span className="sr-only">Report profile</span>
          </button>
        )}
        {own && (
          <div className="event-filters">
            <button className="solid" onClick={() => go("editprofile")}>
              Edit profile
            </button>
            <button className="soft" onClick={() => go("story/new")}>
              <CirclePlus size={16} /> Add story
            </button>
            <button className="soft" onClick={() => go("settings")}>
              Settings
            </button>
          </div>
        )}
      </section>
      <section className="member-profile-prompt">
        <small>{profile.prompt}</small>
        <p>
          {profile.answer ||
            (own
              ? "Add an answer to give people a way to say hello."
              : "Say hello about a shared interest.")}
        </p>
        {actions}
      </section>
      <section
        className="member-profile-posts"
        aria-labelledby="member-posts-title"
      >
        <header>
          <h2 id="member-posts-title">
            <Grid2X2 size={19} /> Posts
          </h2>
          {own && (
            <button className="text-action" onClick={() => go("feed/new")}>
              Write a post <ArrowUpRight size={15} />
            </button>
          )}
        </header>
        {error && (
          <p role="alert">
            Some profile activity couldn’t load.{" "}
            <button
              className="text-action"
              onClick={() => setRetry((n) => n + 1)}
            >
              Retry
            </button>
          </p>
        )}
        {!posts && !error ? (
          <p role="status">Loading posts…</p>
        ) : posts?.length === 0 ? (
          <p>No posts yet.</p>
        ) : (
          posts && (
            <div className="member-post-grid">
              {posts.map((post) => (
                <button
                  className="member-post-tile"
                  key={post.id}
                  onClick={() => go("feed/" + post.id)}
                >
                  {post.photo_path ? (
                    <FileLink
                      bucket="feed-photos"
                      path={post.photo_path}
                      name={post.photo_alt || "Post photo"}
                      photo
                    />
                  ) : (
                    post.event && <EventImage event={post.event} lazy />
                  )}
                  {(post.body || !post.photo_path) && <span>{post.body}</span>}
                </button>
              ))}
            </div>
          )
        )}
      </section>
    </div>
  );
}
