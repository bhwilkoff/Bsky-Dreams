// Run: node --test tools/test_web_touch.mjs (needs Chrome or Chromium; CHROME names another one).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const VIEWS = ['feed', 'search&q=waxwings', 'compose', 'notifications', 'timeline', 'tv', 'reader', 'stream', 'dms', 'analytics', 'profile&actor=anawhitfield.example', 'gallery', 'post&uri=at%3A%2F%2Fdid%3Aplc%3Ashotssamrivera%2Fapp.bsky.feed.post%2Fp2', 'constellation'];
// A control is what a finger aims at. A checkbox or radio button is aimed at through its label.
const SMALL = `[...document.querySelectorAll('button, select, textarea, input:not([type=hidden]):not([type=file]), summary, label:has(> input[type=checkbox])')]
  .filter((el) => !(el.matches('input[type=checkbox], input[type=radio], input[type=range], input[type=color]') ))
  .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 1)
  .filter((el) => { const r = el.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth && r.height < 43.5; })
  .map((el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + [...el.classList].join('.')) + ' ' + Math.round(el.getBoundingClientRect().height))`;

const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find((path) => path && existsSync(path));

// Serves the checkout, opens a headless Chrome on it, and hands a way to drive the page to use().
async function inChrome(use) {
  assert.ok(chrome, 'no Chrome found; set CHROME to one');
  const server = createServer((req, res) => {
    const path = normalize(new URL(req.url, 'http://x').pathname);
    const file = join(root, path.endsWith('/') ? `${path}index.html` : path);
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const profile = mkdtempSync(join(tmpdir(), 'touch-'));
  const browser = spawn(chrome, ['--headless=new', '--no-first-run', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE fonts.googleapis.com, EXCLUDE fonts.gstatic.com', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
  let socket;
  try {
    const portFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; !existsSync(portFile) && i < 200; i += 1) await new Promise((r) => setTimeout(r, 100));
    const port = readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(10000) })).json();
    socket = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
    let id = 0;
    const waiting = new Map();
    socket.onmessage = ({ data }) => { const m = JSON.parse(data); waiting.get(m.id)?.(m); };
    const send = (method, params = {}) => new Promise((done, fail) => {
      id += 1;
      const timer = setTimeout(() => fail(new Error(`${method} did not answer`)), 15000);
      waiting.set(id, (m) => { clearTimeout(timer); m.error ? fail(new Error(m.error.message)) : done(m.result); });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const value = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
    await send('Page.enable');
    const open = async (path) => {
      await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/${path}` });
      await new Promise((r) => setTimeout(r, 1500));
    };
    const size = async (width, height, finger) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: finger ? 2 : 1, mobile: finger });
      await send('Emulation.setTouchEmulationEnabled', { enabled: finger });
    };
    const signIn = () => send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(join(root, 'tools/shots_web.js'), 'utf8') });
    await use({ send, value, open, size, signIn });
  } finally {
    socket?.close();
    browser.kill();
    await new Promise((done) => (browser.exitCode === null ? browser.once('exit', done) : done()));
    server.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

// MEASURES (design): at 375 px with a finger, every button, box, and choice is tall enough to press, drawn by a real Chrome.
// IF RED (2): fix before merging; someone on a phone has to aim twice, and the named control gets its height back.
// SEEN RED: css/styles.css: `.adult-toggle-label, .tv-adult-label, .feed-refresh-btn, .btn,` -> `.btn,`
test('every control on a phone is at least 44 px tall', { timeout: 120000 }, () => inChrome(async ({ send, value, open, size, signIn }) => {
    await size(375, 812, true);
    const found = [];
    // Signed out first: the stand-in below signs in.
    await open('');
    assert.equal(await value(`document.getElementById('auth-screen')?.hidden`), false, 'sign in did not open');
    found.push(...(await value(SMALL)).map((control) => `sign in: ${control}`));
    await signIn();
    for (const view of VIEWS) {
      await open(`?view=${view}`);
      const name = view.split('&')[0];
      assert.equal(await value(`document.getElementById('view-${name === 'post' ? 'thread' : name}')?.hidden`), false, `${name} did not open`);
      found.push(...(await value(SMALL)).map((control) => `${name}: ${control}`));
    }
    await value(`document.getElementById('sidebar-settings-btn').click()`);
    await new Promise((r) => setTimeout(r, 800));
    assert.equal(await value(`document.getElementById('settings-theme-toggle').checkVisibility()`), true, 'Settings did not open');
    found.push(...(await value(SMALL)).map((control) => `settings: ${control}`));
    assert.deepEqual(found, []);
}));

// Where things sit, as drawn: a box's sides, or null when it is not on screen.
const BOX = (selector) => `(() => { const el = document.querySelector('${selector}');
  if (!el || !el.checkVisibility()) return null; const r = el.getBoundingClientRect();
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; })()`;

// MEASURES (design): the unread count stays off the bell, the message list keeps to the reading column, and Reader
// offers no "Mark all read" when it has nothing to mark.
// IF RED (2): fix before merging; a symbol is covered, a time drifts from its message, or a button does nothing.
// SEEN RED: css/styles.css: `.dms-panel.dms-list-panel > * { box-sizing` -> `.nothing > * { box-sizing`
// EXPECTS: docs/SCREENS.md "The unread count beside Notifications": "see whether anything is new"
test('the unread count, the message list, and Mark all read sit where they should', { timeout: 60000 }, () => inChrome(async ({ value, open, size, signIn }) => {
    await size(1440, 900, false);
    await signIn();
    await open('');
    const bell = await value(BOX('#nav-notif-btn svg'));
    const count = await value(BOX('#notif-badge'));
    assert.ok(bell && count, 'no bell or no count drawn');
    assert.ok(count.left >= bell.right || count.right <= bell.left, `the count covers the bell: ${JSON.stringify({ bell, count })}`);
    await open('?view=dms');
    const list = await value(BOX('#dms-list'));
    assert.ok(list && list.width > 300 && list.width <= 640, `the message list is ${list?.width} px wide`);
    await open('?view=reader');
    assert.ok(await value(BOX('#reader-empty p')), 'Reader did not come up empty');
    assert.equal(await value(BOX('#reader-mark-all-btn')), null, 'Mark all read is offered with nothing to mark');
    await value(`document.getElementById('reader-feed').innerHTML = '<div class="reader-card">An article</div>'`);
    assert.ok(await value(BOX('#reader-mark-all-btn')), 'Mark all read is missing when there is an article');
}));

// MEASURES (function): the count beside Notifications is there at sign in, is asked for again on coming back to the page,
// and is gone once Notifications has been read.
// IF RED (2): fix before merging; someone waiting for an answer is told of nothing new, or of what they just read.
// SEEN RED: js/app.js without refreshNotifCount(): no count at sign in.
// EXPECTS: docs/SCREENS.md "The unread count beside Notifications": "see whether anything is new"
test('the unread count follows what has not been read', { timeout: 60000 }, () => inChrome(async ({ value, open, size, signIn }) => {
    await size(1440, 900, false);
    await signIn();
    const COUNT = `(() => { const b = document.getElementById('notif-badge'); return b.checkVisibility() ? b.textContent : ''; })()`;
    const pause = () => new Promise((r) => setTimeout(r, 800));
    await open('');
    assert.equal(await value(COUNT), '1', 'no count at sign in');
    await value(`(() => { const stand = window.fetch; window.fetch = (input, init) => String(input.url || input).includes('getUnreadCount')
      ? Promise.resolve(new Response('{"count":3}', { headers: { 'content-type': 'application/json' } })) : stand(input, init);
      document.dispatchEvent(new Event('visibilitychange')); })()`);
    await pause();
    assert.equal(await value(COUNT), '3', 'the count was not asked for again on coming back');
    await value(`document.getElementById('nav-notif-btn').click()`);
    await pause();
    assert.equal(await value(COUNT), '', 'a count is still shown for what was just read');
    // Something new arrives after the list was read: pressing Notifications reads the list again.
    await value(`document.getElementById('nav-search-btn').click(); document.dispatchEvent(new Event('visibilitychange'))`);
    await pause();
    await value(`document.getElementById('notif-list').textContent = 'old list'; document.getElementById('nav-notif-btn').click()`);
    await pause();
    assert.equal(await value(`document.querySelectorAll('#notif-list .notif-item').length`), 3, 'the new ones were not loaded');
    await open('?view=notifications');
    assert.equal(await value(COUNT), '', 'opened on Notifications, a count is still shown');
}));

// What does not fit the screen: a sideways scroll, a button past an edge, or words wider than their button.
const SPILLS = `(() => { const view = document.querySelector('.view:not([hidden])');
  const wide = Math.max(document.documentElement.scrollWidth, view.scrollWidth);
  return [...(wide > innerWidth ? ['the page is ' + wide + ' wide'] : []),
    ...[...view.querySelectorAll('button')].filter((el) => el.checkVisibility())
      .filter((el) => { const r = el.getBoundingClientRect(); const words = document.createRange(); words.selectNodeContents(el);
        const w = words.getBoundingClientRect(); return r.right > innerWidth + 0.5 || r.left < -0.5 || w.left < r.left - 0.5 || w.right > r.right + 0.5; })
      .map((el) => el.textContent.trim() + ' does not fit')]; })()`;

// MEASURES (design): on the narrowest phones, with the app's own heading font, Notifications, Reader, TV, and Messages fit across.
// IF RED (2): fix before merging; a button is cut off, spills, or the page slides sideways.
// SEEN RED: css/styles.css: `#view-notifications .view-heading { min-width: 0;` -> `.nothing { min-width: 0;`
test('Notifications, Reader, TV, and Messages fit a narrow phone with the web font', { timeout: 90000 }, () => inChrome(async ({ value, open, size, signIn }) => {
    await size(375, 812, true);
    await signIn();
    const found = [];
    for (const width of [320, 375]) {
      await size(width, 812, true);
      for (const view of ['notifications', 'reader', 'tv', 'dms']) {
        await open(`?view=${view}`);
        assert.equal(await value(`document.fonts.ready.then(() => [...document.fonts].some((f) => f.family.includes('Syne') && f.status === 'loaded'))`), true, 'the web font did not load');
        // Reader's button shows only beside articles.
        if (view === 'reader') await value(`document.getElementById('reader-feed').innerHTML = '<div class="reader-card">An article</div>'`);
        found.push(...(await value(SPILLS)).map((what) => `${view} at ${width}: ${what}`));
      }
    }
    assert.deepEqual(found, []);
}));
