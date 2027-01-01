// Behavior tests for the web app's pure functions. Run: node --test tools/test_web.mjs
// app.js is one browser closure, so each function under test is cut out of the
// source by name and run here with only the stubs it needs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js');

function load(names, stubs = {}) {
  const source = names.map((name) => {
    const found = app.match(new RegExp(`^( +)(?:async )?function ${name}\\([^\\n]*\\{\\n[\\s\\S]*?\\n\\1\\}$`, 'm'));
    assert.ok(found, `function ${name} is not in js/app.js`);
    return found[0];
  }).join('\n');
  const context = vm.createContext({ TextEncoder, TextDecoder, URL, location: { href: 'https://bskydreams.com/' }, ...stubs });
  return vm.runInContext(`${source}\n({ ${names.join(', ')} })`, context);
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const slice = (text, { index }) => Buffer.from(text).subarray(index.byteStart, index.byteEnd).toString();

test('a refused post says what happened in words', () => {
  const { plainPostError } = load(['plainPostError']);
  const refused = Object.assign(new Error('Invalid app.bsky.feed.post record: blob too big (maximum 2000000, got 2353166) at $.record.embed'), { status: 400 });
  assert.match(plainPostError(refused), /too big\. Take it off/);
  assert.doesNotMatch(plainPostError(Object.assign(new Error('Invalid app.bsky.feed.post record: text'), { status: 400 })), /app\.bsky|record/);
});

test('a link card picture is sized before it goes up', async () => {
  const sent = [];
  const { uploadEmbedThumb } = load(['uploadEmbedThumb'], {
    fetch: async () => ({ blob: async () => ({ size: 3_000_000, type: 'image/png' }) }),
    AbortSignal,
    File: class { constructor(parts, name, { type }) { this.size = parts[0].size; this.type = type; } },
    resizeImageFile: async (file) => ({ ...file, size: Math.min(file.size, 950_000) }),
    API: { uploadBlob: async (file) => { sent.push(file.size); return {}; } },
  });
  await uploadEmbedThumb({ _thumbUrl: 'https://a.example/huge.png' });
  assert.deepEqual(sent, [950_000]);
});

test('mentions, links and tags get facets at UTF-8 byte offsets', async () => {
  const dids = { 'ana.bsky.social': 'did:plc:ana' };
  const { buildFacets } = load(['buildFacets'], {
    API: { resolveHandle: async (h) => { if (!dids[h]) throw new Error('unknown'); return { did: dids[h] }; } },
  });
  const text = '🌊 héllo @ana.bsky.social (#café) see https://a.example/x. mail me@ana.bsky.social @nobody.example';
  const facets = plain(await buildFacets(text));
  assert.deepEqual(facets.map((f) => slice(text, f)), ['@ana.bsky.social', '#café', 'https://a.example/x']);
  assert.equal(facets[0].features[0].did, 'did:plc:ana');
  assert.equal(facets[1].features[0].tag, 'café');
});

test('a fragment in a link is not also a hashtag', async () => {
  const { buildFacets } = load(['buildFacets'], { API: {} });
  const text = 'read https://a.example/#part and #tag';
  assert.deepEqual(plain(await buildFacets(text)).map((f) => slice(text, f)), ['https://a.example/#part', '#tag']);
});

test('a reply keeps the conversation root however it was opened', () => {
  const { replyRootFor } = load(['replyRootFor']);
  const root = { uri: 'at://root', cid: 'r' };
  assert.deepEqual(plain(replyRootFor({ uri: 'at://reply', cid: 'c', record: { reply: { root } } })), root);
  assert.deepEqual(plain(replyRootFor({ uri: 'at://top', cid: 't', record: {} })), { uri: 'at://top', cid: 't' });
});

test('post text and links cannot inject markup', () => {
  const { escHtml, safeUrl, renderPostText } = load(['escHtml', 'safeUrl', 'renderPostText']);
  assert.equal(escHtml(`"><img src=x>`), '&quot;&gt;&lt;img src=x&gt;');
  assert.equal(safeUrl('javascript:alert(1)'), '#');
  assert.equal(safeUrl('data:text/html,x'), '#');
  const html = renderPostText('é <b> go', [{ index: { byteStart: 7, byteEnd: 9 },
    features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'javascript:alert(1)' }] }]);
  assert.equal(html, 'é &lt;b&gt; <a href="#" target="_blank" rel="noopener noreferrer">go</a>');
});

