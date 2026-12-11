# Registro dei rischi

Scala: P = probabilità, I = impatto (1 basso, 3 alto). Aggiornare a ogni spike.

| ID | Rischio | P | I | Mitigazione | Spike |
| --- | --- | --- | --- | --- | --- |
| R1 | Apple non concede o ritarda l'entitlement FamilyControls | 2 | 3 | Richiesta in Fase 0; GUARDIAN iOS degrada a notifiche e accountability senza blocchi; mai dichiarare blocchi non confermati (GUARD-002, GUARD-006) | 4 |
| R2 | Manca un Mac con Xcode per sviluppare e firmare l'app iOS | 2 | 3 | Confermare hardware; nel frattempo backend, web e Windows | 1-3 |
| R3 | Taskbar e Start di Windows 11 poco personalizzabili per-utente con API supportate | 3 | 2 | Partire da tema chiaro/scuro, sfondo, colore accento (HKCU); utility terze parti opzionali e disattivate | 7 |
| R4 | Un'impostazione creduta per-utente è in realtà machine-wide | 2 | 3 | Ogni adapter dichiara lo scope e lo verifica su un secondo account di test (WIN-003, WIN-012) | 6 |
| R5 | Modifiche sul PC principale di Lorenzo durante i test | 2 | 2 | Solo account di test o VM; restore obbligatorio prima dell'automazione | 5-6 |
| R6 | Costi API Claude oltre il budget | 2 | 2 | Parser deterministico prima del modello (già fatto); modello configurabile; tetto mensile e log d'uso per funzione | 9 |
| R7 | Prompt injection da documenti, email, OCR | 2 | 3 | Contenuto esterno passato come dato; output validato da schema; il modello riempie solo campi, non agisce | 9 |
| R8 | Fuga di dati tra utenti | 1 | 3 | RLS su ogni tabella, FK composite (id, user_id), test di accesso incrociato in CI | 8 |
| R9 | Notifiche e background iOS non garantiti | 3 | 2 | Stato del timer persistito e riconciliato alla riapertura (SESSION-002) | 1 |
| R10 | Riconoscimento vocale italiano impreciso | 2 | 2 | Trascrizione sempre correggibile; conferma prima del salvataggio (VOICE-002, VOICE-003) | 2 |
| R11 | Dati sensibili (foto, calendario, salute) | 2 | 3 | Storage privato, URL firmati brevi, retention da decidere prima della produzione | 8 |
