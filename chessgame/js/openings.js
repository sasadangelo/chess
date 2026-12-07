// Opening Gym: catalogo delle linee di repertorio (data/openings.json) e allenamento mossa per mossa.
// Modalità "learn": la mossa attesa è evidenziata e tutte le note sono visibili; non valuta.
// Modalità "drill": nessun aiuto (la mossa viene evidenziata solo dopo 2 errori sulla stessa mossa);
// a fine linea l'esito aggiorna la ripetizione spaziata (pool SRS.POOLS.OPENINGS).
var board = null;
var game = new Chess();

var openings = [];
var linesById = {};

var queue = [];        // id delle linee da fare in questa sessione
var queuePos = 0;
var current = null;    // { line, mode, myColor, ply, errorsOnMove, totalErrors, revealed, waiting }
var generation = 0;    // invalida i timeout pendenti quando si cambia linea o si torna al catalogo

var OPPONENT_DELAY_MS = 450;
var MAX_ERRORS_BEFORE_REVEAL = 2;

function todayStr() {
    return SRS.todayStr();
}

function formatDate(isoDate) {
    var parts = isoDate.split('-');
    return parts[2] + '/' + parts[1];
}

function moveLabel(ply, san) {
    var moveNo = Math.ceil(ply / 2);
    return moveNo + (ply % 2 === 1 ? '. ' : '... ') + san;
}

function lineState(lineId) {
    return SRS.getState(SRS.POOLS.OPENINGS, lineId);
}

function isDue(lineId) {
    var state = lineState(lineId);
    return state !== null && state.dueDate <= todayStr();
}

function dueLineIds() {
    var ids = [];
    openings.forEach(function(opening) {
        opening.lines.forEach(function(line) {
            if (isDue(line.id)) ids.push(line.id);
        });
    });
    return ids;
}

// ---- Catalogo ----

function statusFor(lineId) {
    var state = lineState(lineId);
    if (!state) return { text: 'Nuova: prima imparala', cls: 'new' };
    if (state.dueDate <= todayStr()) return { text: 'Da ripassare oggi', cls: 'due' };
    return { text: 'Prossimo ripasso: ' + formatDate(state.dueDate), cls: '' };
}

function renderCatalog() {
    var $list = $('#openingList').empty();
    openings.forEach(function(opening) {
        var $card = $('<div class="opening-card"></div>');
        $card.append($('<h2></h2>').text(opening.name));
        if (opening.study) {
            $card.append($('<a class="study-link" target="_blank"></a>').attr('href', opening.study).text('Studio Lichess'));
        }
        $card.append($('<p class="description"></p>').text(opening.description));

        opening.lines.forEach(function(line) {
            var status = statusFor(line.id);
            var $row = $('<div class="line-row"></div>');
            $row.append($('<span class="line-name"></span>').text(line.name));
            $row.append($('<span class="line-color"></span>').addClass(line.color).text(line.color === 'white' ? 'Bianco' : 'Nero'));
            $row.append($('<span class="line-status"></span>').addClass(status.cls).text(status.text));
            $row.append($('<button>Impara</button>').on('click', function() { startSession([line.id], 'learn'); }));
            $row.append($('<button>Allena</button>').on('click', function() { startSession([line.id], 'drill'); }));
            $card.append($row);
        });
        $list.append($card);
    });

    var due = dueLineIds();
    $('#reviewDueBtn')
        .text(due.length ? 'Ripasso di oggi (' + due.length + (due.length === 1 ? ' linea)' : ' linee)') : 'Nessuna linea da ripassare oggi')
        .prop('disabled', due.length === 0);
}

function showCatalog() {
    generation++;
    current = null;
    $('#trainer').hide();
    $('#catalog').show();
    renderCatalog();
}

// ---- Allenamento ----

function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
}

function startSession(lineIds, mode) {
    queue = lineIds.slice();
    queuePos = 0;
    $('#catalog').hide();
    $('#trainer').show();
    board.resize();
    startLine(linesById[queue[0]], mode);
}

function startLine(line, mode) {
    generation++;
    current = {
        line: line,
        mode: mode,
        myColor: line.color === 'white' ? 'w' : 'b',
        ply: 0,
        errorsOnMove: 0,
        totalErrors: 0,
        revealed: false,
        waiting: false,
    };
    game.reset();
    board.orientation(line.color);
    board.position('start', false);
    clearHint();

    $('#lineTitle').text(line.name);
    var modeText = mode === 'learn'
        ? 'Impara: la mossa giusta è evidenziata in verde'
        : 'Allena: gioca le mosse a memoria';
    if (queue.length > 1) modeText += ' — linea ' + (queuePos + 1) + ' di ' + queue.length;
    $('#trainerMode').text(modeText);
    $('#feedback').text('').removeClass('correct wrong');
    $('#notePanel').hide();
    $('#endActions').hide();
    updateProgress();
    advance();
}

function updateProgress() {
    var line = current.line;
    var myTotal = line.moves.filter(function(_, i) { return (i % 2 === 0 ? 'w' : 'b') === current.myColor; }).length;
    var myDone = 0;
    for (var i = 0; i < current.ply; i++) {
        if ((i % 2 === 0 ? 'w' : 'b') === current.myColor) myDone++;
    }
    $('#moveProgress').text('Tue mosse: ' + myDone + ' / ' + myTotal);
}

