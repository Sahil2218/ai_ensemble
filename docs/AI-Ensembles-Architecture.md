# AI Ensembles — System Architecture

**Project:** Sahil Shreya Gore's AI Ensembles
**Repository:** https://github.com/Sahil2218/sahil-shreya-gores-ai-ensembles
**Version:** 1.0 — 30 December 2026
**Status:** Architecture approved; v1 implementation is the 3D demo UI in this repo.

---

## 1. Overview

AI Ensembles is a multi-agent system that plans, builds, tests, reviews and ships
software work tracked in Jira. Instead of one general-purpose agent doing everything,
an *ensemble* of specialised agents is organised into five departments, coordinated by
an Orchestrator and sharing one memory board. Work flows through the Jira hierarchy —

**Epic → Feature → Story → Task**

— and every state change is written back to Jira and GitHub automatically, with a human
approving at the key gates.

Design goals:

- **Specialisation over generality** — each agent is good at one job, with its own
  tools, prompts and quality bar.
- **Visible work** — every ticket's journey is observable in real time (the 3D office
  UI in this repo is the visualisation layer).
- **Human in control** — agents propose; humans approve merges, releases and scope
  changes.
- **Cheap to run, easy to extend** — departments are independent services; a new
  department is a new agent team, not a rewrite.

## 2. System context

| Actor / system | Role |
|---|---|
| Product owner / Sahil | Creates Epics and Features in Jira; approves plans and releases |
| Jira Cloud | Source of truth for work items and their status |
| GitHub | Source of truth for code: branches, pull requests, CI |
| AI Ensembles | The ensemble: Orchestrator + five departments + shared memory |
| 3D Office UI | Live visualisation and control panel (static web app) |
| CI (GitHub Actions) | Runs tests and builds on every PR |
| Chat / notifications | Status updates (Slack / email) on ticket movement |

## 3. Architecture diagram

![AI Ensembles architecture](architecture-diagram.png)

*Figure 1 — Work enters from Jira, the Orchestrator routes it through the five
departments in sequence, the shared memory board keeps every agent in sync, and
results land back in Jira and GitHub.*

## 4. Components

### 4.1 Orchestrator (the manager agent)

The single entry point for all work. Responsibilities:

- Receives Jira webhooks (issue created / updated) and new tickets from the UI.
- Triages: classifies the item (Epic / Feature / Story / Task), estimates size, and
  detects duplicates or missing information.
- Decomposes Epics and Features into Stories, and Stories into Tasks, handing each
  to the right department in the right order.
- Tracks every ticket's state machine and enforces the pipeline order:
  `Product → Engineering → QA → Review → DevOps → Done`.
- Retries failed steps (max 3 attempts), then escalates to a human.
- Owns the shared memory board (writes decisions, reads context for every handoff).

Tools: Jira REST API, GitHub REST API, ticket state store, notification service.

### 4.2 Shared memory / blackboard

The single source of context for the whole ensemble. Not a database the agents
query blindly — a structured board with:

- **Ticket context** — the ticket, its parent Epic/Feature, acceptance criteria,
  linked PRs and test reports.
- **Decisions log** — every decision an agent made, with its reasoning, so later
  agents (and humans) can audit it.
- **Working notes** — code pointers, gotchas, conventions discovered while working.
- **Approvals** — who approved what, and when.

Implementation: a small document store (Postgres + pgvector for semantic recall in
v2; a JSON store is enough for v1). Every handoff between departments passes
through the board, never agent-to-agent directly — this keeps departments
decoupled and makes the whole run replayable.

### 4.3 The five departments

#### Department 1 — Product (blue)

| | |
|---|---|
| **Agents** | Story Decomposer, Acceptance Criteria Writer, Scope Guard |
| **Job** | Turn a Feature into well-formed Stories with acceptance criteria; keep scope from creeping. |
| **Tools** | Jira API, product docs / wiki search, past-ticket recall |
| **Inputs** | Feature or Epic from the Orchestrator |
| **Outputs** | Stories with title, description, acceptance criteria, story points; Jira status → "Ready for Dev" |
| **Quality gate** | Every Story must have testable acceptance criteria; no Story without a parent Feature. |

#### Department 2 — Engineering (green)

