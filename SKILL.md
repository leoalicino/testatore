---
name: testatore
description: Use only when the user explicitly asks for the testatore on a finished web ticket, usually after implementation and before the final code review — types /testatore or says "usa il testatore", "usa /testatore", "testa il ticket con il testatore" — or pastes a "Correggi i difetti del testatore" command from its report. Never on your own initiative.
---

# Testatore

Agenti indipendenti testano il ticket appena finito in browser veri (Playwright) e producono un report HTML con i difetti, divisi in **Grafici** e **Bug**, ordinati per gravità, con prove annotate.
L'utente sceglie dal report cosa correggere; la correzione avviene qui, test prima del codice.

Si usa a implementazione finita, **prima della revisione finale del codice**: i difetti trovati qui entrano nella revisione già corretti.

`SKILL_DIR` = la cartella di questo file. Dipendenze: Node 18+ e Playwright (vedi `README.md`).

## Indipendenza: la regola che non si piega

Gli agenti valgono solo se non sono influenzati da questa sessione.

- Lanciali come agenti **nuovi** (`subagent_type: general-purpose`). Mai `fork` né agenti che ereditano il contesto.
- Il brief contiene solo quello che l'app deve fare. Fuori: cosa hai implementato, cosa hai verificato, dubbi, correzioni, punti da "controllare bene".
- Non filtrare né riclassificare i loro risultati: togli solo i duplicati. Se pensi che una segnalazione sia un falso positivo, lasciala e dillo all'utente in chat.

| Agente | Istruzioni | Modello | Sezione |
|---|---|---|---|
| Grafico | `SKILL_DIR/agents/graphic-tester.md` | quello della sessione | Grafici (`UI-xx`) |
| Bug | `SKILL_DIR/agents/bug-tester.md` | `sonnet` | Bug (`BUG-xx`) |

## 1. Scegli i test e chiedi all'utente

**Ambito**, dalle parole della richiesta:
- `pagina`: l'utente chiede di controllare una pagina o una schermata. Vale tutto quello che contiene, anche i difetti che c'erano già.
- `ticket`: l'utente chiede di testare il ticket, il task o le modifiche. Vale quello che il ticket tocca.

