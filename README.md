# Testatore

**Testa qualunque prodotto web come farebbe una persona, su telefono, tablet e desktop, e ti consegna un report con le prove.**

Testatore è una skill per [Claude Code](https://claude.com/claude-code). Due agenti indipendenti aprono l'app nel browser, la usano, cercano difetti grafici e bug, e li raccolgono in un report HTML. Scegli cosa correggere e Claude lo sistema, partendo da un test che fallisce.

![Report di Testatore: esito, difetti da correggere subito e riepilogo per gravità](docs/images/report.png)

## Cosa puoi testare

| Ambito | Esempio | Cosa controlla |
|---|---|---|
| **Pagina** | `/testatore controlla la pagina eventi` | Tutto quello che contiene, compresi i difetti già presenti |
| **Flusso** | `/testatore prova il flusso di registrazione` | Ogni passaggio, dall'inizio alla fine |
| **Prodotto** | `/testatore testa tutta l'app` | Le pagine e i flussi principali, da scegliere insieme |
| **Ticket** | `/testatore testa il ticket` | Solo quello che la modifica tocca, prima della code review |

## Come funziona

```mermaid
flowchart LR
  A[La tua richiesta] --> B[Scegli test e dispositivi]
  B --> C[Agente grafico]
  B --> D[Agente bug]
  C --> E[Report con prove]
  D --> E
  E --> F[Selezioni i difetti]
  F --> G[Correzione con test]
```

Gli agenti lavorano in parallelo e non sanno cosa pensa chi ha scritto il codice: ricevono solo la richiesta e l'app da provare.

- **Agente grafico:** layout, responsive, leggibilità, elementi coperti o tagliati, stati visivi. Cerca di distinguere un difetto da una scelta: una scheda più chiara perché inattiva non è un errore.
- **Agente bug:** flussi, dati salvati, errori, risposte delle API e i casi limite più rischiosi, come il doppio clic o la connessione che cade.

## Il report

<img src="docs/images/prova-telefono.png" alt="Schermata da telefono con il pulsante Salva ordine nascosto dal menu in basso" width="260" align="right">

Ogni difetto è raccontato dal punto di vista di chi usa l'app:

- **cosa succede**, in parole semplici, e cosa dovrebbe succedere;
- **la prova**: lo screenshot con il punto evidenziato, o i log quando il problema non si vede a schermo;
- **come riprodurlo**;
- **la causa** nel codice, quando è disponibile;
- **i dettagli tecnici**, separati dalla descrizione.

Il report dice anche cosa è stato provato e cosa no.

<br clear="right">

![Scheda di un difetto con screenshot, risultato atteso, risultato ottenuto e causa](docs/images/difetto.png)

### Gravità

| Livello | Significato |
|---|---|
| **Critico** | L'utente è bloccato, perde dati o i suoi dati sono esposti |
| **Alto** | Si nota subito e ostacola davvero l'uso |
| **Medio** | Si nota, ma si riesce ad andare avanti |
| **Basso** | Rifinitura |

### Dal report alla correzione

Seleziona i difetti, copia il comando e incollalo in Claude Code. Per ognuno viene scritto un test che fallisce, applicata la correzione minima e rifatta la verifica nel browser.

![Barra del report con due difetti selezionati e il pulsante per copiare il comando](docs/images/selezione.png)

## Dispositivi

| Nome | Schermo | Motore |
|---|---|---|
| `mobile-webkit` | 390 × 844 | WebKit (Safari) |
| `mobile-chromium` | 390 × 844 | Chromium (Chrome) |
| `tablet` | 768 × 1024 | WebKit |
| `tablet-landscape` | 1024 × 768 | WebKit |
| `desktop` | 1440 × 900 | Chromium |

Puoi anche chiedere un modello preciso tra quelli del [catalogo Playwright](https://playwright.dev/docs/emulation#devices), come `iPhone 15 Pro` o `Galaxy S9+`.

## Installazione

Servono [Claude Code](https://claude.com/claude-code) e Node.js 18 o successivo.

```bash
git clone https://github.com/leoalicino/testatore.git ~/.claude/skills/testatore
cd ~/.claude/skills/testatore
npm install
npx playwright install chromium webkit
```

Se hai già Playwright altrove, imposta `TESTATORE_PLAYWRIGHT` sulla cartella che contiene `node_modules/@playwright/test`.

## Utilizzo

1. Avvia l'app, in locale o in un ambiente di test.
2. In Claude Code scrivi `/testatore` e cosa vuoi provare.
3. Scegli i test e i dispositivi proposti.
4. Apri il report e seleziona cosa correggere.

Testatore parte solo quando lo chiedi.

> [!WARNING]
> L'agente bug crea dati veri nell'app. Usa un database locale o di test, mai la produzione.

## Limiti

- I dispositivi sono emulati: alcuni effetti possono apparire diversi su un telefono vero.
- Funziona con ciò che si apre in un browser, non con app native iOS o Android.
- Ogni test copre al massimo 10 schermate e 3 casi limite, scelti per rischio: un report senza difetti non garantisce che non ce ne siano.
- Gli agenti possono sbagliare: controlla la prova prima di correggere.

## Sviluppo

```bash
node --test tests/
```

| Percorso | Contenuto |
|---|---|
| `SKILL.md` | Istruzioni principali della skill |
| `agents/` | Istruzioni dei due agenti |
| `scripts/` | Esecuzione nel browser, controlli automatici e report |
| `examples/demo/` | App dimostrativa |
| `tests/` | Test degli script |

## Licenza

[MIT](LICENSE)
