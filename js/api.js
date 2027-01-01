/**
 * api.js — BlueSky AT Protocol HTTP API wrapper
 *
 * All network calls to bsky.social go through this module.
 * No other file should call fetch() against bsky.social directly.
 *
 * AT Protocol XRPC reference: https://docs.bsky.app/docs/category/http-reference
 */

const API = (() => {
  const BASE = 'https://bsky.social/xrpc';

  // Bluesky's official moderation labeler — always sent so adult/violence labels are
  // attached to posts. The user's subscribed labelers (from their preferences) are
  // appended via setAcceptLabelers(). Without the `atproto-accept-labelers` header the
  // AppView applies only its built-in defaults; with it, the user's chosen moderation
  // labelers attach their labels so Bsky Dreams can honor the user's own moderation.
  const BSKY_MODERATION_LABELER = 'did:plc:ar7c4by46qjdydhdevvrndac';
  let subscribedLabelers = [];

  /** Set the additional labelers (DIDs) to accept on feed requests, from prefs. */
  function setAcceptLabelers(dids) {
    subscribedLabelers = Array.isArray(dids) ? dids : [];
  }

  /** Comma-joined accept-labelers header value (default + subscribed, max 20). */
  function acceptLabelersHeader() {
    const all = [BSKY_MODERATION_LABELER]
      .concat(subscribedLabelers.filter((d) => d && d !== BSKY_MODERATION_LABELER));
    return all.slice(0, 20).join(',');
  }

  /* ----------------------------------------------------------------
     Internal helpers
  ---------------------------------------------------------------- */

  /**
   * Make an authenticated GET request.
   * Automatically retries once with a refreshed token on 401.
   */
  async function authGet(lexicon, params = {}) {
    return withAuth((token) => get(lexicon, params, token));
  }

  /**
   * Make an authenticated POST request.
   * Automatically retries once with a refreshed token on 401.
   */
  async function authPost(lexicon, body = {}, headers = {}) {
    return withAuth((token) => post(lexicon, body, token, headers));
  }

  /**
   * Refresh tokens ROTATE: the hybrid feeds fire 3–4 requests at once, and if
   * each refreshed with the same token every one but the first would fail.
   * All expired callers share one in-flight refresh.
   */
  let refreshInFlight = null;
  function refreshOnce(refreshJwt) {
    if (!refreshInFlight) {
      refreshInFlight = AUTH.refreshSession(refreshJwt).finally(() => { refreshInFlight = null; });
    }
    return refreshInFlight;
  }

  /**
   * Wraps an API call with automatic token refresh when the access token has
   * expired — a 401, or the PDS's 400 `ExpiredToken`.
   */
  async function withAuth(apiFn) {
    const session = AUTH.getSession();
    if (!session) throw new Error('Not authenticated.');

    try {
      return await apiFn(session.accessJwt);
    } catch (err) {
      const expired = err.status === 401 || (err.status === 400 && err.error === 'ExpiredToken');
      if (expired && session.refreshJwt) {
        // Another request may already have rotated the tokens while we waited.
        const current = AUTH.getSession();
        const token = current && current.accessJwt !== session.accessJwt
          ? current.accessJwt
          : (await refreshOnce(current?.refreshJwt || session.refreshJwt)).accessJwt;
        return apiFn(token);
      }
      throw err;
    }
  }

  async function get(lexicon, params = {}, token = null) {
    const url = new URL(`${BASE}/${lexicon}`);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) [].concat(v).forEach((each) => url.searchParams.append(k, each));
    }
    const headers = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      // Honor the user's own moderation: tell the AppView which labelers to apply.
      headers['atproto-accept-labelers'] = acceptLabelersHeader();
    }

    const res = await fetch(url.toString(), { headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const e = new Error(err.message || `API error ${res.status}`);
      e.status = res.status;
      e.error  = err.error;   // XRPC error code, e.g. 'ExpiredToken'
      throw e;
    }
    return res.json();
  }

  async function post(lexicon, body = {}, token = null, extraHeaders = {}) {
    const headers = { 'Content-Type': 'application/json', ...extraHeaders };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${BASE}/${lexicon}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const e = new Error(err.message || `API error ${res.status}`);
      e.status = res.status;
      e.error  = err.error;   // XRPC error code, e.g. 'ExpiredToken'
      throw e;
    }
    // Some endpoints return 200 with no body
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  }

  /**
   * Upload a raw binary blob (image file) to the repo.
   * Uses binary POST — NOT JSON-encoded.
   * @param {File} file
   * @param {string} token
   * @returns {{ blob: object }} — AT Protocol blob reference
   */
  async function uploadBlobRaw(file, token) {
    const res = await fetch(`${BASE}/com.atproto.repo.uploadBlob`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': file.type || 'application/octet-stream',
      },
      body: file,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const e = new Error(err.message || `Upload error ${res.status}`);
      e.status = res.status;
      e.error  = err.error;   // XRPC error code, e.g. 'ExpiredToken'
      throw e;
    }
    return res.json();
  }

  /* ----------------------------------------------------------------
     Public API surface
  ---------------------------------------------------------------- */

  /**
   * Search posts (app.bsky.feed.searchPosts)
   * @param {string} query        - search term or advanced query
   * @param {string} sort         - "top" | "latest" (default: "top")
   * @param {number} limit        - results per page (default: 25)
   * @param {string} cursor       - pagination cursor
   * @param {object} opts         - additional filters
   * @param {string} opts.author  - restrict to posts by this handle
   * @param {string} opts.mentions - restrict to posts mentioning this handle
   * @param {string} opts.lang    - language code (e.g. "en")
   * @param {string} opts.domain  - posts linking to this domain
   * @param {string} opts.url     - posts linking to this exact URL
   * @param {string} opts.tag     - posts with this hashtag (without #)
   * @param {string} opts.since   - ISO 8601 datetime lower bound
   * @param {string} opts.until   - ISO 8601 datetime upper bound
   */
  async function searchPosts(query, sort = 'top', limit = 25, cursor, opts = {}) {
    return authGet('app.bsky.feed.searchPosts', {
      q:        query,
      sort,
      limit,
      cursor,
      author:   opts.author   || undefined,
      mentions: opts.mentions || undefined,
      lang:     opts.lang     || undefined,
      domain:   opts.domain   || undefined,
      url:      opts.url      || undefined,
      tag:      opts.tag      || undefined,
      since:    opts.since    || undefined,
      until:    opts.until    || undefined,
    });
  }

  /**
   * Search actors/users (app.bsky.actor.searchActors)
   */
  async function searchActors(query, limit = 25, cursor) {
    return authGet('app.bsky.actor.searchActors', { q: query, limit, cursor });
  }

  /**
   * Get a post thread (app.bsky.feed.getPostThread)
   * @param {string} uri    - AT URI of the root post (at://did/collection/rkey)
   * @param {number} depth  - reply depth to fetch (default: 10)
   */
  async function getPostThread(uri, depth = 10) {
    return authGet('app.bsky.feed.getPostThread', { uri, depth });
  }

  /**
   * Get a post by its AT URI (returns a single-post thread).
   */
  async function getPost(uri) {
    return getPostThread(uri, 0);
  }

  /**
   * Upload an image file to the AT Protocol blob store.
   * @param {File} file - image file (JPEG, PNG, GIF, WEBP; max 1 MB)
   * @returns {object} - AT Protocol blob reference object
   */
  async function uploadBlob(file) {
    const data = await withAuth((token) => uploadBlobRaw(file, token));
    return data.blob;
  }

  /**
   * Create a new post (com.atproto.repo.createRecord)
   * @param {string}      text     - post text (max 300 chars)
   * @param {object|null} replyRef - { root: {uri,cid}, parent: {uri,cid} }
   * @param {Array}       images   - optional array of { blob, alt } objects
   *                                 where blob is the result of uploadBlob()
   */
  async function createPost(text, replyRef = null, images = [], embedRef = null, externalEmbed = null, videoEmbed = null, facets = null) {
    const session = AUTH.getSession();
    if (!session) throw new Error('Not authenticated.');

    const record = {
      $type:     'app.bsky.feed.post',
      text:      text.trim(),
      createdAt: new Date().toISOString(),
      langs:     ['en'],
    };
    if (replyRef) record.reply = replyRef;
    // Facets make URLs, hashtags, and mentions interactive in native Bluesky clients.
    // Without them, links appear as plain unclickable text.
    if (facets?.length) record.facets = facets;
    if (images.length > 0 && embedRef) {
      // Quote post with images → recordWithMedia
      record.embed = {
        $type:  'app.bsky.embed.recordWithMedia',
        record: { $type: 'app.bsky.embed.record', record: { uri: embedRef.uri, cid: embedRef.cid } },
        media:  { $type: 'app.bsky.embed.images', images: images.map(({ blob, alt }) => ({ image: blob, alt: alt || '' })) },
      };
    } else if (images.length > 0) {
      record.embed = {
        $type:  'app.bsky.embed.images',
        images: images.map(({ blob, alt }) => ({ image: blob, alt: alt || '' })),
      };
    } else if (videoEmbed && embedRef) {
      // M42: video + quote post → recordWithMedia
      record.embed = {
        $type:  'app.bsky.embed.recordWithMedia',
        record: { $type: 'app.bsky.embed.record', record: { uri: embedRef.uri, cid: embedRef.cid } },
        media:  videoEmbed,
      };
    } else if (videoEmbed) {
      // M42: standalone video embed
      record.embed = videoEmbed;
    } else if (embedRef && externalEmbed) {
      // Quote post with external link embed → recordWithMedia
      const external = {
        uri: externalEmbed.uri, title: externalEmbed.title || '', description: externalEmbed.description || '',
      };
      if (externalEmbed.thumb) external.thumb = externalEmbed.thumb;
      record.embed = {
        $type:  'app.bsky.embed.recordWithMedia',
        record: { $type: 'app.bsky.embed.record', record: { uri: embedRef.uri, cid: embedRef.cid } },
        media:  { $type: 'app.bsky.embed.external', external },
      };
    } else if (embedRef) {
      record.embed = {
        $type:  'app.bsky.embed.record',
        record: { uri: embedRef.uri, cid: embedRef.cid },
      };
    } else if (externalEmbed) {
      // M41: external link card embed (app.bsky.embed.external)
      const external = {
        uri:         externalEmbed.uri,
        title:       externalEmbed.title       || '',
        description: externalEmbed.description || '',
      };
      // Optional static thumbnail blob (used for GIF embeds so native clients
      // show an image card instead of a bare text link)
      if (externalEmbed.thumb) external.thumb = externalEmbed.thumb;
      record.embed = { $type: 'app.bsky.embed.external', external };
    }

    return authPost('com.atproto.repo.createRecord', {
      repo:       session.did,
      collection: 'app.bsky.feed.post',
      record,
    });
  }

  /**
   * Like a post (com.atproto.repo.createRecord → app.bsky.feed.like)
   * @param {string} uri
   * @param {string} cid
   */
  async function likePost(uri, cid) {
    const session = AUTH.getSession();
    return authPost('com.atproto.repo.createRecord', {
      repo:       session.did,
      collection: 'app.bsky.feed.like',
      record: {
        $type:     'app.bsky.feed.like',
        subject:   { uri, cid },
        createdAt: new Date().toISOString(),
      },
    });
  }

  /**
   * Unlike a post by deleting the like record.
   * @param {string} likeUri - AT URI of the like record
   */
  async function unlikePost(likeUri) {
    const session = AUTH.getSession();
    const parts = likeUri.split('/');
    return authPost('com.atproto.repo.deleteRecord', {
      repo:       session.did,
      collection: 'app.bsky.feed.like',
      rkey:       parts[parts.length - 1],
    });
  }

  /**
   * Unrepost by deleting the repost record.
   * @param {string} repostUri - AT URI of the repost record
   */
  async function unrepost(repostUri) {
    const session = AUTH.getSession();
    const parts = repostUri.split('/');
    return authPost('com.atproto.repo.deleteRecord', {
      repo:       session.did,
      collection: 'app.bsky.feed.repost',
      rkey:       parts[parts.length - 1],
    });
  }

  /**
   * Repost (com.atproto.repo.createRecord → app.bsky.feed.repost)
   */
  async function repost(uri, cid) {
    const session = AUTH.getSession();
    return authPost('com.atproto.repo.createRecord', {
      repo:       session.did,
      collection: 'app.bsky.feed.repost',
      record: {
        $type:     'app.bsky.feed.repost',
        subject:   { uri, cid },
        createdAt: new Date().toISOString(),
      },
    });
  }

  /**
   * Get the home / following timeline (app.bsky.feed.getTimeline)
   * @param {number} limit  - results per page (default: 50)
   * @param {string} cursor - pagination cursor
   */
  async function getTimeline(limit = 50, cursor) {
    return authGet('app.bsky.feed.getTimeline', { limit, cursor });
  }

  /**
   * Get posts from an algorithmic feed generator (app.bsky.feed.getFeed)
   * @param {string} feed   - AT URI of the feed generator (e.g. Discover)
   * @param {number} limit  - results per page (default: 50)
   * @param {string} cursor - pagination cursor
   */
  async function getFeed(feed, limit = 50, cursor) {
    return authGet('app.bsky.feed.getFeed', { feed, limit, cursor });
  }

  /** Who runs a feed, and whether it takes "show me less of this". */
  async function getFeedGenerator(feed) {
    return authGet('app.bsky.feed.getFeedGenerator', { feed });
  }

  /**
   * Tell the service behind a feed what the person made of its posts.
   * @param {string} service - the feed service's DID
   * @param {string} feed    - AT URI of the feed the posts came from
   * @param {Array}  interactions - [{ item, event, feedContext, reqId }]
   */
  async function sendInteractions(service, feed, interactions) {
    return authPost('app.bsky.feed.sendInteractions', { feed, interactions },
      { 'atproto-proxy': `${service}#bsky_fg` });
  }

  /**
   * Fetch the signed-in user's private Bluesky preferences. Carries the SAME
   * moderation settings the official app uses — muted words, per-label visibility,
   * adult-content toggle, and subscribed labelers — so Bsky Dreams can honor them.
   * Returns { preferences: [...] } (heterogeneous array discriminated by $type).
   */
  async function getPreferences() {
    return authGet('app.bsky.actor.getPreferences', {});
  }

  /**
   * Follow an actor (com.atproto.repo.createRecord → app.bsky.graph.follow)
   * @param {string} subjectDid - DID of the actor to follow
   * @returns {object} - { uri, cid } of the created follow record
   */
  async function followActor(subjectDid) {
    const session = AUTH.getSession();
    return authPost('com.atproto.repo.createRecord', {
      repo:       session.did,
      collection: 'app.bsky.graph.follow',
      record: {
        $type:     'app.bsky.graph.follow',
        subject:   subjectDid,
        createdAt: new Date().toISOString(),
      },
    });
  }

  /**
   * Unfollow an actor by deleting the follow record.
   * @param {string} followUri - AT URI of the follow record
   */
  async function unfollowActor(followUri) {
    const session = AUTH.getSession();
    const parts = followUri.split('/');
    return authPost('com.atproto.repo.deleteRecord', {
      repo:       session.did,
      collection: 'app.bsky.graph.follow',
      rkey:       parts[parts.length - 1],
    });
  }

  /**
   * Get the logged-in user's profile (app.bsky.actor.getProfile)
   */
  async function getOwnProfile() {
    const session = AUTH.getSession();
    return authGet('app.bsky.actor.getProfile', { actor: session.did });
  }

  /** Bios for up to 25 accounts, with who the signed-in user knows among their followers. */
  async function getProfiles(actors) {
    return authGet('app.bsky.actor.getProfiles', { actors });
  }

  /**
   * Get any actor's full profile (app.bsky.actor.getProfile).
   * @param {string} actor - handle or DID
   */
  async function getActorProfile(actor) {
    return authGet('app.bsky.actor.getProfile', { actor });
  }

  /**
   * Get an actor's post feed (app.bsky.feed.getAuthorFeed).
   * Excludes replies to keep the profile feed focused on their own content.
   * @param {string} actor  - handle or DID
   * @param {number} limit
   * @param {string} cursor - pagination cursor
   */
  async function getAuthorFeed(actor, limit = 25, cursor) {
    return authGet('app.bsky.feed.getAuthorFeed', {
      actor, limit, cursor, filter: 'posts_no_replies',
    });
  }

  /**
   * List notifications for the logged-in user (app.bsky.notification.listNotifications).
   * Reasons: like, repost, follow, mention, reply, quote.
   * @param {number} limit  - max results (default 50)
   * @param {string} cursor - pagination cursor
   */
  async function listNotifications(limit = 50, cursor) {
    return authGet('app.bsky.notification.listNotifications', { limit, cursor });
  }

  /** How many notifications have not been seen (app.bsky.notification.getUnreadCount). */
  async function getUnreadCount() {
    return authGet('app.bsky.notification.getUnreadCount');
  }

  /**
   * Mark all notifications as seen up to the given timestamp.
   * @param {string} seenAt - ISO 8601 timestamp (default: now)
   */
  async function updateSeen(seenAt = new Date().toISOString()) {
    return authPost('app.bsky.notification.updateSeen', { seenAt });
  }

  /**
   * Convert a bsky.app post URL to an AT URI.
   * e.g. https://bsky.app/profile/alice.bsky.social/post/3abc123
   * → at://alice.bsky.social/app.bsky.feed.post/3abc123
   *
   * Resolves handle to DID if needed for full AT URI.
   */
  /**
   * Submit a moderation report (com.atproto.moderation.createReport).
   * @param {object} subject      - { $type, uri, cid } for a post, or { $type, did } for an account
   * @param {string} reasonType   - com.atproto.moderation.defs#reason* constant
   * @param {string} [reason]     - optional free-text elaboration
   */
  async function createReport(subject, reasonType, reason = '') {
    const body = { subject, reasonType };
    if (reason && reason.trim()) body.reason = reason.trim();
    return authPost('com.atproto.moderation.createReport', body);
  }

  /**
   * Read a record from the AT Protocol repo (M20 cross-device sync).
   * @param {string} repo       - DID of the repo owner
   * @param {string} collection - collection NSID
   * @param {string} rkey       - record key
   */
  async function getRecord(repo, collection, rkey) {
    return authGet('com.atproto.repo.getRecord', { repo, collection, rkey });
  }

  /**
   * Write (create/replace) a record in the AT Protocol repo (M20).
   * @param {string} repo       - DID of the repo owner
   * @param {string} collection - collection NSID
   * @param {string} rkey       - record key
   * @param {object} record     - the record value (must include $type)
   */
  async function putRecord(repo, collection, rkey, record) {
    return authPost('com.atproto.repo.putRecord', { repo, collection, rkey, record });
  }

  /**
   * Create a quote post (post with an embedded record reference) (M30).
   * @param {string} text
   * @param {{ uri: string, cid: string }} embedRef - the quoted post's AT URI and CID
   */
  async function createQuotePost(text, embedRef) {
    return createPost(text, null, [], embedRef);
  }

  async function resolvePostUrl(url) {
    const m = url.match(/bsky\.app\/profile\/([^/]+)\/post\/([^/?#]+)/);
    if (!m) throw new Error('Not a recognized bsky.app post URL.');
    const handle = m[1];
    const rkey   = m[2];

    // Resolve handle → DID
    const identity = await get('com.atproto.identity.resolveHandle', { handle });
    return `at://${identity.did}/app.bsky.feed.post/${rkey}`;
  }

  async function resolveHandle(handle) {
    return get('com.atproto.identity.resolveHandle', { handle });
  }

  async function muteActor(did) {
    return authPost('app.bsky.graph.muteActor', { actor: did });
  }

  /** Accounts the signed-in user has muted, newest first. */
  async function getMutes(limit = 100, cursor) {
    return authGet('app.bsky.graph.getMutes', { limit, cursor });
  }

  /** Accounts the signed-in user has blocked, newest first. */
  async function getBlocks(limit = 100, cursor) {
    return authGet('app.bsky.graph.getBlocks', { limit, cursor });
  }

  async function unmuteActor(did) {
    return authPost('app.bsky.graph.unmuteActor', { actor: did });
  }

  async function blockActor(subjectDid) {
    const session = AUTH.getSession();
    return authPost('com.atproto.repo.createRecord', {
      repo:       session.did,
      collection: 'app.bsky.graph.block',
      record: {
        $type:     'app.bsky.graph.block',
        subject:   subjectDid,
        createdAt: new Date().toISOString(),
      },
    });
  }

  async function unblockActor(blockUri) {
    const session = AUTH.getSession();
    const parts = blockUri.split('/');
    return authPost('com.atproto.repo.deleteRecord', {
      repo:       session.did,
      collection: 'app.bsky.graph.block',
      rkey:       parts[parts.length - 1],
    });
  }

  async function getAuthorFeedFull(actor, limit = 50, cursor) {
    return authGet('app.bsky.feed.getAuthorFeed', {
      actor, limit, cursor, filter: 'posts_no_replies',
    });
  }

  /** Fetch author feed including replies, for M15 interaction graph analysis. */
  async function getAuthorFeedWithReplies(actor, limit = 100) {
    return authGet('app.bsky.feed.getAuthorFeed', {
      actor, limit, filter: 'posts_with_replies',
    });
  }

  /** Get actors that a given actor follows (app.bsky.graph.getFollows). */
  async function getActorFollows(actor, limit = 100, cursor) {
    return authGet('app.bsky.graph.getFollows', { actor, limit, cursor });
  }

  /** Get actors that follow a given actor (app.bsky.graph.getFollowers). */
  async function getActorFollowers(actor, limit = 100, cursor) {
    return authGet('app.bsky.graph.getFollowers', { actor, limit, cursor });
  }

  async function getLikes(uri, limit = 50, cursor) {
    return authGet('app.bsky.feed.getLikes', { uri, limit, cursor });
  }

  async function getRepostedBy(uri, limit = 50, cursor) {
    return authGet('app.bsky.feed.getRepostedBy', { uri, limit, cursor });
  }

  /* ---- Chat API helpers (M16) ---- */
  const CHAT_BASE = 'https://api.bsky.chat/xrpc/';

  async function chatFetch(nsid, url, init = {}) {
    return withAuth(async (token) => {
      const res = await fetch(url, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const e = new Error(err.message || `Chat ${nsid} failed: ${res.status}`);
        e.status = res.status;
        e.error  = err.error;
        throw e;
      }
      return res.json();
    });
  }

  async function chatGet(nsid, params = {}) {
    const url = new URL(CHAT_BASE + nsid);
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      if (Array.isArray(v)) {
        v.forEach(item => url.searchParams.append(k, item));
      } else {
        url.searchParams.set(k, v);
      }
    });
    return chatFetch(nsid, url.toString());
  }

  async function chatPost(nsid, body = {}) {
    return chatFetch(nsid, CHAT_BASE + nsid, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  async function listConvos(cursor) {
    return chatGet('chat.bsky.convo.listConvos', { limit: 30, cursor });
  }

  async function getConvo(convoId) {
    return chatGet('chat.bsky.convo.getConvo', { convoId });
  }

  async function getConvoMessages(convoId, cursor) {
    return chatGet('chat.bsky.convo.getMessages', { convoId, limit: 50, cursor });
  }

  async function sendMessage(convoId, text) {
    return chatPost('chat.bsky.convo.sendMessage', {
      convoId,
      message: { $type: 'chat.bsky.convo.defs#messageInput', text },
    });
  }

  async function getConvoForMembers(members) {
    return chatGet('chat.bsky.convo.getConvoForMembers', { members });
  }

  async function updateRead(convoId, messageId) {
    return chatPost('chat.bsky.convo.updateRead', { convoId, messageId });
  }

  async function leaveConvo(convoId) {
    return chatPost('chat.bsky.convo.leaveConvo', { convoId });
  }

  /* ---- Group chats + reactions (parity with iOS, June 2026 lexicons) ----
     Same chat host/headers as the 1:1 convo calls above. A convo is a GROUP
     when convo.kind?.$type ends with "#groupConvo". */

  // Group conversations (chat.bsky.group.*)
  async function createGroup(name, members) {
    // `members` excludes the creator (max 49). Returns { convo }.
    return chatPost('chat.bsky.group.createGroup', { name, members });
  }

  async function addGroupMembers(convoId, members) {
    return chatPost('chat.bsky.group.addMembers', { convoId, members });
  }

  async function removeGroupMembers(convoId, members) {
    return chatPost('chat.bsky.group.removeMembers', { convoId, members });
  }

  async function listJoinRequests(convoId, cursor) {
    return chatGet('chat.bsky.group.listJoinRequests', { convoId, limit: 50, cursor });
  }

  async function approveJoinRequest(convoId, member) {
    return chatPost('chat.bsky.group.approveJoinRequest', { convoId, member });
  }

  async function rejectJoinRequest(convoId, member) {
    return chatPost('chat.bsky.group.rejectJoinRequest', { convoId, member });
  }

  // Join a group via an invite-link code. Returns { status: "joined"|"pending", convo? }.
  async function requestJoinGroup(code) {
    return chatPost('chat.bsky.group.requestJoin', { code });
  }

  async function createJoinLink(convoId, joinRule = 'anyone', requireApproval = false) {
    return chatPost('chat.bsky.group.createJoinLink', { convoId, joinRule, requireApproval });
  }

  // Convo requests + reactions (chat.bsky.convo.*)
  async function listConvoRequests(cursor) {
    return chatGet('chat.bsky.convo.listConvoRequests', { limit: 50, cursor });
  }

  async function acceptConvo(convoId) {
    return chatPost('chat.bsky.convo.acceptConvo', { convoId });
  }

  // `value` is a single emoji grapheme; returns { message } with the full
  // updated reactions array — use it to refresh local state.
  async function addReaction(convoId, messageId, value) {
    return chatPost('chat.bsky.convo.addReaction', { convoId, messageId, value });
  }

  async function removeReaction(convoId, messageId, value) {
    return chatPost('chat.bsky.convo.removeReaction', { convoId, messageId, value });
  }

  /* Signed out: the public AppView answers reads with no session at all. */
  async function publicGet(lexicon, params) {
    const url = new URL(`https://public.api.bsky.app/xrpc/${lexicon}`);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url.toString());
    if (!res.ok) throw Object.assign(new Error(`API error ${res.status}`), { status: res.status });
    return res.json();
  }
  const getPublicThread     = (uri)   => publicGet('app.bsky.feed.getPostThread', { uri, depth: 6 });
  const getPublicProfile    = (actor) => publicGet('app.bsky.actor.getProfile', { actor });
  const getPublicAuthorFeed = (actor) => publicGet('app.bsky.feed.getAuthorFeed', { actor, limit: 30, filter: 'posts_no_replies' });

  return {
    getPublicThread,
    getPublicProfile,
    getPublicAuthorFeed,
    searchPosts,
    searchActors,
    getTimeline,
    getFeed,
    getFeedGenerator,
    sendInteractions,
    getProfiles,
    getMutes,
    getBlocks,
    getPreferences,
    setAcceptLabelers,
    getPostThread,
    getPost,
    uploadBlob,
    createPost,
    likePost,
    unlikePost,
    repost,
    unrepost,
    followActor,
    unfollowActor,
    getOwnProfile,
    getActorProfile,
    getAuthorFeed,
    listNotifications,
    getUnreadCount,
    updateSeen,
    resolvePostUrl,
    createReport,
    refreshOnce: (fallback) => refreshOnce(AUTH.getSession()?.refreshJwt || fallback),
    resolveHandle,
    getRecord,
    putRecord,
    createQuotePost,
    muteActor,
    unmuteActor,
    blockActor,
    unblockActor,
    getAuthorFeedFull,
    getAuthorFeedWithReplies,
    getActorFollows,
    getActorFollowers,
    getLikes,
    getRepostedBy,
    listConvos,
    getConvo,
    getConvoMessages,
    sendMessage,
    getConvoForMembers,
    updateRead,
    leaveConvo,
    createGroup,
    addGroupMembers,
    removeGroupMembers,
    listJoinRequests,
    approveJoinRequest,
    rejectJoinRequest,
    requestJoinGroup,
    createJoinLink,
    listConvoRequests,
    acceptConvo,
    addReaction,
    removeReaction,
  };
})();
