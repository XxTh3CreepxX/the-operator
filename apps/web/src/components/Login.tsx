"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

export function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const { data, error } =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    if (mode === "up" && !data.session) setMessage("Controlla la tua email per confermare l'account, poi accedi.");
  }

  return (
    <main className="auth stack">
      <h1>THE OPERATOR</h1>
      <p className="muted">{mode === "in" ? "Accedi al Command Center." : "Crea il tuo account."}</p>
      <form onSubmit={submit} className="stack">
        <input type="email" required autoComplete="email" placeholder="Email" aria-label="Email"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" required minLength={8} placeholder="Password (min. 8 caratteri)" aria-label="Password"
          autoComplete={mode === "in" ? "current-password" : "new-password"}
          value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit" disabled={busy}>{mode === "in" ? "Accedi" : "Registrati"}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button className="link" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "Non hai un account? Registrati" : "Hai già un account? Accedi"}
      </button>
    </main>
  );
}