test('article HTML is stripped of elements and attributes that can act', () => {
  const removed = [];
  const attributes = [{ name: 'onclick', value: 'x()' }, { name: 'style', value: 'a' }, { name: 'href', value: 'javascript:x()' }];
  const element = {
    tagName: 'A', attributes,
    removeAttribute: (n) => attributes.splice(attributes.findIndex((a) => a.name === n), 1),
    setAttribute: (n, v) => { attributes.find((a) => a.name === n).value = v; },
  };
  const content = { querySelectorAll: (sel) => (sel === '*' ? [element] : (removed.push(sel), [])) };
  const { sanitizeArticleHtml } = load(['safeUrl', 'sanitizeArticleHtml'],
    { document: { createElement: () => ({ content }) } });
  sanitizeArticleHtml('<p>');
  assert.match(removed[0], /script.*iframe/);
  assert.deepEqual(attributes, [{ name: 'href', value: '#' }]);
});

test('Stream image slides keep alt text inside the alt attribute', () => {
  const hostile = 'style=position:fixed;inset:0 " onerror=x';
  const { escHtml } = load(['escHtml']);
  const escaped = escHtml(hostile);
  for (const text of ['', 'with words']) {
    const html = load(['renderImage'], {
      stAltText: false, stMetrics: false, textSizeClass: () => '', metricsHTML: () => '',
      authorBarHTML: () => '', relTime: () => '', escHtml, escapeHTML: escHtml,
    }).renderImage({ text, post: { author: {} }, image: { fullsize: 'https://a/b.jpg', alt: hostile } }, {});
    assert.ok(html.includes(`<img src="https://a/b.jpg" alt="${escaped}">`), html);
  }
});

test('synced seen posts age out, are capped, and keep their newest times', () => {
  const { cloudSeenEntries, mergeSeen } = load(['cloudSeenEntries', 'mergeSeen']);
  const now = 1_000_000;
  const record = { uris: ['old', 'cloud'], times: [1, now - 20], syncedAt: now };
  assert.deepEqual(plain(mergeSeen([['cloud', now - 30]], record, now, 100, 10)), { uris: ['cloud'], times: [now - 20] });
  assert.deepEqual(plain(mergeSeen([['local', now - 10], ['gone', 5]], record, now, 100, 10)),
    { uris: ['local', 'cloud'], times: [now - 10, now - 20] });
  assert.deepEqual(plain(mergeSeen([['local', now - 10]], record, now, 100, 1).uris), ['local']);
  assert.deepEqual(plain(cloudSeenEntries({ uris: ['legacy'], syncedAt: 42 })), [['legacy', 42]]);
});

async function save(getRecord) {
  const writes = [];
  const { saveSeenToCloud } = load(['cloudSeenEntries', 'mergeSeen', 'saveSeenToCloud'], {
    AUTH: { getSession: () => ({ did: 'did:plc:me' }) },
    API: { getRecord, putRecord: async (...args) => writes.push(args) },
    feedSeenMap: new Map([['local', { seenAt: Date.now() }]]),
    SEEN_SYNC_COLLECTION: 'c', SEEN_SYNC_RKEY: 'r', SEEN_SYNC_WINDOW_MS: 60_000, SEEN_SYNC_MAX: 10, console,
  });
  await saveSeenToCloud();
  return writes.length;
}

test('a failed read never overwrites the synced history', async () => {
  const fail = (error) => async () => { throw Object.assign(new Error(error), { error }); };
  assert.equal(await save(fail('InternalServerError')), 0);
  assert.equal(await save(fail('RecordNotFound')), 1);
});

