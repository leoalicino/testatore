# testatore

Verifica automatica di un ticket web a implementazione conclusa, prima della code review.

Due agenti indipendenti, senza il contesto di chi ha scritto il codice, eseguono il ticket in browser reali con Playwright e restituiscono un report HTML dei difetti. I difetti selezionati nel report vengono corretti in modalità test-first.

## Funzionalità

- **Test grafici**: layout, responsive, leggibilità e stati visivi, giudicati dal punto di vista dell'utente, su mobile (WebKit, Chromium), tablet e desktop.
- **Test funzionali**: criteri di accettazione, regressioni, API, effetti sul database e casi limite selezionati per rischio.
- **Gravità deterministica**: ogni difetto è classificato con un motivo da un insieme chiuso; la gravità (critico, alto, medio, basso) è derivata, non stimata.
- **Ambito**: il solo ticket o un'intera pagina, in base alla richiesta.
- **Prove**: screenshot con l'elemento interessato evidenziato, causa (`file:riga`), passi di riproduzione e, per i bug, richieste, risposte e log.
- **Report**: esito sintetico, priorità, matrice sezioni × gravità, codici univoci (`UI-01`, `BUG-03`) e comando di correzione generato dalla selezione.
- **Correzione test-first**: per ogni difetto, test che fallisce, correzione minima, verifica nel browser.

## Requisiti

- Claude Code
- Node.js 18+

## Installazione

```bash
git clone https://github.com/leoalicino/testatore.git ~/.claude/skills/testatore
cd ~/.claude/skills/testatore
npm install
npx playwright install chromium webkit
```

Per usare un'installazione di Playwright esistente, imposta `TESTATORE_PLAYWRIGHT` sulla cartella che contiene `node_modules/@playwright/test`.

## Utilizzo

A ticket completato, con l'applicazione in esecuzione in locale:

```
/testatore
```

Vengono proposti i test applicabili al ticket e i device, poi partono gli agenti e si apre il report. Per correggere, seleziona i difetti nel report e incolla in Claude Code il comando generato.

Si attiva solo su richiesta esplicita e non dipende da plugin esterni.

## Licenza

[MIT](LICENSE)
