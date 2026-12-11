# Command Center web

Dashboard Next.js (export statico) che parla direttamente con Supabase; i dati sono protetti dalle policy RLS.

```bash
pnpm install
pnpm --filter @operator/web dev     # http://localhost:3000
```

Le variabili in `.env.example` sono pubbliche (URL e chiave publishable). Nessun segreto va nel client.

Funzioni: login email/password, impegni e task di oggi (fuso Europe/Rome), "scrivi un impegno" con interpretazione, domanda di chiarimento e conferma esplicita prima del salvataggio. Ogni scrittura è registrata nell'audit dal database stesso.