async function restore(refreshError) {
  let cleared = false;
  const { isAuthRejection, tryRestoreSession } = load(['isAuthRejection', 'tryRestoreSession'], {
    API: { refreshOnce: async () => { throw refreshError; } },
    AUTH: { getSavedCredentials: () => null, clearSession: () => { cleared = true; } },
    appScreen: {}, authScreen: {}, scrollToTopBtn: {}, authForm: { handle: {} }, authError: {}, showError: () => {},
  });
  assert.ok(isAuthRejection);
  await tryRestoreSession({ refreshJwt: 'r' });
  return cleared;
}

test('only a rejected token signs a person out', async () => {
  assert.equal(await restore({ status: 429 }), false);
  assert.equal(await restore({ status: 503 }), false);
  assert.equal(await restore(new TypeError('offline')), false);
  assert.equal(await restore({ status: 400, error: 'ExpiredToken' }), true);
  assert.equal(await restore({ status: 400, error: 'AccountTakedown' }), true);
  assert.equal(await restore({ status: 401 }), true);
});

test('ink on every offered accent is readable', () => {
  const { onAccentColor } = load(['onAccentColor']);
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const accents = [...read('index.html').matchAll(/data-accent="(#[0-9A-F]{6})"/gi)].map((m) => m[1]);
  assert.equal(accents.length, 6);
  for (const accent of accents) {
    const [hi, lo] = [lum(accent), lum(onAccentColor(accent))].sort((a, b) => b - a);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, `${accent}: ${((hi + 0.05) / (lo + 0.05)).toFixed(2)}`);
  }
});

// MEASURES (design): the engagement chart puts a whole date, at least 11 px tall, under its bars.
// IF RED (2): fix before merging; a date is missing, cut off, too small, or printed over the next one.
// SEEN RED: js/app.js: `if (i % dateEvery === 0 && d.date) {` -> `if (i % 5 === 0 && d.date) {`
test('the engagement chart dates its bars, and no date is cut or overlaps', () => {
  // A letter in Inter at 11 px is at most 7 px wide, about "Dec 31" at 42.
  const chart = (count, likeCount, width, least = 11) => {
    const words = [];
    const ctx = new Proxy({ measureText: (word) => ({ width: word.length * 7 }) }, {
      get: (own, key) => own[key] ?? ((...args) => { if (key === 'fillText') words.push({ word: args[0], x: args[1], align: own.textAlign, size: parseInt(own.font, 10) }); }),
      set: (own, key, value) => { own[key] = value; return true; },
    });
    const { drawEngagementChart } = load(['formatCount', 'drawEngagementChart'], {
      engCanvas: { getContext: () => ctx, offsetWidth: width, offsetHeight: 160 },
      window: {}, document: {}, getComputedStyle: () => ({ getPropertyValue: () => '' }),
    });
    drawEngagementChart(Array.from({ length: count }, () => ({ likeCount, repostCount: 0, indexedAt: '2026-05-24T18:00:00Z' })));
    for (const { word, x, align, size } of words) {
      assert.ok(size >= least, `"${word}" is drawn at ${size} px`);
      const wide = word.length * 7;
      const left = align === 'right' ? x - wide : align === 'center' ? x - wide / 2 : x;
      assert.ok(left >= 0 && left + wide <= width, `"${word}" runs from ${left} to ${left + wide} on a chart ${width} wide`);
    }
    const dates = words.filter(({ align }) => align === 'center');
    dates.slice(1).forEach(({ word, x }, i) => {
      assert.ok(x - dates[i].x >= word.length * 7, `date ${i + 2} starts before date ${i + 1} ends`);
    });
    return dates.length;
  };
  assert.equal(chart(2, 47, 343), 2);
  chart(2, 47, 1160, 13); // a computer's wide chart carries larger words
  assert.ok(chart(25, 47, 343) >= 5);
  chart(25, 120500, 343);
});

test('a timeline card is as tall as the script places it, so it never covers its dot', () => {
  const placed = app.match(/const CARD_H\s*=\s*(\d+);/)[1];
  const drawn = read('css/styles.css').match(/\.timeline-post-card \{[^}]*?\n\s*height:\s*(\d+)px;/)[1];
  assert.equal(drawn, placed);
});
