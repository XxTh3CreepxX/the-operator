# Roadmap di sviluppo

Fonte: SPEC.md §13-§14 e §18. Ogni incremento cita gli ID dei requisiti e chiude con test verdi. La costruzione completa parte solo dopo l'approvazione del piano di Fase 0 da parte del product owner.

## Fase 0: fattibilità (in corso)

| # | Spike | Dove | Stato |
| --- | --- | --- | --- |
| 1 | EventKit: permessi concessi, negati, revocati | Mac + iPhone | Rimandato: app iOS per ultima |
| 2 | Speech: riconoscimento in italiano + correzione trascrizione | Mac + iPhone | Rimandato: app iOS per ultima |
| 3 | Camera in foreground, sospensione e blocco schermo | Mac + iPhone | Rimandato: app iOS per ultima |
| 4 | Entitlement FamilyControls: richiesta e flusso minimo | Apple Developer | Rimandato: app iOS per ultima |
| 5 | Account Windows di test o VM | PC Windows | Da fare (Lorenzo) |
| 6 | Un adapter Windows per-utente read/apply/verify/restore | PC Windows | Piano pronto: [WINDOWS_POC_PLAN.md](WINDOWS_POC_PLAN.md) |
| 7 | Limiti personalizzazione taskbar Windows 11 | PC Windows | Da verificare |
| 8 | Supabase: auth, RLS, storage | Cloud | Schema + test RLS in locale fatti; progetto Supabase da creare |
| 9 | Claude da funzione server con output validato | Cloud | Codice e test con stub fatti; serve chiave API per prova reale |

Exit: esito scritto per ogni spike (funziona / serve approvazione / non possibile), nessuna funzione non supportata presentata come garantita, ADR per le scelte principali.

## Sequenza dei prossimi incrementi

1. **Progetto Supabase reale** (regione UE): applicare `supabase/migrations`, abilitare Auth email, bucket privato `evidence`. AUTH-001.
2. **Edge Function `agent-interpret`**: espone `services/agent-orchestrator` come `POST /api/v1/agent/interpret`, autenticata, con audit. CAL-001, VOICE-002.
3. **Command Center web minimo** (Next.js): login, lista task di oggi, form "scrivi un impegno" con conferma. TASK-001, CAL-001.
4. **Endpoint task e impegni** con validazione, idempotenza e audit. TASK-001..004, CAL-005.
5. **Prototipo Windows** (spike 6) su account di test. WIN-001..006.
6. **Sessioni di focus** con timer persistente. SESSION-001..004.

L'app iPhone (spike 1-4, shell iOS, EventKit, voce, camera, Screen Time) è l'ultima fase, dopo l'MVP su backend, web e Windows (decisione del product owner, 2026-12-11).

## Milestone verso l'MVP

M0 Fase 0 · M1 Fondamenta · M2 Core organizzativo · M3 Focus · M4 Verifica · M5 Windows MVP · M6 Report e dashboard. Dettaglio nel piano condiviso con il product owner.