Leggi il ticket e i file toccati (`git diff --name-only` o l'elenco del task), poi decidi cosa si può testare:

- **Grafici**: se l'ambito è `pagina`, o se il ticket introduce o modifica qualcosa che si vede (template, componenti, stili, pagine).
- **Bug**: se il ticket ha un comportamento da verificare nel browser (flusso, form, chiamate API). Quasi sempre.

Chiedi all'utente con una domanda a scelta multipla, mostrando **solo i test applicabili**, ognuno con una riga su cosa verificherebbe in questo ticket.
Se Grafici è tra le opzioni, nella stessa richiesta chiedi i device, con un consiglio in base al ticket: di solito `mobile-webkit`, `tablet`, `desktop`; `mobile-chromium` se il ticket riguarda Android o il tocco.
Se nessun test è applicabile, dillo e fermati.

## 2. Prepara

- App avviata in locale e raggiungibile. Se non parte, fermati e chiedi.
- Login: credenziali di test che conosci; se non le conosci, chiedile prima di lanciare.
- Database locale o di test, mai dati reali: gli agenti creano dati veri.
- Log del server: dove si leggono (file o comando), per l'agente Bug.
- Cartella di lavoro temporanea, fuori dal progetto: `<cartella temporanea>/testatore/<AAAAMMGG-HHMM>/` con `grafici/` e `bug/`.

## 3. Lancia

Nello stesso messaggio, una chiamata Agent per ogni test scelto. Il prompt è esattamente:

```
Le tue istruzioni sono in <SKILL_DIR>/agents/<graphic-tester|bug-tester>.md: leggile per intere come prima cosa e seguile. In quel file SKILL_DIR vale <SKILL_DIR assoluto>.

## Ticket
<la richiesta originale dell'utente con le sue parole, i criteri di accettazione e le decisioni prese con lui>

## Ambito
<"ticket", oppure "pagina" con l'elenco delle pagine>

## App
URL: <url>
Accesso e dati di test: <credenziali, utenti, dati; "nessuno" se non servono>
Log del server: <file o comando; "non disponibili">

## File toccati
<elenco, percorsi assoluti; con ambito "pagina", i file che la compongono>

## Device
<solo per l'agente grafico: i device scelti dall'utente>

## Cartella di lavoro
<percorso assoluto di grafici/ o bug/>
```

L'agente Bug va lanciato con `model: sonnet`: il suo lavoro è scrivere script e leggere risposte, ed è il più veloce. Il grafico usa il modello della sessione: giudicare un design richiede il più forte.

Se un agente torna con `Esito: BLOCCATO`, procurati quello che chiede (dall'utente se serve) e rispondigli con `SendMessage`: riprende da dove era.

## 4. Report

1. Leggi i `findings.json`. Se lo stesso problema compare in entrambi, tienilo nella sezione della sua causa e toglilo dall'altro file.
2. Genera il report, passando solo i file dei test eseguiti:
   `node SKILL_DIR/scripts/build-report.mjs --out <cartella di lavoro> --ticket "<id e titolo breve>" --devices "<device>" <cartella>/grafici/findings.json <cartella>/bug/findings.json`
   Lo script calcola la gravità dal motivo (`rule`) scelto dall'agente, ordina, assegna i codici (`UI-01`…, `BUG-01`…), copia le prove in `prove/` e scrive `report.html` e `report-data.json`.
   Se rifiuta un file (campi mancanti, motivo non valido), rimanda gli errori all'agente che l'ha scritto con `SendMessage` e rigenera: non completare tu i campi.
3. Apri `report.html` (`open` su macOS, `xdg-open` su Linux) e scrivi in chat, in quest'ordine:
   - il percorso assoluto di `report.html`;
   - l'esito: pronto o non pronto, con i conteggi per gravità;
   - codice e titolo dei critici e degli alti;
   - eventuali falsi positivi sospetti, con il motivo.
4. Non correggere nulla: l'utente seleziona i difetti nel report e incolla il comando copiato.

## 5. Correzione dei difetti scelti

Il comando incollato è: `Correggi i difetti del testatore UI-01, BUG-02… Dati del report: <report-data.json>`.
Leggi i difetti da `report-data.json`: ognuno ha causa, passi, atteso, ottenuto e, se servono, dettagli tecnici (`technical`) ed evidenza.

**Prima di iniziare**
- Esegui i test del progetto e annota quelli già rossi: è la linea di base. Se il progetto non ha un runner, usa quello integrato del linguaggio (`node --test`, `pytest`…) senza aggiungere dipendenze.
- App: se non è attiva, avviala in background; alla fine ferma solo il processo che hai avviato.
- Ordine: dal più grave; a parità di gravità, prima quello che blocca la verifica degli altri, poi l'ordine del report.

**Per ogni difetto**
1. **Test rosso.**
   - Logica, API, database: test nel progetto, al livello più basso che lo cattura, con il runner del progetto.
     Se la logica non è isolabile (es. legata al DOM), prima un refactor che non cambia il comportamento, difetto compreso, poi il test.
   - Grafica: un controllo Playwright misurabile (elemento dentro il viewport e cliccabile, nessuno scroll orizzontale, testo leggibile, niente sovrapposizioni) in un file nuovo `<cartella di lavoro>/fix/<codice>.mjs`, senza toccare i flussi degli agenti:
     `cd <cartella di lavoro>/fix && node SKILL_DIR/scripts/run-flow.mjs --flow <codice>.mjs --out run-<codice> --devices <device del difetto> --strict --no-audit`
     Con `--strict` lo script esce con codice 1 se un passo fallisce.
   Esegui il test: il valore ottenuto nel fallimento deve corrispondere all'`actual`, a `technical` o all'`evidence` del difetto (es. «Rossi Srl», «958px»). Un errore di import, sintassi o selettore non è un rosso valido: sistemalo e rilancia.
2. **Verde.** Correggi con la modifica minima, sulla causa indicata. Il test passa e rispetto alla linea di base non compaiono nuovi rossi.

**A fine lista**
- Riparti da dati puliti se puoi (riavvio dell'app o reset del database di test), poi rilancia i `flow.mjs` degli agenti con `--no-audit` sui device dei difetti corretti. Contano solo i passi legati ai codici corretti: gli altri possono restare rossi per difetti non scelti, non toccarli.
- Guarda gli screenshot di quei passi. Se vedi un problema nuovo, elencalo nel riepilogo senza correggerlo.
- Togli i file prodotti dall'app durante la verifica (log, upload di prova).
- Riepilogo all'utente, una riga per codice:
  `<codice> · <esito: corretto e verificato | aperto> · test <percorso> (rosso con <valore>) · correzione <file> · verifica <passo e screenshot>`
  poi i file toccati, i test grafici rimasti fuori dal progetto (nella cartella di lavoro) e i problemi nuovi notati.
- Niente commit senza l'ok dell'utente.

## Errori comuni

| Errore | Correzione |
|---|---|
| Brief con "ho già verificato X" o "controlla bene Y" | Togli: il brief descrive solo l'app |
| Gravità cambiata a mano nel report | La gravità viene dal `rule` dell'agente; se è sbagliato, chiedi all'agente di cambiarlo |
| Campi mancanti completati dalla sessione | Rimanda all'agente con `SendMessage` |
| Correzione senza test rosso | Prima il test che fallisce, poi il codice |
| Test grafici lanciati senza richiesta dell'utente | Il testatore parte solo su richiesta esplicita |
