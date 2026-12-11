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

To publish new results, replace `dist/data/portfolio.json` with a reviewed snapshot, retaining the existing schema and including completed sessions even when no trades occur. The observatory recalculates its metrics from the updated records. Verified option expiry dates can optionally be provided as `expiry` (`YYYY-MM-DD`) on trade records to enable days-to-expiry analysis; missing dates are excluded from that analysis.

The homepage shows one closed trade, selected by the latest exit timestamp. When exits tie, the later record in the snapshot wins. Include numeric `strike` and `optionType` (`CE` or `PE`) alongside `expiry` for a complete contract label. The elapsed time runs from the recorded exit, independent of when the snapshot was published.

## Research scope

Trident is an ongoing independent research effort. Its published performance comes from simulations. The project does not manage client funds, solicit investments, provide trading signals or offer investment advice.

## Creator

**Ansuk Sinha Roy** · [LinkedIn](https://www.linkedin.com/in/ansuksinharoy)

## Light-only design

The website uses the paper-inspired light palette exclusively, with its original cinematic dark landing hero and coordinated navy/copper research banners. The mobile navigation dock and creator link remain unchanged. The theme switch and dark-mode styles have been removed. Performance and Methodology share the same compact responsive banner layout. The Methodology introduction has been shortened; the deployment date and execution details remain in the body. The landing animation and existing discoveries are unchanged.

Portfolio data, research calculations and Vercel configuration are unchanged.
