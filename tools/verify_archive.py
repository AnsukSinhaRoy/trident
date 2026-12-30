"""Recalculate the site's headline statistics from the published data, in Python.

This shares no code with the site. It reads the same two files a visitor can
download, checks that they are sound and hold nothing that should be withheld,
and works out each figure again from its definition. tests/test_crosscheck.py
fails if the two versions disagree.

    python tools/verify_archive.py          a readable summary
    python tools/verify_archive.py --json   the same figures for other programs
"""

import argparse
from datetime import date
from itertools import accumulate
import json
import math
from operator import sub
from pathlib import Path
import random
from statistics import fmean

DATA = Path(__file__).resolve().parent.parent / "dist" / "data"
TRADE_FIELDS = {"id", "day", "underlying", "net"}
PROFILE_FIELDS = {"id", "name", "family", "startingCapital", "tickReplay", "totals", "sessions", "trades"}
BACKTEST_FIELDS = {"start", "closes", "trades", "wins", "gains", "fees", "rebased"}
YEARS = 5
SESSIONS_PER_YEAR = 252
RISK_FREE = 1.0375 ** (1 / SESSIONS_PER_YEAR) - 1


def load(folder: Path = DATA) -> tuple[list[dict], dict]:
    read = lambda name: json.loads((folder / name).read_text(encoding="utf-8"))
    return read("research.json"), read("portfolio.json")


def check(research: list[dict], portfolio: dict) -> list[str]:
    """Problems with the published files. An empty list means they are sound."""
    problems = []

    def expect(condition, message):
        if not condition:
            problems.append(message)

    for record in research:
        name, backtest = record["id"], record["backtest"]
        days = [day for day, _ in backtest["closes"]]
        expect(set(backtest) <= BACKTEST_FIELDS, f"{name}: unexpected backtest fields {set(backtest) - BACKTEST_FIELDS}")
        expect(days == sorted(set(days)), f"{name}: backtest dates are repeated or out of order")
        expect(all(math.isfinite(value) and value > 0 for _, value in backtest["closes"]), f"{name}: a close is missing or not positive")
        expect(0 <= backtest["wins"] <= backtest["trades"], f"{name}: more wins than trades")
        expect(backtest["gains"] >= backtest["closes"][-1][1] - backtest["start"], f"{name}: winning trades sum to less than net profit")
    expect(len({tuple(day for day, _ in r["backtest"]["closes"]) for r in research}) == 1, "backtests do not cover the same sessions")

    for profile in portfolio["profiles"]:
        name, days = profile["id"], [session["day"] for session in profile["sessions"]]
        expect(set(profile) <= PROFILE_FIELDS, f"{name}: unexpected profile fields {set(profile) - PROFILE_FIELDS}")
        expect(days == sorted(set(days)), f"{name}: sessions are repeated or out of order")
        for trade in profile["trades"]:
            expect(set(trade) == TRADE_FIELDS, f"{name}: a trade publishes {sorted(set(trade) ^ TRADE_FIELDS)}")
            expect(trade["net"] % 100 == 0, f"{name}: a trade result is not rounded")
            expect(trade["day"] in days, f"{name}: a trade falls outside the recorded sessions")
        expect(all(value % 100 == 0 for s in profile["sessions"] for value in s.get("marks", {}).values()), f"{name}: a mark is not rounded")
        totals, net = profile["totals"], sum(trade["net"] for trade in profile["trades"])
        expect(abs(totals["gross"] - totals["charges"] - net) < 0.02, f"{name}: gross less charges is not net")
        expect(totals["charges"] % 100 == 0, f"{name}: the charge total is not rounded")
    return problems


def stdev(values: list[float]) -> float:
    """Sample standard deviation. statistics.stdev is exact but far slower than these figures need."""
    centre = fmean(values)
    return math.sqrt(math.fsum((x - centre) ** 2 for x in values) / (len(values) - 1))


def changes(start: float, closes: list) -> list[float]:
    values = [start, *(value for _, value in closes)]
    return [after - before for before, after in zip(values, values[1:])]


def sharpe(pnl: list[float]) -> float:
    return fmean(pnl) / stdev(pnl) * math.sqrt(SESSIONS_PER_YEAR)


def deepest_fall(pnl: list[float]) -> float:
    equity = peak = worst = 0.0
    for change in pnl:
        equity += change
        peak = max(peak, equity)
        worst = min(worst, equity - peak)
    return worst


def longest_wait(pnl: list[float]) -> tuple[int, bool]:
    """Sessions from a peak to the next close at or above it, and whether that wait is still open."""
    equity = peak = 0.0
    since, best, open_wait = -1, (0, False), 0
    for index, change in enumerate(pnl):
        equity += change
        if equity >= peak:
            if index - since > 1:
                best = max(best, (index - since, False))
            peak, since, open_wait = equity, index, 0
        else:
            open_wait = index - since
    return max(best, (open_wait, True)) if open_wait else best


def best_days_to_zero(pnl: list[float]) -> int:
    left = sum(pnl)
    for count, best in enumerate(sorted(pnl, reverse=True), 1):
        left -= best
        if left <= 0:
            return count
    raise ValueError("the record has no profit to remove")


