import { optimisePhoto } from "./lib/media";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { supabase } from "./lib/supabase";
import { intentions, tags } from "./lib/discovery";
import type { MemberProfile, Tag } from "./lib/discovery";

const initial = {
  username: "",
  age: null as number | null,
  display_name: "",
  city: "Pune",
  bio: "",
  prompt: "A plan I would say yes to",
  answer: "",
  pace: "balanced",
  intent: "activity",
  interests: [] as Tag[],
  discoverable: false,
  avatar_path: null as string | null,
};
export default function ProfileOnboarding({
  user,
  profile,
  save,
  back,
}: {
  user: string;
  profile?: MemberProfile;
  save: (value: MemberProfile) => void;
  back?: () => void;
}) {
  const [value, setValue] = useState(() => profile ?? initial);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<File>();
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState("");
  const edit = Boolean(profile);
  const titles = [
    "Build your profile",
    "What sounds like you?",
    "How do you like to connect?",
  ];
  function field<K extends keyof typeof initial>(
    key: K,
    v: (typeof initial)[K],
  ) {
    setValue((prev) => ({ ...prev, [key]: v }));
  }
  return (
    <section className="surface work-screen profile-setup">
      {!edit && (
        <div
          className="setup-progress"
          aria-label={"Step " + (step + 1) + " of 3"}
        >
          {titles.map((title, i) => (
            <i key={title} className={i <= step ? "filled" : ""} />
          ))}
        </div>
      )}
      <h1>{edit ? "Edit your profile" : titles[step]}</h1>
      <p>
        {edit
          ? "Update your introduction and how Kesar personalizes your discovery."
          : [
              "Choose a name and a unique handle.",
              "Pick the tags you want to see more often in Events and People.",
              "Set your pace, write a prompt, and choose whether to appear in People.",
            ][step]}
      </p>
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setError("");
          if ((edit || step === 1) && !value.interests.length) {
            setError("Pick at least one interest.");
            return;
          }
          if (!edit && step < 2) {
            setStep(step + 1);
            return;
          }
          if (
            photo &&
            (!["image/jpeg", "image/png", "image/webp"].includes(photo.type) ||
              photo.size > 5 * 1024 * 1024)
          ) {
            setError("Choose a JPEG, PNG or WebP no larger than 5 MB.");
            return;
          }
          setBusy(true);
          const previous = profile?.avatar_path ?? null;
          const photoPath = photo ? user + "/" + crypto.randomUUID() : null;
          if (photo && photoPath) {
            const prepared = await optimisePhoto(photo);
            const { error } = await supabase!.storage
              .from("people-photos")
              .upload(photoPath, prepared, { contentType: prepared.type });
            if (error) {
              setBusy(false);
              setError(error.message);
              return;
            }
          }
          const proposed = {
            ...value,
            user_id: user,
            username: value.username.trim().toLowerCase(),
            display_name: value.display_name.trim(),
            city: value.city.trim(),
            bio: value.bio.trim(),
            answer: value.answer.trim(),
            avatar_path: photoPath ?? (removePhoto ? null : previous),
          };
          const { error } = await supabase!
            .from("kesar_people")
            .upsert(proposed);
          setBusy(false);
          if (error) {
            if (photoPath)
              void supabase!.storage.from("people-photos").remove([photoPath]);
            setError(
              error.code === "23505"
                ? "That username is taken. Try a different one."
                : error.message,
            );
          } else {
            if (previous && previous !== proposed.avatar_path)
              void supabase!.storage.from("people-photos").remove([previous]);
            save(proposed);
          }
        }}
      >
        {(edit || step === 0) && (
          <>
            <label>
              Display name
              <input
                autoComplete="nickname"
                required
                minLength={2}
                maxLength={60}
                value={value.display_name}
                onChange={(e) => field("display_name", e.target.value)}
              />
            </label>
            <label>
              Age
              <input
                type="number"
                inputMode="numeric"
                min={18}
                max={120}
                required={!edit}
                value={value.age ?? ""}
                onChange={(e) =>
                  field(
                    "age",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
              <small>
                If you appear in People, this adult profile age is visible on
                your profile.
              </small>
            </label>
            <label>
              Username
              <input
                autoCapitalize="none"
                autoComplete="username"
                required
                pattern="[a-z0-9_]{3,24}"
                maxLength={24}
                value={value.username}
                onChange={(e) =>
                  field("username", e.target.value.toLowerCase())
                }
              />
              <small>
                3–24 letters, numbers or underscores. Others can search by
                @username.
              </small>
            </label>
            <label>
              City
              <input
                required
                minLength={2}
                maxLength={50}
                value={value.city}
                onChange={(e) => field("city", e.target.value)}
              />
            </label>
          </>
        )}
        {(edit || step === 1) && (
          <fieldset className="tag-picker">
            <legend>Interests</legend>
            {Object.entries(tags).map(([tag, label]) => (
              <button
                type="button"
                key={tag}
                className={
                  value.interests.includes(tag as Tag) ? "solid" : "soft"
                }
                aria-pressed={value.interests.includes(tag as Tag)}
                onClick={() =>
                  field(
                    "interests",
                    value.interests.includes(tag as Tag)
                      ? value.interests.filter((t) => t !== tag)
                      : [...value.interests, tag as Tag],
                  )
                }
              >
                {label}
              </button>
            ))}
          </fieldset>
        )}
        {(edit || step === 2) && (
          <>
            <label>
              Profile photo (optional)
              <input
                accept="image/jpeg,image/png,image/webp"
                type="file"
                onChange={(e) => setPhoto(e.target.files?.[0])}
              />
            </label>
            {profile?.avatar_path && (
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={removePhoto}
                  onChange={(e) => setRemovePhoto(e.target.checked)}
                />{" "}
                Remove current photo
              </label>
            )}
            <label>
              Social pace
              <select
                value={value.pace}
                onChange={(e) => field("pace", e.target.value)}
              >
                <option value="quiet">Low-key</option>
                <option value="balanced">A mix of both</option>
                <option value="social">Lively</option>
              </select>
            </label>
            <label>
              Open to
              <select
                value={value.intent}
                aria-label="Open to"
                onChange={(e) => field("intent", e.target.value)}
              >
                {Object.entries(intentions).map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bio{" "}
              <textarea
                maxLength={280}
                value={value.bio}
                onChange={(e) => field("bio", e.target.value)}
              />
            </label>
            <label>
              Profile prompt
              <select
                value={value.prompt}
                onChange={(e) => field("prompt", e.target.value)}
              >
                {[
                  "A plan I would say yes to",
                  "My ideal Sunday",
                  "Ask me about",
                  "A small thing I love",
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Prompt answer
              <textarea
                maxLength={280}
                value={value.answer}
                onChange={(e) => field("answer", e.target.value)}
              />
            </label>
            <label className="check-line">
              <input
                type="checkbox"
                checked={value.discoverable}
                onChange={(e) => field("discoverable", e.target.checked)}
              />{" "}
              Show my profile in People
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="event-filters">
          {(edit || step > 0) && (
            <button
              type="button"
              className="soft"
              onClick={() => (edit ? back?.() : setStep(step - 1))}
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <button className="solid" disabled={busy}>
            {busy
              ? "Saving…"
              : edit
                ? "Save changes"
                : step === 2
                  ? "Finish setup"
                  : "Continue"}{" "}
            {edit || step === 2 ? (
              <Check size={16} />
            ) : (
              <ArrowRight size={16} />
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
