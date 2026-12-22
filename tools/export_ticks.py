"""Build the public trade ledger from completed Ceryn tick runs.

Only the date, market and net result of each trade are published. Contracts, sizes, times,
prices and per-trade charges are used for verification here and never written to the site.
"""
import argparse
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

TARGET = Path(__file__).resolve().parents[1] / "dist/data/portfolio.json"
IST = timezone(timedelta(hours=5, minutes=30))
FEE_KEYS = ("brokerage", "stt", "exchange_transaction", "sebi", "stamp_duty", "gst")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def session_date(timestamp):
    return datetime.fromtimestamp(timestamp, IST).date().isoformat()


def checked_trade(trade, index):
    """Validate one trade in full. The result is private until redact() has run."""
    day = trade["day"]
    fills = []
    legs = trade["legs"]
    contracts = set()
    types = set()
    for leg in legs:
        symbol, strike, option, expiry = leg["contract"].split()
        contracts.add((symbol, float(strike), expiry))
        if symbol not in ("NIFTY", "BANKNIFTY") or option not in ("CE", "PE"):
            raise ValueError("Unrecognized contract")
        if leg["side"] not in ("BUY", "SELL") or session_date(leg["t"]) != day:
            raise ValueError("Invalid fill")
        types.add(option)
        fills.append(dict(side=leg["side"], time=leg["t"], lots=leg["lots"],
                          units=leg["quantity"], price=leg["price"], charge=leg["fee"],
                          stage={"open": "entry", "close": "exit"}[leg["purpose"]], optionType=option))
    if len(contracts) != 1 or {f["stage"] for f in fills} != {"entry", "exit"}:
        raise ValueError("Expected one strike and expiry per closed trade")
    symbol, strike, expiry = contracts.pop()
    if round(trade["gross"] - trade["fees"], 2) != trade["net"]:
        raise ValueError("Trade does not reconcile")
    out = dict(id=f"{day}-{index}", day=day, underlying=symbol, strike=strike, expiry=expiry,
               optionType=" + ".join(sorted(types)), entry=trade["entry_t"], exit=trade["exit_t"],
               gross=trade["gross"], charges=trade["fees"], fills=fills)
    # Settlement fills sometimes report only the total. Never show a partial breakdown.
    if all(leg.get("charges") for leg in legs):
        fees = {k: sum(leg["charges"][k] for leg in legs) for k in FEE_KEYS}
        if abs(sum(fees.values()) - trade["fees"]) <= .02:
            out["chargeBreakdown"] = fees
    return out


def cents(value):
    return round(value * 100)


def redact(profiles):
    """Reduce verified profiles to what the public site may show.

    A trade's gross P&L and charges together give away its entry and exit value, so both are
    published only as model totals. Charges are rounded to Rs 100 so that comparing two
    successive snapshots does not reveal the charges on a single trade.
    """
    def key(t):
        return t["entry"], t["underlying"], t["strike"], t["optionType"]

    public = []
    for p in profiles:
        trades = sorted(p["trades"], key=lambda t: (t["exit"], t["entry"]))
        nets = [cents(t["gross"]) - cents(t["charges"]) for t in trades]
        charges = round(sum(cents(t["charges"]) for t in trades) / 10000) * 100
        itemised = [t["chargeBreakdown"] for t in trades if t.get("chargeBreakdown")]
        whole = sum(sum(row.values()) for row in itemised)
        per_day = defaultdict(int)
        rows = []
        for t, net in zip(trades, nets, strict=True):
            per_day[t["day"]] += 1
            rows.append(dict(id=f"{t['day']}-{per_day[t['day']]}", day=t["day"],
                             underlying=t["underlying"], net=net / 100))
        public.append({**{k: v for k, v in p.items() if k != "trades"},
                       "totals": dict(gross=round(sum(nets) / 100 + charges, 2), charges=charges,
                                      itemised=len(itemised),
                                      chargeMix={k: round(sum(r[k] for r in itemised) / whole, 3)
                                                 for k in FEE_KEYS} if whole else {}),
                       "trades": rows})
    shared = []
    for i, a in enumerate(profiles):
        for b in profiles[i + 1:]:
            shared.append(dict(a=a["id"], b=b["id"],
                               count=len({key(t) for t in a["trades"]} & {key(t) for t in b["trades"]})))
    return dict(version=3, startingCapital=500000, profiles=public, sharedTrades=shared)