def deeper_share(pnl: list[float], paths: int = 4000, block: int = 10, seed: int = 11) -> float:
    """Share of resampled histories with a deeper fall. Its random numbers differ from the site's on purpose."""
    source, size, observed, deeper = random.Random(seed), len(pnl), deepest_fall(pnl), 0
    circle, stay = pnl + pnl, math.log(1 - 1 / block)
    for _ in range(paths):
        path = []
        while len(path) < size:
            # A run keeps going with probability 1 - 1/block, so its length is geometric.
            length = min(size, 1 + int(math.log(1 - source.random()) / stay))
            first = source.randrange(size)
            path += circle[first:first + length]
        equity = list(accumulate(path[:size], initial=0.0))
        deeper += min(map(sub, equity, accumulate(equity, max))) < observed
    return deeper / paths


def correlation(a: list[float], b: list[float]) -> float:
    ma, mb = fmean(a), fmean(b)
    cross = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    return cross / math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))


def backtest_figures(backtest: dict, resampled: bool) -> dict:
    start, closes = backtest["start"], backtest["closes"]
    pnl, end = changes(start, closes), closes[-1][1]
    days = (date.fromisoformat(closes[-1][0]) - date.fromisoformat(closes[0][0])).days + 1
    opening = [start, *(value for _, value in closes[:-1])]
    excess = [change / before - RISK_FREE for change, before in zip(pnl, opening)]
    downside = math.sqrt(fmean([min(0.0, x) ** 2 for x in excess]))
    wait, still_open = longest_wait(pnl)
    figures = {
        "sessions": len(pnl),
        "net": end - start,
        "cagr": (end / start) ** (365.25 / days) - 1,
        "average_annual": (end - start) / start / YEARS,
        "drawdown": deepest_fall(pnl),
        "drawdown_of_capital": deepest_fall(pnl) / start,
        "sharpe": fmean(excess) / stdev(excess) * math.sqrt(SESSIONS_PER_YEAR),
        "sortino": fmean(excess) * math.sqrt(SESSIONS_PER_YEAR) / downside,
        "pnl_sharpe": sharpe(pnl),
        "longest_wait": wait,
        "wait_is_open": still_open,
        "best_days_to_zero": best_days_to_zero(pnl),
        "cost_multiple": 1 + (end - start) / backtest["fees"],
        "win_rate": backtest["wins"] / backtest["trades"],
    }
    if resampled:
        figures["deeper_share"] = deeper_share(pnl)
    return figures


def forward_figures(profile: dict, history: list[float]) -> dict:
    capital = profile["startingCapital"]
    totals = {session["day"]: 0.0 for session in profile["sessions"]}
    for trade in profile["trades"]:
        totals[trade["day"]] += trade["net"]
    pnl = list(totals.values())
    windows = [stdev(history[i:i + len(pnl)]) for i in range(len(history) - len(pnl) + 1)]
    volatility = stdev(pnl)
    return {
        "sessions": len(pnl),
        "trades": len(profile["trades"]),
        "net": sum(pnl),
        "growth": sum(pnl) / capital,
        "win_rate": sum(trade["net"] > 0 for trade in profile["trades"]) / len(profile["trades"]),
        "risk_ratio": volatility / stdev(history),
        "calmer_windows": sum(value < volatility for value in windows) / len(windows),
    }


def figures(research: list[dict], portfolio: dict, resampled: bool = True) -> dict:
    pnl = {record["id"]: changes(record["backtest"]["start"], record["backtest"]["closes"]) for record in research}
    # The original archive calls the first model "trident".
    forward = {{"trident": "trident-1"}.get(p["id"], p["id"]): p for p in portfolio["profiles"]}
    spread = {name: stdev(series) for name, series in pnl.items()}
    scaled = {name: [change / spread[name] for change in series] for name, series in pnl.items()}
    blend = lambda names: sharpe([sum(day) for day in zip(*(scaled[name] for name in names))])
    return {
        "models": {record["id"]: {
            "backtest": backtest_figures(record["backtest"], resampled),
            "forward": forward_figures(forward[record["id"]], pnl[record["id"]]) if record["id"] in forward else None,
        } for record in research},
        "correlations": {f"{a}+{b}": correlation(pnl[a], pnl[b]) for i, a in enumerate(pnl) for b in list(pnl)[i + 1:]},
        "blends": {"+".join(names): blend(names) for names in (
            ("trident-2", "kestrel-1"), ("trident-1", "trident-2", "kestrel-1"))},
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--json", action="store_true", help="print the figures as JSON")
    options = parser.parse_args()
    research, portfolio = load()
    problems = check(research, portfolio)
    result = figures(research, portfolio)
    if options.json:
        print(json.dumps({"problems": problems, **result}, indent=2))
        return bool(problems)
    print("Published files: " + ("sound, and nothing withheld is present" if not problems else "\n  ".join(["PROBLEMS", *problems])))
    for name, model in result["models"].items():
        for period, values in model.items():
            print(f"\n{name}, {period}")
            for key, value in (values or {}).items():
                print(f"  {key.replace('_', ' '):<22}{value:>16,.4f}" if isinstance(value, float) else f"  {key.replace('_', ' '):<22}{value!s:>16}")
    for title in ("correlations", "blends"):
        print(f"\n{title}")
        for key, value in result[title].items():
            print(f"  {key:<34}{value:>8.4f}")
    return bool(problems)


if __name__ == "__main__":
    raise SystemExit(main())
