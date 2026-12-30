# AI Ensembles — System Architecture

**Project:** Sahil Shreya Gore's AI Ensembles
**Repository:** https://github.com/Sahil2218/sahil-shreya-gores-ai-ensembles
**Version:** 1.2 — 30 December 2026
**Status:** Architecture approved; v1 implementation is the 3D demo UI in this repo.
v1.2 adds the central cinema, the "At my desk, Sir" dispatch, live counters,
click-to-inspect terminals and the Terminal view / Mission Control mode.

---

## 1. Overview

AI Ensembles is a multi-agent system that plans, builds, tests, reviews and ships
software work tracked in Jira. Instead of one general-purpose agent doing everything,
an *ensemble* of specialised agents is organised into five departments, coordinated by
an Orchestrator and sharing one memory board. Work flows through the Jira hierarchy —

**Epic → Feature → Story → Task**

— and every state change is written back to Jira and GitHub automatically, with a human
approving at the key gates.

The ensemble works in a **star office**: the five departments sit in five
compartments arranged as the points of a star (72 degrees apart) around a central
**cinema** — a big screen with 3 rows × 5 red seats, where all 15 agents sit and
watch when idle. No department is "first in line" — every compartment has equal,
short radial access to the cinema and to the central hub. Each of the 15 agents has **their own workstation**
inside their department's compartment — own desk, own computer (monitor + keyboard)
and own terminal — and works standalone on their own machine. Agents talk to each
other over a **message bus**: direct messages for handoffs, questions and
confirmations, while durable state lives on the shared memory board.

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
| AI Ensembles | The ensemble: Orchestrator + five departments + shared memory + message bus |
| 3D Office UI | Live visualisation and control panel (static web app) |
| CI (GitHub Actions) | Runs tests and builds on every PR |
| Chat / notifications | Status updates (Slack / email) on ticket movement |

## 3. Architecture diagram

![AI Ensembles architecture](architecture-diagram.png)

*Figure 1 — Work enters from Jira into the central hub (Orchestrator, message bus
and shared memory board). The five departments sit as the five points of a star
around the hub, tickets flow around the ring Product → Engineering → QA → Review →
DevOps, and results land back in Jira and GitHub. Agents message each other over the
bus and sit in the central cinema when idle. Live counters show how many agents are
working, watching the film and how many tickets are queued; the Terminal view
(Mission Control) shows all 15 terminals at once.*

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
- Sits on the message bus: routes handoffs, receives alerts and escalations, and
  broadcasts ticket assignments.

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
v2; a JSON store is enough for v1). The board is the **durable shared state**: every
handoff between departments writes its state here first, so the whole run is
replayable even if a message is lost. Direct agent-to-agent coordination, by
contrast, happens over the message bus (see §6) — the board is where things are
remembered, the bus is how agents talk.

### 4.3 The five departments

Each department is a team of 3 named agents who work one ticket at a time. The
roster is fixed:

- **Product** — Mira, Yuna, Theo
- **Engineering** — Kenji, Arjun, Zara
- **QA** — Aiko, Priya, Leo
- **Review** — Ren, Meera, Anaya
- **DevOps** — Sora, Kabir, Nina

#### Department 1 — Product (blue)

| | |
|---|---|
| **Agents** | Mira, Yuna, Theo — Story Decomposer, Acceptance Criteria Writer, Scope Guard |
| **Workstations** | 3 — one per agent (own desk, own computer + terminal) |
| **Job** | Turn a Feature into well-formed Stories with acceptance criteria; keep scope from creeping. |
| **Tools** | Jira API, product docs / wiki search, past-ticket recall |
| **Inputs** | Feature or Epic from the Orchestrator |
| **Outputs** | Stories with title, description, acceptance criteria, story points; Jira status → "Ready for Dev" |
| **Quality gate** | Every Story must have testable acceptance criteria; no Story without a parent Feature. |

#### Department 2 — Engineering (green)

| | |
|---|---|
| **Agents** | Kenji, Arjun, Zara — Implementer, Test Author, Refactorer |
| **Workstations** | 3 — one per agent (own desk, own computer + terminal) |
| **Job** | Implement the Story in code, following repo conventions; open a pull request. |
| **Tools** | GitHub API, code search, file editor, terminal (build/test), CI status |
| **Inputs** | Story + acceptance criteria + repo context from the board |
| **Outputs** | Branch + PR linked to the Jira Story; unit tests; Jira status → "In Review" |
| **Quality gate** | Code builds clean; new tests pass; no secrets or credentials in code. |

#### Department 3 — QA (orange)

