import argparse
import csv
from collections import defaultdict

import chess


def load_puzzles(path):
    puzzles = []
    with open(path) as f:
        reader = csv.DictReader(f, skipinitialspace=True)
        for row in reader:
            row = {k.strip(): v.strip() for k, v in row.items() if k}
            puzzles.append(row)
    return puzzles


def lichess_analysis_link(fen):
    return "https://lichess.org/analysis/" + fen.replace(" ", "_")


def enrich(puzzle):
    fen = puzzle["FEN"]
    board = chess.Board(fen)
    side_to_move = "Bianco" if board.turn == chess.WHITE else "Nero"

    player_move = chess.Move.from_uci(puzzle["PlayerMove"])
    solution_move = chess.Move.from_uci(puzzle["Solution"])
    player_san = board.san(player_move)
    solution_san = board.san(solution_move)

    puzzle["SideToMove"] = side_to_move
    puzzle["PlayerMoveSAN"] = player_san
    puzzle["SolutionSAN"] = solution_san
    puzzle["LichessAnalysisLink"] = lichess_analysis_link(fen)
    return puzzle


def select(puzzles, top_n, per_category):
    # Sceglie le posizioni piu' istruttive: errore netto (CpLoss alto, quindi
    # non una sfumatura posizionale ma un vero cambio di valutazione) e
    # diversificate per categoria, cosi' il coach non ripete sempre lo stesso tema.
    candidates = [p for p in puzzles if p.get("PlayerMove") and p.get("PlayerMove") != p.get("Solution")]

    by_category = defaultdict(list)
    for p in candidates:
        by_category[p["Category"]].append(p)
    for cat in by_category:
        by_category[cat].sort(key=lambda p: int(p["CpLoss"]), reverse=True)

    categories = sorted(by_category.keys(), key=lambda c: -len(by_category[c]))
    selected = []
    count_per_category = defaultdict(int)
    changed = True
    while len(selected) < top_n and changed:
        changed = False
        for cat in categories:
            if len(selected) >= top_n:
                break
            if count_per_category[cat] >= per_category or not by_category[cat]:
                continue
            selected.append(by_category[cat].pop(0))
            count_per_category[cat] += 1
            changed = True

    return [enrich(p) for p in selected]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Select instructive positions from tactics_puzzles.csv for the chess-coach skill")
    parser.add_argument("--input", type=str, default="chessgame/data/tactics_puzzles.csv")
    parser.add_argument("--top-n", type=int, default=6, help="Total number of positions to select")
    parser.add_argument("--per-category", type=int, default=2, help="Max positions per tactical category")
    args = parser.parse_args()

    puzzles = load_puzzles(args.input)
    if not puzzles:
        print("Nessun puzzle trovato: esegui prima la skill chess-tactics-puzzles.")
    else:
        selected = select(puzzles, args.top_n, args.per_category)
        for p in selected:
            print("---")
            print(f"ID: {p['ID']}  Categoria: {p['Category']}  Difficolta: {p['Difficulty']}  CpLoss: {p['CpLoss']}")
            print(f"Data: {p['Date']}  Apertura: {p['Opening']}  Mossa: {p['MoveNumber']}  Turno: {p['SideToMove']}")
            print(f"FEN: {p['FEN']}")
            print(f"Mossa giocata: {p['PlayerMoveSAN']}  |  Mossa del motore: {p['SolutionSAN']}")
            print(f"Partita: {p['GameLink']}")
            print(f"Analisi: {p['LichessAnalysisLink']}")
