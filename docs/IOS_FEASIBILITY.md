# Checklist di fattibilità iOS (Fase 0)

Richiede: Mac con Xcode aggiornato, iPhone fisico, account Apple Developer. Ogni voce chiude con un esito scritto in questo file.

## EventKit (spike 1)
- [ ] Richiesta del solo livello di accesso necessario, con testo che spiega il perché
- [ ] Flussi: concesso, negato, limitato, revocato dalle Impostazioni
- [ ] Creazione evento senza duplicati in sync; nessuna sovrascrittura silenziosa di eventi esterni (CAL-007)

## Speech (spike 2)
- [ ] Riconoscimento in italiano della frase di esempio "Domani ho ripetizioni alle 15:30 per un'ora e mezza"
- [ ] Trascrizione mostrata e correggibile prima del salvataggio (VOICE-002, VOICE-003)
- [ ] Gestione errore di riconoscimento e permesso microfono negato (VOICE-005)
- [ ] Nessun ascolto continuo dichiarato (VOICE-006)

## Camera (spike 3)
- [ ] Cattura foto solo in foreground, stato "camera attiva" evidente
- [ ] Interruzioni: app in background, blocco schermo, chiamata in arrivo
- [ ] OCR on-device con Vision su una foto di appunti

## Screen Time (spike 4)
- [ ] Verificare la documentazione Apple attuale di FamilyControls, ManagedSettings, DeviceActivity e l'iter di richiesta dell'entitlement
- [ ] Inviare la richiesta; annotare data ed esito
- [ ] Flusso minimo di autorizzazione su dispositivo reale; rilevare la revoca (GUARD-003)

## Entitlement e approvazioni esterne da indagare
| Voce | Perché | Stato |
| --- | --- | --- |
| Family Controls (distribuzione) | Restrizioni app GUARDIAN | Da richiedere |
| HealthKit | Segnali attività (fuori MVP) | Rimandato |
| Siri / App Intents | Comandi vocali rapidi | Da valutare in Fase 2 |
| Revisione App Store | Solo se rilascio pubblico (decisione aperta 2) | Non necessaria per uso privato via TestFlight/dev |
