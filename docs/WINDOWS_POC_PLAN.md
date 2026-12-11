# Piano del prototipo Windows per-utente (spike 6)

Obiettivo: dimostrare un adapter che legge, applica, verifica e ripristina UNA impostazione limitata all'utente corrente, senza privilegi di amministratore (WIN-001..006, WIN-013).

## Regole
- Solo su un account Windows di test o una VM, mai sull'account principale.
- Nessuna elevazione, nessun HKLM, nessuna modifica ad altri profili.
- Nessuna shell, PowerShell o percorso di registro arbitrario esposto al modello.

## Impostazione scelta: modalità app chiara/scura
Candidata perché vive nel ramo HKCU dell'utente (`Software\Microsoft\Windows\CurrentVersion\Themes\Personalize`, valore `AppsUseLightTheme`), è reversibile e visibile subito. Lo scope effettivo va comunque verificato (spec §2.7.4): dopo il cambio, controllare che un secondo account di test non sia toccato. Seconda candidata: sfondo del desktop via API di sistema per-utente.

## Adapter (C# / .NET, app console prima di WinUI)
| Metodo | Comportamento |
| --- | --- |
| `GetScope` | `current_user` |
| `GetRequiredPermissions` | nessuno (utente standard) |
| `ReadCurrentState` | legge il valore attuale |
| `Validate` | accetta solo 0 o 1 |
| `Apply` | scrive il valore dopo aver salvato il precedente in `%LOCALAPPDATA%\TheOperator\backup` |
| `Verify` | rilegge e confronta |
| `Restore` | riscrive il valore salvato |

Sequenza: SID utente → scope → validate → backup → apply → verify → audit locale (SQLite). Se `Verify` fallisce: restore automatico e errore riportato.

## Esito atteso
Un eseguibile che Lorenzo lancia sull'account di test, con output passo per passo, e una nota con: funziona sì/no, effetti su un secondo account, tempo di applicazione visibile.
