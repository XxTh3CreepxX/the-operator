"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { statusLabelIt } from "@operator/shared-types";
import { supabase } from "@/lib/supabase";
import { TIME_ZONE, addTask, loadToday, moveTask, type Commitment, type Task } from "@/lib/data";
import { formatDayIt, formatTime } from "@/lib/day";
import { CommitmentInput } from "./CommitmentInput";

export function Today({ email }: { email: string }) {
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTask, setNewTask] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await loadToday();
      setCommitments(data.commitments);
      setTasks(data.tasks);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossibile caricare i dati.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function run(action: () => Promise<void>) {
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operazione non riuscita.");
    }
  }

  async function submitTask(e: FormEvent) {
    e.preventDefault();
    if (!newTask.trim()) return;
    await run(() => addTask(newTask));
    setNewTask("");
  }

  return (
    <main>
      <header className="top">
        <div>
          <h1>{formatDayIt(new Date(), TIME_ZONE)}</h1>
          <span className="muted">THE OPERATOR · Command Center</span>
        </div>
        <button className="link" onClick={() => supabase.auth.signOut()} title={email}>Esci</button>
      </header>

      <CommitmentInput onSaved={refresh} />
      {error && <p className="error" role="alert">{error}</p>}

      <h2>Impegni di oggi</h2>
      <div className="card">
        {loading ? <p className="muted">Caricamento…</p> : commitments.length === 0 ? (
          <p className="muted">Nessun impegno oggi.</p>
        ) : (
          <ul className="list">
            {commitments.map((c) => (
              <li key={c.id}>
                <span className="time">{formatTime(c.start_at, TIME_ZONE)}–{formatTime(c.end_at, TIME_ZONE)}</span>
                <span className="grow">{c.title}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <h2>Task</h2>
      <div className="card stack">
        <form className="row" onSubmit={submitTask}>
          <input type="text" value={newTask} onChange={(e) => setNewTask(e.target.value)} maxLength={200}
            placeholder="Aggiungi un task" aria-label="Nuovo task" />
          <button type="submit" disabled={!newTask.trim()}>Aggiungi</button>
        </form>
        {!loading && tasks.length === 0 && <p className="muted">Nessun task aperto.</p>}
        <ul className="list">
          {tasks.map((t) => (
            <li key={t.id}>
              <span className="grow">{t.title}</span>
              <span className="badge">{statusLabelIt(t.status, t.verification_status)}</span>
              {t.status === "planned" && <button className="ghost" onClick={() => run(() => moveTask(t, "in_progress"))}>Inizia</button>}
              {t.status !== "completed_claimed" && (
                <button className="ghost" onClick={() => run(() => moveTask(t, "completed_claimed"))}>Fatto</button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