// Mossa attesa in formato {from, to, promotion}, calcolata su una copia della partita
// così il confronto non dipende da come chess.js scrive la SAN.
function expectedMove() {
    var copy = new Chess(game.fen());
    return copy.move(current.line.moves[current.ply]);
}

function clearHint() {
    $('#board .square-55d63').removeClass('opening-hint');
}

function showHint() {
    var exp = expectedMove();
    if (!exp) return;
    $('#board [data-square="' + exp.from + '"], #board [data-square="' + exp.to + '"]').addClass('opening-hint');
}

function showNote(ply) {
    var note = current.line.notes[String(ply)];
    if (!note) return;
    var isMine = ((ply - 1) % 2 === 0 ? 'w' : 'b') === current.myColor;
    // In "drill" le note sulle mosse dell'avversario restano nascoste: potrebbero suggerire la risposta.
    if (current.mode === 'drill' && !isMine) return;
    $('#noteMove').text(moveLabel(ply, current.line.moves[ply - 1]));
    $('#noteText').text(note);
    $('#notePanel').show();
}

function advance() {
    var line = current.line;
    if (current.ply >= line.moves.length) {
        finishLine();
        return;
    }
    if (game.turn() !== current.myColor) {
        current.waiting = false;
        var gen = generation;
        setTimeout(function() {
            if (gen !== generation) return;
            var move = game.move(line.moves[current.ply]);
            if (move === null) {
                $('#feedback').text('Errore nei dati: mossa "' + line.moves[current.ply] + '" non valida.').addClass('wrong');
                return;
            }
            board.position(game.fen());
            current.ply++;
            showNote(current.ply);
            advance();
        }, OPPONENT_DELAY_MS);
        return;
    }
    current.waiting = true;
    current.errorsOnMove = 0;
    updateProgress();
    if (current.mode === 'learn') {
        // aspetta la fine dell'animazione di board.position prima di evidenziare
        setTimeout(function() { if (current && current.waiting) showHint(); }, 50);
    }
}

function handleUserMove(source, target) {
    if (!current || !current.waiting) return 'snapback';
    var exp = expectedMove();
    var move = game.move({ from: source, to: target, promotion: 'q' });
    if (move === null) return 'snapback';

    if (exp && move.from === exp.from && move.to === exp.to) {
        current.waiting = false;
        current.ply++;
        clearHint();
        $('#feedback').text('Giusto: ' + move.san).removeClass('wrong').addClass('correct');
        updateProgress();
        showNote(current.ply);
        advance();
        return;
    }

    game.undo();
    current.errorsOnMove++;
    current.totalErrors++;
    if (current.mode === 'drill' && current.errorsOnMove >= MAX_ERRORS_BEFORE_REVEAL) {
        current.revealed = true;
        showHint();
        $('#feedback').text('Non è la mossa del tuo repertorio. Quella giusta è evidenziata: giocala.').removeClass('correct').addClass('wrong');
    } else {
        $('#feedback').text('Non è la mossa del tuo repertorio. Riprova.').removeClass('correct').addClass('wrong');
    }
    return 'snapback';
}

function finishLine() {
    current.waiting = false;
    var line = current.line;
    var msg;
    if (current.mode === 'drill') {
        var quality = current.revealed ? 'wrong' : (current.totalErrors === 0 ? 'good' : 'hard');
        var state = SRS.review(SRS.POOLS.OPENINGS, line.id, quality);
        if (current.totalErrors === 0) {
            msg = 'Linea completata senza errori!';
        } else {
            msg = 'Linea completata con ' + current.totalErrors + (current.totalErrors === 1 ? ' errore.' : ' errori.');
        }
        msg += ' Prossimo ripasso: ' + formatDate(state.dueDate) + '.';
        $('#feedback').text(msg).removeClass('correct wrong').addClass(current.totalErrors === 0 ? 'correct' : 'wrong');
    } else {
        // La prima volta che impari una linea entra nella ripetizione spaziata: primo test domani.
        if (!lineState(line.id)) SRS.review(SRS.POOLS.OPENINGS, line.id, 'good');
        $('#feedback').text('Fine della linea. Quando te la senti, prova "Allena" senza aiuti.').removeClass('correct wrong').addClass('correct');
    }

    var hasNext = queuePos + 1 < queue.length;
    $('#nextLineBtn').toggle(hasNext);
    $('#drillBtn').toggle(current.mode === 'learn');
    $('#endActions').show();
}

// ---- Setup ----

board = Chessboard('board', { draggable: false, position: 'start' });
attachClickToMove(board, game, handleUserMove);
$(window).on('resize', function() { board.resize(); });

$('#backBtn').on('click', showCatalog);
$('#reviewDueBtn').on('click', function() {
    var due = shuffle(dueLineIds());
    if (due.length) startSession(due, 'drill');
});
$('#retryBtn').on('click', function() { startLine(current.line, current.mode); });
$('#drillBtn').on('click', function() { startLine(current.line, 'drill'); });
$('#nextLineBtn').on('click', function() {
    queuePos++;
    startLine(linesById[queue[queuePos]], current.mode);
});

$.getJSON('data/openings.json', function(data) {
    openings = data.openings;
    openings.forEach(function(opening) {
        opening.lines.forEach(function(line) { linesById[line.id] = line; });
    });
    renderCatalog();
});
