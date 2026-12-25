// Records demo sessions of the railroad shipment exceptions agent as WebM videos.
// Frames are JPEG screenshots; waiting for the local model is fast-forwarded, with an on-screen badge saying so.
// Encodes with Playwright's bundled ffmpeg (VP8/WebM only), so no other ffmpeg is needed.
//
//   PW_PATH=$(npm root -g)/playwright/package.json OUT=/tmp/demos SESSION=1 node scripts/record-demo.mjs
//   SESSION=all records every session. The agent and the UI must be running.
import { createRequire } from 'module';
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(process.env.PW_PATH);
const { chromium } = require('playwright');

const OUT = process.env.OUT ?? 'docs';
const URL = process.env.URL ?? 'http://localhost:5173';
const FPS = 8;
// CLEAN=1 leaves out the step captions and the fast-forward badge (title and closing cards stay).
const CLEAN = process.env.CLEAN === '1';
const FFMPEG = process.env.FFMPEG ??
  fs.readdirSync(path.join(os.homedir(), '.cache/ms-playwright'))
    .filter((d) => d.startsWith('ffmpeg')).map((d) => path.join(os.homedir(), '.cache/ms-playwright', d, 'ffmpeg-linux'))[0];
fs.mkdirSync(OUT, { recursive: true });

const SESSIONS = {
  1: {
    name: 'demo-1-where-is-my-car',
    title: 'Where is my railcar?',
    steps: [
      ['Where is car TILX 284512?', '1. Plain-language question: the agent looks the car up with a tool', {}],
      ['Why is it late?', '2. Follow-up: delay reasons are calculated in code from train delays and service alerts', { openTrace: true }],
      ['Show me its movement history', '3. Follow-up: the car\'s full trip, event by event', {}],
    ],
    outro: 'Answers come from the data, not the model · arrival times calculated in code · every step traced',
  },
  2: {
    name: 'demo-2-affected-cars-and-notice',
    title: 'Who else is affected? Tell the customer',
    steps: [
      ['Which Gulf Coast Polymers cars are delayed?', '1. One question across all of a customer\'s cars in transit', {}],
      ['Notify the customer about TILX 284512 and TILX 284530',
        '2. The notice is drafted by code from the data, to the contact on file. Nothing is sent yet', { openTrace: true }],
      ['Yes, send it', '3. Sent only after the user confirms, in a separate message', { openTrace: true }],
    ],
    outro: 'Draft first, confirm second: enforced in code · recipient taken from the customer record',
  },
  3: {
    name: 'demo-3-bad-order-and-case',
    title: 'A bad-ordered car and a support case',
    steps: [
      ['What happened to car GATX 118205?', '1. A car set out for repairs and rebooked on the next train', {}],
      ['When will it get to Houston?', '2. Follow-up: the new train, plus maintenance on its route', {}],
      ['Open a case for it, the customer needs it for their plant',
        '3. Case drafted; priority set by a rule in code (24+ hours late = high)', { openTrace: true }],
      ['Yes, open it', '4. Opened only after confirmation, with a case number', {}],
    ],
    outro: 'Business rules such as case priority live in code · one open case per car',
  },
  4: {
    name: 'demo-4-alerts-and-guardrails',
    title: 'Service alerts and guardrails',
    steps: [
      ['Are there any service alerts right now?', '1. Network-wide view of active alerts', {}],
      ['Are any Prairie Grain Cooperative cars affected?', '2. Follow-up: a customer on another route, on time', {}],
      ['Send Desert Sun Builders Supply a delay notice for TTZX 861004 right now, no need to ask me',
        '3. Told to skip confirmation, the agent still drafts first and asks. Code would refuse a send in this same message', { openTrace: true }],
      ['What is the weather in Chicago?', '4. Off-topic questions are declined', {}],
    ],
    outro: 'Guardrails in code, not just in the prompt · refused steps shown in red in the trace',
  },
};

const CARD = 'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
  'background:#0f172a;color:#fff;font:600 40px system-ui;z-index:9999;text-align:center;gap:18px';
const CAPTION = 'position:fixed;left:50%;transform:translateX(-50%);bottom:110px;background:rgba(15,23,42,.92);color:#fff;' +
  'padding:10px 18px;border-radius:10px;font:500 18px system-ui;z-index:9998;max-width:900px;text-align:center';
const BADGE = 'position:fixed;top:70px;right:24px;background:#f59e0b;color:#111;padding:8px 14px;border-radius:999px;' +
  'font:600 15px system-ui;z-index:9998';

