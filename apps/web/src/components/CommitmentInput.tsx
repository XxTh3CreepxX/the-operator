"use client";

import { useState, type FormEvent } from "react";
import { interpret, saveCommitment, type ParsedCommitment } from "@/lib/data";

/**
 * Text input for commitments (spec §4.1): interpret -> one clarifying question if
 * needed -> explicit confirmation -> save. Nothing is saved without "Conferma".
 */
export function CommitmentInput({ onSaved }: { onSaved: () => void }) {
  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<ParsedCommitment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [proposalText, setProposalText] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      // Answers to a clarifying question are appended to the original sentence.
      const full = proposal?.needsClarification ? `${proposalText} ${text}` : text;
      const p = await interpret(full);
      setProposal(p);
      setProposalText(full);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Interpretazione non riuscita.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!proposal) return;
    setBusy(true);
    setError(null);
    try {
      await saveCommitment(proposal);
      setProposal(null);
      setProposalText("");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Salvataggio non riuscito.");
    } finally {
      setBusy(false);
    }
  }

  const asking = proposal?.needsClarification;
  return (
    <section className="panel stack" aria-label="Scrivi un impegno">
      <form className="row" onSubmit={submit}>
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={500}
          aria-label={asking ? "Risposta" : "Nuovo impegno"}
          placeholder={asking ? "Rispondi qui…" : "Es. Domani ho ripetizioni alle 15:30 per un'ora e mezza"} />
        <button type="submit" disabled={busy || !text.trim()}>{asking ? "Rispondi" : "Interpreta"}</button>
      </form>
      {proposal && asking && (
        <p role="status"><strong>{proposal.clarificationQuestion}</strong> <span className="muted">({proposalText})</span></p>
      )}
      {proposal && !asking && (
        <div className="card row" role="status" style={{ alignItems: "center" }}>
          <span className="grow">{proposal.confirmationText}</span>
          <button onClick={confirm} disabled={busy}>Conferma</button>
          <button className="ghost" onClick={() => { setProposal(null); setProposalText(""); }} disabled={busy}>Annulla</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
