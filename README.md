# Trident

An independent research project on automated decision-making in financial markets.

Trident 1 is the first fully automated options trading agent developed as part of this project, focusing on NIFTY and BANK NIFTY options. The research explores how trading decisions can be made under uncertainty, how strategies behave under changing market conditions, and how execution costs and risk affect their performance.

The first agent was deployed on 7 September 2026 for evaluation using live market data and simulated fills.

## The observatory

This repository contains the public research observatory for Trident. It is intended to document the performance of individual agents over time and provide a basis for comparing future iterations.

- **Performance:** Closing NAV, returns, drawdown, trade statistics, daily P&L and sensitivity analysis.
- **Execution:** Tick-level execution assumptions, transaction costs and an interactive ledger with entry and exit fills.
- **Agents:** A directory of research agents, designed to accommodate subsequent versions.

The published results include historical tick replays and real-time simulations. Performance metrics are calculated from the published session and trade records rather than maintained as separate, hard-coded figures.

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
│   ├── about.html             # Research motivation and creator
│   ├── data/portfolio.json    # Published research snapshot
│   ├── metrics.mjs            # Core performance calculations
│   ├── research-metrics.mjs   # Additional empirical analysis
│   └── ...                    # Interface, charts and visualization
├── preview.py
├── Preview Trident.cmd
└── vercel.json
```

To publish new results, replace `dist/data/portfolio.json` with a reviewed version 2 snapshot. Include completed sessions even when no trades occur. The homepage displays the latest recorded session, its total net P&L, and up to four closed trades ordered by exit time.

Add each agent version as a separate entry in `profiles`, with a stable `id`, display `name`, `startingCapital`, `sessions`, and `trades`. Set `family` to group versions in the directory. Optional `description`, `status`, `markets`, and `deployed` fields supply the directory metadata. Existing archives can still supply starting capital at the snapshot level. The original `trident` ID also resolves at `performance.html?agent=trident-1`.

Agent reports link to the shared trade ledger with the selected agent and, when applicable, the session date. The comparison controls appear for agents with shared recorded sessions and a usable starting NAV. Verified `expiry` dates enable days-to-expiry analysis. Use a numeric `strike` and an `optionType` of `CE` or `PE` for complete contract labels.

## Research scope

Trident is an ongoing independent research effort. Its published performance comes from simulations. The project does not manage client funds, solicit investments, provide trading signals or offer investment advice.

## Creator

**Ansuk Sinha Roy** · [LinkedIn](https://www.linkedin.com/in/ansuksinharoy)

## Appearance

The observatory uses a paper-inspired light palette with an animated landing hero and navy research banners.
