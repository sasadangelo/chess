---
name: chess-coach
description: Spiega in linguaggio semplice (livello 1100-1200) alcune posizioni critiche reali dell'utente, collegando errore -> lacuna -> cosa studiare, e produce docs/COACH_NOTES.md. Usare quando l'utente chiede di capire perche' ha perso una posizione, vuole "lezioni" sui propri errori, o chiede come arrivare a 1200/1500.
---

# Chess Coach

Non e' uno script: e' un compito di sintesi e spiegazione, come `chess-study-plan`. Il coach non calcola nulla di scacchistico (lo fa Stockfish a monte, in `chess-tactics-puzzles`): il suo compito e' leggere gli errori gia' individuati e **spiegarli a un giocatore 1100-1200** in un linguaggio che capisca, collegandoli alle debolezze gia' note e a un'azione concreta.

## Prerequisiti

1. `chessgame/data/tactics_puzzles.csv` deve avere le colonne `PlayerMove`, `MoveNumber`, `CpLoss` (aggiunte a questa skill). Controlla l'header con `head -1 chessgame/data/tactics_puzzles.csv`: se mancano queste colonne, il CSV e' stato generato prima di questa estensione — rilancia `chess-tactics-puzzles` per rigenerarlo (20-40 minuti, avvisa l'utente e lancialo in background).
2. `docs/STUDY_PLAN.md` e i `docs/WEAKNESS_REPORT_*.md` devono esistere e non essere troppo vecchi (skill `chess-weakness-report` + `chess-study-plan`) — il coach si appoggia alle priorita' gia' individuate li', non le reinventa.

## Procedura

1. Lancia lo script di selezione (puramente meccanico: legge il CSV, converte le mosse UCI in notazione SAN leggibile, sceglie le posizioni piu' istruttive):
   ```
   python3 select_coach_positions.py --top-n 6 --per-category 2
   ```
   Seleziona errori netti (CpLoss alto = cambio di valutazione chiaro, non sottigliezza posizionale) diversificati per categoria tattica, cosi' non si ripete sempre lo stesso tema.
2. Leggi `docs/STUDY_PLAN.md` per sapere quali sono le 2-3 lacune prioritarie gia' identificate (es. "blunder in mediogioco", "gestione del tempo in blitz", "Nero debole contro l'Italian Game").
3. Per **ciascuna** posizione selezionata, scrivi una spiegazione in italiano semplice — vietato il gergo da motore (niente "eval +3.2", "centipawn", "PV"). Struttura per ogni posizione:
   - **Contesto**: apertura, in che punto della partita (es. "mossa 15 del mediogioco", non solo il numero), link alla partita.
   - **Cosa hai giocato vs cosa andava giocato**: mossa reale (SAN) vs mossa del motore (SAN), descritta a parole ("hai spostato la torre lasciando il cavallo indifeso" non "Rxd4 invece di Nf3").
   - **Perche' e' un errore**: il meccanismo tattico concreto (es. "il pezzo che hai mosso proteggeva la casa e5: appena si e' spostato, l'avversario ha inchiodato/infilzato/ha fatto una forchetta su Y"), non solo la categoria astratta.
   - **La lacuna che rivela**: collega la categoria (Forchetta/Pezzo Appeso/Scoperta/Matto Mancato/Tattica Generica) a un pattern che si ripete, se possibile incrociando con altre posizioni selezionate della stessa categoria o con `docs/STUDY_PLAN.md`.
   - **Cosa fare**: link allo studio Lichess pertinente in `docs/study.md` se esiste (es. Forchetta -> nessuno studio dedicato ancora: segnalalo come "da creare", stesso formato di [chess-tactics-fork](https://lichess.org/study/Qqx06eH1)), oppure "rigioca questa posizione" con il link `LichessAnalysisLink` prodotto dallo script.
4. Aggiungi una sezione finale **"Percorso 1100 -> 1200 -> 1500"**:
   - Per **1200**: la leva singola con impatto maggiore e piu' veloce da correggere — di norma smettere di regalare pezzi in 1-2 mosse (Pezzo Appeso/Forchetta), non nuova teoria d'apertura. Sii specifico su quale abitudine cambiare (es. "prima di muovere, controlla sempre se il pezzo che stai per spostare o lasciare scoperto e' attaccato").
   - Per **1500**: cosa serve in piu' oltre a non regalare pezzi — calcolo piu' profondo (vedere 2-3 mosse avanti le conseguenze, non solo la mossa immediata), tecnica di finale, repertorio d'apertura oltre la memorizzazione superficiale. Collega a lacune specifiche gia' viste (es. finali non ancora coperti nei weakness report).
   - Non promettere scadenze rigide: lega il passaggio di soglia al volume di ripetizione (es. "N puzzle risolti senza errori sulla stessa categoria"), non a un numero di settimane.
5. Scrivi il risultato in `docs/COACH_NOTES.md`, sostituendo la versione precedente se esiste (ma segnala all'utente se noti che alcune posizioni della versione precedente sono sparite perche' gia' risolte/allenate, e' un buon segnale di progresso da menzionare).

## Note

- Se meno di 4-5 posizioni sono disponibili per una spiegazione sensata (CSV troppo piccolo), dillo esplicitamente e suggerisci di rilanciare `chess-tactics-puzzles` con `--include-wins` o su piu' partite prima di procedere.
- Il coach spiega, non inventa: se una mossa del motore a profondita' 14 sembra strana su un caso specifico (succede vicino a posizioni tattiche complesse), dillo invece di forzare una spiegazione poco convincente.
- Non duplicare `chess-study-plan`: quello dice *cosa* studiare in generale (aperture, tattica, gestione del tempo); questa skill spiega *perche'* con esempi reali e concreti presi dalle proprie partite.