| | |
|---|---|
| **Agents** | Implementer, Test Author, Refactorer |
| **Job** | Implement the Story in code, following repo conventions; open a pull request. |
| **Tools** | GitHub API, code search, file editor, terminal (build/test), CI status |
| **Inputs** | Story + acceptance criteria + repo context from the board |
| **Outputs** | Branch + PR linked to the Jira Story; unit tests; Jira status → "In Review" |
| **Quality gate** | Code builds clean; new tests pass; no secrets or credentials in code. |

#### Department 3 — QA (orange)

| | |
|---|---|
| **Agents** | Test Runner, Edge-Case Hunter, Bug Reporter |
| **Job** | Verify the PR against the acceptance criteria; hunt edge cases; report failures as Jira Tasks. |
| **Tools** | Test runner, browser automation, API client, Jira API |
| **Inputs** | PR + acceptance criteria |
| **Outputs** | Test report on the board; pass → forward to Review; fail → Bug Tasks back to Engineering; Jira status → "In QA" / "Failed QA" |
| **Quality gate** | All acceptance criteria demonstrably met; no failing tests. |

#### Department 4 — Review (purple)

| | |
|---|---|
| **Agents** | Code Reviewer, Security Scanner, Standards Checker |
| **Job** | Review the PR for correctness, security and style; approve or request changes. |
| **Tools** | GitHub PR review API, static analysis, dependency scanner |
| **Inputs** | PR + test report + board context |
| **Outputs** | Review comments / approval; Jira status → "Approved" or "Changes Requested" |
| **Quality gate** | Two signals required: automated checks green + agent approval; a human approves the merge (human-in-the-loop gate). |

#### Department 5 — DevOps (red)

| | |
|---|---|
| **Agents** | Release Manager, Deployer, Monitor |
| **Job** | Merge, run CI/CD, deploy to staging then production, watch health after release. |
| **Tools** | GitHub Actions, deployment pipeline, logs/metrics, feature flags |
| **Inputs** | Approved PR |
| **Outputs** | Deployed release, release notes linked to the Jira Feature; Jira status → "Done"; rollback if health checks fail |
| **Quality gate** | Staging health checks pass before production; production deploy needs human approval (human-in-the-loop gate). |

## 5. End-to-end workflow

1. **Intake** — A Feature is created in Jira (or via the 3D UI). The Jira webhook
   reaches the Orchestrator.
2. **Triage** — The Orchestrator classifies the item, checks it has enough detail,
   and asks the human for anything missing.
3. **Product** — The Feature is decomposed into Stories with acceptance criteria.
   The human approves the plan.
4. **Engineering** — Each Story is implemented on its own branch; a PR is opened
   and linked to the Story.
5. **QA** — Tests run; acceptance criteria are verified. Failures loop back to
   Engineering as Bug Tasks (max 3 loops, then human escalation).
6. **Review** — The PR is reviewed; security and style checks run. The human
   approves the merge.
7. **DevOps** — CI/CD deploys to staging, health checks run, then production
   (human-approved). Release notes are written back to Jira.
8. **Close** — The Story and its parent Feature are marked Done in Jira; the full
   run is stored on the board for audit and learning.

```
Jira Feature ──▶ Triage ──▶ Product ──▶ Engineering ──▶ QA ──▶ Review ──▶ DevOps ──▶ Done
                 (human)    (approve)     (PR)        (tests)  (approve   (deploy)
                                                              merge)
```

## 6. Jira integration

- **Inbound:** Jira webhooks (`jira:issue_created`, `jira:issue_updated`) → the
  Orchestrator's intake endpoint.
- **Outbound:** The Orchestrator updates issue status, adds comments (test reports,
  PR links, release notes) and creates sub-tasks (Bug Tasks from QA) via the Jira
  REST API using a dedicated service account.
- **Mapping:** Jira issue types map 1:1 to ensemble concepts — Epic, Feature
  (custom "Feature" type or Epic child), Story, Task. Statuses used: Backlog →
  Ready for Dev → In Development → In QA → In Review → Ready to Deploy →
  Done. Custom fields carry the PR URL and the department currently owning the
  ticket.

## 7. GitHub integration

