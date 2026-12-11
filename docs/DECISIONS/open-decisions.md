# Decisioni aperte (SPEC.md §19)

Default = ciò che il codice assume finché il product owner non decide.

| # | Decisione | Default | Blocca |
| --- | --- | --- | --- |
| 1 | Nome e branding | THE OPERATOR (nome di lavoro) | Rilascio |
| 2 | Rilascio privato o pubblico | Privato, solo per Lorenzo | Distribuzione, revisione legale |
| 3 | Distribuzione Windows | MSIX per uso personale | Fase 5 |
| 4 | Login unico iOS/Windows dal primo rilascio | Sì, Supabase Auth | Fase 1 |
| 5 | Solo Supabase o API separata | Solo Supabase | Architettura |
| 6 | Direzione sync calendario e conflitti | Import in sola lettura, scrittura solo su conferma | Fase 2 |
| 7 | Retention delle prove | Da definire prima della produzione | Fase 4 |
| 8 | Entitlement Screen Time concessi da Apple | Sconosciuto | GUARDIAN iOS |
| 9 | Personalizzazioni taskbar sicure per-utente | Da verificare (spike 7) | Fase 5 |
| 10 | Utility Windows di terze parti | Nessuna, disattivate di default | Fase 5 |
| 11 | Contatto di emergenza e consenso | Fuori MVP | Fase 3+ |
| 12 | Regole ricompense e privilegi | Fuori MVP (niente economia complessa) | Fase 6 |
| 13 | Budget mensile hosting + AI | Da indicare | Scelta modelli |
| 14 | Salute, email, file nell'MVP | Fuori MVP | Fase 2+ |

Bloccano la Fase 1, oltre a queste: dove vive il codice (GitHub privato proposto), disponibilità di Mac e iPhone, creazione del progetto Supabase, chiave API Anthropic per il backend.
