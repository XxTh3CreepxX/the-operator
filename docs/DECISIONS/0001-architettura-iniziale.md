# ADR 0001: architettura iniziale

- Stato: proposta (in attesa di approvazione del product owner)
- Data: 2026-12-11

## Contesto
La spec (SPEC.md §3, §12, §18) chiede un monolite modulare su Supabase, client iOS, Windows e web, AI solo lato server, logica critica deterministica.

## Decisione
1. **Monorepo** pnpm: TypeScript per backend, pacchetti condivisi e web; Swift per iOS; C#/.NET per Windows nelle rispettive cartelle `apps/`.
2. **Backend solo Supabase** all'inizio (Auth, PostgreSQL + RLS, Storage, Edge Functions). Un servizio API separato solo se un requisito concreto lo richiede (decisione aperta 5).
3. **Sicurezza nel database**: RLS su ogni tabella utente, FK composite `(id, user_id)` contro i collegamenti tra utenti, audit log append-only.
4. **Interpretazione input in due livelli**: parser deterministico italiano prima; Claude solo per i campi mancanti, con output validato da schema Zod, che può solo riempire campi e mai sovrascrivere né agire. Se il modello non risponde, il risultato deterministico resta valido.
5. **Modello configurabile** via `OPERATOR_EXTRACTION_MODEL`. Default attuale `claude-opus-5-5`; la spec suggerisce un modello più economico per l'estrazione (per esempio `claude-haiku-5-5`): scelta da fare con il budget (decisione aperta 13).
6. **Stato task e stato verifica separati** sia nei tipi condivisi sia nei vincoli del database.

## Conseguenze
- I test di sicurezza girano in CI su un PostgreSQL locale con uno shim minimo di Supabase (`tests/security/supabase-shim.sql`).
- La chiave Anthropic vive solo nei secret del backend.
- Le refusal del modello e gli output non validi vengono scartati senza bloccare il flusso.

## Aggiornamento 2026-12-11
- Fase di test a costo zero, per decisione del product owner: solo piani gratuiti, nessuna spesa API senza il suo via libera esplicito.
- La funzione `agent-interpret` pubblicata su Supabase è solo deterministica (nessuna chiamata a Claude). Il fallback Claude resta nel codice, ma è spento finché non c'è una chiave e un budget approvato.
- Progetto Supabase `the-operator` (eu-central-1, piano gratuito), migrazioni 0001 e 0002 applicate, nessun avviso di sicurezza.
