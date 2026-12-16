# Taratura del testatore: giudizio e velocità

## Perché
Il report ha segnato come alto «Calendario», una scheda inattiva leggibile, solo perché il contrasto è 2,74:1. L'ultima corsa è durata 8 minuti, quasi 6 in comandi.

## Decisioni dell'utente
- L'ambito segue la richiesta: «controlla la pagina» copre tutta la pagina, difetti preesistenti compresi; «testa il ticket» copre ciò che il ticket tocca.
- Il tester grafico giudica come una persona: una scheda attenuata perché inattiva non è un difetto.
- Un difetto di disposizione che si nota va segnalato anche se non blocca nulla: l'utente ha fatto correggere i filtri che su telefono andavano a capo senza motivo (UI-03).
- Titoli, etichette sulle foto e descrizioni sono scritti per l'utente, senza misure.
- Approvati i punti su script e limiti.

## Cosa cambia
- **Regole:** via `contrasto-sotto-3` e `contrasto-sotto-4.5`; entra `testo-illeggibile` (alto), solo se il testo non si legge nello screenshot.
- **Campo `technical`:** facoltativo, raccoglie misure e dettagli CSS; nel report è separato dalla descrizione.
- **Controllo automatico:** misure in titoli, descrizioni o note sulle foto vengono rifiutate.
- **Hover:** una sola volta a fine corsa, attesa massima 300 ms per elemento.
- **`--no-audit`:** per l'agente bug e per i test di correzione, nessun controllo grafico.
- **`--marks-until "<passo>"`:** salva solo le prove annotate e si ferma a quel passo.
- **Attese:** azioni massimo 5 s, rete ferma massimo 2 s.
- **Limiti:** 10 passi grafici, 3 casi limite.

## Approcci
- Solo regole: non risolve la lentezza. Scartato.
- Agente unico o modello più leggero per la grafica: giudizio peggiore. Scartato.
- **Regole, script e limiti insieme: scelto.**

## Verifica
Corsa prima/dopo su una pagina di test con un menu che copre i pulsanti. Obiettivo 2-3 minuti per corsa, da confermare sul prossimo ticket vero.

## Fuori ambito
Aspetto del report, numero di agenti, modelli. Nessun commit o push senza ok.