def track_marks(folder, day, opening):
    # Combine every engine at the same instant. Minute highs and lows do not give their order.
    events = defaultdict(dict)
    for engine, (times, values) in read(folder / "ledger" / f"{day}.json")["nav"].items():
        for timestamp, value in zip(times, values, strict=True):
            events[timestamp][engine] = value
    latest = {}
    high = low = opening
    drawdown = 0
    for timestamp in sorted(events):
        latest.update(events[timestamp])
        mark = opening + sum(latest.values())
        high, low = max(high, mark), min(low, mark)
        drawdown = min(drawdown, mark - high)
    return dict(high=round(high, 2), low=round(low, 2), drawdown=round(drawdown, 2))


def profile(folder, name, capital, track=False):
    run = read(folder / "run.json")
    days = run["days"]
    if (run["state"] != "completed" or not days or days != sorted(set(days))
            or run.get("missing_days") or run.get("provisional_days") or run.get("provisional")
            or run["done_days"] != len(days) or run["days_total"] != len(days)):
        raise ValueError(f"Incomplete or provisional run for {name}")
    if track:
        # The package-level rerun flag can persist after official sessions replace paper days.
        if run.get("package") is None or run["label"] != name:
            raise ValueError("Expected the Trident 1 package")
        for day in days:
            row = run["sessions"][day]
            if (row["state"] != "completed" or row["kind"] not in ("track", "official")
                    or not row["content"].startswith("sealed:")):
                raise ValueError(f"Unverified session on {day}")
    else:
        engine = name.lower().replace(" ", "")
        if (run["label"] != f"{name} · plain port" or run["portfolio"]["capital"] != capital
                or run["specs"] != {engine: {"engine": engine, "timing": {}}} or run.get("needs_rerun")):
            raise ValueError(f"Wrong model, capital or replay settings for {name}")

    rows = defaultdict(list)
    for row in read(folder / "series.json"):
        rows[session_date(row["t"])].append(row)
    trades = sorted(read(folder / "trades.json"), key=lambda t: (t["exit_t"], t["entry_t"]))
    if len(set(t["trade_id"] for t in trades)) != len(trades):
        raise ValueError("Duplicate trade")
    grouped = defaultdict(list)
    for t in trades:
        grouped[t["day"]].append(t)
    if set(rows) != set(days) or not set(grouped).issubset(days):
        raise ValueError(f"Invalid day coverage for {name}")
    sessions, total = [], 0
    for day in days:
        net = sum(round(t["net"] * 100) for t in grouped[day])
        total += net
        if total != round(rows[day][-1]["nav"] * 100):
            raise ValueError(f"Closing NAV does not reconcile for {name} on {day}")
        session = {"day": day}
        if track:
            official = run["sessions"][day]
            if net != round(official["net"] * 100) or len(grouped[day]) != official["trades"]:
                raise ValueError(f"Session result mismatch on {day}")
            session["marks"] = track_marks(folder, day, (total - net) / 100)
        sessions.append(session)
    print(f"{name}: {len(days)} sessions through {days[-1]}, {len(trades)} trades, NAV {capital + total/100:.2f}")
    return dict(id="trident" if track else name.lower().replace(" ", "-"),
                name=name, family=name.split()[0], startingCapital=capital, tickReplay=not track,
                sessions=sessions, trades=[checked_trade(t, i) for i, t in enumerate(trades, 1)])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trident1", type=Path)
    parser.add_argument("trident2", type=Path)
    parser.add_argument("kestrel1", type=Path)
    args = parser.parse_args()
    profiles = [profile(args.trident1, "Trident 1", 500000, track=True),
                profile(args.trident2, "Trident 2", 500000),
                profile(args.kestrel1, "Kestrel 1", 1500000)]
    for old in read(TARGET)["profiles"]:
        current = next(p for p in profiles if p["id"] == old["id"])
        old_marks = {s["day"]: s["marks"] for s in old["sessions"] if "marks" in s}
        for session in current["sessions"]:
            old_mark = old_marks.get(session["day"])
            if old_mark and all(abs(old_mark[k] - session["marks"][k]) < .011 for k in old_mark):
                session["marks"] = old_mark  # Retain previously published half-paise rounding.
        days = {s["day"] for s in current["sessions"]}
        if any(s["day"] not in days for s in old["sessions"]):
            raise ValueError("Refusing to drop published sessions")
    output = redact(profiles)
    TARGET.write_text(json.dumps(output, allow_nan=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