- One branch per Story (`ensemble/<story-key>-<slug>`), PRs linked to Jira via the
  Story key in the branch name and PR body.
- GitHub Actions runs lint, tests and build on every PR; results are posted to the
  board and to Jira.
- Merges are squash merges after human approval; release tags follow the Feature
  version.
- The 3D UI and this document live in this repository; the UI is served by
  GitHub Pages.

## 8. Human-in-the-loop gates

Agents never do these things alone:

1. **Plan approval** — the Story breakdown of a Feature.
2. **Merge approval** — merging any PR into the main branch.
3. **Production deploy** — shipping to production.
4. **Scope change** — anything that changes a Feature's acceptance criteria.
5. **Escalation** — any step that fails 3 times, or any QA loop that cycles twice.

Humans approve from Jira (a comment / status change) or from the 3D UI.

## 9. Observability

- **Live board (3D UI)** — where every ticket is, which agent holds it, and what
  each agent is doing right now.
- **Run log** — every agent action, tool call and decision, with timestamps,
  stored per ticket on the board.
- **Metrics** — cycle time per department, QA loop count, human-gate wait time,
  cost per ticket (model tokens), failure rate.
- **Alerts** — a ticket stuck in one department longer than its budget, or any
  escalation, notifies the human immediately.

## 10. Data model (v1)

- **Ticket** — id, jira key, type (Epic/Feature/Story/Task), title, status,
  department, assignee agent, parent key, PR URL, acceptance criteria.
- **Run** — id, ticket id, department, agent, started/finished, outcome, notes.
- **Decision** — id, run id, text, reasoning, timestamp.
- **Approval** — id, gate, ticket id, approver, decision, timestamp.

## 11. Technology choices (v1)

| Layer | Choice | Why |
|---|---|---|
| Agent runtime | Python + LangChain/LangGraph (or plain functions) | Fast to build, easy to swap models |
| Models | Any OpenAI/Anthropic/local model per department | Different departments need different strengths |
| Orchestration | State machine in the Orchestrator + event queue | Deterministic pipeline, easy to audit |
| Memory board | JSON store in v1, Postgres + pgvector in v2 | v1 needs no infrastructure |
| Jira / GitHub | Official REST APIs + webhooks | No extra services |
| Visualisation | Three.js static site on GitHub Pages | Zero backend, runs anywhere |
| CI | GitHub Actions | Already where the code lives |

## 12. Build steps

1. **Repo + docs (done in v1)** — this repository, the architecture document,
   and the 3D demo UI on GitHub Pages.
2. **Orchestrator skeleton** — intake endpoint, ticket state machine, Jira webhook
   receiver, board (JSON store).
3. **Product department** — decomposer + criteria writer agents; plan-approval gate.
4. **Engineering department** — implementer agent with GitHub tools; PR creation.
5. **QA department** — test runner + bug-task loop.
6. **Review department** — reviewer + scanners; merge-approval gate.
7. **DevOps department** — CI/CD wiring, staging → production, monitoring.
8. **Connect the 3D UI to the live backend** — replace the demo queue with the
   real ticket feed (WebSocket/SSE).
9. **Harden** — retries, escalation, metrics, cost tracking, audit log.

## 13. Risks and mitigations

| Risk | Mitigation |
|---|---|
| An agent loops or burns tokens on a stuck ticket | Per-step attempt caps, cost budget per ticket, escalation to human |
| Bad code merged | Tests + review gate + human merge approval; never auto-merge |
| Jira/GitHub drift (statuses out of sync) | Single writer (the Orchestrator) for status changes; nightly reconciliation job |
| Hallucinated acceptance criteria | Criteria must quote the Feature text; human approves the plan |
| Secrets in code or logs | Scanner in Review; secrets never written to the board |

## 14. What is in this repository

- `index.html`, `style.css`, `app.js` — the 3D anime office UI (Three.js).
- `docs/AI-Ensembles-Architecture.md` — this document (source).
- `docs/AI-Ensembles-Architecture.pdf` — this document as PDF.
- `docs/architecture-diagram.png` / `.svg` — the architecture diagram.
- `README.md` — project overview and how to run the UI.

---

*Built for Sahil — AI Ensembles, v1.0, 30 December 2026.*