| | |
|---|---|
| **Agents** | Aiko, Priya, Leo — Test Runner, Edge-Case Hunter, Bug Reporter |
| **Workstations** | 3 — one per agent (own desk, own computer + terminal) |
| **Job** | Verify the PR against the acceptance criteria; hunt edge cases; report failures as Jira Tasks. |
| **Tools** | Test runner, browser automation, API client, Jira API |
| **Inputs** | PR + acceptance criteria |
| **Outputs** | Test report on the board; pass → forward to Review; fail → Bug Tasks back to Engineering; Jira status → "In QA" / "Failed QA" |
| **Quality gate** | All acceptance criteria demonstrably met; no failing tests. |

#### Department 4 — Review (purple)

| | |
|---|---|
| **Agents** | Ren, Meera, Anaya — Code Reviewer, Security Scanner, Standards Checker |
| **Workstations** | 3 — one per agent (own desk, own computer + terminal) |
| **Job** | Review the PR for correctness, security and style; approve or request changes. |
| **Tools** | GitHub PR review API, static analysis, dependency scanner |
| **Inputs** | PR + test report + board context |
| **Outputs** | Review comments / approval; Jira status → "Approved" or "Changes Requested" |
| **Quality gate** | Two signals required: automated checks green + agent approval; a human approves the merge (human-in-the-loop gate). |

#### Department 5 — DevOps (red)

| | |
|---|---|
| **Agents** | Sora, Kabir, Nina — Release Manager, Deployer, Monitor |
| **Workstations** | 3 — one per agent (own desk, own computer + terminal) |
| **Job** | Merge, run CI/CD, deploy to staging then production, watch health after release. |
| **Tools** | GitHub Actions, deployment pipeline, logs/metrics, feature flags |
| **Inputs** | Approved PR |
| **Outputs** | Deployed release, release notes linked to the Jira Feature; Jira status → "Done"; rollback if health checks fail |
| **Quality gate** | Staging health checks pass before production; production deploy needs human approval (human-in-the-loop gate). |

## 5. Per-agent workstations & terminals

Every one of the 15 agents has **their own workstation** inside their department's
compartment — no shared machines, no hot-desking:

- **Own desk** — the agent's place in the compartment, beside their two teammates.
- **Own computer** — monitor + keyboard, with the agent's own tools, prompts and
  local checkout.
- **Own terminal** — the agent runs builds, tests and commands in their own
  terminal session.

Agents work **standalone on their own machines**. A ticket is owned by one agent at
a time, and that agent does the work on their own terminal. When a ticket's 3-agent
team is active, the three agents work **side by side**, each on their own terminal —
they coordinate by messaging each other and by writing to the board, never by
sharing a screen or a keyboard.

Why one workstation per agent:

- **No contention** — an agent never waits for a machine, a terminal or a build.
- **Clear ownership** — one agent, one terminal, one ticket at a time; the run log
  can say exactly who ran what, where.
- **Parallel work** — the three agents in a department can work three tickets (or
  three parts of one ticket) at once, each on their own machine.
- **Private working state stays private** — scratch notes, local checkouts and
  in-progress edits live on the agent's own machine; only finished, durable state
  goes to the shared memory board (§4.2).

When an agent has no ticket, they leave their workstation and take their cinema
seat (§7.1) — the workstation stays theirs, waiting for the next ticket.

## 6. Inter-agent messaging bus

Agents talk to each other over a **message bus** — the ephemeral coordination
channel of the ensemble. Any agent can send a direct message to any other agent
(same department or across departments), and the Orchestrator is on the bus too,
routing assignments and receiving escalations.

### 6.1 Message envelope

Every message is a JSON envelope:

```json
{
  "id": "msg-20261230-0042",
  "from": "kenji",
  "to": "aiko",
  "ticket": "AI-123",
  "type": "handoff",
  "body": "PR #58 ready for QA — branch ensemble/AI-123-auth-refresh.",
  "ts": "2026-12-30T10:15:00Z"
}
```

| Field | Meaning |
|---|---|
| `id` | Unique message id — used to dedupe deliveries (see §6.4) |
| `from` | Sending agent (lowercase agent name, e.g. `kenji`, or `orchestrator`) |
| `to` | Receiving agent, or a department (`qa`) for a department-wide message |
| `ticket` | The Jira ticket the message is about |
| `type` | One of the four message types below |
| `body` | The message content — short, plain text (a pointer, not the payload) |
| `ts` | UTC timestamp the message was sent |

The body carries a **pointer, not the payload**: the actual work (code, test
report, acceptance criteria) lives on the shared memory board or in GitHub/Jira;
the message just says "it's ready, here's where to look".

