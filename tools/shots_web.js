// The stand-in for Bluesky in Bsky Dreams' web pictures (tools/shots.json). Every account and post here is invented, and every
// request to a Bluesky server is answered from here, so no real person's post or account reaches a picture.
(() => {
  const me = 'did:plc:shotssamrivera';
  const people = [
    { did: me, handle: 'samrivera.example', displayName: 'Sam Rivera', description: 'Teaches middle school science. Gardens badly, happily.', followersCount: 214, followsCount: 188, postsCount: 96 },
    { did: 'did:plc:shotsana', handle: 'anawhitfield.example', displayName: 'Ana Whitfield', description: 'Librarian. Asks better questions than answers.', followersCount: 532, followsCount: 301, postsCount: 410 },
    { did: 'did:plc:shotsjo', handle: 'jomarsh.example', displayName: 'Jo Marsh', description: 'Bird counts and field notes.', followersCount: 87, followsCount: 120, postsCount: 54 },
  ];
  const at = (h) => new Date(Date.parse('2026-06-15T19:00:00-06:00') - h * 3600000).toISOString();
  const texts = [
    [1, 'My students argued for twenty minutes about whether a seed is alive. I did not interrupt once. Best class of the year.'],
    [2, 'Counted eleven cedar waxwings on the serviceberry this morning. They pass berries to each other along the branch.'],
    [0, 'What did you change your mind about this week? I will go first: homework comments are worth more than grades.'],
    [1, 'A patron asked for "the book that is blue and sad." We found it. It was green.'],
    [2, 'Field note: the creek is two inches lower than this day last June.'],
    [0, 'Tomato seedlings, day forty. Three survivors. They have names now.'],
  ];
  const posts = texts.map(([who, text], i) => ({ uri: `at://${people[who].did}/app.bsky.feed.post/p${i}`, cid: `cid${i}`, author: people[who],
    record: { $type: 'app.bsky.feed.post', text, createdAt: at(i * 3 + 1), langs: ['en'] }, indexedAt: at(i * 3 + 1),
    replyCount: 2 + i, repostCount: 1 + i, likeCount: 12 + 7 * i, quoteCount: 0, labels: [], viewer: {} }));
  const reply = (post, who, text, n) => ({ $type: 'app.bsky.feed.defs#threadViewPost', replies: [], post: { uri: `at://${people[who].did}/app.bsky.feed.post/r${n}`,
    cid: `rcid${n}`, author: people[who], record: { $type: 'app.bsky.feed.post', text, createdAt: at(0.5), reply: { root: post, parent: post } },
    indexedAt: at(0.5), replyCount: 0, repostCount: 0, likeCount: 4, labels: [], viewer: {} } });
  const feed = posts.map((post) => ({ post }));
  const profileOf = (actor) => people.find((p) => p.did === actor || p.handle === actor) || people[0];
  const answers = {
    'app.bsky.actor.getProfile': (q) => profileOf(q.get('actor')),
    'app.bsky.actor.getProfiles': (q) => ({ profiles: q.getAll('actors').map(profileOf) }),
    'app.bsky.actor.getPreferences': () => ({ preferences: [] }),
    'app.bsky.actor.searchActors': () => ({ actors: people.slice(1) }),
    'app.bsky.actor.getSuggestions': () => ({ actors: people.slice(1) }),
    'app.bsky.feed.getTimeline': () => ({ feed }),
    'app.bsky.feed.getFeed': () => ({ feed }),
    'app.bsky.feed.getAuthorFeed': (q) => ({ feed: feed.filter((f) => f.post.author.did === profileOf(q.get('actor')).did) }),
    'app.bsky.feed.searchPosts': () => ({ posts }),
    'app.bsky.feed.getPosts': (q) => ({ posts: posts.filter((p) => q.getAll('uris').includes(p.uri)) }),
    'app.bsky.feed.getPostThread': (q) => {
      const post = posts.find((p) => p.uri === q.get('uri')) || posts[2];
      return { thread: { $type: 'app.bsky.feed.defs#threadViewPost', post,
        replies: [reply(post, 1, 'Mine: that a quiet room means nobody is thinking.', 1), reply(post, 2, 'That field notes can be short.', 2)] } };
    },
    'app.bsky.notification.listNotifications': () => ({ notifications: [
      { uri: 'at://x/app.bsky.feed.like/1', cid: 'n1', author: people[1], reason: 'like', reasonSubject: posts[2].uri, record: { createdAt: at(1) }, isRead: false, indexedAt: at(1) },
      { uri: 'at://x/app.bsky.graph.follow/2', cid: 'n2', author: people[2], reason: 'follow', record: { createdAt: at(5) }, isRead: true, indexedAt: at(5) },
      { uri: posts[1].uri, cid: 'n3', author: people[2], reason: 'reply', reasonSubject: posts[2].uri, record: posts[1].record, isRead: true, indexedAt: at(8) },
    ] }),
    'app.bsky.notification.getUnreadCount': () => ({ count: 1 }),
    'app.bsky.graph.getFollows': () => ({ follows: people.slice(1), subject: people[0] }),
    'app.bsky.graph.getFollowers': () => ({ followers: people.slice(1), subject: people[0] }),
    'app.bsky.unspecced.getTrendingTopics': () => ({ topics: [], suggested: [] }),
    'com.atproto.repo.listRecords': () => ({ records: [] }),
    'chat.bsky.convo.listConvos': () => ({ convos: [{ id: 'c1', rev: '1', members: [people[0], people[1]], unreadCount: 0, muted: false,
      lastMessage: { id: 'm1', text: 'The waxwings are back. Bring the binoculars.', sender: { did: people[1].did }, sentAt: at(2) } }] }),
    'chat.bsky.convo.getMessages': () => ({ messages: [{ id: 'm1', text: 'The waxwings are back. Bring the binoculars.', sender: { did: people[1].did }, sentAt: at(2) }] }),
  };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const real = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request ? request.url : input, location.href);
    const found = url.pathname.match(/\/xrpc\/([\w.]+)$/);
    if (!found) return real(input, init);
    if (answers[found[1]]) return json(answers[found[1]](url.searchParams));
    return (init.method || 'GET') === 'POST' ? json({}) : json({ error: 'RecordNotFound', message: 'Not found' }, 400);
  };
  localStorage.setItem('bsky_session', JSON.stringify({ did: me, handle: 'samrivera.example', accessJwt: 'shots', refreshJwt: 'shots' }));
  localStorage.setItem('bsky_data_owner', me);
})();
