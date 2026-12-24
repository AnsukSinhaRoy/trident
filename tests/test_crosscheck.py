"""The site's statistics and an independent Python calculation must agree."""
import copy
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import verify_archive  # noqa: E402
import set_site_url  # noqa: E402


class PublishedFiles(unittest.TestCase):
    def setUp(self):
        self.research, self.portfolio = verify_archive.load()

    def test_files_are_sound_and_withhold_trade_details(self):
        self.assertEqual(verify_archive.check(self.research, self.portfolio), [])

    def test_a_leaked_field_is_caught(self):
        leaked = copy.deepcopy(self.portfolio)
        leaked["profiles"][0]["trades"][0]["strike"] = 23800
        self.assertTrue(verify_archive.check(self.research, leaked))


@unittest.skipUnless(shutil.which("node"), "Node.js is needed for the comparison")
class CrossCheck(unittest.TestCase):
    def test_every_headline_figure_agrees(self):
        output = subprocess.run(["node", str(ROOT / "tests" / "site_figures.mjs")], capture_output=True, text=True, check=True)
        site, own = json.loads(output.stdout), verify_archive.figures(*verify_archive.load())
        compared = 0

        def compare(a, b, path):
            nonlocal compared
            if isinstance(a, dict):
                self.assertEqual(sorted(a), sorted(b), path)
                for key in a:
                    compare(a[key], b[key], f"{path}/{key}")
                return
            # The resampled share uses different random numbers, so it can only agree closely.
            close = 0.035 if path.endswith("deeper_share") else max(1e-6, abs(a) * 1e-9)
            self.assertAlmostEqual(a, b, delta=close, msg=path)
            compared += 1

        compare(site, own, "")
        self.assertGreaterEqual(compared, 60)


class SiteAddress(unittest.TestCase):
    def test_addresses_are_written_once_and_can_be_changed(self):
        page = (ROOT / "dist" / "research.html").read_text(encoding="utf-8")
        first = set_site_url.with_address(page, "https://one.example/", "research.html")
        second = set_site_url.with_address(first, "https://two.example/", "research.html")
        self.assertIn('content="https://two.example/social-card.png"', second)
        self.assertNotIn("one.example", second)

    def test_only_a_bare_https_address_is_accepted(self):
        self.assertEqual(set_site_url.site_root("https://example.com"), "https://example.com/")
        for bad in ("example.com", "http://example.com", "https://example.com/page", "https://example.com/?a=1"):
            with self.assertRaises(ValueError):
                set_site_url.site_root(bad)


if __name__ == "__main__":
    unittest.main()