### 6.2 Message types

| Type | Used for | Example |
|---|---|---|
| `handoff` | Passing a ticket to the next agent/department | Kenji → Aiko: "PR ready for QA" |
| `question` | Asking another agent for information or a decision | Priya → Kenji: "Does this endpoint need auth?" |
| `confirmation` | Acknowledging receipt or confirming a fact | Aiko → Kenji: "QA passed, forwarding to Review" |
| `alert` | Urgent notice — a failure, a blocker, an escalation | Leo → Orchestrator: "QA looped twice on AI-123" |

### 6.3 Handoff protocol

A handoff is the most important message in the system — it is how a ticket moves
between departments. The protocol is:

1. **Write first, then tell** — the sending agent writes the durable state to the
   shared memory board (what was done, where the PR is, the test report) *before*
   sending the handoff message.
2. **Send the handoff** — a `handoff` message on the bus, addressed to the
   receiving agent (or their department), naming the ticket.
3. **Acknowledge** — the receiver reads the board state, then replies with a
   `confirmation`. Until the ack arrives, the ticket is still the sender's
   responsibility.
4. **Retry, then escalate** — if no ack arrives, the sender retries (max 3
   attempts, with back-off). After 3 failed attempts the sender sends an `alert`
   to the Orchestrator, which escalates to a human.

A question works the same way at smaller scale: ask, wait for the answer, retry
once, then escalate to the Orchestrator instead of blocking the ticket forever.

### 6.4 Bus vs shared memory board

| | Message bus | Shared memory board |
|---|---|---|
| **What it is** | Ephemeral coordination channel | Durable shared state |
| **What flows** | Short direct messages (handoffs, questions, confirmations, alerts) | Ticket context, decisions, working notes, approvals |
| **Lifetime** | Delivered and forgotten (logged to the run log for audit) | Kept for the life of the ticket and beyond |
| **If it is lost** | Redelivered (at-least-once) or re-asked | Nothing is lost — the board is the record |
| **Who reads it** | The addressed agent(s) | Any agent, any time |

Rule of thumb: **if another agent needs to find it later, it goes on the board;
if another agent needs to act on it now, it goes on the bus.** A handoff does
both — state on the board, nudge on the bus.

### 6.5 Delivery and ordering

- **At-least-once delivery with acknowledgements** — every message is delivered
  at least once; the receiver acks, and the sender retries until it gets one.
  Because a message can arrive twice, receivers **dedupe by `id`** — a message
  id already seen is ignored, so a retried handoff never moves a ticket twice.
- **Ordered per ticket** — messages about the same ticket are delivered in the
  order they were sent (per-ticket FIFO, via a per-ticket sequence number). A
  `confirmation` for a handoff can never overtake the handoff itself. Messages
  about *different* tickets are independent and may arrive in any order.
- **No global ordering** — the bus does not promise one total order across all
  tickets; the board is the single source of truth for "what is the current state
  of this ticket".

## 7. The star-topology office — now a cinema

The office is a **star**: five department compartments arranged as the five points
of a star — 72 degrees apart — around a central cinema.

```
              Product
                ★
        DevOps       Engineering
           ★             ★
           ┌───────────────┐
           │   🎬 CINEMA   │
           │  big screen   │
           │ 3 rows × 5 red│
           │     seats     │
           └───────────────┘
           ★             ★
        Review           QA
```

### 7.1 The central cinema

At the centre of the star is the cinema — a big screen at the front showing a
light animated scene (a sunset sky with drifting clouds and rolling hills, plus an
"AI ENSEMBLES — now showing" title card), and **3 rows × 5 red seats** facing it:
exactly one seat for each of the 15 agents. It is where **all 15 agents sit and
watch when idle**: between tickets, while waiting on a human gate, or while a CI
run finishes. The cinema is shared, neutral ground — it belongs to no department,
so an agent from Product and an agent from DevOps end up in neighbouring seats,
which is where the cross-department questions that never needed a formal message
get asked. The lighting stays the normal office lighting — the cinema is a seating
layout, not a darkened theatre.

### 7.2 The compartment model

Each department lives in its own **compartment** — one point of the star:

- **Self-contained** — a compartment holds its department's 3 workstations
  (§5), its tools and its whiteboard. Work happens inside the compartment.
- **One boundary** — a ticket enters a compartment via the bus (a handoff
  message) and leaves the same way. Nothing else crosses the boundary.
- **Equal, short radial access** — every compartment is the same short distance
  from the central cinema and from the hub. No department is "first in line";
  Product is no closer to the centre than DevOps, and no ticket has to travel
  through one department's space to reach another's.

