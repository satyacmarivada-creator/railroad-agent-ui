# Railroad Shipment Exceptions Chat UI

A small React + Vite chat page for the [railroad shipment exceptions agent](https://github.com/satyacmarivada-creator/railroad-agent), built on Amazon Bedrock
AgentCore. Support staff ask about railcars in plain language; under each answer, **Trace** shows every model
call and tool call the agent made. A step the agent's guardrails refused is shown in red.

Copied from the Parks & Recreation chat UI, including its conversation sidebar and memory panel.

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
| [demo-5-short-term-memory.webm](docs/demo-5-short-term-memory.webm) | A follow-up from context, a draft that survives an agent restart, the conversation list, privacy between staff |
| [demo-6-long-term-memory.webm](docs/demo-6-long-term-memory.webm) | Usual customer from lookups, a name remembered when asked and used to sign notices, Forget me |

![Session 2](docs/demo-2-affected-cars-and-notice.jpg)

## Features

- Chat with the agent in the browser. Enter sends, Shift+Enter adds a new line.
- Clickable example questions on the start screen that follow the demo script.
- Per-reply **trace**: every model call and tool call, with tool arguments, results and total time.
  Refused steps (for example a notice sent before the user confirmed) are highlighted.
- **Conversations sidebar** (short-term memory): each staff member's conversations, newest first, kept by the agent
  across restarts. **+ New chat** starts another; the previous one stays. Click one to reopen it, × to delete it.
  After a page reload, the open conversation comes back.
- **Remembered about you** (long-term memory): the name and email saved with the user's permission, and their usual
  customer, with a **Forget me** button.
- A staff member is a random id kept in the browser (`localStorage`), sent with every request. No sign-in yet.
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

Every request carries `staff_id`. A message sends `{prompt, conversation_id}` and gets back
`{result, trace, conversation_id, title}`. The sidebar uses the actions `list`, `open`, `delete`, `memory` and
`forget`; see the agent's README.

## Record the demo videos

`scripts/record-demo.mjs` drives the UI with Playwright, captions each step, fast-forwards the model's thinking time,
and encodes WebM with Playwright's own ffmpeg. Start the agent (fresh data) and the UI first, then:

```bash
PW_PATH=$(npm root -g)/playwright/package.json OUT=docs SESSION=all node scripts/record-demo.mjs
```

`SESSION=1,4` records only some sessions. `CLEAN=1` leaves out the captions and the fast-forward badge.
Session 5 restarts the agent partway through: set `RESTART_CMD` to a shell command that restarts it and returns
once `/ping` answers. Each session runs as a new staff member, so its sidebar starts empty.
