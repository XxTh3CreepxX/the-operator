# THE OPERATOR

Sistema personale di esecuzione e accountability: impegni detti a voce o scritti diventano azioni pianificate, sessioni di focus e completamenti verificati con prove. Client iPhone, Windows 11 (per-utente) e web, su backend Supabase; Claude è chiamato solo dal backend.

- Spec completa: [`SPEC.md`](SPEC.md) (v1.0, fonte: vault Obsidian `raw/OPERATOR_MASTER_COMPILED.md`)
- Piano e roadmap: [`docs/DEVELOPMENT_ROADMAP.md`](docs/DEVELOPMENT_ROADMAP.md)
- Decisioni: [`docs/DECISIONS/`](docs/DECISIONS/)
- Rischi: [`docs/RISK_REGISTER.md`](docs/RISK_REGISTER.md)

## Stato

Fase 0 (fattibilità) in corso. Già presenti:

| Pezzo | Dove | Requisiti |
| --- | --- | --- |
| Stati task e verifica separati, etichette italiane | `packages/shared-types` | TASK-005, VERIFY-006, VERIFY-007 |
| Interprete deterministico di impegni in italiano + fallback Claude validato | `services/agent-orchestrator` | CAL-001, CAL-004, VOICE-002 |
| Schema database MVP con RLS e audit append-only | `supabase/migrations` | AUTH-001 (base), TASK, CAL, SESSION, VERIFY |
| Test di isolamento tra utenti | `tests/security` | spec §15.3 |
| Design token avion blue / bianco | `packages/design-tokens` | WIN-008 (base) |

## Comandi

```bash
pnpm install
pnpm test          # unit test (vitest)
pnpm typecheck     # TypeScript
pnpm test:db       # migrazioni + test RLS su un PostgreSQL locale usa-e-getta (utente non root)
```

## Struttura

```
apps/{ios,windows,web}         client (vuoti fino alla Fase 1)
services/agent-orchestrator    interpretazione input, chiamate Claude (solo backend)
services/{api,scheduled-jobs}  API /api/v1 e job pianificati (Fase 1)
packages/shared-types          tipi e macchine a stati condivisi
packages/design-tokens         palette e token di design
supabase/migrations            schema PostgreSQL + RLS
tests/security                 test di sicurezza (RLS, accessi incrociati)
docs/                          documenti di Fase 0, ADR, roadmap
```
