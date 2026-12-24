// What one account leaves behind, what a save does to another device's
// preferences, and what Stream shows. Run: node --test tools/test_web_safety.mjs
// app.js is one browser closure, so each function under test is cut out of the
// source by name and run here with only the stubs it needs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

/** A name in capitals is a `const`; anything else is a function. A trailing `?` may be absent. */
function load(names, stubs = {}) {
  const found = [];
  for (const raw of names) {
    const name = raw.replace(/\?$/, '');
    const pattern = /^[A-Z_]+$/.test(name)
      ? new RegExp(`^ +const ${name}\\b[\\s\\S]*?;(?= *(?://[^\\n]*)?$)`, 'm')
      : new RegExp(`^( +)(?:async )?function ${name}\\([^\\n]*\\{\\n[\\s\\S]*?\\n\\1\\}$`, 'm');
    const match = app.match(pattern);
    if (!match && raw.endsWith('?')) continue;
    assert.ok(match, `${name} is not in js/app.js`);
    found.push({ name, source: match[0].replace(/^ +const /, 'var ') });
  }
  const context = vm.createContext({ console: { warn() {} }, ...stubs });
  vm.runInContext(`${found.map((f) => f.source).join('\n')}\n({ ${found.map((f) => f.name).join(', ')} })`, context);
  return context;
}

function storageOf(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    keys: () => [...data.keys()].sort(),
    json: (k) => JSON.parse(data.get(k)),
  };
}

const ACCOUNT_FUNCTIONS = ['ACCOUNT_DATA_KEYS?', 'DATA_OWNER_KEY?', 'FEED_SEEN_KEY', 'FEED_SEEN_MAX_AGE_MS',
  'clearAccountData?', 'signOut', 'pruneFeedSeen', 'saveFeedSeen'];

function accountStubs(storage, extra = {}) {
  return {
    replyDrafts: new Map(), quoteDrafts: new Map(),
    localStorage: storage,
    feedSeenMap: new Map([['at://did:plc:ana/app.bsky.feed.post/1', { seenAt: Date.now() }]]),
    leavingAccount: false,
    seenSyncTimer: null,
    clearTimeout() {},
    scheduleSeenSync() {},
    AUTH: { clearSession() {}, clearCredentials() {} },
    location: { pathname: '/', replace() {}, reload() {} },
    ...extra,
  };
}

test('signing out leaves nothing of the account in this browser', () => {
  const storage = storageOf({
    bsky_feed_seen: '[["at://did:plc:ana/app.bsky.feed.post/1",{"seenAt":1}]]',
    bsky_feed_filters: '{"categories":[],"custom":["a word ana hides"]}',
    bsky_channels: '[{"id":"1","query":"ana search"}]',
    bsky_accent: '#0047FF',
  });
  const page = load(ACCOUNT_FUNCTIONS, accountStubs(storage));
  page.signOut();
  page.saveFeedSeen(); // the browser runs this as the page hides on its way out
  assert.equal(storage.getItem('bsky_feed_filters'), null, 'filter words stayed');
  assert.equal(storage.getItem('bsky_channels'), null);
  assert.deepEqual(JSON.parse(storage.getItem('bsky_feed_seen') || '[]'), [], 'seen posts were written back');
  assert.equal(storage.getItem('bsky_accent'), '#0047FF', 'a device choice was removed');
});

const SIGN_IN = ['ACCOUNT_DATA_KEYS', 'DATA_OWNER_KEY', 'clearAccountData', 'signIn'];

function signInPage(storage, did) {
  const calls = [];
  const page = load(SIGN_IN, accountStubs(storage, {
    AUTH: { login: async () => ({ did }), saveCredentials() {} },
    location: { pathname: '/', search: '', reload: () => calls.push('reload') },
    window: { location: { search: '' } },
    URLSearchParams,
    enterApp: async () => { calls.push('enterApp'); },
  }));
  return { page, calls };
}

test('a different account starts from a fresh page with none of the last one', async () => {
  const storage = storageOf({
    bsky_data_owner: 'did:plc:ana',
    bsky_channels: '[{"id":"1","query":"ana search"}]',
    bsky_feed_seen: '[["at://did:plc:ana/app.bsky.feed.post/1",{"seenAt":1}]]',
    bsky_default_tab: 'following',
  });
  const { page, calls } = signInPage(storage, 'did:plc:ben');
  await page.signIn('ben.example', 'app-password');
  assert.deepEqual(calls, ['reload'], 'the old page went on with the new account');
  assert.deepEqual(storage.keys(), ['bsky_default_tab']);
  assert.equal(page.feedSeenMap.size, 0);
});

test('the same account signing in again keeps its history and channels', async () => {
  const storage = storageOf({ bsky_data_owner: 'did:plc:ana', bsky_channels: '[{"id":"1","query":"ana search"}]' });
  const { page, calls } = signInPage(storage, 'did:plc:ana');
  await page.signIn('ana.example', 'app-password');
  assert.deepEqual(calls, ['enterApp']);
  assert.equal(storage.json('bsky_channels').length, 1);
  assert.equal(page.feedSeenMap.size, 1);
});

const PREFS = ['mergeChannels?', 'channelsLoad', 'channelsSave', 'savePrefsToCloud', 'loadPrefsFromCloud'];
const channel = (id, query) => ({ id: String(id), name: query, query, lastSeenAt: '2026-12-01T00:00:00.000Z', unreadCount: 0 });

