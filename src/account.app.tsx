/* TIBLY:SQL
CREATE TABLE IF NOT EXISTS member_profiles (
  visitor_id text PRIMARY KEY DEFAULT auth.user_id(),
  email text,
  full_name text,
  phone text,
  company text,
  preferred_contact text,
  project_notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS member_notes (
  id bigserial PRIMARY KEY,
  visitor_id text NOT NULL DEFAULT auth.user_id(),
  title text NOT NULL,
  body text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS member_notes_visitor_idx ON member_notes (visitor_id, created_at DESC);

ALTER TABLE member_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_notes ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY member_profiles_select_own ON member_profiles
    FOR SELECT TO authenticated USING (visitor_id = auth.user_id());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY member_profiles_insert_own ON member_profiles
    FOR INSERT TO authenticated WITH CHECK (visitor_id = auth.user_id());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY member_profiles_update_own ON member_profiles
    FOR UPDATE TO authenticated USING (visitor_id = auth.user_id())
    WITH CHECK (visitor_id = auth.user_id());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY member_notes_select_own ON member_notes
    FOR SELECT TO authenticated USING (visitor_id = auth.user_id());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY member_notes_insert_own ON member_notes
    FOR INSERT TO authenticated WITH CHECK (visitor_id = auth.user_id());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY member_notes_delete_own ON member_notes
    FOR DELETE TO authenticated USING (visitor_id = auth.user_id());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

GRANT SELECT, INSERT, UPDATE ON member_profiles TO anonymous, authenticated;
GRANT SELECT, INSERT, DELETE ON member_notes TO anonymous, authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO anonymous, authenticated;
*/

import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { NeonPostgrestClient } from "@neondatabase/postgrest-js";
import { createAuthClient } from "@neondatabase/auth";

const BACKEND = (window as any).TIBLY_BACKEND as {
  dataApiUrl: string;
  anonToken: string;
  authUrl: string;
};

const auth = createAuthClient(BACKEND.authUrl);

async function freshClient() {
  const res = await fetch(BACKEND.authUrl + "/token", { credentials: "include" });
  const json = await res.json();
  const token = json && json.token ? json.token : BACKEND.anonToken;
  return new NeonPostgrestClient({
    dataApiUrl: BACKEND.dataApiUrl,
    options: { global: { headers: { Authorization: "Bearer " + token } } },
  });
}

type Profile = {
  email: string;
  full_name: string;
  phone: string;
  company: string;
  preferred_contact: string;
  project_notes: string;
};

type Note = { id: number; title: string; body: string | null; created_at: string };

const EMPTY: Profile = {
  email: "",
  full_name: "",
  phone: "",
  company: "",
  preferred_contact: "email",
  project_notes: "",
};

const SETUP_MSG =
  "This page isn't fully set up yet. Give it a moment and refresh, and if it keeps happening send us a note at hello@tibly.com.";

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-ink mb-1">{props.label}</span>
      <input
        type={props.type || "text"}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
        className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600"
      />
    </label>
  );
}

function SignedOut() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("sending");
    setMessage("");
    try {
      await auth.signIn.magicLink({ email: email.trim(), callbackURL: window.location.href });
      setStatus("sent");
    } catch (err: any) {
      setStatus("error");
      setMessage(
        (err && err.message) ||
          "We couldn't send the link just now. Try again in a minute or email hello@tibly.com."
      );
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-5">
      <div className="card p-6 lg:col-span-3">
        <h2 className="font-display text-2xl text-ink">Sign in to your account</h2>
        <p className="mt-2 text-ink/70">
          Type your email and we'll send a one-time link. No password to remember, and the link
          brings you straight back to this page.
        </p>
        {status === "sent" ? (
          <div className="mt-6 rounded-lg border border-brand-600/30 bg-brand-600/5 p-4">
            <p className="font-medium text-ink">Check your inbox.</p>
            <p className="mt-1 text-sm text-ink/70">
              We sent a sign-in link to {email}. It works for a short while, so use it soon. If it
              isn't there in a few minutes, look in spam or try again.
            </p>
            <button className="btn-secondary mt-4" onClick={() => setStatus("idle")}>
              Use a different email
            </button>
          </div>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={send}>
            <Field
              label="Email address"
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="you@example.com"
            />
            <button className="btn w-full sm:w-auto" type="submit" disabled={status === "sending"}>
              {status === "sending" ? "Sending link…" : "Email me a sign-in link"}
            </button>
            {status === "error" && (
              <p className="text-sm text-red-600">{message}</p>
            )}
          </form>
        )}
      </div>

      <div className="card p-6 lg:col-span-2">
        <h3 className="font-display text-xl text-ink">What an account is for</h3>
        <ul className="mt-4 space-y-3 text-ink/70">
          <li className="flex gap-3">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
            <span>Keep your contact details on file so we don't ask twice.</span>
          </li>
          <li className="flex gap-3">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
            <span>Tell us how you'd rather be reached: email, phone, or text.</span>
          </li>
          <li className="flex gap-3">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />
            <span>Save notes about a project so they're ready before our next call.</span>
          </li>
        </ul>
        <p className="mt-6 text-sm text-ink/60">
          Prefer to talk it through? Call us at (503) 555-0142, weekdays 9 to 5.
        </p>
      </div>
    </div>
  );
}

