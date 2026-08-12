import { jsx, jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { NeonPostgrestClient } from "@neondatabase/postgrest-js";
import { createAuthClient } from "@neondatabase/auth";
const BACKEND = window.TIBLY_BACKEND;
const auth = createAuthClient(BACKEND.authUrl);
async function freshClient() {
  const res = await fetch(BACKEND.authUrl + "/token", { credentials: "include" });
  const json = await res.json();
  const token = json && json.token ? json.token : BACKEND.anonToken;
  return new NeonPostgrestClient({
    dataApiUrl: BACKEND.dataApiUrl,
    options: { global: { headers: { Authorization: "Bearer " + token } } }
  });
}
const EMPTY = {
  email: "",
  full_name: "",
  phone: "",
  company: "",
  preferred_contact: "email",
  project_notes: ""
};
const SETUP_MSG = "This page isn't fully set up yet. Give it a moment and refresh, and if it keeps happening send us a note at hello@tibly.com.";
function Field(props) {
  return /* @__PURE__ */ jsxs("label", { className: "block", children: [
    /* @__PURE__ */ jsx("span", { className: "block text-sm font-medium text-ink mb-1", children: props.label }),
    /* @__PURE__ */ jsx(
      "input",
      {
        type: props.type || "text",
        value: props.value,
        placeholder: props.placeholder,
        onChange: (e) => props.onChange(e.target.value),
        className: "w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600"
      }
    )
  ] });
}
function SignedOut() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  async function send(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("sending");
    setMessage("");
    try {
      await auth.signIn.magicLink({ email: email.trim(), callbackURL: window.location.href });
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setMessage(
        err && err.message || "We couldn't send the link just now. Try again in a minute or email hello@tibly.com."
      );
    }
  }
  return /* @__PURE__ */ jsxs("div", { className: "grid gap-8 lg:grid-cols-5", children: [
    /* @__PURE__ */ jsxs("div", { className: "card p-6 lg:col-span-3", children: [
      /* @__PURE__ */ jsx("h2", { className: "font-display text-2xl text-ink", children: "Sign in to your account" }),
      /* @__PURE__ */ jsx("p", { className: "mt-2 text-ink/70", children: "Type your email and we'll send a one-time link. No password to remember, and the link brings you straight back to this page." }),
      status === "sent" ? /* @__PURE__ */ jsxs("div", { className: "mt-6 rounded-lg border border-brand-600/30 bg-brand-600/5 p-4", children: [
        /* @__PURE__ */ jsx("p", { className: "font-medium text-ink", children: "Check your inbox." }),
        /* @__PURE__ */ jsxs("p", { className: "mt-1 text-sm text-ink/70", children: [
          "We sent a sign-in link to ",
          email,
          ". It works for a short while, so use it soon. If it isn't there in a few minutes, look in spam or try again."
        ] }),
        /* @__PURE__ */ jsx("button", { className: "btn-secondary mt-4", onClick: () => setStatus("idle"), children: "Use a different email" })
      ] }) : /* @__PURE__ */ jsxs("form", { className: "mt-6 space-y-4", onSubmit: send, children: [
        /* @__PURE__ */ jsx(
          Field,
          {
            label: "Email address",
            type: "email",
            value: email,
            onChange: setEmail,
            placeholder: "you@example.com"
          }
        ),
        /* @__PURE__ */ jsx("button", { className: "btn w-full sm:w-auto", type: "submit", disabled: status === "sending", children: status === "sending" ? "Sending link\u2026" : "Email me a sign-in link" }),
        status === "error" && /* @__PURE__ */ jsx("p", { className: "text-sm text-red-600", children: message })
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "card p-6 lg:col-span-2", children: [
      /* @__PURE__ */ jsx("h3", { className: "font-display text-xl text-ink", children: "What an account is for" }),
      /* @__PURE__ */ jsxs("ul", { className: "mt-4 space-y-3 text-ink/70", children: [
        /* @__PURE__ */ jsxs("li", { className: "flex gap-3", children: [
          /* @__PURE__ */ jsx("span", { className: "mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" }),
          /* @__PURE__ */ jsx("span", { children: "Keep your contact details on file so we don't ask twice." })
        ] }),
        /* @__PURE__ */ jsxs("li", { className: "flex gap-3", children: [
          /* @__PURE__ */ jsx("span", { className: "mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" }),
          /* @__PURE__ */ jsx("span", { children: "Tell us how you'd rather be reached: email, phone, or text." })
        ] }),
        /* @__PURE__ */ jsxs("li", { className: "flex gap-3", children: [
          /* @__PURE__ */ jsx("span", { className: "mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" }),
          /* @__PURE__ */ jsx("span", { children: "Save notes about a project so they're ready before our next call." })
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { className: "mt-6 text-sm text-ink/60", children: "Prefer to talk it through? Call us at (503) 555-0142, weekdays 9 to 5." })
    ] })
  ] });
}
function SignedIn(props) {
  const [profile, setProfile] = useState({ ...EMPTY, email: props.email });
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState("idle");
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
      const row = p.data && p.data.length ? p.data[0] : null;
      if (row) {
        setHasRow(true);
        setProfile({
          email: row.email || props.email,
          full_name: row.full_name || "",
          phone: row.phone || "",
          company: row.company || "",
          preferred_contact: row.preferred_contact || "email",
          project_notes: row.project_notes || ""
        });
      } else {
        setHasRow(false);
        setProfile({ ...EMPTY, email: props.email });
      }
      const n = await db.from("member_notes").select("id,title,body,created_at").order("created_at", { ascending: false });
      if (n.error) throw n.error;
      setNotes(n.data || []);
    } catch (err) {
      setError(SETUP_MSG);
    } finally {
      setLoading(false);
    }
  }, [props.email]);
  useEffect(() => {
    load();
  }, [load]);
  async function saveProfile(e) {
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
        project_notes: profile.project_notes
      };
      const res = hasRow ? await db.from("member_profiles").update(payload).neq("visitor_id", "") : await db.from("member_profiles").insert(payload);
      if (res.error) throw res.error;
      setHasRow(true);
      setSaveState("saved");
      window.setTimeout(() => setSaveState("idle"), 2500);
    } catch (err) {
      setSaveState("idle");
      setError("That didn't save. Check your connection and try once more.");
    }
  }
  async function addNote(e) {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    setNoteBusy(true);
    setError("");
    try {
      const db = await freshClient();
      const res = await db.from("member_notes").insert({ title: noteTitle.trim(), body: noteBody.trim() }).select("id,title,body,created_at");
      if (res.error) throw res.error;
      const added = res.data || [];
      setNotes([...added, ...notes]);
      setNoteTitle("");
      setNoteBody("");
    } catch (err) {
      setError("We couldn't save that note. Try again in a moment.");
    } finally {
      setNoteBusy(false);
    }
  }
  async function removeNote(id) {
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
  return /* @__PURE__ */ jsxs("div", { className: "space-y-8", children: [
    /* @__PURE__ */ jsxs("div", { className: "card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("p", { className: "text-sm text-ink/60", children: "Signed in as" }),
        /* @__PURE__ */ jsx("p", { className: "font-medium text-ink", children: props.email })
      ] }),
      /* @__PURE__ */ jsx("button", { className: "btn-secondary self-start sm:self-auto", onClick: props.onSignOut, children: "Sign out" })
    ] }),
    error && /* @__PURE__ */ jsxs("div", { className: "rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700", children: [
      error,
      " ",
      /* @__PURE__ */ jsx("button", { className: "underline", onClick: load, children: "Reload" })
    ] }),
    loading ? /* @__PURE__ */ jsxs("div", { className: "card p-6", children: [
      /* @__PURE__ */ jsx("div", { className: "h-4 w-40 animate-pulse rounded bg-black/10" }),
      /* @__PURE__ */ jsx("div", { className: "mt-4 h-10 animate-pulse rounded bg-black/5" }),
      /* @__PURE__ */ jsx("div", { className: "mt-3 h-10 animate-pulse rounded bg-black/5" }),
      /* @__PURE__ */ jsx("p", { className: "mt-4 text-sm text-ink/60", children: "Loading your details\u2026" })
    ] }) : /* @__PURE__ */ jsxs("div", { className: "grid gap-8 lg:grid-cols-5", children: [
      /* @__PURE__ */ jsxs("form", { className: "card p-6 lg:col-span-3", onSubmit: saveProfile, children: [
        /* @__PURE__ */ jsx("h2", { className: "font-display text-2xl text-ink", children: "Your details" }),
        /* @__PURE__ */ jsx("p", { className: "mt-1 text-sm text-ink/60", children: "We use this to reach you about work in progress. Nothing here is shared outside Tibly." }),
        /* @__PURE__ */ jsxs("div", { className: "mt-6 grid gap-4 sm:grid-cols-2", children: [
          /* @__PURE__ */ jsx(
            Field,
            {
              label: "Full name",
              value: profile.full_name,
              onChange: (v) => setProfile({ ...profile, full_name: v }),
              placeholder: "Dana Reyes"
            }
          ),
          /* @__PURE__ */ jsx(
            Field,
            {
              label: "Company",
              value: profile.company,
              onChange: (v) => setProfile({ ...profile, company: v }),
              placeholder: "Optional"
            }
          ),
          /* @__PURE__ */ jsx(
            Field,
            {
              label: "Email",
              type: "email",
              value: profile.email,
              onChange: (v) => setProfile({ ...profile, email: v })
            }
          ),
          /* @__PURE__ */ jsx(
            Field,
            {
              label: "Phone",
              value: profile.phone,
              onChange: (v) => setProfile({ ...profile, phone: v }),
              placeholder: "(503) 555-0142"
            }
          ),
          /* @__PURE__ */ jsxs("label", { className: "block sm:col-span-2", children: [
            /* @__PURE__ */ jsx("span", { className: "block text-sm font-medium text-ink mb-1", children: "How should we reach you?" }),
            /* @__PURE__ */ jsxs(
              "select",
              {
                value: profile.preferred_contact,
                onChange: (e) => setProfile({ ...profile, preferred_contact: e.target.value }),
                className: "w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600",
                children: [
                  /* @__PURE__ */ jsx("option", { value: "email", children: "Email" }),
                  /* @__PURE__ */ jsx("option", { value: "phone", children: "Phone call" }),
                  /* @__PURE__ */ jsx("option", { value: "text", children: "Text message" })
                ]
              }
            )
          ] }),
          /* @__PURE__ */ jsxs("label", { className: "block sm:col-span-2", children: [
            /* @__PURE__ */ jsx("span", { className: "block text-sm font-medium text-ink mb-1", children: "Anything we should know" }),
            /* @__PURE__ */ jsx(
              "textarea",
              {
                rows: 4,
                value: profile.project_notes,
                onChange: (e) => setProfile({ ...profile, project_notes: e.target.value }),
                placeholder: "Timelines, budget range, the address of the site, that sort of thing.",
                className: "w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "mt-6 flex items-center gap-3", children: [
          /* @__PURE__ */ jsx("button", { className: "btn", type: "submit", disabled: saveState === "saving", children: saveState === "saving" ? "Saving\u2026" : "Save details" }),
          saveState === "saved" && /* @__PURE__ */ jsx("span", { className: "text-sm text-brand-600", children: "Saved." })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "card p-6 lg:col-span-2", children: [
        /* @__PURE__ */ jsx("h2", { className: "font-display text-2xl text-ink", children: "Saved notes" }),
        /* @__PURE__ */ jsx("p", { className: "mt-1 text-sm text-ink/60", children: "Jot down anything you want handy for your next conversation with us." }),
        /* @__PURE__ */ jsxs("form", { className: "mt-5 space-y-3", onSubmit: addNote, children: [
          /* @__PURE__ */ jsx(
            Field,
            {
              label: "Title",
              value: noteTitle,
              onChange: setNoteTitle,
              placeholder: "Kitchen measurements"
            }
          ),
          /* @__PURE__ */ jsxs("label", { className: "block", children: [
            /* @__PURE__ */ jsx("span", { className: "block text-sm font-medium text-ink mb-1", children: "Note" }),
            /* @__PURE__ */ jsx(
              "textarea",
              {
                rows: 3,
                value: noteBody,
                onChange: (e) => setNoteBody(e.target.value),
                className: "w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-ink outline-none focus:border-brand-600"
              }
            )
          ] }),
          /* @__PURE__ */ jsx("button", { className: "btn-secondary", type: "submit", disabled: noteBusy, children: noteBusy ? "Adding\u2026" : "Add note" })
        ] }),
        /* @__PURE__ */ jsx("div", { className: "mt-6 space-y-3", children: notes.length === 0 ? /* @__PURE__ */ jsx("p", { className: "rounded-lg border border-dashed border-black/15 p-4 text-sm text-ink/60", children: "No notes yet. The first one you add shows up here." }) : notes.map((n) => /* @__PURE__ */ jsxs("div", { className: "rounded-lg border border-black/10 p-4", children: [
          /* @__PURE__ */ jsxs("div", { className: "flex items-start justify-between gap-3", children: [
            /* @__PURE__ */ jsx("p", { className: "font-medium text-ink", children: n.title }),
            /* @__PURE__ */ jsx(
              "button",
              {
                className: "text-sm text-ink/50 underline",
                onClick: () => removeNote(n.id),
                children: "Delete"
              }
            )
          ] }),
          n.body && /* @__PURE__ */ jsx("p", { className: "mt-1 text-sm text-ink/70", children: n.body }),
          /* @__PURE__ */ jsx("p", { className: "mt-2 text-xs text-ink/45", children: new Date(n.created_at).toLocaleDateString() })
        ] }, n.id)) })
      ] })
    ] })
  ] });
}
function App() {
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState(null);
  const [authError, setAuthError] = useState("");
  const check = useCallback(async () => {
    setChecking(true);
    try {
      const res = await auth.getSession();
      const user = res && res.data && res.data.user || res && res.user || null;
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
    }
    setEmail(null);
    check();
  }
  return /* @__PURE__ */ jsxs("section", { className: "mx-auto w-full max-w-5xl px-4 py-12 sm:py-16", children: [
    /* @__PURE__ */ jsxs("header", { className: "mb-10", children: [
      /* @__PURE__ */ jsx("p", { className: "text-sm font-medium uppercase tracking-wide text-brand-600", children: "Tibly" }),
      /* @__PURE__ */ jsx("h1", { className: "font-display text-3xl text-ink sm:text-4xl", children: "My account" }),
      /* @__PURE__ */ jsx("p", { className: "mt-3 max-w-2xl text-ink/70", children: "Your corner of the site. Keep your contact details current and save notes about the work you have going with us." })
    ] }),
    authError && /* @__PURE__ */ jsx("div", { className: "mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800", children: authError }),
    checking ? /* @__PURE__ */ jsxs("div", { className: "card p-6", children: [
      /* @__PURE__ */ jsx("div", { className: "h-4 w-48 animate-pulse rounded bg-black/10" }),
      /* @__PURE__ */ jsx("p", { className: "mt-4 text-sm text-ink/60", children: "Checking your sign-in\u2026" })
    ] }) : email ? /* @__PURE__ */ jsx(SignedIn, { email, onSignOut: signOut }) : /* @__PURE__ */ jsx(SignedOut, {})
  ] });
}
createRoot(document.getElementById("tibly-app-root")).render(/* @__PURE__ */ jsx(App, {}));