function prefsPage({ local, syncedAt, read }) {
  const storage = storageOf({ bsky_channels: JSON.stringify(local), bsky_channels_synced_at: String(syncedAt) });
  const written = [];
  const page = load(PREFS, {
    localStorage: storage,
    leavingAccount: false,
    CHANNELS_KEY: 'bsky_channels',
    CHANNELS_SYNCED_KEY: 'bsky_channels_synced_at',
    PREFS_COLLECTION: 'app.bsky-dreams.prefs',
    PREFS_RKEY: 'self',
    AUTH: { getSession: () => ({ did: 'did:plc:ana' }) },
    API: {
      getRecord: read,
      putRecord: async (repo, collection, rkey, record) => { written.push(JSON.parse(JSON.stringify(record))); },
    },
    hideAdultContent: true,
    adultToggle: null,
    activeFilterCats: new Set(),
    customFilterKws: [],
    $: () => null,
    renderChannelsSidebar() {},
    schedulePrefsSync() {},
  });
  return { page, storage, written };
}
const serverError = async () => { throw Object.assign(new Error('Upstream Failure'), { status: 502 }); };
const cloudRecord = (value) => async () => ({ value: { $type: 'app.bsky-dreams.prefs', ...value } });

test('a save never follows a read that failed', async () => {
  const { page, written } = prefsPage({ local: [channel(200, 'new here')], syncedAt: 0, read: serverError });
  await page.savePrefsToCloud();
  assert.deepEqual(written, [], 'the record was replaced without being read');
});

test('a first save, when there is no record yet, is written', async () => {
  const missing = async () => { throw Object.assign(new Error('Could not locate record'), { status: 400, error: 'RecordNotFound' }); };
  const { page, written } = prefsPage({ local: [channel(200, 'new here')], syncedAt: 0, read: missing });
  await page.savePrefsToCloud();
  assert.deepEqual(written[0].savedChannels.map((c) => c.query), ['new here']);
});

test('a save keeps the channels and fields another device wrote since', async () => {
  const { page, storage, written } = prefsPage({
    local: [channel(100, 'shared'), channel(300, 'new here')],
    syncedAt: 150,
    read: cloudRecord({
      savedChannels: [channel(100, 'shared'), channel(250, 'from the phone')],
      channelsSavedAt: 260,
      readerPrefs: { textSize: 3 },
      uiPrefs: { hideAdult: true, compact: true },
    }),
  });
  await page.savePrefsToCloud();
  assert.equal(written.length, 1);
  assert.deepEqual(written[0].savedChannels.map((c) => c.query).sort(), ['from the phone', 'new here', 'shared']);
  assert.deepEqual(written[0].readerPrefs, { textSize: 3 }, 'a field this version does not know was dropped');
  assert.equal(written[0].uiPrefs.compact, true);
  assert.equal(storage.json('bsky_channels').length, 3, 'the sidebar list did not take the other device’s channel');
});

test('a channel deleted here stays deleted when no other device has written', async () => {
  const { page, written } = prefsPage({
    local: [channel(100, 'kept')],
    syncedAt: 260,
    read: cloudRecord({ savedChannels: [channel(100, 'kept'), channel(120, 'deleted here')], channelsSavedAt: 260 }),
  });
  await page.savePrefsToCloud();
  assert.deepEqual(written[0].savedChannels.map((c) => c.query), ['kept']);
});

test('loading a newer list keeps a channel saved here that never synced', async () => {
  const { page, storage } = prefsPage({
    local: [channel(100, 'shared'), channel(90, 'deleted on the phone'), channel(300, 'saved offline')],
    syncedAt: 150,
    read: cloudRecord({ savedChannels: [channel(100, 'shared'), channel(250, 'from the phone')], channelsSavedAt: 260 }),
  });
  await page.loadPrefsFromCloud();
  assert.deepEqual(storage.json('bsky_channels').map((c) => c.query).sort(), ['from the phone', 'saved offline', 'shared']);
});

test('Stream leaves out what the account hides', async () => {
  const author = (handle, viewer = {}) => ({ did: `did:plc:${handle}`, handle, viewer });
  const post = (name, more = {}) => ({ uri: `at://${name}`, author: author(name), record: { text: name }, ...more });
  const feed = [
    post('fine'),
    post('adult', { labels: [{ val: 'porn' }] }),
    post('muted', { author: author('muted', { muted: true }) }),
    post('blocked', { author: author('blocked', { blocking: 'at://block' }) }),
    post('word', { record: { text: 'a SPOILER for the finale' } }),
    post('labelled', { labels: [{ val: 'spam' }] }),
  ].map((p) => ({ post: p }));
  const page = load(['_DISCOVER_ADULT_LABELS', '_discoverShouldHide', 'loadMore'], {
    loadingMore: false, slides: [], curIdx: 0, feedCursor: null,
    loadRun: 0, resetTimer() {}, resetCtrlTimer() {},
    stLoading: { hidden: true }, stSlide: { innerHTML: '' }, stSource: 'following',
    DISCOVER_FEED_URI: 'at://feed',
    API: { getTimeline: async () => ({ feed, cursor: 'next' }) },
    buildSlides: (p, postIdx) => [{ type: 'text', post: p, postIdx }],
    renderSlide() {},
    discoverContextReady: true,
    buildDiscoverContext: async () => {},
    moderationPrefs: { adultEnabled: false, hiddenLabels: new Set(['spam']), mutedWords: ['spoiler'] },
  });
  await page.loadMore();
  assert.deepEqual(page.slides.map((s) => s.post.uri), ['at://fine']);
});