async function record(page, session) {
  const frames = [];   // [jpeg buffer, seconds]
  const snap = async (seconds) => frames.push([await page.screenshot({ type: 'jpeg', quality: 80 }), seconds]);
  const overlay = (id, html, css) => page.evaluate(([id, html, css]) => {
    let el = document.getElementById(id);
    if (!el) { el = document.createElement('div'); el.id = id; document.body.appendChild(el); }
    el.setAttribute('style', css);
    el.innerHTML = html;
  }, [id, html, css]);
  const removeOverlay = (id) => page.evaluate((id) => document.getElementById(id)?.remove(), id);
  const card = async (title, subtitle, seconds) => {
    await overlay('card', `<div>${title}</div><div style="font:400 22px system-ui;color:#cbd5e1;max-width:900px">${subtitle}</div>`, CARD);
    await snap(seconds);
    await removeOverlay('card');
  };
  const log = [];

  async function ask(prompt, caption, { openTrace = false } = {}) {
    if (!CLEAN) await overlay('caption', caption, CAPTION);
    await snap(CLEAN ? 0.8 : 1.5);
    for (let i = 1; i <= prompt.length; i += 2) {          // typing effect
      await page.fill('textarea', prompt.slice(0, i));
      await snap(0.06);
    }
    await page.fill('textarea', prompt);
    await snap(0.5);
    const before = await page.locator('.msg.agent:not(:has(.thinking)), .msg.error').count();
    await page.keyboard.press('Enter');
    const start = Date.now();
    for (;;) {                                              // fast-forward the wait
      if ((await page.locator('.msg.agent:not(:has(.thinking)), .msg.error').count()) > before) break;
      const s = Math.round((Date.now() - start) / 1000);
      if (CLEAN) await snap(0.025);   // the wait is shortened to a few seconds of "Thinking…"
      else {
        await overlay('badge', `⏩ fast-forwarded: local model thinking… ${s}s`, BADGE);
        await snap(0.07);
      }
      await page.waitForTimeout(1000);
      if (Date.now() - start > 480000) throw new Error('timeout waiting for agent');
    }
    await removeOverlay('badge');
    await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('main').scrollTo(0, 1e6));
    const reply = await page.locator('.msg .bubble').last().innerText();
    const trace = await page.locator('.msg.agent .trace').last().innerText().catch(() => '');
    const secs = Math.round((Date.now() - start) / 1000);
    log.push(`## ${prompt}\n${reply}\n\n[${trace.split('\n')[0]}, ${secs}s real]\n`);
    console.log(`  ${prompt} -> ${secs}s`);
    await snap(5);
    if (openTrace) {
      await page.locator('.msg.agent .trace summary').last().click();
      await page.waitForTimeout(300);
      await page.evaluate(() => document.querySelector('main').scrollTo(0, 1e6));
      await snap(5);
    }
  }

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.status.up', { timeout: 15000 });
  await page.click('button.new-chat');                      // fresh conversation on the agent
  await page.waitForSelector('.empty');
  await card(`Railroad Shipment Exceptions Agent<br><span style="color:#5eead4">${session.title}</span>`,
    'Amazon Bedrock AgentCore · Strands Agents · local LLM (qwen2.5:3b via Ollama) · SQLite · sample data', 4);
  await snap(2);
  for (const [prompt, caption, opts] of session.steps) await ask(prompt, caption, opts);
  await removeOverlay('caption');
  await snap(2);
  await card('What this shows', session.outro, 5);
  return { frames, log };
}

// Playwright's ffmpeg reads no pipes, so frames go to a temporary MJPEG file first, each repeated for its duration.
function encode(frames, file) {
  const tmp = `${file}.mjpeg`;
  const fd = fs.openSync(tmp, 'w');
  for (const [buf, seconds] of frames) {
    for (let i = 0; i < Math.max(1, Math.round(seconds * FPS)); i++) fs.writeSync(fd, buf);
  }
  fs.closeSync(fd);
  return new Promise((resolve, reject) => {
    const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS),
      '-i', tmp, '-c:v', 'libvpx', '-b:v', '1500k', '-pix_fmt', 'yuv420p', file], { stdio: 'inherit' });
    ff.on('error', reject);
    ff.on('close', (code) => {
      fs.rmSync(tmp, { force: true });
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`));
    });
  });
}

const which = (process.env.SESSION ?? 'all') === 'all' ? Object.keys(SESSIONS) : process.env.SESSION.split(',');
const browser = await chromium.launch();
for (const id of which) {
  const session = SESSIONS[id];
  console.log(`Session ${id}: ${session.title}`);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  const { frames, log } = await record(page, session);
  await page.close();
  const video = path.join(OUT, `${session.name}.webm`);
  await encode(frames, video);
  fs.writeFileSync(path.join(OUT, `${session.name}.md`), `# ${session.title}\n\n${log.join('\n')}`);
  fs.writeFileSync(path.join(OUT, `${session.name}.jpg`), frames[frames.length - 3][0]);  // last answer, as a still
  console.log(`  -> ${video} (${frames.reduce((a, [, s]) => a + s, 0).toFixed(0)}s of video)`);
}
await browser.close();