### 7.3 Why a star, not a line

The pipeline is still `Product → Engineering → QA → Review → DevOps` — but
that is a *logical* order, not a corridor. In a line office, the first department
is closest to the door and the last is furthest away, and a ticket physically
queues through each room in turn. In the star, the ticket's journey runs
**around the ring** (or through the central hub on the bus), and every department
is equidistant from the centre. The layout encodes the design rule: **no
department is privileged by position** — each one is one hop from the hub, one
hop from the cinema, and one handoff from its neighbours.

In the 3D UI in this repo, the office is drawn this way: five compartments at the
star points, the cinema at the centre, and tickets moving around the ring.

### 7.4 Dispatch: "At my desk, Sir"

When a ticket starts, the working team is dispatched from the cinema to their
workstations. The three agents of the stage's department **stand up from their
cinema seats with a speech bubble saying "At my desk, Sir"**, walk to their own
workstations — each taking a slightly offset lane, so the team walks side by side
instead of through each other — and sit down at their own terminals to work. The
bubble lingers a moment after they sit, then disappears. When the stage finishes,
the team walks back to their cinema seats and the film resumes. Agents who are
not on the ticket stay in their seats the whole time, watching.

The dispatch is the visible form of a handoff (§6.3): the Orchestrator assigns
the ticket, the team lead's bubble is the acknowledgement, and the walk to the
desk is the team taking ownership of the stage.

### 7.5 Live counters

At the top of the side panel, three counters show the live state of the office,
driven by the real agent and queue state — never by a timer:

- **N working now** — agents currently on a ticket (walking to a desk or working
  at one).
- **N watching the film** — agents idle in their cinema seats.
- **N drafts for you** — tickets queued and waiting to start.

Working + watching always equals 15 — every agent is either on a ticket or in a
cinema seat — and the drafts counter is the length of the ticket queue. The
counters are the at-a-glance answer to "what is the ensemble doing right now",
and they move the moment a ticket starts, a stage finishes, or a ticket is added
to the queue.

## 8. End-to-end workflow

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

## 9. Jira integration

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

## 10. GitHub integration

- One branch per Story (`ensemble/<story-key>-<slug>`), PRs linked to Jira via the
  Story key in the branch name and PR body.
- GitHub Actions runs lint, tests and build on every PR; results are posted to the
  board and to Jira.
- Merges are squash merges after human approval; release tags follow the Feature
  version.
- The 3D UI and this document live in this repository; the UI is served by
  GitHub Pages.

## 11. Human-in-the-loop gates

Agents never do these things alone:

1. **Plan approval** — the Story breakdown of a Feature.
2. **Merge approval** — merging any PR into the main branch.
3. **Production deploy** — shipping to production.
4. **Scope change** — anything that changes a Feature's acceptance criteria.
5. **Escalation** — any step that fails 3 times, or any QA loop that cycles twice.

Humans approve from Jira (a comment / status change) or from the 3D UI.

## 12. Observability

- **Live board (3D UI)** — where every ticket is, which agent holds it, and what
  each agent is doing right now.
- **Live counters** — working now / watching the film / drafts for you, driven by
  real agent and queue state (§7.5).
- **Click-to-inspect terminals and Terminal view** — every agent's terminal can be
  opened live, and Mission Control shows all 15 at once (§13).
- **Run log** — every agent action, tool call and decision, with timestamps,
  stored per ticket on the board. Bus messages are logged here too, for audit.
- **Metrics** — cycle time per department, QA loop count, human-gate wait time,
  cost per ticket (model tokens), failure rate.
- **Alerts** — a ticket stuck in one department longer than its budget, or any
  escalation, notifies the human immediately.

## 13. Inspecting agents: click-to-inspect terminals and Terminal view

The 3D office is not just a picture of the ensemble — every agent's terminal can
be opened and watched live, in two ways.

### 13.1 Click an agent to see their terminal

Clicking any agent in the 3D scene — or their row in the agent list — opens that
agent's **terminal overlay**:

- **Prompt** — the agent's own shell prompt, e.g. `mira@product:~$`.
- **Current task** — the ticket they are working on (if any) and what they are
  doing right now.
- **Live scrolling log** — the agent's own terminal log, appended in real time
  as they work: commands run, builds, test results, and stage progress. Idle
  agents show watching lines instead, e.g. "watching the film 🍿 — waiting for
  the next ticket".
- **Recent messages** — the agent's latest messages to and from other agents on
  the bus, with timestamps.

A drag that rotates the camera is not a click — only a press-and-release in almost
the same spot opens a terminal. Clicking empty space, or pressing Esc, closes the
overlay.