function SignedIn(props: { email: string; onSignOut: () => void }) {
  const [profile, setProfile] = useState<Profile>({ ...EMPTY, email: props.email });
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [hasRow, setHasRow] = useState(false);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const db = await freshClient();
      const p = await db.from("member_profiles").select("*").limit(1);
      if (p.error) throw p.error;
      const row = p.data && p.data.length ? (p.data[0] as any) : null;
      if (row) {
        setHasRow(true);
        setProfile({
          email: row.email || props.email,
          full_name: row.full_name || "",
          phone: row.phone || "",
          company: row.company || "",
          preferred_contact: row.preferred_contact || "email",
          project_notes: row.project_notes || "",
        });
      } else {
        setHasRow(false);
        setProfile({ ...EMPTY, email: props.email });
      }
      const n = await db
        .from("member_notes")
        .select("id,title,body,created_at")
        .order("created_at", { ascending: false });
      if (n.error) throw n.error;
      setNotes((n.data || []) as Note[]);
    } catch (err) {
      setError(SETUP_MSG);
    } finally {
      setLoading(false);
    }
  }, [props.email]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaveState("saving");
    setError("");
    try {
      const db = await freshClient();
      const payload = {
        email: profile.email,
        full_name: profile.full_name,
        phone: profile.phone,
        company: profile.company,
        preferred_contact: profile.preferred_contact,
        project_notes: profile.project_notes,
      };
      const res = hasRow
        ? await db.from("member_profiles").update(payload).neq("visitor_id", "")
        : await db.from("member_profiles").insert(payload);
      if (res.error) throw res.error;
      setHasRow(true);
      setSaveState("saved");
      window.setTimeout(() => setSaveState("idle"), 2500);
    } catch (err) {
      setSaveState("idle");
      setError("That didn't save. Check your connection and try once more.");
    }
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    setNoteBusy(true);
    setError("");
    try {
      const db = await freshClient();
      const res = await db
        .from("member_notes")
        .insert({ title: noteTitle.trim(), body: noteBody.trim() })
        .select("id,title,body,created_at");
      if (res.error) throw res.error;
      const added = (res.data || []) as Note[];
      setNotes([...added, ...notes]);
      setNoteTitle("");
      setNoteBody("");
    } catch (err) {
      setError("We couldn't save that note. Try again in a moment.");
    } finally {
      setNoteBusy(false);
    }
  }

  async function removeNote(id: number) {
    const before = notes;
    setNotes(notes.filter((n) => n.id !== id));
    try {
      const db = await freshClient();
      const res = await db.from("member_notes").delete().eq("id", id);
      if (res.error) throw res.error;
    } catch (err) {
      setNotes(before);
      setError("That note is still there. The delete didn't go through.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-ink/60">Signed in as</p>
          <p className="font-medium text-ink">{props.email}</p>
        </div>
        <button className="btn-secondary self-start sm:self-auto" onClick={props.onSignOut}>
          Sign out
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}{" "}
          <button className="underline" onClick={load}>
            Reload
          </button>
        </div>
      )}

      {loading ? (
        <div className="card p-6">
          <div className="h-4 w-40 animate-pulse rounded bg-black/10" />
          <div className="mt-4 h-10 animate-pulse rounded bg-black/5" />
          <div className="mt-3 h-10 animate-pulse rounded bg-black/5" />
          <p className="mt-4 text-sm text-ink/60">Loading your details…</p>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-5">
          <form className="card p-6 lg:col-span-3" onSubmit={saveProfile}>
            <h2 className="font-display text-2xl text-ink">Your details</h2>
            <p className="mt-1 text-sm text-ink/60">
              We use this to reach you about work in progress. Nothing here is shared outside Tibly.
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Field
                label="Full name"
                value={profile.full_name}
                onChange={(v) => setProfile({ ...profile, full_name: v })}
                placeholder="Dana Reyes"
              />
              <Field
                label="Company"
                value={profile.company}
                onChange={(v) => setProfile({ ...profile, company: v })}
                placeholder="Optional"
              />
              <Field
                label="Email"
                type="email"
                value={profile.email}
                onChange={(v) => setProfile({ ...profile, email: v })}
              />
              <Field
                label="Phone"
                value={profile.phone}
                onChange={(v) => setProfile({ ...profile, phone: v })}
                placeholder="(503) 555-0142"
              />
              <label className="block sm:col-span-2">
                <span className="block text-sm font-medium text-ink mb-1">
                  How should we reach you?
                </span>
                <select
                  value={profile.preferred_contact}
                  onChange={(e) => setProfile({ ...profile, preferred_contact: e.target.value })}
                  className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600"
                >
                  <option value="email">Email</option>
                  <option value="phone">Phone call</option>
                  <option value="text">Text message</option>
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="block text-sm font-medium text-ink mb-1">
                  Anything we should know
                </span>
                <textarea
                  rows={4}
                  value={profile.project_notes}
                  onChange={(e) => setProfile({ ...profile, project_notes: e.target.value })}
                  placeholder="Timelines, budget range, the address of the site, that sort of thing."
                  className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600"
                />
              </label>
            </div>
            <div className="mt-6 flex items-center gap-3">
              <button className="btn" type="submit" disabled={saveState === "saving"}>
                {saveState === "saving" ? "Saving…" : "Save details"}
              </button>
              {saveState === "saved" && (
                <span className="text-sm text-brand-600">Saved.</span>
              )}
            </div>
          </form>

          <div className="card p-6 lg:col-span-2">
            <h2 className="font-display text-2xl text-ink">Saved notes</h2>
            <p className="mt-1 text-sm text-ink/60">
              Jot down anything you want handy for your next conversation with us.
            </p>
            <form className="mt-5 space-y-3" onSubmit={addNote}>
              <Field
                label="Title"
                value={noteTitle}
                onChange={setNoteTitle}
                placeholder="Kitchen measurements"
              />
              <label className="block">
                <span className="block text-sm font-medium text-ink mb-1">Note</span>
                <textarea
                  rows={3}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600"
                />
              </label>
              <button className="btn-secondary" type="submit" disabled={noteBusy}>
                {noteBusy ? "Adding…" : "Add note"}
              </button>
            </form>

            <div className="mt-6 space-y-3">
              {notes.length === 0 ? (
                <p className="rounded-lg border border-dashed border-black/15 p-4 text-sm text-ink/60">
                  No notes yet. The first one you add shows up here.
                </p>
              ) : (
                notes.map((n) => (
                  <div key={n.id} className="rounded-lg border border-black/10 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-ink">{n.title}</p>
                      <button
                        className="text-sm text-ink/50 underline"
                        onClick={() => removeNote(n.id)}
                      >
                        Delete
                      </button>
                    </div>
                    {n.body && <p className="mt-1 text-sm text-ink/70">{n.body}</p>}
                    <p className="mt-2 text-xs text-ink/45">
                      {new Date(n.created_at).toLocaleDateString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function App() {
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState("");

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const res: any = await auth.getSession();
      const user = (res && res.data && res.data.user) || (res && res.user) || null;
      setEmail(user ? user.email || "your account" : null);
      setAuthError("");
    } catch (err) {
      setEmail(null);
      setAuthError("Sign-in is having a moment. Refresh the page and try again.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  async function signOut() {
    try {
      await auth.signOut();
    } catch (err) {
      /* fall through to re-check */
    }
    setEmail(null);
    check();
  }

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-12 sm:py-16">
      <header className="mb-10">
        <p className="text-sm font-medium uppercase tracking-wide text-brand-600">Tibly</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">My account</h1>
        <p className="mt-3 max-w-2xl text-ink/70">
          Your corner of the site. Keep your contact details current and save notes about the work
          you have going with us.
        </p>
      </header>

      {authError && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {authError}
        </div>
      )}

      {checking ? (
        <div className="card p-6">
          <div className="h-4 w-48 animate-pulse rounded bg-black/10" />
          <p className="mt-4 text-sm text-ink/60">Checking your sign-in…</p>
        </div>
      ) : email ? (
        <SignedIn email={email} onSignOut={signOut} />
      ) : (
        <SignedOut />
      )}
    </section>
  );
}

createRoot(document.getElementById("tibly-app-root")!).render(<App />);