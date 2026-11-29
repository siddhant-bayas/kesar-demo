import DeviceStorage from "./DeviceStorage";
import { LegalLinks, legalVersion } from "./Legal";
import { useEffect, useState } from "react";
import type { ButtonHTMLAttributes } from "react";
import type { Account } from "./lib/account";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  ChevronRight,
  LogOut,
  Trash2,
  UserRound,
  KeyRound,
  Mail,
  Smartphone,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "./lib/supabase";
import { unregisterPush } from "./lib/push";
import { authRedirect, googleSignIn, signInMethods } from "./lib/account";

type Go = (page: string) => void;
const emailRedirect = () =>
  import.meta.env.VITE_AUTH_REDIRECT_URL || authRedirect();

function AuthButton({
  variant = "primary",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "text";
}) {
  return (
    <button
      {...props}
      type={type}
      className={"auth-button auth-button--" + variant}
    />
  );
}

export function PhoneScreen({ go, next }: { go: Go; next: string }) {
  const [phone, setPhone] = useState("+91 ");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  return (
    <section className="surface work-screen account-screen">
      <h1>{sent ? "Enter your code" : "Continue with phone"}</h1>
      <p>
        {sent
          ? "Enter the SMS verification code for " + phone + "."
          : "Enter your country code and mobile number."}
      </p>
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!supabase || busy) return;
          const normalized = phone.replace(/[ ().-]/g, "");
          setError("");
          if (!/^\+[1-9][0-9]{7,14}$/.test(normalized)) {
            setError("Enter a valid number with its country code.");
            return;
          }
          setBusy(true);
          try {
            const result = sent
              ? await supabase.auth.verifyOtp({
                  phone: normalized,
                  token: code,
                  type: "sms",
                })
              : await supabase.auth.signInWithOtp({ phone: normalized });
            if (result.error) {
              setError(result.error.message);
              return;
            }
            if (sent) go(next);
            else {
              setSent(true);
              setRetryAt(Date.now() + 60000);
            }
          } catch {
            setError("Connection failed. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {sent ? (
          <label>
            Verification code
            <input
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        ) : (
          <label>
            Mobile number
            <input
              type="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <AuthButton type="submit" disabled={busy}>
          {busy ? "Please wait…" : sent ? "Verify code" : "Send SMS code"}
        </AuthButton>
        {sent && (
          <div className="auth-actions">
            <AuthButton
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setCode("");
                setSent(false);
                setError("");
              }}
            >
              Change number
            </AuthButton>
            <AuthButton
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                if (Date.now() < retryAt) {
                  setError("Wait one minute before requesting another code.");
                  return;
                }
                setBusy(true);
                setError("");
                const { error } = await supabase!.auth.resend({
                  type: "sms",
                  phone: phone.replace(/[ ().-]/g, ""),
                });
                if (error) setError(error.message);
                else setRetryAt(Date.now() + 60000);
                setBusy(false);
              }}
            >
              Resend code
            </AuthButton>
          </div>
        )}
      </form>
      <AuthButton variant="text" onClick={() => go("account")}>
        Use another sign-in method
      </AuthButton>
    </section>
  );
}

function BlockedAccounts({ user }: { user: string }) {
  const [list, setList] = useState<string[]>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_blocks")
      .select("blocked")
      .eq("blocker", user)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else setList(data.map((row) => row.blocked));
      });
    return () => {
      active = false;
    };
  }, [user]);
  return (
    <section>
      <h3>Blocked attendees</h3>
      {error && <p role="alert">{error}</p>}
      {!list && !error ? (
        <Skeleton label="Loading blocked accounts" />
      ) : list?.length ? (
        list.map((id) => (
          <div className="history-item" key={id}>
            <span>Account ending in {id.slice(-8)}</span>
            <button
              className="soft"
              disabled={Boolean(pending)}
              onClick={async () => {
                setPending(id);
                setError("");
                const { error } = await supabase!
                  .from("kesar_blocks")
                  .delete()
                  .eq("blocker", user)
                  .eq("blocked", id);
                if (error) setError(error.message);
                else
                  setList((current) => current?.filter((item) => item !== id));
                setPending("");
              }}
            >
              {pending === id ? "Unblocking…" : "Unblock"}
            </button>
          </div>
        ))
      ) : (
        <p>You haven’t blocked anyone.</p>
      )}
    </section>
  );
}