### 13.2 Terminal view / Mission Control mode

The **"Terminal view"** button switches the UI from the 3D office to a
node-graph / grid of **all 15 terminal panes** — 5 departments × 3 agents — the
Mission Control mode:

- Each pane is labelled with the agent's **name and department** and shows that
  agent's **live scrolling log** (the last few lines).
- **Lines show coordination**: within each department the three terminals are
  linked in a chain, and the five department leads are linked across
  departments, so the graph reads as one connected team rather than 15 isolated
  screens.
- **Clicking a pane zooms into that agent's full terminal** — the same overlay
  as §13.1, with the prompt, current task, full log and recent messages.
- The **"← Back to 3D office"** button returns to the 3D office view.

Logs are live and tied to the ticket flow: while a stage runs, the working team's
panes log what each agent is doing at that stage and the messages they send each
other; when a stage finishes and the team walks back to the cinema, their panes
go back to watching lines. Mission Control is the fastest way to see the whole
ensemble at once — which department is working, who is talking to whom, and who
is waiting for the next ticket.

## 14. Data model (v1)

- **Ticket** — id, jira key, type (Epic/Feature/Story/Task), title, status,
  department, assignee agent, parent key, PR URL, acceptance criteria.
- **Run** — id, ticket id, department, agent, started/finished, outcome, notes.
- **Decision** — id, run id, text, reasoning, timestamp.
- **Approval** — id, gate, ticket id, approver, decision, timestamp.
- **Message** — id, from, to, ticket, type (handoff / question / confirmation /
  alert), body, ts, acked.

## 15. Technology choices (v1)

| Layer | Choice | Why |
|---|---|---|
| Agent runtime | Python + LangChain/LangGraph (or plain functions) | Fast to build, easy to swap models |
| Models | Any OpenAI/Anthropic/local model per department | Different departments need different strengths |
| Orchestration | State machine in the Orchestrator + event queue | Deterministic pipeline, easy to audit |
| Message bus | In-process queue in v1 (Redis Streams / NATS in v2) | At-least-once + per-ticket ordering, no new infra in v1 |
| Memory board | JSON store in v1, Postgres + pgvector in v2 | v1 needs no infrastructure |
| Jira / GitHub | Official REST APIs + webhooks | No extra services |
| Visualisation | Three.js static site on GitHub Pages | Zero backend, runs anywhere |
| CI | GitHub Actions | Already where the code lives |

## 16. Build steps

1. **Repo + docs (done in v1)** — this repository, the architecture document,
   and the 3D demo UI on GitHub Pages.
2. **Orchestrator skeleton** — intake endpoint, ticket state machine, Jira webhook
   receiver, board (JSON store).
3. **Product department** — decomposer + criteria writer agents; plan-approval gate.
4. **Engineering department** — implementer agent with GitHub tools; PR creation.
5. **QA department** — test runner + bug-task loop.
6. **Review department** — reviewer + scanners; merge-approval gate.
7. **DevOps department** — CI/CD wiring, staging → production, monitoring.
8. **Message bus** — envelope, handoff protocol, at-least-once delivery with acks,
   per-ticket ordering.
9. **Connect the 3D UI to the live backend** — replace the demo queue with the
   real ticket feed (WebSocket/SSE).
10. **Harden** — retries, escalation, metrics, cost tracking, audit log.

## 17. Risks and mitigations

| Risk | Mitigation |
|---|---|
| An agent loops or burns tokens on a stuck ticket | Per-step attempt caps, cost budget per ticket, escalation to human |
| Bad code merged | Tests + review gate + human merge approval; never auto-merge |
| Jira/GitHub drift (statuses out of sync) | Single writer (the Orchestrator) for status changes; nightly reconciliation job |
| Hallucinated acceptance criteria | Criteria must quote the Feature text; human approves the plan |
| Secrets in code or logs | Scanner in Review; secrets never written to the board |
| A handoff message is lost or delivered twice | Board-first handoff protocol; at-least-once delivery with acks; dedupe by message id |

## 18. What is in this repository

- `index.html`, `style.css`, `app.js` — the 3D anime office UI (Three.js).
- `docs/AI-Ensembles-Architecture.md` — this document (source).
- `docs/AI-Ensembles-Architecture.pdf` — this document as PDF.
- `docs/architecture-diagram.png` / `.svg` — the architecture diagram.
- `make_diagram.py`, `make_pdf.py` — scripts that draw the diagram and build
  the PDF from this document.
- `README.md` — project overview and how to run the UI.

---

*Built for Sahil — AI Ensembles, v1.2, 30 December 2026.*
