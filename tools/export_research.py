"""Build the public account summaries from reviewed, completed simulation directories."""
import argparse
import json
from pathlib import Path


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def account(start, closes, trades, net_key):
    # Only this allowlist reaches the public site. No raw runs or trading instructions.
    net = [row[net_key] for row in trades]
    if abs(sum(net) - (closes[max(closes)] - start)) > 0.01:
        raise ValueError("Closing balance does not reconcile with closed trades")
    return {
        "start": start,
        "closes": [[day, round(value, 2)] for day, value in sorted(closes.items())],
        "trades": len(net),
        "wins": sum(value > 0 for value in net),
        "gains": round(sum(max(0, value) for value in net), 2),
        "fees": round(sum(row["fees"] for row in trades), 2),
    }


def history(folder):
    if read(folder / "manifest.json")["state"] != "completed":
        raise ValueError("Incomplete research run")
    run = read(folder / "snapshot.json")
    closes = {mark["timestamp"][:10]: mark["equity"]
              for mark in sorted(run["equity_series"], key=lambda mark: mark["timestamp"])}
    with (folder / "live_trades.jsonl").open(encoding="utf-8") as stream:
        trades = [json.loads(line)["trade"] for line in stream]
    if len(trades) != run["completed_trades"] or len(closes) != 1233 or (
        min(closes), max(closes)
    ) != ("2021-05-27", "2026-05-27"):
        raise ValueError("Unexpected five-year coverage")
    return account(run["initial_equity"], closes, trades, "net_pnl")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--history", type=Path, nargs=3, required=True,
                        metavar=("TRIDENT_1", "TRIDENT_2", "KESTREL_1"))
    args = parser.parse_args()
    agents = []
    for index, name in enumerate(("Trident 1", "Trident 2", "Kestrel 1")):
        backtest = history(args.history[index])
        agent = dict(id=name.lower().replace(" ", "-"), name=name,
                     family=name.split()[0], backtest=backtest)
        agents.append(agent)
    if [a["backtest"]["start"] for a in agents] != [1000000, 500000, 1500000]:
        raise ValueError("Check agent order and initial balances")
    # Present Trident 1 on the same basis as its paper account. Keep cash P&L fixed.
    original = agents[0]["backtest"]
    offset = 500000 - original["start"]
    original["start"] += offset
    for point in original["closes"]:
        point[1] = round(point[1] + offset, 2)
        if point[1] <= 0:
            raise ValueError("Invalid balance after rebasing")
    original["rebased"] = True
    target = Path(__file__).resolve().parents[1] / "dist/data/research.json"
    target.write_text(json.dumps(agents, allow_nan=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
