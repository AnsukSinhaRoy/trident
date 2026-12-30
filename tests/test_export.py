"""Checks that the exporter withholds trade details. Run: python -m unittest discover tests"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from export_ticks import redact  # noqa: E402

FEES = dict(brokerage=40, stt=11, exchange_transaction=5.5, sebi=.02, stamp_duty=.28, gst=8.2)


def trade(day, entry, strike, gross):
    return dict(id="x", day=day, underlying="NIFTY", strike=strike, expiry="2026-01-06", optionType="PE",
                entry=entry, exit=entry + 60, gross=gross, charges=65.0, chargeBreakdown=dict(FEES),
                fills=[dict(side="BUY", time=entry, lots=2, units=130, price=63.0, charge=27.3,
                            stage="entry", optionType="PE")])


def profile(name, trades):
    return dict(id=name, name=name, family="F", startingCapital=1, tickReplay=True,
                sessions=[{"day": "2026-01-05"}], trades=trades)


class Redaction(unittest.TestCase):
    def setUp(self):
        first, second = trade("2026-01-05", 200, 23800.0, 500.25), trade("2026-01-05", 100, 23900.0, -90)
        self.out = redact([profile("a", [first, second]), profile("b", [dict(first)])])

    def test_only_day_market_and_net_survive(self):
        for p in self.out["profiles"]:
            for t in p["trades"]:
                self.assertEqual(list(t), ["id", "day", "underlying", "net"])
        text = json.dumps(self.out)
        for word in ("strike", "expiry", "fills", "price", "lots", "23800", "23900"):
            self.assertNotIn(word, text)

    def test_net_is_rounded_and_in_closing_order(self):
        self.assertEqual([t["net"] for t in self.out["profiles"][0]["trades"]], [-200, 400])

    def test_totals_are_rounded_and_reconcile(self):
        totals = self.out["profiles"][0]["totals"]
        self.assertEqual(totals["charges"], 100)
        self.assertAlmostEqual(totals["gross"] - totals["charges"], 200)
        self.assertEqual(totals["itemised"], 2)
        self.assertAlmostEqual(sum(totals["chargeMix"].values()), 1, delta=.004)

    def test_overlap_between_models_is_withheld(self):
        self.assertNotIn("sharedTrades", self.out)

    def test_marks_are_rounded(self):
        p = profile("a", [])
        p["sessions"][0]["marks"] = dict(high=2028.59, low=-9092.91, drawdown=-11121.5)
        marks = redact([p])["profiles"][0]["sessions"][0]["marks"]
        self.assertEqual(marks, dict(high=2000, low=-9100, drawdown=-11100))


if __name__ == "__main__":
    unittest.main()
