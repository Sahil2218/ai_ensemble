# Sahil Shreya Gore's AI Ensembles

**AI Ensembles** — a multi-agent ensemble that plans, builds, tests, reviews and ships
Jira work, visualised as a 3D anime office.

Work flows through the Jira hierarchy — **Epic → Feature → Story → Task** — and five
specialised agent departments do the work in sequence, coordinated by an Orchestrator
and sharing one memory board, with a human approving at the key gates.

## The five departments

| # | Department | Colour | Job |
|---|---|---|---|
| 1 | Product | Blue | Breaks Features into Stories with acceptance criteria |
| 2 | Engineering | Green | Writes the code, opens pull requests |
| 3 | QA | Orange | Runs tests, verifies acceptance criteria, files bug tasks |
| 4 | Review | Purple | Reviews code, scans for security and style issues |
| 5 | DevOps | Red | Runs CI/CD, deploys, monitors after release |

Human approval gates: **plan → merge → production deploy**.

## Architecture

Full architecture document (with diagram):

- [`docs/AI-Ensembles-Architecture.pdf`](docs/AI-Ensembles-Architecture.pdf)
- [`docs/AI-Ensembles-Architecture.md`](docs/AI-Ensembles-Architecture.md) (source)
- [`docs/architecture-diagram.png`](docs/architecture-diagram.png) / `.svg`

## The 3D anime office UI

`index.html` + `style.css` + `app.js` — a static Three.js web app, no build step,
no backend.

- A 3D office with five labelled department zones and small anime-style agent
  characters (two per department, colour-coded).
- **Idle:** agents sit on the couch watching TV — the TV shows a Netflix-style logo.
- **Working:** click **New ticket** (or a ticket in the queue) and the right agent
  gets up, walks to their department desk and starts working — typing animation,
  progress bar, live Jira status. The ticket travels
  Product → Engineering → QA → Review → DevOps, then the agent walks back to the couch.
- Add your own ticket with the form (title + type: Epic / Feature / Story / Task),
  or hit **Reset** to restore the demo queue.
- Drag to rotate the camera, scroll to zoom.

### Run it locally

```bash
# any static server works, e.g.
python3 -m http.server 8000
# then open http://localhost:8000
```

Or just open `index.html` in a browser (the only external dependency is the
Three.js CDN).

### Live demo

The UI is served by GitHub Pages from this repo's `main` branch (once Pages is
enabled): **https://Sahil2218.github.io/sahil-shreya-gores-ai-ensembles/**

## Build steps (roadmap)

1. ✅ Repo + docs + 3D demo UI (this version)
2. Orchestrator skeleton — intake endpoint, ticket state machine, Jira webhook receiver
3. Product department — decomposer + criteria writer agents
4. Engineering department — implementer agent with GitHub tools
5. QA department — test runner + bug-task loop
6. Review department — reviewer + scanners, merge-approval gate
7. DevOps department — CI/CD wiring, staging → production, monitoring
8. Connect the 3D UI to the live backend (real ticket feed)
9. Harden — retries, escalation, metrics, cost tracking, audit log

See the architecture PDF for the full plan.