export function AccountScreen({
  mode,
  account,
  go,
  next,
}: {
  mode?: string;
  account: Account;
  go: Go;
  next: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [notice, setNotice] = useState("");
  const [verifyEmail, setVerifyEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [methods, setMethods] = useState({ google: false, phone: false });
  useEffect(() => {
    if (mode || account.session || !supabase) return;
    const controller = new AbortController();
    void signInMethods(controller.signal)
      .then(setMethods)
      .catch(() => {
        // Email sign-in remains available if the provider list cannot be reached.
      });
    return () => controller.abort();
  }, [mode, account.session]);
  const recovery = account.recovering || mode === "password";
  const signup = mode === "signup";
  const reset = mode === "reset";
  const title = recovery
    ? "Set a new password"
    : reset
      ? "Reset your password"
      : signup
        ? "Create your account"
        : "Welcome to Kesar";
  if (!account.ready) return <Skeleton label="Loading account" />;
  if (recovery && !account.session)
    return (
      <section className="surface work-screen">
        <h1>Reset link required</h1>
        <AuthButton onClick={() => go("account/reset")}>
          Request a new link
        </AuthButton>
      </section>
    );
  if (account.session && !recovery)
    return (
      <section className="surface work-screen">
        <h1>You’re signed in</h1>
        <p>{account.session.user.email}</p>
        <AuthButton onClick={() => go(next)}>
          Continue <ArrowRight size={18} />
        </AuthButton>
      </section>
    );
  if (!mode && !recovery)
    return (
      <section className="surface work-screen account-screen">
        <h1>Welcome to Kesar</h1>
        <p>Sign in to find a plan and meet people who share your interests.</p>
        <div className="login-choices">
          {methods.google && (
            <AuthButton
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await googleSignIn();
                } catch (e) {
                  setError(
                    (e as { message?: string })?.message ??
                      "Google sign-in is unavailable.",
                  );
                  setBusy(false);
                }
              }}
            >
              <b aria-hidden="true">G</b> Sign in with Google
            </AuthButton>
          )}
          {methods.phone && (
            <AuthButton variant="secondary" onClick={() => go("account/phone")}>
              <Smartphone size={18} aria-hidden="true" /> Continue with phone
            </AuthButton>
          )}
          <AuthButton
            variant={methods.google ? "secondary" : "primary"}
            onClick={() => go("account/email")}
          >
            <Mail size={18} aria-hidden="true" /> Continue with email
          </AuthButton>
        </div>
        {(error || account.callbackError) && (
          <p role="alert">{error || account.callbackError}</p>
        )}
      </section>
    );
  if (verifyEmail)
    return (
      <section className="surface work-screen account-screen">
        <div className="work-icon">
          <Mail size={24} aria-hidden="true" />
        </div>
        <h1>Confirm your email</h1>
        <p>
          Open the link sent to <strong>{verifyEmail}</strong> to confirm your
          account, then return here to sign in.
        </p>

        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="auth-actions">
          <AuthButton
            onClick={() => {
              setVerifyEmail("");
              setPassword("");
              setNotice("");
              setError("");
              go("account/email");
            }}
          >
            Back to email sign-in
          </AuthButton>
          <AuthButton
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              if (!supabase || busy) return;
              setBusy(true);
              setError("");
              setNotice("");
              try {
                const { error } = await supabase.auth.resend({
                  type: "signup",
                  email: verifyEmail,
                  options: { emailRedirectTo: emailRedirect() },
                });
                if (error) setError(error.message);
                else setNotice("A new confirmation link was requested.");
              } catch {
                setError("Could not request a link. Try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Requesting link…" : "Resend confirmation email"}
          </AuthButton>
        </div>
      </section>
    );
  return (
    <section className="surface work-screen account-screen">
      <div className="work-icon">
        <KeyRound size={24} />
      </div>
      <h1>{title}</h1>
      <p>
        {reset
          ? "We’ll send a link to set a new password."
          : "Your account keeps your reservations and event conversations in one place."}
      </p>
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!supabase || busy) return;
          setNotice("");
          setError("");
          if ((signup || recovery) && password !== again) {
            setError("Passwords do not match.");
            return;
          }
          setBusy(true);
          try {
            const result = recovery
              ? await supabase.auth.updateUser({ password })
              : reset
                ? await supabase.auth.resetPasswordForEmail(email.trim(), {
                    redirectTo: emailRedirect(),
                  })
                : signup
                  ? await supabase.auth.signUp({
                      email: email.trim(),
                      password,
                      options: {
                        emailRedirectTo: emailRedirect(),
                        data: { terms_version: legalVersion },
                      },
                    })
                  : await supabase.auth.signInWithPassword({
                      email: email.trim(),
                      password,
                    });
            if (result.error) {
              if (result.error.code === "email_not_confirmed") {
                setVerifyEmail(email.trim());
              } else setError(result.error.message);
              return;
            }
            if (reset)
              setNotice(
                "If the account exists, a reset link will arrive by email. Open it on the device and in the browser or app where you requested it.",
              );
            else if (
              signup &&
              !("session" in result.data && result.data.session)
            )
              setVerifyEmail(email.trim());
            else {
              account.finishRecovery();
              go(next);
            }
          } catch {
            setError(
              "Could not reach Kesar. Check your connection and try again.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {!recovery && (
          <label>
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {!reset && (
          <label>
            {recovery ? "New password" : "Password"}
            <input
              type="password"
              minLength={signup || recovery ? 8 : 1}
              autoComplete={
                signup || recovery ? "new-password" : "current-password"
              }
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        )}
        {(signup || recovery) && (
          <label>
            Confirm password
            <input
              type="password"
              minLength={8}
              autoComplete="new-password"
              required
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {signup && (
          <label>
            <input type="checkbox" required /> I agree to the{" "}
            <a href="#legal/terms">Terms of use</a> and have read the{" "}
            <a href="#legal/privacy">Privacy policy</a>.
          </label>
        )}
        <AuthButton type="submit" disabled={busy || !supabase}>
          {busy
            ? "Please wait…"
            : recovery
              ? "Save password"
              : reset
                ? "Email reset link"
                : signup
                  ? "Create account"
                  : "Sign in"}{" "}
          {reset ? <Mail size={16} /> : <ArrowRight size={16} />}
        </AuthButton>
      </form>
      {!recovery && (
        <div className="auth-actions">
          {reset || signup ? (
            <AuthButton variant="text" onClick={() => go("account/email")}>
              Back to email sign-in
            </AuthButton>
          ) : (
            <>
              <AuthButton
                variant="secondary"
                onClick={() => go("account/signup")}
              >
                Create account
              </AuthButton>
              <AuthButton variant="text" onClick={() => go("account/reset")}>
                Forgot password?
              </AuthButton>
              <AuthButton variant="text" onClick={() => go("account")}>
                Use another sign-in method
              </AuthButton>
            </>
          )}
        </div>
      )}
    </section>
  );
}
export function Settings({
  account,
  go,
  privacy,
}: {
  account: Account;
  go: Go;
  privacy: boolean;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (privacy)
    return (
      <section className="surface work-screen">
        <div className="work-icon">
          <ShieldCheck />
        </div>
        <h1>Privacy & visibility</h1>
        <h3>Event participants</h3>
        <p>
          People who reserve a place can see attendee display names and event
          group messages.
        </p>
        <h3>Private connections</h3>
        <p>
          Your friendship or dating choices stay private. Private messages and
          attachments are visible to the two people in the conversation.
        </p>
        <h3>People profile</h3>
        <p>
          Your age and profile details are visible in People when you opt in.
          Existing mutual matches can still view your profile and chat if you
          hide it.
        </p>
        <h3>Ask Kesar and location</h3>
        <p>
          Ask Kesar sends your questions and relevant event details to its AI
          provider. Nearby uses your location to calculate distance and center
          the map when you ask. Kesar does not save your location.
        </p>
        <h3>Shared event photos</h3>
        <p>
          Checked-in attendees can see the gallery. Ask permission before
          posting photos of others. You can remove uploads you own.
        </p>
        <h3>Payments</h3>
        <p>
          The event host can see the UPI reference you submit. Payments are
          reconciled by the host.
        </p>
        {account.session && (
          <BlockedAccounts
            key={account.session.user.id}
            user={account.session.user.id}
          />
        )}
        <LegalLinks />
        <p>
          For full account deletion, access or correction requests, email{" "}
          <a href="mailto:mail.mandrin@gmail.com">mail.mandrin@gmail.com</a>.
          Deleting your People profile does not delete your sign-in account or
          event history.
        </p>
        <button className="soft" onClick={() => go("settings")}>
          Back to settings
        </button>
      </section>
    );
  const rows = [
    {
      label: "Edit profile",
      text: "Name, age, photo, interests and visibility",
      icon: UserRound,
      path: "editprofile",
    },
    {
      label: "Privacy & visibility",
      text: "Who can see your activity and blocked profiles",
      icon: ShieldCheck,
      path: "privacy",
    },
    {
      label: "Notifications",
      text: "Message updates and browser push",
      icon: Bell,
      path: "notifications",
    },
    {
      label: "My events",
      text: "Reservations, check-ins and past events",
      icon: CalendarDays,
      path: "history",
    },
    {
      label: "Change password",
      text: "Update your email sign-in password",
      icon: KeyRound,
      path: "account/password",
    },
  ];
  return (
    <section className="settings-page">
      <h1>Settings</h1>
      <LegalLinks />
      <DeviceStorage />
      <p>
        {account.session?.user.email ??
          account.session?.user.phone ??
          "Kesar account"}
      </p>
      <div className="surface settings-group">
        {rows.map(({ label, text, path, icon: Icon }) => (
          <button className="settings-row" key={path} onClick={() => go(path)}>
            <Icon size={20} />
            <span>
              <b>{label}</b>
              <small>{text}</small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
      <div className="surface settings-group">
        <button className="settings-row" onClick={() => go("demo/feed")}>
          <UserRound size={20} />
          <span>
            <b>Fictional demo</b>
            <small>Try sample conversations and profiles on this device</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <button
          className="settings-row"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await unregisterPush(account.session!.user.id);
            } catch {
              /* The browser may be offline. */
            }
            const { error } = await supabase!.auth.signOut({ scope: "local" });
            setBusy(false);
            if (error) setError(error.message);
            else go("events");
          }}
        >
          <LogOut size={20} />
          <span>
            <b>Sign out</b>
          </span>
          <ChevronRight size={18} />
        </button>
        <button
          className="settings-row danger"
          onClick={() => go("deleteprofile")}
        >
          <Trash2 size={20} />
          <span>
            <b>Delete People profile</b>
            <small>Remove your profile and People conversations</small>
          </span>
          <ChevronRight size={18} />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

async function removeProfileUploads(user: string) {
  const files = supabase!.storage.from("people-files");
  const photos = supabase!.storage.from("people-photos");
  const postPhotos = supabase!.storage.from("feed-photos");
  const storyPhotos = supabase!.storage.from("story-photos");
  async function listAll(bucket: typeof files, prefix: string) {
    const entries: { name: string; id: string | null }[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await bucket.list(prefix, {
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw error;
      entries.push(...data);
      if (data.length < 100) return entries;
    }
  }
  const [folders, profilePhotos, feedPhotos, storyImages] = await Promise.all([
    listAll(files, user),
    listAll(photos, user),
    listAll(postPhotos, user),
    listAll(storyPhotos, user),
  ]);
  for (const folder of folders.filter((item) => !item.id)) {
    const prefix = user + "/" + folder.name;
    const uploads = await listAll(files, prefix);
    const paths = uploads
      .filter((item) => item.id)
      .map((item) => prefix + "/" + item.name);
    for (let index = 0; index < paths.length; index += 100) {
      const { error } = await files.remove(paths.slice(index, index + 100));
      if (error) throw error;
    }
  }
  for (const [bucket, entries] of [
    [photos, profilePhotos],
    [postPhotos, feedPhotos],
    [storyPhotos, storyImages],
  ] as const) {
    const paths = entries
      .filter((item) => item.id)
      .map((item) => user + "/" + item.name);
    for (let index = 0; index < paths.length; index += 100) {
      const { error } = await bucket.remove(paths.slice(index, index + 100));
      if (error) throw error;
    }
  }
}

export function DeleteProfile({
  user,
  go,
  onDeleted,
}: {
  user: string;
  go: Go;
  onDeleted: () => void;
}) {
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="surface work-screen">
      <h1>Delete your People profile</h1>
      <p>
        This permanently removes your People profile, photos, stories, community
        posts and comments, likes, and People conversations. Your sign-in, event
        reservations, and event chats stay available. You can set up a new
        profile later.
      </p>
      <form
        className="event-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (confirmation !== "DELETE" || busy) return;
          setBusy(true);
          setError("");
          try {
            await removeProfileUploads(user);
            const { error } = await supabase!
              .from("kesar_people")
              .delete()
              .eq("user_id", user);
            if (error) throw error;
            try {
              sessionStorage.removeItem("kesar.assistant.v1." + user);
            } catch {
              /* Storage is optional. */
            }
            await supabase!.auth.signOut({ scope: "local" });
            onDeleted();
          } catch (error) {
            setError(
              (error as { message?: string })?.message ??
                "Could not delete the profile. Try again.",
            );
            setBusy(false);
          }
        }}
      >
        <label>
          Type DELETE to confirm
          <input
            autoComplete="off"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            disabled={busy}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="event-filters">
          <button
            className="solid"
            disabled={confirmation !== "DELETE" || busy}
          >
            {busy ? "Deleting…" : "Delete People profile"}
          </button>
          <button
            className="soft"
            type="button"
            disabled={busy}
            onClick={() => go("settings")}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
export function Skeleton({ label = "Loading events" }: { label?: string }) {
  return (
    <div className="skeletons" role="status" aria-label={label}>
      <i />
      <i />
      <i />
      <div>
        <i />
        <i />
      </div>
    </div>
  );
}
