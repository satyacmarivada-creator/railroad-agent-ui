import { useCallback, useEffect, useRef, useState } from 'react'

type Message =
  | { role: 'user'; text: string }
  | { role: 'agent'; text: string; trace: string[]; ms?: number }
  | { role: 'error'; text: string }

type Health = 'checking' | 'up' | 'down'
type Conversation = { id: string; title: string; updated_at: string }
type Remembered = {
  profile: { name: string; email: string } | null
  habits: { usual_customer: string; lookups: number } | null
}

const EXAMPLES = [
  'Where is car TILX 284512?',
  'Why is it late, and when will it get to Houston?',
  'Which other Gulf Coast Polymers cars are affected?',
  'Notify the customer about TILX 284512 and TILX 284530',
  'Are there any service alerts right now?',
  'What do you remember about me?',
]

// A tool result the code refused (a guardrail at work) is shown in red in the trace.
const traceClass = (s: string) =>
  s.startsWith('TOOL done') && s.includes('"error"') ? 'tool refused' : s.startsWith('TOOL') ? 'tool' : ''

// A random id kept in this browser identifies the staff member. No sign-in yet.
function staffId(): string {
  let id = localStorage.getItem('rail.staff')
  if (!id) {
    id = crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    localStorage.setItem('rail.staff', id)
  }
  return id
}
const STAFF = staffId()

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function invoke(payload: object): Promise<any> {
  const res = await fetch('/api/invocations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staff_id: STAFF, ...payload }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || body.error) throw new Error(body.error ?? `HTTP ${res.status}`)
  return body
}

function when(iso: string): string {
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([])
  const [conversationId, setConversationId] = useState<string | null>(localStorage.getItem('rail.conversation'))
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [remembered, setRemembered] = useState<Remembered>({ profile: null, habits: null })
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [health, setHealth] = useState<Health>('checking')
  const endRef = useRef<HTMLDivElement>(null)
  const online = health === 'up'

  const showError = (e: unknown) => setMessages((m) => [...m, { role: 'error', text: String((e as Error).message) }])

  const refresh = useCallback(async () => {
    const [list, memory] = await Promise.all([invoke({ action: 'list' }), invoke({ action: 'memory' })])
    setConversations(list.conversations)
    setRemembered(memory)
  }, [])

  const open = useCallback(async (id: string) => {
    const found = await invoke({ action: 'open', conversation_id: id })
    setConversationId(found.conversation_id)
    setMessages(
      found.messages.map((m: { role: string; text: string; trace: string[] }) =>
        m.role === 'user' ? { role: 'user', text: m.text } : { role: 'agent', text: m.text, trace: m.trace },
      ),
    )
  }, [])

  useEffect(() => {
    const check = () =>
      fetch('/api/ping')
        .then((r) => setHealth(r.ok ? 'up' : 'down'))
        .catch(() => setHealth('down'))
    check()
    const id = setInterval(check, 10000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (conversationId) localStorage.setItem('rail.conversation', conversationId)
    else localStorage.removeItem('rail.conversation')
  }, [conversationId])

  // When the agent comes online: load the sidebar, and reopen the conversation from before a reload.
  useEffect(() => {
    if (!online) return
    refresh().catch(() => {})
    const saved = localStorage.getItem('rail.conversation')
    if (saved) open(saved).catch(() => setConversationId(null))
  }, [online, refresh, open])

  useEffect(() => {
    // Block body on purpose: newer browsers return a Promise from scrollIntoView,
    // and React would treat a returned value as the effect's cleanup function.
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, busy])

  async function send() {
    const prompt = input.trim()
    if (!prompt || busy) return
    setInput('')
    setMessages((m) => [...m, { role: 'user', text: prompt }])
    setBusy(true)
    const start = performance.now()
    try {
      const r = await invoke({ prompt, conversation_id: conversationId })
      setConversationId(r.conversation_id)
      setMessages((m) => [...m, { role: 'agent', text: r.result.trim(), trace: r.trace ?? [], ms: performance.now() - start }])
      await refresh()
    } catch (e) {
      showError(e)
    } finally {
      setBusy(false)
    }
  }

  function newChat() {
    // The previous conversation stays in the sidebar; it is not erased.
    setConversationId(null)
    setMessages([])
  }

  async function remove(c: Conversation) {
    if (!confirm(`Delete "${c.title}"? Its messages will be erased. Notices sent and cases opened are kept.`)) return
    try {
      await invoke({ action: 'delete', conversation_id: c.id })
      if (c.id === conversationId) newChat()
      await refresh()
    } catch (e) {
      showError(e)
    }
  }

  async function forgetMe() {
    if (!confirm('Erase your saved name, email and usual customer? Notices and cases are kept.')) return
    try {
      await invoke({ action: 'forget' })
      await refresh()
    } catch (e) {
      showError(e)
    }
  }

  const { profile, habits } = remembered

  return (
    <div className="layout">
      <aside>
        <button className="new-chat" onClick={newChat} disabled={busy}>+ New chat</button>
        <h2>Conversations</h2>
        <ul className="conversations">
          {conversations.length === 0 && <li className="none">No conversations yet</li>}
          {conversations.map((c) => (
            <li key={c.id} className={c.id === conversationId ? 'active' : ''}>
              <button className="open" onClick={() => open(c.id).catch(showError)} disabled={busy} title={c.title}>
                <span className="title">{c.title}</span>
                <span className="when">{when(c.updated_at)}</span>
              </button>
              <button className="delete" onClick={() => remove(c)} disabled={busy} aria-label={`Delete ${c.title}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <p className="retention">Conversations are deleted after 30 days.</p>

        <section className="remembered">
          <h2>Remembered about you</h2>
          {!profile && !habits && (
            <p className="none">Nothing yet. Ask the assistant to remember your name and email to sign your notices.</p>
          )}
          {profile && (
            <dl>
              <dt>Name</dt><dd>{profile.name}</dd>
              <dt>Email</dt><dd>{profile.email}</dd>
            </dl>
          )}
          {habits && (
            <p className="usual">
              Usual customer: {habits.usual_customer}
              <span className="from"> (from {habits.lookups} lookups)</span>
            </p>
          )}
          {(profile || habits) && <button className="forget" onClick={forgetMe} disabled={busy}>Forget me</button>}
        </section>
      </aside>

      <div className="app">
        <header>
          <h1>
            <span className="brand">Railroad</span> Shipment Exceptions <span className="subtitle">Support assistant</span>
          </h1>
          <span className={`status ${health}`}>
            {online ? 'Agent online' : health === 'down' ? 'Agent offline: start python agent.py' : 'Checking…'}
          </span>
        </header>

        <main>
          {messages.length === 0 && (
            <div className="empty">
              <p>Find a railcar, see why it is late and when it will arrive, check which other cars are affected,
                and notify the customer or open a case. Sample data only.</p>
              <div className="examples">
                {EXAMPLES.map((ex) => (
                  <button key={ex} className="example" onClick={() => setInput(ex)}>{ex}</button>
                ))}
              </div>
              <p className="hint">Open the trace under each answer to see which tools the agent used.</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              <div className="bubble">{m.text}</div>
              {m.role === 'agent' && (
                <details className="trace">
                  <summary>
                    Trace: {m.trace.filter((s) => s.startsWith('TOOL call')).length} tool call(s)
                    {m.trace.some((s) => traceClass(s) === 'tool refused') ? ', guardrail refused a step' : ''}
                    {m.ms !== undefined && `, ${(m.ms / 1000).toFixed(1)}s`}
                  </summary>
                  <ol>
                    {m.trace.map((s, j) => (
                      <li key={j} className={traceClass(s)}>{s}</li>
                    ))}
                  </ol>
                </details>
              )}
            </div>
          ))}
          {busy && <div className="msg agent"><div className="bubble thinking">Thinking…</div></div>}
          <div ref={endRef} />
        </main>

        <footer>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            placeholder="Type a prompt. Enter to send, Shift+Enter for a new line."
            rows={2}
            disabled={busy || !online}
          />
          <button onClick={send} disabled={busy || !online || !input.trim()}>Send</button>
        </footer>
      </div>
    </div>
  )
}
