# Railroad Shipment Exceptions Chat UI

A small React + Vite chat page for the [railroad shipment exceptions agent](https://github.com/satyacmarivada-creator/railroad-agent), built on Amazon Bedrock
AgentCore. Support staff ask about railcars in plain language; under each answer, **Trace** shows every model
call and tool call the agent made. A step the agent's guardrails refused is shown in red.

Copied from the Parks & Recreation chat UI, with the same contract with the agent.

## Demo videos

**▶ [Watch them in your browser](https://satyacmarivada-creator.github.io/railroad-agent-ui/)** (GitHub Pages, from `docs/index.html`).

Recorded against the local model (qwen2.5:3b); its waits (1.5 to 3 minutes per answer) are cut to a few seconds.
Each has a transcript (`.md`) and a still (`.jpg`) beside it.

| Video | What it shows |
|---|---|
| [demo-1-where-is-my-car.webm](docs/demo-1-where-is-my-car.webm) | Location, why it is late, movement history |
| [demo-2-affected-cars-and-notice.webm](docs/demo-2-affected-cars-and-notice.webm) | A customer's late cars, a notice drafted and sent after confirmation |
| [demo-3-bad-order-and-case.webm](docs/demo-3-bad-order-and-case.webm) | A bad-ordered car, a case opened at high priority after confirmation |
| [demo-4-alerts-and-guardrails.webm](docs/demo-4-alerts-and-guardrails.webm) | Service alerts, an unaffected customer, "send it now" still asks first, off-topic declined |

![Session 2](docs/demo-2-affected-cars-and-notice.jpg)

## Features

- Chat with the agent in the browser. Enter sends, Shift+Enter adds a new line.
- Clickable example questions on the start screen that follow the demo script.
- Per-reply **trace**: every model call and tool call, with tool arguments, results and total time.
  Refused steps (for example a notice sent before the user confirmed) are highlighted.
- **New chat** clears the agent's conversation and any unconfirmed drafts.
- **Agent online / offline** indicator, from the agent's `/ping` health check.
- Light and dark themes, following the system setting.

## Run

1. Start the agent (in `railroad-agent`):
   ```bash
   source .venv/bin/activate && python agent.py     # listens on :8080
   ```
2. Start the UI:
   ```bash
   npm install      # first time only
   npm run dev      # http://localhost:5173
   ```

## How it talks to the agent

The browser calls `/api/invocations` and `/api/ping` on the Vite dev server. Vite forwards them to the agent
(see `vite.config.ts`), so the agent needs no CORS setup. To point at a different agent address:

```bash
AGENT_URL=http://localhost:9000 npm run dev
```

The agent must return `{"result": "...", "trace": [...]}` from `POST /invocations`. **New chat** sends
`{"reset": true}`.

## Record the demo videos

`scripts/record-demo.mjs` drives the UI with Playwright, captions each step, fast-forwards the model's thinking time,
and encodes WebM with Playwright's own ffmpeg. Start the agent (fresh data) and the UI first, then:

```bash
PW_PATH=$(npm root -g)/playwright/package.json OUT=docs SESSION=all node scripts/record-demo.mjs
```

`SESSION=1,4` records only some sessions. `CLEAN=1` leaves out the captions and the fast-forward badge.
