# Ceryn

Ceryn is an automated options trading agent for NIFTY and BANK NIFTY. Its models belong to the Trident and Kestrel families.

Trident 1 is the first fully automated options trading agent developed as part of this project, focusing on NIFTY and BANK NIFTY options. The research explores how trading decisions can be made under uncertainty, how strategies behave under changing market conditions, and how execution costs and risk affect their performance.

The first agent was deployed on 7 September 2026 for evaluation using live market data and simulated fills. Trident 1, Trident 2 and Kestrel 1 also have separate five-year NIFTY options backtests from 27 May 2021 through 27 May 2026.

## The observatory

This repository contains the public research observatory for Ceryn. It is intended to document the performance of individual agents over time and provide a basis for comparing future iterations.

- **Performance** includes interactive closing balances, drawdowns, closing NAV comparisons in rupees, annual growth, monthly returns and risk statistics.
- **Execution** describes simulation assumptions and transaction costs. All three tick reports include daily P&L, sensitivity analysis and the interactive ledger.
- **Models** groups versions by family and links separately to one-minute backtests and later tick simulations.
- **Research notes** opens with a one-minute summary of six questions and plain answers, each linked to its evidence. The full notes cover the research question, design principles, model evolution, validation and limitations, six findings from the published archives, and six robustness tests: sampling error, selection, drawdown path luck, fragility, stability through time, and forward plausibility. Each test states its answer first, with the method and its blind spots in an expandable section.

Trident 2 opens by default. The two Trident agents start at ₹5 lakh and Kestrel 1 at ₹15 lakh in each window. Trident 1’s original ₹10 lakh historical run is rebased to ₹5 lakh by retaining every daily rupee change and recalculating all balance-based statistics. No trades were resized or rerun. The five-year report uses daily closing equity after costs, including flat sessions. Each run year starts on 27 May and the last year includes 27 May 2026. Calendar years are also available. The maximum drawdown percentage corresponds to the largest rupee decline from a closing peak. The paper trading overview additionally includes intraday marks.

The repository does not contain the trading engine, proprietary strategy logic, market-data acquisition infrastructure or raw tick datasets. The animated decision-engine visualization is illustrative.

## Running locally

The observatory is built with HTML, CSS and vanilla JavaScript, with no external framework, backend or build step.

With Python 3 installed, run the following from the repository root:

```bash
python preview.py
```

Alternatively, run `python -m http.server 8000 --bind 127.0.0.1 --directory dist` and open `http://localhost:8000` in a browser. On Windows, `Preview Trident.cmd` can also be used.

## Deployment

The included `vercel.json` configures Vercel to serve the static `dist/` directory. Import the GitHub repository into Vercel, use the repository root, and deploy with the supplied configuration. No install or build command is needed.

## Repository structure

```text
trident/
├── dist/
│   ├── index.html             # Overview and agent directory
│   ├── performance.html       # Empirical performance analysis
│   ├── execution.html         # Execution methodology and trade ledger
│   ├── research.html          # Research notes: reasoning, validation and findings
│   ├── about.html             # Research motivation and creator
│   ├── data/portfolio.json    # Redacted trade results for all models
│   ├── data/research.json     # Five-year backtest summaries and daily closes
│   ├── research.mjs           # Daily and periodic account statistics
│   ├── metrics.mjs            # Core performance calculations
│   ├── research-metrics.mjs   # Additional empirical analysis
│   ├── notes-metrics.mjs      # Statistics behind the research notes
│   ├── robustness.mjs         # Bootstrap, deflated Sharpe, Newey–West and fragility tests
│   ├── notes-charts.mjs       # Interval and line charts for the notes
│   └── ...                    # Interface, charts and visualization
├── preview.py
├── Preview Trident.cmd
└── vercel.json
```

To refresh the three tick ledgers, run `python tools/export_ticks.py TRIDENT_1_TRACK TRIDENT_2_REPLAY KESTREL_1_REPLAY` with the completed source directories. The exporter verifies the Trident 1 package sessions, replay settings, coverage and each daily close before writing `dist/data/portfolio.json`. This snapshot supplies both the charts and the ledger. Include completed sessions even when no trades occur. The homepage displays the latest recorded session, its total net P&L, and the net result of up to four closed trades, latest first.

The exporter reads full trade records to verify them, then publishes only each trade's date, market and net result. Contracts, sizes, prices, times and per-trade charges are withheld because together they would describe the strategy. Gross P&L and charges appear as model totals, with charges rounded to ₹100 so that two successive snapshots do not reveal the charges on a single trade. Never commit an unredacted export: this repository is public.

Add each agent version as a separate entry in `profiles`, with a stable `id`, display `name`, `startingCapital`, `sessions`, `totals`, and `trades`. Set `family` to group versions in the directory. Optional `description`, `status`, `markets`, and `deployed` fields supply the directory metadata. Existing archives can still supply starting capital at the snapshot level. The original `trident` ID also resolves at `performance.html?agent=trident-1`.

Use `performance.html?agent=trident-2&compare=family` for a side-by-side comparison on shared sessions. Use `performance.html?agent=trident-2` for a historical report and append `&view=ticks` for its separate tick simulation. Only agents with published trades expose a ledger.

## Historical data refresh

Run `python tools/export_research.py --help` for the required directory order. Supply the three completed one-minute run directories. The exporter checks capital, dates, status and closing balances, then writes only agent identities, daily account closes and summary figures to `dist/data/research.json`. Store all source directories outside this repository. Routine ledger updates do not require this export.

Run `node --test tests/research.test.mjs tests/notes.test.mjs tests/robustness.test.mjs` and `python -m unittest discover tests` to check the published figures, redaction, export format and research-note statistics. When replacing historical data, verify updated expectations against the source overview.

### Returns on fixed capital

In the backtests, position sizes do not grow with the balance, so profits are in effect withdrawn rather than reinvested. Alongside CAGR on the growing balance, the site therefore reports each May-to-May year's P&L divided by the original starting capital (₹5 lakh for Trident, ₹15 lakh for Kestrel) and the simple average of those five years, as a fund that pays out its profits would. Drawdown is also shown against starting capital so that both figures use the same denominator. `fixedCapitalYears` in `dist/research.mjs` computes these. A test checks that backtest daily P&L does not scale with the balance. If a future export compounds position sizes, that test fails, and the fixed-capital figures should be withdrawn.

## Research notes

`research.html` is written to show the work behind the results without disclosing strategy logic. Its narrative describes markets traded and measured outcomes. Position sizes, holding times and exit levels are left out: trade results are scaled by each model's average loss rather than by premium, and the published archive contains no contract or timing details. The robustness tests use only daily net P&L. Resampling uses a fixed seed, so every visitor sees the same figures for the same archive. The statistics are tested against synthetic data with known answers.

Every figure on the page, and the three figures in the homepage teaser, is recomputed from `portfolio.json` and `research.json` on load, so the notes stay current when the ledgers are refreshed. Review the narrative sentences when a new model is added or when the findings change direction.

## Research scope

Ceryn is an ongoing independent research effort. Its published performance comes from simulations. The project does not manage client funds, solicit investments, provide trading signals or offer investment advice.

## Creator

**Ansuk Sinha Roy** · [LinkedIn](https://www.linkedin.com/in/ansuksinharoy)

## Appearance

The observatory uses a paper-inspired light palette with an animated landing hero and navy research banners.
