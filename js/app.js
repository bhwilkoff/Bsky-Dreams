/**
 * app.js — UI orchestration for Bsky Dreams
 *
 * Handles view transitions, event wiring, and DOM rendering.
 * All API calls go through api.js. All auth operations go through auth.js.
 */


(function () {
  'use strict';

  /* ================================================================
     DOM REFERENCES
  ================================================================ */
  const $ = (id) => document.getElementById(id);

  const authScreen     = $('auth-screen');
  const appScreen      = $('app-screen');
  const authForm       = $('auth-form');
  const authError      = $('auth-error');
  const authSubmit     = $('auth-submit');

  const navFeedBtn      = $('nav-feed-btn');
  const navSearchBtn    = $('nav-search-btn');
  const navComposeBtn   = $('nav-compose-btn');
  const navNotifBtn     = $('nav-notif-btn');
  const navTvBtn        = $('nav-tv-btn');
  const navStreamBtn    = $('nav-stream-btn');
  const navProfileBtn   = $('nav-profile-btn');
  const navAnalyticsBtn = $('nav-analytics-btn');
  const navTimelineBtn       = $('nav-timeline-btn');
  const navReaderBtn         = $('nav-reader-btn');
  const navDmsBtn            = $('nav-dms-btn');
  const navConstellationBtn  = $('nav-constellation-btn');
  const navAvatar      = $('nav-avatar');
  const navHandle      = $('nav-handle');

  const viewFeed          = $('view-feed');
  const viewSearch        = $('view-search');
  const viewCompose       = $('view-compose');
  const viewThread        = $('view-thread');
  const viewProfile       = $('view-profile');
  const viewNotifications = $('view-notifications');
  const viewTv            = $('view-tv');
  const viewStream        = $('view-stream');
  const viewAnalytics     = $('view-analytics');
  const viewTimeline      = $('view-timeline');
  const viewReader        = $('view-reader');
  const viewDms           = $('view-dms');
  const viewConstellation = $('view-constellation');

  const feedResults    = $('feed-results');
  const ptrIndicator   = $('ptr-indicator');
  const feedSentinel    = $('feed-load-sentinel');    // M60: infinite scroll sentinel
  const searchSentinel  = $('search-load-sentinel');  // infinite scroll sentinel
  const profileSentinel = $('profile-load-sentinel'); // infinite scroll sentinel
  const notifSentinel   = $('notif-load-sentinel');   // infinite scroll sentinel
  const feedTabFollowing = $('feed-tab-following');
  const feedTabDiscover  = $('feed-tab-discover');

  const profileHeaderEl    = $('profile-header');
  const profileFeedEl      = $('profile-feed');
  const profileBackBtn     = $('profile-back-btn');

  const searchForm     = $('search-form');
  const searchInput    = $('search-input');
  const searchResults  = $('search-results');
  const filterChips    = document.querySelectorAll('.filter-chip');

  const composeForm          = $('compose-form');
  const composeText          = $('compose-text');
  const composeCount         = $('compose-char-count');
  const composeError         = $('compose-error');
  const composeSuccess       = $('compose-success');
  const composeAvatar        = $('compose-avatar');
  const composeImgBtn        = $('compose-img-btn');
  const composeImgInput      = $('compose-img-input');
  const composeImagesPreview = $('compose-images-preview');

  const notifList        = $('notif-list');
  const notifBadge       = $('notif-badge');
  const notifRefreshBtn  = $('notif-refresh-btn');

  const channelsSidebar   = $('channels-sidebar');
  const channelsList      = $('channels-list');
  const sidebarCloseBtn   = $('sidebar-close-btn');
  const sidebarOverlay    = $('sidebar-overlay');
  const navChannelsBtn    = $('nav-channels-btn');

  const threadContent    = $('thread-content');
  const threadBackBtn    = $('thread-back-btn');

  const profileMenu      = $('profile-menu');
  const menuDisplayName  = $('menu-display-name');
  const menuHandle       = $('menu-handle');
  const menuSignOut      = $('menu-sign-out');

  const loadingOverlay   = $('loading-overlay');

  const reportModal        = $('report-modal');
  const reportModalClose   = $('report-modal-close');
  const reportModalCancel  = $('report-modal-cancel');
  const reportModalSubmit  = $('report-modal-submit');
  const reportModalSubtitle = $('report-modal-subtitle');
  const reportModalError   = $('report-modal-error');
  const reportNote         = $('report-note');

  const scrollToTopBtn   = $('scroll-to-top-btn');  // M34 scroll-to-top

  const quoteModal        = $('quote-modal');          // M30 quote post
  const quoteModalClose   = $('quote-modal-close');
  const quoteModalCancel  = $('quote-modal-cancel');
  const quoteModalSubmit  = $('quote-modal-submit');
  const quoteModalText    = $('quote-modal-text');
  const quoteModalCount   = $('quote-modal-count');
  const quoteModalError   = $('quote-modal-error');
  const quoteModalPreview = $('quote-modal-preview');
  const quoteSuccessBanner = $('quote-success-banner'); // M51
  const quotePostLink      = $('quote-post-link');      // M51
  const quoteSuccessClose  = $('quote-success-close'); // M51

  const imageLightbox    = $('image-lightbox');
  const lightboxImg      = $('lightbox-img');
  const lightboxCaption  = $('lightbox-caption');
  const lightboxCounter  = $('lightbox-counter');
  const lightboxDots     = $('lightbox-dots');
  const lightboxPrevBtn  = $('lightbox-prev');
  const lightboxNextBtn  = $('lightbox-next');
  const lightboxCloseBtn    = $('lightbox-close');
  const lightboxDownloadBtn = $('lightbox-download');

  const adultToggle      = $('hide-adult-toggle');
  const advToggleBtn     = $('advanced-toggle-btn');
  const advPanel         = $('advanced-panel');
  const advAuthorEl      = $('adv-author');
  const advMentionsEl    = $('adv-mentions');
  const advLangEl        = $('adv-lang');
  const advDomainEl      = $('adv-domain');
  const advSinceEl       = $('adv-since');
  const advUntilEl       = $('adv-until');

  /* ================================================================
     STATE
  ================================================================ */
  let currentView        = 'feed';
  let activeFilter       = 'posts';
  let currentThread      = null;  // { rootUri, rootCid, authorHandle }
  let ownProfile         = null;
  let hideAdultContent   = true;
  let lastSearchResults  = [];   // cached for toggle re-renders
  let lastSearchType     = null; // 'posts' | 'actors'
  // Discovery sources (Conversations + Trending). Following uses getTimeline only.
  const DISCOVER_FEED_URI  = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot';
  const WITH_FRIENDS_URI   = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/with-friends';

  // Three flat top-level feeds: 'following' | 'conversations' | 'trending'.
  // Following = your follows, chronological (getTimeline only). Conversations (default) +
  // Trending are both personalized + moderated discovery — they differ only in ranking.
  // ("In Network" / 'network' was removed as redundant: network-awareness is always on in
  // discovery ranking, and a chronological Following already covers your graph.) Persisted
  // to localStorage; old 'discover'/'network' values migrate to 'conversations'.
  let feedMode           = localStorage.getItem('nb_feed_mode') || 'conversations';
  if (feedMode === 'discover' || feedMode === 'network') feedMode = 'conversations';
  if (!['following', 'conversations', 'trending'].includes(feedMode)) feedMode = 'conversations';

  // ---- Rebuilt Discover: personalized + conversation-weighted (ports iOS DiscoverEngine) ----
  // The user's own Bluesky moderation settings, fetched once per session so Discover
  // honors them: { adultEnabled, hiddenLabels:Set, mutedWords:[lowercased] }.
  let moderationPrefs    = { adultEnabled: false, hiddenLabels: new Set(), mutedWords: [] };
  // Topic hashtags drawn from the user's OWN recent posts — their declared interests.
  let interestTags       = new Set();
  // The one load of preferences, interests and lessons that every feed waits for.
  let discoverContext    = null;
  // why-chip reasons keyed by post URI, computed at merge time.
  let discoverWhy        = {};

  let feedCursor         = null; // pagination cursor for home feed (timeline / whats-hot)
  let feedCursorFriends  = null; // pagination cursor for with-friends (discovery secondary)
  let feedLoaded         = false; // true after first load
  let profileActor       = null; // handle/DID currently shown in profile view
  let profileCursor      = null; // pagination cursor for profile feed
  let notifCursor        = null; // pagination cursor for notifications
  let notifLoaded        = false;
  let notifCountAsk      = 0;    // raised to drop an unread count that is still on its way
  let composeImages      = [];   // array of { file, previewUrl, altInput } for pending uploads
  let searchCursor       = null; // M48: pagination cursor for search results
  let lastSearchQuery    = '';   // M48: last query so "load more" knows what to append
  let lastSearchSort     = 'top'; // M48: last sort so "load more" preserves it
  let lastSearchOpts     = {};   // M48: last advanced opts for "load more"
  let searchMediaFilters = new Set(); // M49: active media-type filter keys

  // Avatar fallback — SVG with Memphis design + Bsky Dreams cloud logo
  const AVATAR_FALLBACK = 'assets/app-icon.png';
  // Expose for use in innerHTML onerror attributes
  window._bskyAvatarFallback = AVATAR_FALLBACK;

  // Helper to wire fallback onto a programmatically created <img>
  function setAvatarSrc(imgEl, src) {
    imgEl.src = src || AVATAR_FALLBACK;
    imgEl.onerror = function () { this.onerror = null; this.src = AVATAR_FALLBACK; };
  }

  // M42 — Video upload state
  const VIDEO_DAILY_KEY   = 'bsky_video_daily';
  const DAILY_VIDEO_LIMIT = 25;
  let composeVideo = null; // { file, objectUrl, duration, aspectRatio } | null
  let quoteVideo   = null; // same shape

  // M40 — Seen-posts deduplication (unified across all interfaces)
  const FEED_SEEN_KEY = 'bsky_feed_seen';
  const FEED_SEEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days — matches cloud sync window
  let feedSeenMap     = loadFeedSeen();  // Map<uri, { seenAt, likeCount, repostCount }>
  let feedSeenBypass  = false;           // session flag: "show anyway" escape hatch
  let leavingAccount  = false;           // set once the account's data is cleared; nothing is saved after

  // M20 — Cross-device prefs sync
  const PREFS_COLLECTION     = 'app.bsky-dreams.prefs';
  const PREFS_RKEY           = 'self';
  const CHANNELS_SYNCED_KEY  = 'bsky_channels_synced_at'; // timestamp of last successful cloud push
  let prefsSyncTimer         = null;

  // M20+ — Cross-device seen-posts sync (7-day rolling window)
  const SEEN_SYNC_COLLECTION = 'app.bsky-dreams.seen';
  const SEEN_SYNC_RKEY       = 'recent';
  const SEEN_SYNC_WINDOW_MS  = 7 * 24 * 60 * 60 * 1000; // 7 days in ms
  const FEED_SEEN_MAX        = 5000; // FIFO cap applied during cloud merge
  const SEEN_SYNC_MAX        = 3000; // newest kept in the synced record
  let seenSyncTimer          = null;

  // Unsent reply and quote text, by the post it answers.
  const replyDrafts = new Map();
  const quoteDrafts = new Map();

  // M30 — Quote post state
  let quoteModalPostRef  = null;  // { uri, cid, post } being quoted

  /* ================================================================
     CHANNELS (M11) — Saved Searches / Channel Sidebar
  ================================================================ */
  const CHANNELS_KEY = 'bsky_channels';

  function channelsLoad() {
    try { return JSON.parse(localStorage.getItem(CHANNELS_KEY) || '[]'); }
    catch { return []; }
  }

  function channelsSave(list) {
    if (leavingAccount) return;
    localStorage.setItem(CHANNELS_KEY, JSON.stringify(list));
  }

  function channelsAdd(name, query) {
    const list = channelsLoad();
    // Avoid duplicates (same query, case-insensitive)
    if (list.some((c) => c.query.toLowerCase() === query.toLowerCase())) return null;
    const id = String(Date.now());
    list.push({
      id,
      name: name || query,
      query,
      lastSeenAt: new Date().toISOString(),
      unreadCount: 0,
    });
    channelsSave(list);
    schedulePrefsSync(); // M20
    return id;
  }

  function channelsRemove(id) {
    channelsSave(channelsLoad().filter((c) => c.id !== id));
    schedulePrefsSync(); // M20
  }

  function channelsRename(id, newName) {
    const list = channelsLoad();
    const ch = list.find((c) => c.id === id);
    if (ch) { ch.name = newName; channelsSave(list); schedulePrefsSync(); } // M20
  }

  function channelsMarkSeen(id) {
    const list = channelsLoad();
    const ch = list.find((c) => c.id === id);
    if (ch) {
      ch.lastSeenAt  = new Date().toISOString();
      ch.unreadCount = 0;
      channelsSave(list);
    }
  }

  function channelsSetUnread(id, count) {
    const list = channelsLoad();
    const ch = list.find((c) => c.id === id);
    if (ch && ch.unreadCount !== count) {
      ch.unreadCount = count;
      channelsSave(list);
      renderChannelsSidebar();
    }
  }

  /** Render the full channel list into the sidebar. */
  function renderChannelsSidebar() {
    if (!channelsList) return;
    const list = channelsLoad();
    channelsList.innerHTML = '';

    if (!list.length) {
      const empty = document.createElement('p');
      empty.className   = 'channels-empty';
      empty.textContent = 'No channels yet. Search for something and save it as a channel!';
      channelsList.appendChild(empty);
      return;
    }

    list.forEach((ch) => {
      const item = document.createElement('div');
      item.className = 'channel-item';

      // Main button: name + unread badge
      const btn = document.createElement('button');
      btn.type      = 'button';
      btn.className = 'channel-btn';
      btn.setAttribute('aria-label', `Open channel: ${ch.name}${ch.unreadCount ? ' (new posts)' : ''}`);

      const glyphEl = document.createElement('span');
      glyphEl.className = 'channel-glyph';
      glyphEl.setAttribute('aria-hidden', 'true');
      if (ch.type === 'timeline') {
        glyphEl.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><line x1="2" y1="12" x2="22" y2="12"/><line x1="6" y1="8" x2="6" y2="16"/><line x1="12" y1="6" x2="12" y2="18"/><line x1="18" y1="8" x2="18" y2="16"/></svg>`;
      } else {
        glyphEl.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>`;
      }

      const nameEl = document.createElement('span');
      nameEl.className   = 'channel-name';
      nameEl.textContent = ch.name;
      btn.insertBefore(glyphEl, btn.firstChild);
      btn.appendChild(nameEl);

      if (ch.unreadCount > 0) {
        const badge = document.createElement('span');
        badge.className = 'channel-badge';
        badge.setAttribute('aria-hidden', 'true');
        btn.appendChild(badge);
      }

      btn.addEventListener('click', () => openChannel(ch));
      item.appendChild(btn);

      // ⋮ options button
      const menuBtn = document.createElement('button');
      menuBtn.type      = 'button';
      menuBtn.className = 'channel-menu-btn';
      menuBtn.setAttribute('aria-label', `Options for ${ch.name}`);
      menuBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14" aria-hidden="true"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>`;
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        showChannelMenu(ch, menuBtn);
      });
      item.appendChild(menuBtn);

      channelsList.appendChild(item);
    });
  }

  /** Show the options menu for a channel. */
  function showChannelMenu(ch, menuBtn) {
    openMenu(menuBtn, [
      {
        label: 'Rename',
        run: () => {
          const newName = prompt(`Rename "${ch.name}":`, ch.name);
          if (newName?.trim()) {
            channelsRename(ch.id, newName.trim());
            renderChannelsSidebar();
          }
        },
      },
      {
        label: 'Delete channel',
        danger: true,
        run: () => { channelsRemove(ch.id); renderChannelsSidebar(); },
      },
    ]);
  }

  /** Open a saved channel: run its search and mark it as seen. */
  function openChannel(ch) {
    // Close mobile drawer
    closeSidebar();

    if (ch.type === 'timeline') {
      showView('timeline');
      $('timeline-search-input').value = ch.query;
      tlDoSearch();
    } else {
      // Populate search input and set filter to "latest"
      searchInput.value = ch.query;
      setSearchFilter('latest');

      // Switch to search view and run the search
      showView('search');
      searchForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }

    // Mark channel as seen (clear badge)
    channelsMarkSeen(ch.id);
    renderChannelsSidebar();
  }

  /**
   * Background check for unread posts in all channels.
   * Runs once per session after login, spacing API calls 700ms apart.
   * Updates unread counts and re-renders the sidebar.
   */
  async function checkChannelUnreads() {
    const list = channelsLoad();
    if (!list.length) return;

    for (const ch of list) {
      try {
        const data  = await API.searchPosts(ch.query, 'latest', 5);
        const posts = data.posts || [];
        if (!posts.length) continue;

        const lastSeen = ch.lastSeenAt;
        const unread   = lastSeen
          ? posts.filter((p) => (p.record?.createdAt || p.indexedAt || '') > lastSeen).length
          : 0;

        channelsSetUnread(ch.id, unread);
      } catch { /* silent — network failures don't break the app */ }

      // Throttle: 700ms between checks to avoid rate-limit
      await new Promise((r) => setTimeout(r, 700));
    }
  }

  /** Inject a "Save as channel" button above search results (after search). */
  function showSaveChannelBtn(query) {
    // Remove any stale save button
    document.querySelector('.save-channel-area')?.remove();

    const area = document.createElement('div');
    area.className = 'save-channel-area';

    const existing = channelsLoad().some(
      (c) => c.query.toLowerCase() === query.toLowerCase()
    );

    const btn = document.createElement('button');
    btn.type      = 'button';
    btn.className = 'btn btn-ghost save-channel-btn';

    if (existing) {
      btn.innerHTML  = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg> Saved`;
      btn.disabled = true;
    } else {
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg> Save as channel`;
      btn.addEventListener('click', () => {
        const defaultName = query.length > 40 ? query.slice(0, 40) + '…' : query;
        const name = prompt('Channel name:', defaultName);
        if (name === null) return; // cancelled
        channelsAdd(name.trim() || defaultName, query);
        renderChannelsSidebar();
        // Update button to saved state
        btn.innerHTML  = `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg> Saved!`;
        btn.disabled = true;
      });
    }

    area.appendChild(btn);
    // Insert above search-results div
    searchResults.parentNode.insertBefore(area, searchResults);
  }

  /* ---- M43: Sidebar toggle (mobile-only drawer; desktop sidebar always open) ---- */
  const drawerWidth = window.matchMedia('(max-width: 767px)');
  // A closed drawer is off screen, so nothing in it may take focus.
  const syncDrawerInert = () => {
    channelsSidebar.inert = drawerWidth.matches && !channelsSidebar.classList.contains('open');
  };
  drawerWidth.addEventListener('change', syncDrawerInert);
  syncDrawerInert();

  function openSidebar() {
    if (window.innerWidth >= 768) return; // desktop: always open, no toggle needed
    channelsSidebar.classList.add('open');
    syncDrawerInert();
    sidebarOverlay.hidden = false;
    navChannelsBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('sidebar-is-open'); // lock background scroll
    scrollToTopBtn.hidden = true; // hide while sidebar covers the screen
    // The drawer is visible only once its transition has started.
    requestAnimationFrame(() => sidebarCloseBtn.focus({ preventScroll: true }));
  }

  function closeSidebar() {
    if (window.innerWidth >= 768) return; // desktop: never close
    if (!channelsSidebar.classList.contains('open')) return;
    channelsSidebar.classList.remove('open');
    syncDrawerInert();
    sidebarOverlay.hidden = true;
    navChannelsBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('sidebar-is-open'); // restore background scroll
    navChannelsBtn.focus({ preventScroll: true });
    // Restore scroll-to-top based on whether the current view is scrolled far enough
    const activeView = document.querySelector('.view:not([hidden])');
    scrollToTopBtn.hidden = !activeView || activeView.scrollTop < 300;
  }

  navChannelsBtn.addEventListener('click', () => {
    channelsSidebar.classList.contains('open') ? closeSidebar() : openSidebar();
  });
  sidebarCloseBtn.addEventListener('click', closeSidebar);
  sidebarOverlay.addEventListener('click',  closeSidebar);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && channelsSidebar.classList.contains('open')) closeSidebar();
  });

  /* ---- M43: Sidebar own-profile section ---- */
  const sidebarOwnProfile  = $('sidebar-own-profile');
  const sidebarOwnAvatar   = $('sidebar-own-avatar');
  const sidebarOwnName     = $('sidebar-own-name');
  const sidebarOwnHandle   = $('sidebar-own-handle');
  const sidebarSignOutBtn  = $('sidebar-sign-out-btn');
  const sidebarSettingsBtn = $('sidebar-settings-btn');

  function updateSidebarProfile(profile) {
    if (!profile) { sidebarOwnProfile.hidden = true; return; }
    setAvatarSrc(sidebarOwnAvatar, profile.avatar);
    sidebarOwnAvatar.alt    = profile.displayName || profile.handle || '';
    sidebarOwnName.textContent   = profile.displayName || profile.handle || '';
    sidebarOwnHandle.textContent = `@${profile.handle || ''}`;
    sidebarOwnProfile.hidden = false;
  }

  sidebarOwnProfile.addEventListener('click', () => {
    if (ownProfile) {
      closeSidebar();
      openProfile(ownProfile.handle);
    }
  });

  // What this browser keeps for the signed-in account, and whose it is.
  const ACCOUNT_DATA_KEYS = ['bsky_feed_seen', 'bsky_reader_seen', 'bsky_tv_seen', 'bsky_channels',
    'bsky_channels_synced_at', 'bsky_video_daily', 'bsky_feed_filters', 'bsky_feed_lessons'];
  const DATA_OWNER_KEY = 'bsky_data_owner';

  /**
   * Forget the account's data, in storage and in memory. The page must be
   * left right after: as it hides it would otherwise write the seen posts it
   * still holds straight back.
   */
  function clearAccountData() {
    leavingAccount = true;
    replyDrafts.clear();
    quoteDrafts.clear();
    feedSeenMap.clear();
    [...ACCOUNT_DATA_KEYS, DATA_OWNER_KEY].forEach((k) => {
      try { localStorage.removeItem(k); } catch { /* storage unavailable */ }
    });
  }

  /**
   * Sign out = forget this account entirely, then reload. Per-account state
   * (seen posts, channels, the 30s seen-sync timer, DM polling, players) lives
   * in dozens of closures; a reload is the only reset that can't miss one —
   * otherwise account A's seen URIs could sync into account B's repo.
   */
  function signOut() {
    clearTimeout(seenSyncTimer);
    AUTH.clearSession();
    AUTH.clearCredentials();
    clearAccountData();
    location.replace(location.pathname);
  }

  sidebarSignOutBtn.addEventListener('click', signOut);

  /* ================================================================
     SETTINGS MODAL (M52)
  ================================================================ */
  const settingsModal      = $('settings-modal');
  const settingsHandleDisp = $('settings-handle-display');
  const settingsDidDisp    = $('settings-did-display');
  const settingsSavedLogin = $('settings-saved-login-display');
  const settingsForgetBtn  = $('settings-forget-login');
  const settingsDefaultTab = $('settings-default-tab');
  const settingsSeenCount  = $('settings-seen-count');
  const settingsTvCount    = $('settings-tv-count');
  const settingsClearSeen  = $('settings-clear-seen');
  const settingsClearTv    = $('settings-clear-tv');

  /* ── Dark mode ────────────────────────────────────────────────── */
  const THEME_KEY = 'bsky_theme';
  const moonSVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  const sunSVG  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';

  /** Saved choice wins; otherwise follow the OS (mirrors js/theme-boot.js). */
  function prefersDark() {
    const saved = localStorage.getItem(THEME_KEY);
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function applyTheme(isDark) {
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    const toggleIcon  = document.getElementById('theme-toggle-icon');
    const toggleLabel = document.getElementById('theme-toggle-label');
    if (toggleIcon)  toggleIcon.outerHTML = isDark ? moonSVG.replace('<svg ', '<svg id="theme-toggle-icon" ') : sunSVG.replace('<svg ', '<svg id="theme-toggle-icon" ');
    if (toggleLabel) toggleLabel.textContent = isDark ? 'Dark' : 'Light';
  }

  // Apply saved theme on page load
  applyTheme(prefersDark());

  /* --- Accent color --- */
  function applyAccentColor(accent, accentDark, accentLight) {
    const root = document.documentElement;
    root.style.setProperty('--color-accent',       accent);
    root.style.setProperty('--color-accent-dark',  accentDark);
    root.style.setProperty('--color-accent-light', accentLight);
    root.style.setProperty('--color-on-accent',    onAccentColor(accent));
  }

  /** White or near-black, whichever reads better on the accent fill. */
  function onAccentColor(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const onWhite = 1.05 / (lum + 0.05);
    const onBlack = (lum + 0.05) / 0.0533; // #0A0A0A
    return onWhite >= 4.5 || onWhite >= onBlack ? '#FFFFFF' : '#0A0A0A';
  }

  function syncAccentSwatches() {
    const saved = localStorage.getItem('bsky_accent') || '#0047FF';
    document.querySelectorAll('.accent-swatch').forEach(btn => {
      const on = btn.dataset.accent === saved;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', String(on));
      btn.tabIndex = on ? 0 : -1;
    });
  }

  // Apply on load (only if user has overridden the CSS default)
  const savedAccent = localStorage.getItem('bsky_accent');
  if (savedAccent) {
    const savedDark  = localStorage.getItem('bsky_accent_dark')  || savedAccent;
    const savedLight = localStorage.getItem('bsky_accent_light') || '#E6EDFF';
    applyAccentColor(savedAccent, savedDark, savedLight);
  }

  // Radio group keys: arrows move the choice.
  document.getElementById('accent-swatch-row').addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll('.accent-swatch')];
    const next = all[(all.indexOf(e.target) + step + all.length) % all.length];
    next.focus();
    next.click();
  });

  document.getElementById('accent-swatch-row').addEventListener('click', (e) => {
    const btn = e.target.closest('.accent-swatch');
    if (!btn) return;
    const accent      = btn.dataset.accent;
    const accentDark  = btn.dataset.accentDark;
    const accentLight = btn.dataset.accentLight;
    localStorage.setItem('bsky_accent',       accent);
    localStorage.setItem('bsky_accent_dark',  accentDark);
    localStorage.setItem('bsky_accent_light', accentLight);
    applyAccentColor(accent, accentDark, accentLight);
    syncAccentSwatches();
  });

  function openSettings() {
    const session = AUTH.getSession();
    settingsHandleDisp.textContent = session?.handle ? `@${session.handle}` : '—';
    settingsDidDisp.textContent    = session?.did    || '—';

    const creds = AUTH.getSavedCredentials();
    if (creds) {
      settingsSavedLogin.textContent = `@${creds.identifier}`;
      settingsForgetBtn.disabled     = false;
    } else {
      settingsSavedLogin.textContent = 'None saved';
      settingsForgetBtn.disabled     = true;
    }

    // Rebuild the default-tab options to match the three flat feed modes (the static HTML
    // only ships Discover/Following). Migrate any legacy stored value to 'conversations'.
    if (settingsDefaultTab.dataset.triple !== '1') {
      settingsDefaultTab.innerHTML =
        '<option value="following">Following</option>' +
        '<option value="conversations">Conversations</option>' +
        '<option value="trending">Trending</option>';
      settingsDefaultTab.dataset.triple = '1';
    }
    let storedTab = localStorage.getItem('bsky_default_tab') || 'conversations';
    if (storedTab === 'discover' || storedTab === 'network') storedTab = 'conversations';
    settingsDefaultTab.value = storedTab;

    pruneFeedSeen();
    settingsSeenCount.textContent = `${feedSeenMap.size.toLocaleString()} posts (last 7 days)`;

    try {
      const tvRaw  = localStorage.getItem('bsky_tv_seen');
      const tvCnt  = tvRaw ? JSON.parse(tvRaw).length : 0;
      settingsTvCount.textContent = `${tvCnt.toLocaleString()} videos`;
    } catch {
      settingsTvCount.textContent = '0 videos';
    }

    syncAccentSwatches();
    applyTheme(prefersDark());

    settingsModal.hidden = false;
    closeSidebar();
  }

  function closeSettings() {
    settingsModal.hidden = true;
  }

  sidebarSettingsBtn.addEventListener('click', openSettings);

  $('settings-modal-close').addEventListener('click', closeSettings);
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettings();
  });

  settingsForgetBtn.addEventListener('click', () => {
    AUTH.clearCredentials();
    settingsSavedLogin.textContent = 'None saved';
    settingsForgetBtn.disabled     = true;
  });

  settingsDefaultTab.addEventListener('change', () => {
    const tab = settingsDefaultTab.value;
    localStorage.setItem('bsky_default_tab', tab);
    setFeedMode(tab);
  });

  // Dark mode toggle
  document.getElementById('settings-theme-toggle')?.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const next = !isDark;
    localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    applyTheme(next);
  });

  settingsClearSeen.addEventListener('click', () => {
    feedSeenMap.clear();
    saveFeedSeen();
    feedSeenBypass = false;
    settingsSeenCount.textContent = '0 posts';
  });

  settingsClearTv.addEventListener('click', () => {
    $('tv-clear-history-btn').click();
    settingsTvCount.textContent = '0 videos';
  });

  /* ================================================================
     LOADING HELPERS
  ================================================================ */
  function showLoading() {
    loadingOverlay.hidden = false;
  }

  function hideLoading() {
    loadingOverlay.hidden = true;
  }

  function showError(el, msg) {
    el.textContent = msg;
    el.hidden = false;
  }

  function hideError(el) {
    el.textContent = '';
    el.hidden = true;
  }

  /* ================================================================
     REPORT MODAL
  ================================================================ */
  let reportSubject = null; // { subject, subtitle } set by openReportModal

  function openReportModal({ subject, subtitle }) {
    reportSubject = subject;
    reportModalSubtitle.textContent = subtitle || '';
    reportNote.value = '';
    hideError(reportModalError);
    // Default to "Other" radio
    const defaultRadio = reportModal.querySelector('input[value="com.atproto.moderation.defs#reasonOther"]');
    if (defaultRadio) defaultRadio.checked = true;
    reportModal.hidden = false;
    reportModalSubmit.disabled = false;
    // Focus first radio for accessibility
    const firstRadio = reportModal.querySelector('input[type="radio"]');
    if (firstRadio) firstRadio.focus();
  }

  function closeReportModal() {
    reportModal.hidden = true;
    reportSubject = null;
  }

  reportModalClose.addEventListener('click', closeReportModal);
  reportModalCancel.addEventListener('click', closeReportModal);
  reportModal.addEventListener('click', (e) => {
    if (e.target === reportModal) closeReportModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !reportModal.hidden) closeReportModal();
  });

  /* ================================================================
     BANNER HELPER
  ================================================================ */
  /*
   * Broken-avatar fallback. Inline onerror= attributes are blocked by the CSP
   * (script-src 'self'), so they never ran — one capturing listener instead
   * (image `error` events don't bubble, but they do reach capture listeners).
   */
  const AVATAR_IMG = '.post-avatar, .timeline-card-avatar, .dms-stack-avatar, .dms-convo-avatar';
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.matches('.cnf-avatar')) { img.style.display = 'none'; return; }
    const fb = window._bskyAvatarFallback;
    if (fb && img.matches(AVATAR_IMG) && img.getAttribute('src') !== fb) img.src = fb;
  }, true);

  /*
   * Modal dialogs (keyboard + screen reader): on open, focus moves inside; Tab is
   * trapped; Escape closes the ones without their own handler; on close, focus
   * returns to whatever opened it. Watching `hidden` covers every open/close path.
   */
  (function manageDialogs() {
    const ESCAPE_CLOSE = { 'settings-modal': 'settings-modal-close', 'quote-modal': 'quote-modal-close', 'engagers-overlay': 'engagers-back' };
    const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const dialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')];
    const opener = new Map();
    const observer = new MutationObserver((records) => {
      for (const { target: d } of records) {
        if (d.hidden) {
          const back = opener.get(d);
          opener.delete(d);
          if (back && back.isConnected) back.focus();
        } else if (!opener.has(d)) {
          opener.set(d, document.activeElement);
          requestAnimationFrame(() => { if (!d.contains(document.activeElement)) d.querySelector(FOCUSABLE)?.focus(); });
        }
      }
    });
    dialogs.forEach((d) => observer.observe(d, { attributes: true, attributeFilter: ['hidden'] }));
    document.addEventListener('keydown', (e) => {
      const top = dialogs.filter((d) => !d.hidden).pop();
      if (!top) return;
      if (e.key === 'Escape' && ESCAPE_CLOSE[top.id] && !e.defaultPrevented) {
        e.preventDefault(); // or the same key press also closes a question it opens
        $(ESCAPE_CLOSE[top.id])?.click();
      } else if (e.key === 'Tab') {
        const items = [...top.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  })();

  /*
   * Offline state (lime, matching iOS NBOfflineBanner): a fetch made offline used
   * to surface only as a generic "Failed to fetch".
   */
  (function offlineBanner() {
    const bar = document.createElement('div');
    bar.className = 'offline-banner';
    bar.setAttribute('role', 'status');
    bar.textContent = 'You\'re offline — showing what\'s already loaded.';
    bar.hidden = navigator.onLine;
    document.body.appendChild(bar);
    window.addEventListener('offline', () => { bar.hidden = false; });
    window.addEventListener('online',  () => { bar.hidden = true; });
  })();

  /**
   * Cards open a conversation/profile on click; without this they were
   * unreachable by keyboard. Enter or Space on the focused card (not on a
   * button/link inside it) activates it.
   */
  function makeActivatable(el) {
    el.tabIndex = 0;
    el.addEventListener('keydown', (e) => {
      if (e.target !== el || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      el.click();
    });
  }

  // Skip link: jump keyboard focus past the sidebar to the active view.
  $('skip-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector('.view.active')?.focus();
  });

  function showBanner(text, isError = false, action = null) {
    document.querySelectorAll('.report-success-banner').forEach((b) => b.remove());
    const banner = document.createElement('div');
    banner.className = 'report-success-banner' + (isError ? ' banner-error' : '');
    banner.setAttribute('role', 'status');
    banner.textContent = text;
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'banner-action';
      btn.textContent = action.label;
      btn.addEventListener('click', () => { banner.remove(); action.run(); });
      banner.appendChild(btn);
    }
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), action ? 8000 : 3000);
  }

  /**
   * The one dropdown menu, in the browser's top layer so no card can clip it.
   * `items` is a list of { label, run, danger?, icon? } and null separators.
   */
  function openMenu(trigger, items) {
    document.querySelector('.app-menu')?.remove();

    const menu = document.createElement('div');
    menu.className = 'app-menu channel-dropdown';
    menu.setAttribute('role', 'menu');
    menu.popover = 'auto';
    // A menu's clicks and keys are its own, not the card's or the drawer's.
    menu.addEventListener('click', (e) => e.stopPropagation());

    items.forEach((item) => {
      if (!item) {
        const sep = document.createElement('div');
        sep.className = 'channel-dropdown-sep';
        menu.appendChild(sep);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'channel-dropdown-item' + (item.danger ? ' channel-dropdown-delete' : '');
      btn.setAttribute('role', 'menuitem');
      if (item.icon) btn.innerHTML = item.icon;
      btn.appendChild(document.createTextNode(item.label));
      btn.addEventListener('click', () => {
        menu.hidePopover();
        trigger.focus();
        item.run();
      });
      menu.appendChild(btn);
    });

    menu.addEventListener('keydown', (e) => {
      const entries = [...menu.querySelectorAll('[role="menuitem"]')];
      const at = entries.indexOf(document.activeElement);
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) {
        e.preventDefault();
        entries[(at + step + entries.length) % entries.length].focus();
      } else if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        menu.hidePopover();
        trigger.focus();
      }
    });

    const onScroll = () => menu.hidePopover();
    menu.addEventListener('toggle', (e) => {
      if (e.newState !== 'closed') return;
      window.removeEventListener('scroll', onScroll, true);
      menu.remove();
    });

    document.body.appendChild(menu);
    menu.showPopover();

    // Below the trigger, or above it when there is no room below.
    const at = trigger.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menu;
    const below = at.bottom + 4;
    menu.style.top = `${below + height <= window.innerHeight - 4 ? below : Math.max(4, at.top - height - 4)}px`;
    menu.style.left = `${Math.min(Math.max(4, at.right - width), window.innerWidth - width - 4)}px`;

    window.addEventListener('scroll', onScroll, true);
    menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }

  /** A native modal question. Resolves true only when the action is chosen. */
  function confirmDialog({ title, message = '', action, cancel }) {
    return new Promise((resolve) => {
      const opener = document.activeElement;
      const dialog = document.createElement('dialog');
      dialog.className = 'confirm-dialog';
      dialog.setAttribute('aria-label', title);
      dialog.innerHTML = `
        <form method="dialog">
          <h2 class="confirm-title"></h2>
          <p class="confirm-message"></p>
          <div class="confirm-actions">
            <button class="btn btn-ghost" value="cancel" autofocus></button>
            <button class="btn btn-primary" value="action"></button>
          </div>
        </form>`;
      dialog.querySelector('.confirm-title').textContent = title;
      dialog.querySelector('.confirm-message').textContent = message;
      dialog.querySelector('.confirm-message').hidden = !message;
      const [cancelBtn, actionBtn] = dialog.querySelectorAll('button');
      cancelBtn.textContent = cancel;
      actionBtn.textContent = action;
      // Keys pressed here must not reach the screen underneath.
      dialog.addEventListener('keydown', (e) => e.stopPropagation());
      dialog.addEventListener('click', (e) => e.stopPropagation());
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (opener?.isConnected) opener.focus();
        resolve(dialog.returnValue === 'action');
      });
      document.body.appendChild(dialog);
      dialog.showModal();
    });
  }

  const confirmDiscard = () => confirmDialog({ title: 'Discard this draft?', action: 'Discard', cancel: 'Keep Writing' });

  /** The empty or failed state of a list, with a way to run the same load again. */
  function renderState(container, { kind, title, action }) {
    const state = document.createElement('div');
    state.className = `view-state view-state-${kind}`;
    state.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    const text = document.createElement('p');
    text.textContent = title;
    state.appendChild(text);
    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary view-state-action';
      btn.textContent = 'Try Again';
      btn.addEventListener('click', action);
      state.appendChild(btn);
    }
    container.replaceChildren(state);
    container.hidden = false;
  }

  const loadFailedTitle = (what) => navigator.onLine
    ? `Couldn’t load ${what}.`
    : `You’re offline, so ${what} can’t load.`;

  /**
   * Keep a submit button unavailable until there is something to send. Watching
   * the attachment previews covers every way media is added or removed.
   */
  function bindSubmitState(button, isReady, root, watch = []) {
    const sync = () => { button.disabled = !isReady(); };
    root.addEventListener('input', sync);
    const observer = new MutationObserver(sync);
    watch.forEach((node) => observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }));
    sync();
    return sync;
  }

  /* History entries the app pushes carry their depth, so Back never leaves the app. */
  const pushEntry = (state, url) => history.pushState({ ...state, depth: (history.state?.depth || 0) + 1 }, '', url);
  const replaceEntry = (state, url) => history.replaceState({ ...state, depth: history.state?.depth || 0 }, '', url);

  /* ================================================================
     POST ACTIONS MENU (Mute/Block/Report)
  ================================================================ */
  // What this session has muted or blocked, over what the loaded posts still say.
  const relationships = new Map(); // did -> { muted?, blocking? }
  const hiddenAuthors = new Set();

  const relationTo = (author) => ({ ...author.viewer, ...relationships.get(author.did) });

  /** Hide or bring back an author's loaded posts in the lists (not their profile). */
  function setAuthorHidden(did, hidden) {
    hidden ? hiddenAuthors.add(did) : hiddenAuthors.delete(did);
    document.querySelectorAll('#feed-results, #search-results, #gallery-feed, #reader-feed').forEach((list) => {
      list.querySelectorAll('[data-author-did]').forEach((el) => {
        if (el.dataset.authorDid === did) (el.closest('.feed-item') || el).hidden = hidden;
      });
    });
  }

  async function setMuted(author, muted) {
    const name = '@' + (author.handle || '');
    try {
      await (muted ? API.muteActor(author.did) : API.unmuteActor(author.did));
    } catch (err) {
      showBanner('Error: ' + err.message, true);
      return;
    }
    relationships.set(author.did, { ...relationships.get(author.did), muted });
    setAuthorHidden(author.did, muted);
    if (muted) teachFeeds(author);
    showBanner(muted ? `Muted ${name}` : `Unmuted ${name}`, false,
      muted ? { label: 'Undo', run: () => setMuted(author, false) } : null);
  }

  async function setBlocked(author, blocked) {
    const name = '@' + (author.handle || '');
    try {
      if (blocked) {
        const record = await API.blockActor(author.did);
        relationships.set(author.did, { ...relationships.get(author.did), blocking: record.uri });
      } else {
        await API.unblockActor(relationTo(author).blocking);
        relationships.set(author.did, { ...relationships.get(author.did), blocking: '' });
      }
    } catch (err) {
      showBanner('Error: ' + err.message, true);
      return;
    }
    setAuthorHidden(author.did, blocked);
    if (blocked) teachFeeds(author);
    showBanner(blocked ? `Blocked ${name}` : `Unblocked ${name}`, false,
      blocked ? { label: 'Undo', run: () => setBlocked(author, false) } : null);
  }

  function showPostActionsMenu(btn, post, author) {
    const handle = author.handle || '';
    const items = [];
    const rkey = (post.uri || '').split('/').pop();

    if (post.uri && handle) {
      items.push({
        label: 'Open in Bluesky',
        run: () => window.open(`https://bsky.app/profile/${encodeURIComponent(handle)}/post/${encodeURIComponent(rkey)}`, '_blank', 'noopener'),
      });
    }
    // Report post (only shown when a real post URI is provided)
    if (post.uri) {
      items.push({
        label: 'Report post',
        run: () => openReportModal({
          subject: { $type: 'com.atproto.repo.strongRef', uri: post.uri, cid: post.cid },
          subtitle: `Post by @${handle}`,
        }),
      });
    }
    if (author.did) {
      items.push({
        label: `Report @${handle || 'account'}`,
        run: () => openReportModal({
          subject: { $type: 'com.atproto.admin.defs#repoRef', did: author.did },
          subtitle: `Account @${handle}`,
        }),
      });
      items.push(null);

      const { muted, blocking } = relationTo(author);
      items.push({ label: muted ? `Unmute @${handle}` : `Mute @${handle}`, run: () => setMuted(author, !muted) });
      items.push({
        label: blocking ? `Unblock @${handle}` : `Block @${handle}`,
        danger: true,
        run: async () => {
          if (blocking) { setBlocked(author, false); return; }
          const yes = await confirmDialog({
            title: `Block @${handle}?`,
            message: 'They won’t be able to interact with you, and you won’t see their posts.',
            action: 'Block', cancel: 'Cancel',
          });
          if (yes) setBlocked(author, true);
        },
      });
    }
    openMenu(btn, items);
  }

  reportModalSubmit.addEventListener('click', async () => {
    if (!reportSubject) return;
    const reasonType = (reportModal.querySelector('input[name="report-reason"]:checked') || {}).value
      || 'com.atproto.moderation.defs#reasonOther';
    const reason = reportNote.value.trim();
    reportModalSubmit.disabled = true;
    hideError(reportModalError);
    try {
      await API.createReport(reportSubject, reasonType, reason);
      closeReportModal();
      // Brief confirmation banner reusing the feed-empty pattern
      const banner = document.createElement('div');
      banner.className = 'report-success-banner';
      banner.textContent = 'Report submitted. Thank you.';
      document.body.appendChild(banner);
      setTimeout(() => banner.remove(), 3000);
    } catch (err) {
      showError(reportModalError, `Could not submit report: ${err.message}`);
      reportModalSubmit.disabled = false;
    }
  });

  /* ================================================================
     M40 — SEEN-POSTS DEDUPLICATION (home feed)
  ================================================================ */
  function loadFeedSeen() {
    try {
      const raw = localStorage.getItem(FEED_SEEN_KEY);
      return raw ? new Map(JSON.parse(raw)) : new Map();
    } catch { return new Map(); }
  }

  function saveFeedSeen() {
    if (leavingAccount) return;
    try {
      pruneFeedSeen(); // drop entries older than 7 days before persisting
      localStorage.setItem(FEED_SEEN_KEY, JSON.stringify([...feedSeenMap.entries()]));
    } catch {}
    scheduleSeenSync(); // keep cloud in sync (30 s debounce)
  }

  /**
   * Mark a post as seen in the unified cross-interface registry.
   * Called immediately at render time in every interface (feed, gallery, TV).
   * No-op if the URI is already registered.
   */
  function markFeedPostSeen(uri) {
    if (!uri || feedSeenMap.has(uri)) return;
    feedSeenMap.set(uri, { seenAt: Date.now() });
  }

  /** Prune entries older than 7 days — called on save to keep localStorage size bounded. */
  function pruneFeedSeen() {
    const cutoff = Date.now() - FEED_SEEN_MAX_AGE_MS;
    for (const [uri, val] of feedSeenMap) {
      if ((val.seenAt || 0) < cutoff) feedSeenMap.delete(uri);
    }
  }

  function isFeedPostSeen(uri) {
    if (feedSeenBypass) return false;
    return feedSeenMap.has(uri);
  }

  function showFeedSeenHint(count) {
    document.querySelector('.feed-seen-hint')?.remove();
    const hint = document.createElement('div');
    hint.className = 'feed-seen-hint';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-ghost feed-seen-hint-btn';
    btn.textContent = `${count} post${count === 1 ? '' : 's'} already seen on your devices. Show anyway`;
    btn.addEventListener('click', () => {
      feedSeenBypass = true;
      hint.remove();
      loadFeed(false, { showSeen: true });
    });
    hint.appendChild(btn);
    feedResults.insertAdjacentElement('afterend', hint);
  }

  /* ================================================================
     M20 — CROSS-DEVICE PREFS SYNC (AT Protocol repo)
  ================================================================ */
  async function loadPrefsFromCloud() {
    const session = AUTH.getSession();
    if (!session?.did) return;
    try {
      const result = await API.getRecord(session.did, PREFS_COLLECTION, PREFS_RKEY);
      const prefs = result?.value || {};
      if (prefs.savedChannels && Array.isArray(prefs.savedChannels)) {
        // "Last write wins" — compare cloud savedAt timestamp against local
        // last-sync timestamp. If cloud is newer (written on another device),
        // replace local channels entirely. Otherwise keep local and push to cloud.
        const cloudSavedAt  = prefs.channelsSavedAt || 0;
        const localSyncedAt = parseInt(localStorage.getItem(CHANNELS_SYNCED_KEY) || '0', 10);

        if (cloudSavedAt > localSyncedAt) {
          // Cloud is authoritative; a channel saved here since the last sync is kept
          const merged = mergeChannels(channelsLoad(), prefs.savedChannels, localSyncedAt);
          channelsSave(merged);
          localStorage.setItem(CHANNELS_SYNCED_KEY, String(cloudSavedAt));
          renderChannelsSidebar();
          if (merged.length > prefs.savedChannels.length) schedulePrefsSync();
        } else if (localSyncedAt > 0) {
          // Local is newer or same — push local to cloud so other devices catch up
          schedulePrefsSync();
        } else {
          // No sync history — additive import of any cloud channels missing locally
          const local    = channelsLoad();
          const localMap = new Map(local.map((c) => [c.id, c]));
          let imported   = 0;
          for (const ch of prefs.savedChannels) {
            if (!localMap.has(ch.id)) { localMap.set(ch.id, ch); imported++; }
          }
          channelsSave([...localMap.values()]);
          renderChannelsSidebar();
          if (imported > 0) schedulePrefsSync();
        }
      }
      if (prefs.uiPrefs) {
        if (typeof prefs.uiPrefs.hideAdult === 'boolean') {
          hideAdultContent = prefs.uiPrefs.hideAdult;
          if (adultToggle) adultToggle.checked = hideAdultContent;
        }
      }
      if (prefs.feedFilters) {
        if (Array.isArray(prefs.feedFilters.categories)) {
          activeFilterCats = new Set(prefs.feedFilters.categories);
        }
        if (Array.isArray(prefs.feedFilters.custom)) {
          customFilterKws = prefs.feedFilters.custom;
        }
        // Sync checkbox and text UI to restored cloud values
        ['politics', 'sports', 'news', 'entertainment'].forEach((cat) => {
          const el = $(`filter-${cat}`);
          if (el) el.checked = activeFilterCats.has(cat);
        });
        const customEl = $('feed-filter-custom');
        if (customEl) customEl.value = customFilterKws.join(', ');
        // Update "Remember" checkbox so subsequent filter changes persist locally too
        const rememberEl = $('feed-filter-remember');
        if (rememberEl && (activeFilterCats.size > 0 || customFilterKws.length > 0)) {
          rememberEl.checked = true;
        }
      }
    } catch {
      // Record doesn't exist yet or network error — silently fall back to localStorage
    }
  }

  /**
   * The list after another device wrote the record: its channels, plus any
   * saved here since this browser last synced (a channel's id is the time it
   * was made). An older one missing from the record was deleted there.
   */
  function mergeChannels(local, cloud, localSyncedAt) {
    const ids     = new Set(cloud.map((c) => c?.id));
    const queries = new Set(cloud.map((c) => String(c?.query || '').toLowerCase()));
    const added = local.filter((c) => !ids.has(c.id) && Number(c.id) > localSyncedAt
      && !queries.has(String(c.query || '').toLowerCase()));
    return [...cloud, ...added];
  }

  async function savePrefsToCloud() {
    const session = AUTH.getSession();
    if (!session?.did) return;
    try {
      // The record is read first: writing blind would replace what another
      // device saved. Only a record that does not exist yet may be skipped.
      let cloud = {};
      try {
        cloud = (await API.getRecord(session.did, PREFS_COLLECTION, PREFS_RKEY))?.value || {};
      } catch (err) {
        if (err.error !== 'RecordNotFound') return;
      }
      const localSyncedAt = parseInt(localStorage.getItem(CHANNELS_SYNCED_KEY) || '0', 10);
      let channels = channelsLoad();
      if (Array.isArray(cloud.savedChannels) && (cloud.channelsSavedAt || 0) > localSyncedAt) {
        channels = mergeChannels(channels, cloud.savedChannels, localSyncedAt);
        channelsSave(channels);
        renderChannelsSidebar();
      }
      const now = Date.now();
      const record = {
        ...cloud, // fields this version does not know are written back
        $type:           PREFS_COLLECTION,
        savedChannels:   channels,
        channelsSavedAt: now,
        uiPrefs:         { ...cloud.uiPrefs, hideAdult: hideAdultContent },
        feedFilters:     { ...cloud.feedFilters, categories: [...activeFilterCats], custom: customFilterKws },
      };
      await API.putRecord(session.did, PREFS_COLLECTION, PREFS_RKEY, record);
      // Record the timestamp so future loads know local was authoritative at this moment
      localStorage.setItem(CHANNELS_SYNCED_KEY, String(now));
    } catch (err) {
      console.warn('Cloud prefs save failed:', err.message);
    }
  }

  function schedulePrefsSync() {
    clearTimeout(prefsSyncTimer);
    prefsSyncTimer = setTimeout(savePrefsToCloud, 2000);
  }

  /**
   * The record holds `uris` with a parallel `times` (ms). Records written
   * before `times` existed count from their `syncedAt`.
   */
  function cloudSeenEntries(record) {
    const uris = Array.isArray(record?.uris) ? record.uris : [];
    const times = Array.isArray(record?.times) ? record.times : [];
    const fallback = Number(record?.syncedAt) || 0;
    return uris.map((uri, i) => [uri, Number(times[i]) || fallback]);
  }

  /** Union of both histories: inside the window, newest first, capped. */
  function mergeSeen(localEntries, record, now, windowMs, max) {
    const seen = new Map();
    for (const [uri, at] of [...localEntries, ...cloudSeenEntries(record)]) {
      if (uri && at >= now - windowMs && at > (seen.get(uri) || 0)) seen.set(uri, at);
    }
    const kept = [...seen].sort((a, b) => b[1] - a[1]).slice(0, max);
    return { uris: kept.map(([uri]) => uri), times: kept.map(([, at]) => at) };
  }

  /** Pull the seen list from the AT Protocol repo into the local feedSeenMap. */
  async function loadSeenFromCloud() {
    const session = AUTH.getSession();
    if (!session?.did) return;
    try {
      const result = await API.getRecord(session.did, SEEN_SYNC_COLLECTION, SEEN_SYNC_RKEY);
      const cutoff = Date.now() - SEEN_SYNC_WINDOW_MS;
      let added = 0;
      for (const [uri, at] of cloudSeenEntries(result?.value)) {
        if (!uri || at < cutoff || feedSeenMap.has(uri)) continue;
        if (feedSeenMap.size >= FEED_SEEN_MAX) {
          feedSeenMap.delete(feedSeenMap.keys().next().value); // FIFO eviction
        }
        feedSeenMap.set(uri, { seenAt: at });
        added++;
      }
      if (added > 0) saveFeedSeen(); // persist merged map to localStorage
    } catch {
      // No record yet, or offline: nothing to merge.
    }
  }

  /** Read, merge and write the recent seen URIs (URI and time only). */
  async function saveSeenToCloud() {
    const session = AUTH.getSession();
    if (!session?.did) return;
    const local = [...feedSeenMap].map(([uri, entry]) => [uri, entry.seenAt]);
    if (local.length === 0) return;
    try {
      let record = null;
      try {
        record = (await API.getRecord(session.did, SEEN_SYNC_COLLECTION, SEEN_SYNC_RKEY))?.value;
      } catch (err) {
        // Writing after a failed read would replace the other device's history.
        if (err.error !== 'RecordNotFound') return;
      }
      const merged = mergeSeen(local, record, Date.now(), SEEN_SYNC_WINDOW_MS, SEEN_SYNC_MAX);
      if (merged.uris.length === 0) return;
      await API.putRecord(session.did, SEEN_SYNC_COLLECTION, SEEN_SYNC_RKEY, {
        $type:    SEEN_SYNC_COLLECTION,
        ...merged,
        syncedAt: Date.now(),
      });
    } catch (err) {
      console.warn('Cloud seen-posts sync failed:', err.message);
    }
  }

  /** Debounce cloud seen-posts writes (30 s) to avoid hammering the PDS. */
  function scheduleSeenSync() {
    clearTimeout(seenSyncTimer);
    seenSyncTimer = setTimeout(saveSeenToCloud, 30000);
  }

  /* ================================================================
     M32 — iOS SAFARI PWA SESSION PERSISTENCE
  ================================================================ */
  function getJwtExp(token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
    } catch { return null; }
  }

  /**
   * True only when the server refused the token or password (400 or 401, as on
   * iOS; a deleted or suspended account is a 400 with another code). A 429, a
   * 5xx or a network failure says nothing about the session.
   */
  function isAuthRejection(err) {
    return err?.status === 400 || err?.status === 401;
  }

  /**
   * Attempt to restore an expired session using (in order):
   * 1. The stored refresh token.
   * 2. Saved app-password credentials (silent re-login).
   * 3. Show the auth screen with the handle pre-filled as a last resort.
   *
   * Temporary failures keep the session so the next foreground event can retry.
   */
  async function tryRestoreSession(session) {
    // 1. Try refresh token
    try {
      await API.refreshOnce(session.refreshJwt);
      return; // success: new tokens saved by refreshSession
    } catch (err) {
      if (!isAuthRejection(err)) return;
    }

    // 2. Try silent re-login with saved app-password credentials
    const creds = AUTH.getSavedCredentials();
    if (creds) {
      try {
        await AUTH.login(creds.identifier, creds.password);
        return; // success
      } catch (err) {
        if (!isAuthRejection(err)) return;
      }
    }

    // 3. Both failed: show auth screen with handle pre-filled to minimise friction
    AUTH.clearSession();
    appScreen.hidden  = true;
    authScreen.hidden = false;
    scrollToTopBtn.hidden = true;
    const savedHandle = session?.handle || creds?.identifier || '';
    if (savedHandle) authForm.handle.value = savedHandle;
    showError(authError, 'Your session expired. Please sign in again.');
  }

  async function handleVisibilityChange() {
    if (document.hidden || !AUTH.isLoggedIn()) return;
    const session = AUTH.getSession();
    if (!session?.accessJwt || !session?.refreshJwt) return;

    const exp = getJwtExp(session.accessJwt);
    if (!exp) return;

    const msUntilExpiry = exp - Date.now();

    if (msUntilExpiry < 0) {
      await tryRestoreSession(session);
    } else if (msUntilExpiry < 15 * 60 * 1000) {
      // Within 15 minutes of expiry — proactively refresh
      try { await API.refreshOnce(session.refreshJwt); } catch { /* non-fatal */ }
    }
  }

  document.addEventListener('visibilitychange', handleVisibilityChange);

  // Flush the in-memory seen-posts map to localStorage whenever the page is hidden
  // (tab switch, app backgrounded, or mobile home-screen press). This ensures a
  // hard refresh or cold launch always starts with a fully up-to-date seen list.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      saveFeedSeen();       // flush to localStorage immediately
      saveSeenToCloud();    // best-effort immediate cloud flush; don't wait for 30 s debounce
    } else if (document.visibilityState === 'visible') {
      // Re-merge cloud seen posts on every tab focus (catches cross-device syncs)
      loadSeenFromCloud();
      refreshNotifCount();
    }
  });

  /* ================================================================
     ADULT CONTENT FILTER
  ================================================================ */
  const ADULT_LABELS = new Set([
    'porn', 'sexual', 'nudity', 'graphic-media', 'gore',
    'suggestive', 'adult-only', 'corpse',
  ]);

  function hasAdultContent(post) {
    if (!hideAdultContent) return false;
    const postLabels   = post.labels         || [];
    const authorLabels = post.author?.labels || [];
    return [...postLabels, ...authorLabels].some((l) => ADULT_LABELS.has(l.val));
  }

  /* ================================================================
     IMAGE LIGHTBOX — carousel-capable
  ================================================================ */
  let lightboxImages   = [];   // [{ src, alt }, ...]
  let lightboxIndex    = 0;
  let lightboxTouchX   = null; // for horizontal swipe detection
  let lightboxTouchY   = null; // M54: for vertical swipe-to-dismiss detection
  let lightboxTouches  = 0;    // max simultaneous touch points in current gesture (>1 = pinch)
  let lightboxPost     = null; // post object when opened from gallery; null otherwise

  function openLightbox(images, startIndex = 0, post = null) {
    // Accept either an array of {src,alt} objects or a single {src,alt}
    lightboxImages = Array.isArray(images) ? images : [images];
    lightboxIndex  = Math.max(0, Math.min(startIndex, lightboxImages.length - 1));
    lightboxPost   = post || null;

    // Show/hide the "View conversation" button based on whether a post was provided
    const viewConvoBtn = document.getElementById('lightbox-view-convo');
    if (viewConvoBtn) viewConvoBtn.hidden = !lightboxPost;

    // Re-enable pinch-zoom inside the lightbox
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) vp.content = 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=5.0, user-scalable=yes';

    renderLightboxSlide();
    imageLightbox.hidden         = false;
    document.body.style.overflow = 'hidden';
    lightboxCloseBtn.focus();
  }

  function renderLightboxSlide() {
    const { src, alt } = lightboxImages[lightboxIndex];
    const total = lightboxImages.length;

    lightboxImg.src             = src;
    lightboxImg.alt             = alt || '';
    lightboxCaption.textContent = alt || '';
    lightboxCaption.hidden      = !alt;

    // Counter: "2 / 4"
    lightboxCounter.textContent = total > 1 ? `${lightboxIndex + 1} / ${total}` : '';
    lightboxCounter.hidden      = total <= 1;

    // Arrow buttons
    lightboxPrevBtn.hidden = total <= 1;
    lightboxNextBtn.hidden = total <= 1;

    // Dot indicators
    lightboxDots.innerHTML = '';
    if (total > 1) {
      lightboxImages.forEach((_, i) => {
        const dot = document.createElement('span');
        dot.className = 'lightbox-dot' + (i === lightboxIndex ? ' active' : '');
        dot.addEventListener('click', (e) => { e.stopPropagation(); goLightbox(i); });
        lightboxDots.appendChild(dot);
      });
    }
  }

  function goLightbox(index) {
    lightboxIndex = (index + lightboxImages.length) % lightboxImages.length;
    renderLightboxSlide();
  }

  function closeLightbox() {
    imageLightbox.hidden         = true;
    lightboxImg.src              = '';
    lightboxImages               = [];
    lightboxPost                 = null;
    document.body.style.overflow = '';
    const viewConvoBtn = document.getElementById('lightbox-view-convo');
    if (viewConvoBtn) viewConvoBtn.hidden = true;

    // Restore no-zoom viewport for the rest of the app
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) vp.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
  }

  lightboxCloseBtn.addEventListener('click', closeLightbox);
  lightboxDownloadBtn?.addEventListener('click', async () => {
    const img = lightboxImages[lightboxIndex];
    if (!img?.src) return;
    const btn = lightboxDownloadBtn;
    btn.classList.add('loading');
    // BlueSky CDN URLs end in @jpeg/@png/@webp rather than .jpeg/.png
    // Split on both '.' and '@' to catch both formats
    const rawExt = img.src.split('?')[0].split(/[.@]/).pop().toLowerCase();
    const ext = ['jpg','jpeg','png','gif','webp'].includes(rawExt) ? rawExt : 'jpg';
    const filename = `bsky-image-${Date.now()}.${ext}`;
    try {
      const resp = await fetch(img.src, { mode: 'cors' });
      if (!resp.ok) throw new Error('fetch failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      btn.classList.add('lightbox-download-success');
      setTimeout(() => btn.classList.remove('lightbox-download-success'), 1500);
    } catch {
      // CORS or network failure — open image in new tab so user can save manually
      window.open(img.src, '_blank');
    } finally {
      btn.classList.remove('loading');
    }
  });
  lightboxPrevBtn.addEventListener('click', (e) => { e.stopPropagation(); goLightbox(lightboxIndex - 1); });
  lightboxNextBtn.addEventListener('click', (e) => { e.stopPropagation(); goLightbox(lightboxIndex + 1); });

  // "View conversation" button — only visible when opened from gallery
  document.getElementById('lightbox-view-convo')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const post = lightboxPost; // capture before closeLightbox() nulls it
    if (!post) return;
    closeLightbox();
    openThread(post.uri, post.cid || '', post.author?.handle || '');
  });

  imageLightbox.addEventListener('click', (e) => {
    if (e.target === imageLightbox) closeLightbox();
  });

  document.addEventListener('keydown', (e) => {
    if (imageLightbox.hidden) return;
    if (e.key === 'Escape')      closeLightbox();
    if (e.key === 'ArrowLeft')   goLightbox(lightboxIndex - 1);
    if (e.key === 'ArrowRight')  goLightbox(lightboxIndex + 1);
  });

  // Touch swipe support (M54: vertical swipe closes; horizontal swipe navigates)
  // Pinch-to-zoom (multi-touch) is detected and excluded so zoom doesn't trigger dismiss
  imageLightbox.addEventListener('touchstart', (e) => {
    lightboxTouches = Math.max(lightboxTouches, e.touches.length);
    if (e.touches.length === 1) {
      lightboxTouchX = e.touches[0].clientX;
      lightboxTouchY = e.touches[0].clientY;
    } else {
      // Second finger added — cancel any pending swipe tracking
      lightboxTouchX = null;
      lightboxTouchY = null;
    }
  }, { passive: true });

  imageLightbox.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) {
      // Additional finger during move — definitely a pinch, cancel swipe
      lightboxTouches = Math.max(lightboxTouches, e.touches.length);
      lightboxTouchX = null;
      lightboxTouchY = null;
    }
  }, { passive: true });

  imageLightbox.addEventListener('touchend', (e) => {
    if (e.touches.length > 0) return; // more fingers still on screen
    const wasPinch = lightboxTouches > 1;
    lightboxTouches = 0; // reset for next gesture

    if (wasPinch || lightboxTouchX === null || lightboxTouchY === null) {
      lightboxTouchX = null;
      lightboxTouchY = null;
      return; // pinch gesture — don't dismiss or navigate
    }
    const dx = e.changedTouches[0].clientX - lightboxTouchX;
    const dy = e.changedTouches[0].clientY - lightboxTouchY;
    lightboxTouchX = null;
    lightboxTouchY = null;
    // Vertical swipe (any direction, ≥ 80px) → dismiss lightbox
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) >= 80) {
      closeLightbox();
      return;
    }
    // Horizontal swipe → navigate images
    if (Math.abs(dx) < 40) return;
    if (dx < 0) goLightbox(lightboxIndex + 1);  // swipe left → next
    else         goLightbox(lightboxIndex - 1);  // swipe right → prev
  }, { passive: true });

  /* ================================================================
     M39 — FEED CONTENT FILTERS
  ================================================================ */
  const FEED_FILTERS_KEY = 'bsky_feed_filters';

  // Filter state
  let feedFilterWords  = {};          // loaded from filter-words.json
  let activeFilterCats = new Set();   // 'politics' | 'sports' | 'news' | 'entertainment'
  let customFilterKws  = [];          // user-supplied keywords
  let feedFilterCount  = 0;           // posts hidden this session
  let feedLeftOut      = 0;           // posts the lessons kept out of this load

  // Load filter-words.json once
  fetch('js/filter-words.json')
    .then((r) => r.json())
    .then((data) => { feedFilterWords = data; })
    .catch(() => {}); // non-fatal

  // Load remembered filters from localStorage
  function loadFeedFilters() {
    try {
      const stored = JSON.parse(localStorage.getItem(FEED_FILTERS_KEY) || 'null');
      if (!stored) return;
      activeFilterCats = new Set(stored.categories || []);
      customFilterKws  = stored.custom || [];
      // Sync checkboxes
      ['politics', 'sports', 'news', 'entertainment'].forEach((cat) => {
        const el = $(`filter-${cat}`);
        if (el) el.checked = activeFilterCats.has(cat);
      });
      const customEl = $('feed-filter-custom');
      if (customEl) customEl.value = customFilterKws.join(', ');
    } catch {}
  }

  function saveFeedFilters() {
    const rememberEl = $('feed-filter-remember');
    if (!rememberEl?.checked) return;
    localStorage.setItem(FEED_FILTERS_KEY, JSON.stringify({
      categories: [...activeFilterCats],
      custom:     customFilterKws,
    }));
  }

  /**
   * Apply filters to all rendered feed posts. Call after filter state changes.
   */
  function applyFeedFilters() {
    const cards = feedResults?.querySelectorAll('.post-card') || [];
    let hidden = 0;
    cards.forEach((card) => {
      const postText = (card.querySelector('.post-text')?.textContent || '').toLowerCase();
      const matchesCat = [...activeFilterCats].some((cat) => {
        const words = feedFilterWords[cat] || [];
        return words.some((w) => postText.includes(w.toLowerCase()));
      });
      const matchesCustom = customFilterKws.some((kw) => kw && postText.includes(kw.toLowerCase()));
      const shouldHide = matchesCat || matchesCustom;
      card.style.display = shouldHide ? 'none' : '';
      if (shouldHide) hidden++;
    });
    feedFilterCount = hidden;
    updateFeedFilterCount();
  }

  function updateFeedFilterCount() {
    const countEl = $('feed-filter-count');
    if (!countEl) return;
    countEl.textContent = [
      feedFilterCount ? `${feedFilterCount} post${feedFilterCount !== 1 ? 's' : ''} filtered` : '',
      feedLeftOut ? `${feedLeftOut} post${feedLeftOut !== 1 ? 's' : ''} left out based on your blocks` : '',
    ].filter(Boolean).join(' · ');
    countEl.hidden = !countEl.textContent;
  }

  // Wire up filter panel toggle
  const feedFilterToggle = $('feed-filter-toggle');
  const feedFilterPanel  = $('feed-filter-panel');

  if (feedFilterToggle && feedFilterPanel) {
    feedFilterToggle.addEventListener('click', () => {
      const willOpen = feedFilterPanel.hidden;
      feedFilterPanel.hidden = !willOpen;
      feedFilterToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      feedFilterToggle.textContent = willOpen ? 'Filters ▴' : 'Filters ▾';
    });
  }

  // Wire up category checkboxes
  ['politics', 'sports', 'news', 'entertainment'].forEach((cat) => {
    const el = $(`filter-${cat}`);
    if (!el) return;
    el.addEventListener('change', () => {
      if (el.checked) activeFilterCats.add(cat);
      else activeFilterCats.delete(cat);
      applyFeedFilters();
      saveFeedFilters();
      schedulePrefsSync(); // M20: push filter change to cloud
    });
  });

  // Wire up custom keywords input (debounced)
  const feedFilterCustomEl = $('feed-filter-custom');
  if (feedFilterCustomEl) {
    let customTimer = null;
    feedFilterCustomEl.addEventListener('input', () => {
      clearTimeout(customTimer);
      customTimer = setTimeout(() => {
        customFilterKws = feedFilterCustomEl.value
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        applyFeedFilters();
        saveFeedFilters();
        schedulePrefsSync(); // M20: push filter change to cloud
      }, 400);
    });
  }

  // Wire up "Remember my filters" checkbox
  const feedFilterRemember = $('feed-filter-remember');
  if (feedFilterRemember) {
    feedFilterRemember.addEventListener('change', () => {
      if (!feedFilterRemember.checked) {
        localStorage.removeItem(FEED_FILTERS_KEY);
      } else {
        saveFeedFilters();
      }
    });
  }

  /* ================================================================
     M37 — IMAGE GALLERY VIEW
  ================================================================ */
  const navGalleryBtn  = $('nav-gallery-btn');
  const viewGallery    = $('view-gallery');
  const galleryFeed    = $('gallery-feed');
  const gallerySentinel = $('gallery-load-sentinel');
  const galleryLoading = $('gallery-loading');
  const galleryEmpty   = $('gallery-empty');
  const galleryEndMsg  = $('gallery-end'); // M59: end-of-feed indicator

  let galleryCursorTimeline  = null;
  let galleryCursorDiscover  = null;
  let galleryCursorFollowPic = null;
  let galleryCursorArt       = null;
  const FOLLOW_PICS_URI = 'at://did:plc:vpkhqolt662uhesyj6nxm7ys/app.bsky.feed.generator/followpics';
  const ART_TREND_URI   = 'at://did:plc:y7crv2yh74s7qhmtx3mvbgv5/app.bsky.feed.generator/art-new';
  let galleryLoading_flag   = false;
  let galleryAllDone        = false;
  let gallerySeenCids       = new Set(); // dedup by blob CID (within session)
  let galleryScrollObserver = null;

  /**
   * Returns true when a post has at least one image embed
   * (images or recordWithMedia with image media).
   */
  function postHasImages(post) {
    const embed = post.embed || {};
    const type  = embed.$type || '';
    if (type === 'app.bsky.embed.images#view') return true;
    if (type === 'app.bsky.embed.recordWithMedia#view') {
      const media = embed.media || {};
      return (media.$type || '') === 'app.bsky.embed.images#view';
    }
    return false;
  }

  /**
   * Extract image view objects from a post embed.
   * @returns {Array} array of { thumb, fullsize, alt } objects
   */
  function extractImages(post) {
    const embed = post.embed || {};
    const type  = embed.$type || '';
    if (type === 'app.bsky.embed.images#view') {
      return embed.images || [];
    }
    if (type === 'app.bsky.embed.recordWithMedia#view') {
      const media = embed.media || {};
      if ((media.$type || '') === 'app.bsky.embed.images#view') {
        return media.images || [];
      }
    }
    return [];
  }

  /**
   * Build a single gallery card for a post with images.
   */
  function buildGalleryCard(post) {
    const author = post.author || {};
    const images = extractImages(post);
    if (!images.length) return null;

    // Check for duplicate blob CIDs
    const cids = images.map((img) => {
      const src = img.fullsize || img.thumb || '';
      // CID appears in AT Protocol CDN URLs as a path segment
      const match = src.match(/\/([A-Za-z0-9]{46,})\//);
      return match ? match[1] : src;
    });
    const allSeen = cids.every((c) => gallerySeenCids.has(c));
    if (allSeen) return null;
    cids.forEach((c) => gallerySeenCids.add(c));

    const card = document.createElement('div');
    card.dataset.authorDid = author.did || '';
    card.className = 'gallery-card';
    card.dataset.uri = post.uri;

    // Image grid — reuse buildImageGrid for consistent sizing
    const lightboxPayload = images.map((img) => ({
      src: img.fullsize || img.thumb || '',
      alt: img.alt || '',
    }));
    const grid = buildImageGrid(images);
    // Make each image open lightbox at the right index
    grid.querySelectorAll('img').forEach((img, idx) => {
      img.style.cursor = 'pointer';
      img.addEventListener('click', (e) => {
        e.stopPropagation();
        openLightbox(lightboxPayload, idx, post);
      });
    });
    card.appendChild(grid);

    // Author strip
    const strip = document.createElement('div');
    strip.className = 'gallery-author-strip';

    const avatar = document.createElement('img');
    setAvatarSrc(avatar, author.avatar);
    avatar.alt       = '';
    avatar.className = 'gallery-author-avatar';
    avatar.loading   = 'lazy';
    strip.appendChild(avatar);

    const meta = document.createElement('div');
    meta.className = 'gallery-author-meta';
    const nameBtn = document.createElement('button');
    nameBtn.className   = 'gallery-author-name';
    nameBtn.textContent = author.displayName || author.handle || '';
    nameBtn.addEventListener('click', (e) => { e.stopPropagation(); openProfile(author.handle); });
    const handle = document.createElement('span');
    handle.className   = 'gallery-author-handle';
    handle.textContent = `@${author.handle || ''}`;
    meta.appendChild(nameBtn);
    meta.appendChild(handle);
    strip.appendChild(meta);

    // Like / Repost / Reply counts
    const counts = document.createElement('div');
    counts.className = 'gallery-counts post-actions'; // post-actions enables repost action sheet positioning

    const likeCount   = post.likeCount   || 0;
    const repostCount = post.repostCount || 0;
    const replyCount  = post.replyCount  || 0;

    // Reply button — opens the conversation/thread view
    const replyBtn = document.createElement('button');
    replyBtn.className   = 'gallery-action-btn';
    replyBtn.title       = 'View conversation';
    replyBtn.setAttribute('aria-label', 'View conversation');
    replyBtn.innerHTML   = `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg> <span class="action-count">${replyCount}</span>`;
    replyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openThread(post.uri, post.cid, post.author?.handle);
    });

    // Repost button — uses showRepostActionSheet (same as main feed)
    const repostBtn = document.createElement('button');
    repostBtn.className = 'gallery-action-btn repost-action-btn' + (post.viewer?.repost ? ' reposted' : '');
    repostBtn.title     = 'Repost or Quote Post';
    repostBtn.setAttribute('aria-label', 'Repost or Quote Post');
    repostBtn.dataset.uri       = post.uri;
    repostBtn.dataset.cid       = post.cid;
    repostBtn.dataset.repostUri = post.viewer?.repost || '';
    repostBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" stroke="${post.viewer?.repost ? 'var(--color-repost)' : 'currentColor'}" fill="none" stroke-width="2" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg> <span class="action-count">${repostCount}</span>`;
    repostBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showRepostActionSheet(repostBtn, post);
    });

    // Like button — optimistic update with rollback
    const likeBtn = document.createElement('button');
    likeBtn.className = 'gallery-action-btn';
    likeBtn.title     = post.viewer?.like ? 'Unlike' : 'Like';
    likeBtn.setAttribute('aria-label', post.viewer?.like ? 'Unlike' : 'Like');
    likeBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" stroke="currentColor" fill="${post.viewer?.like ? 'currentColor' : 'none'}" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> <span class="action-count">${likeCount}</span>`;
    likeBtn.dataset.uri    = post.uri;
    likeBtn.dataset.cid    = post.cid;
    likeBtn.dataset.likeUri = post.viewer?.like || '';
    likeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      const liked      = !!btn.dataset.likeUri;
      const prevLikeUri = btn.dataset.likeUri;
      const countSpan  = btn.querySelector('.action-count');
      const prevCount  = parseInt(countSpan.textContent, 10);
      // Optimistic
      if (liked) {
        btn.dataset.likeUri = '';
        btn.querySelector('svg').setAttribute('fill', 'none');
        countSpan.textContent = Math.max(0, prevCount - 1);
      } else {
        btn.querySelector('svg').setAttribute('fill', 'currentColor');
        countSpan.textContent = prevCount + 1;
      }
      try {
        if (liked) {
          await API.unlikePost(prevLikeUri);
        } else {
          const result = await API.likePost(btn.dataset.uri, btn.dataset.cid);
          btn.dataset.likeUri = result?.uri || '';
        }
      } catch {
        // Rollback
        btn.dataset.likeUri = prevLikeUri;
        btn.querySelector('svg').setAttribute('fill', liked ? 'currentColor' : 'none');
        countSpan.textContent = prevCount;
      } finally {
        btn.disabled = false;
      }
    });

    counts.appendChild(replyBtn);
    counts.appendChild(repostBtn);
    counts.appendChild(likeBtn);
    strip.appendChild(counts);
    card.appendChild(strip);

    // Clicking the card (not on an image or button) opens the thread
    makeActivatable(card);
    card.addEventListener('click', () => openThread(post.uri, post.cid || '', author.handle || ''));

    // Mark seen immediately at render time — unified cross-interface registry
    markFeedPostSeen(post.uri);

    return card;
  }

  /**
   * Advance one source of a multi-feed merge. A REJECTED request keeps its
   * cursor so the next scroll retries it; only a real end-of-feed (a response
   * with no cursor) marks the source 'done'. Skipped sources stay as they were.
   */
  function advanceCursor(res, prev) {
    if (res.status === 'rejected' || !res.value) return prev;
    return res.value.cursor || 'done';
  }

  /** True when every source that was actually requested failed (offline, 5xx). */
  function allSourcesFailed(results) {
    const tried = results.filter((r) => r.status === 'rejected' || r.value);
    return tried.length > 0 && tried.every((r) => r.status === 'rejected');
  }

  /**
   * Fetch one batch of images from both timeline and discover feeds,
   * filter and render them.
   */
  async function loadGalleryBatch() {
    if (galleryLoading_flag || galleryAllDone) return;
    galleryLoading_flag = true;
    galleryLoading.hidden = false;

    try {
      const [timelineRes, discoverRes, picsRes, artRes] = await Promise.allSettled([
        galleryCursorTimeline !== 'done' ? API.getTimeline(30, galleryCursorTimeline || undefined) : Promise.resolve(null),
        galleryCursorDiscover !== 'done' ? discoveryFeed(DISCOVER_FEED_URI, 20, galleryCursorDiscover || undefined) : Promise.resolve(null),
        galleryCursorFollowPic !== 'done' ? discoveryFeed(FOLLOW_PICS_URI, 20, galleryCursorFollowPic || undefined) : Promise.resolve(null),
        galleryCursorArt !== 'done' ? discoveryFeed(ART_TREND_URI, 15, galleryCursorArt || undefined) : Promise.resolve(null),
      ]);

      if (allSourcesFailed([timelineRes, discoverRes, picsRes, artRes])) throw timelineRes.reason || discoverRes.reason;

      const timelineData = timelineRes.status === 'fulfilled' ? timelineRes.value : null;
      const discoverData = discoverRes.status === 'fulfilled'  ? discoverRes.value  : null;
      const picsData     = picsRes.status === 'fulfilled' ? picsRes.value : null;
      const artData      = artRes.status === 'fulfilled' ? artRes.value : null;

      galleryCursorTimeline  = advanceCursor(timelineRes, galleryCursorTimeline);
      galleryCursorDiscover  = advanceCursor(discoverRes, galleryCursorDiscover);
      galleryCursorFollowPic = advanceCursor(picsRes, galleryCursorFollowPic);
      galleryCursorArt       = advanceCursor(artRes, galleryCursorArt);

      if (galleryCursorTimeline === 'done' && galleryCursorDiscover === 'done'
          && galleryCursorFollowPic === 'done' && galleryCursorArt === 'done') {
        galleryAllDone = true;
      }

      // Merge, dedup by URI, extract image posts
      const allItems = [
        ...(timelineData?.feed || []),
        ...(discoverData?.feed || []),
        ...(picsData?.feed || []),
        ...(artData?.feed || []),
      ];

      const { items: shown } = await gateDiscovery(allItems.filter(({ post }) => post?.uri
        && !_isAdultPost(post) && _isEnglishPost(post) && postHasImages(post)));

      let rendered = 0;
      for (const { post } of shown) {
        // Use the unified feedSeenMap for cross-interface + cross-session dedup.
        // buildGalleryCard calls markFeedPostSeen, so within-batch duplicates are
        // automatically caught by feedSeenMap after the first occurrence is rendered.
        if (isFeedPostSeen(post.uri)) continue;
        const card = buildGalleryCard(post);
        if (!card) continue;
        galleryFeed.appendChild(card);
        rendered++;
      }

      // Persist seen-state synchronously after each gallery batch.
      if (rendered > 0) saveFeedSeen();

      // If we rendered nothing but there's more to load, try another batch
      if (rendered === 0 && !galleryAllDone) {
        galleryLoading_flag = false;
        galleryLoading.hidden = true;
        await loadGalleryBatch();
        return;
      }

      if (galleryFeed.children.length) galleryEmpty.hidden = true;
      else renderState(galleryEmpty, { kind: 'empty', title: 'No images found.', action: loadGallery });
      // M59: show end-of-feed message when all posts have been loaded
      if (galleryAllDone) {
        if (galleryEndMsg) galleryEndMsg.hidden = !galleryFeed.children.length;
        if (galleryScrollObserver) galleryScrollObserver.disconnect();
      }
    } catch (err) {
      console.warn('Gallery load error:', err);
      if (!galleryFeed.children.length) renderState(galleryEmpty, { kind: 'error', title: loadFailedTitle('images'), action: loadGallery });
      else showBanner(navigator.onLine ? 'Couldn\'t load more images — scroll to retry.' : 'You\'re offline — images will load when you reconnect.', true);
    } finally {
      galleryLoading_flag = false;
      galleryLoading.hidden = true;
    }
  }

  /** Reset gallery state and load fresh. */
  function loadGallery() {
    galleryCursorTimeline  = null;
    galleryCursorDiscover  = null;
    galleryCursorFollowPic = null;
    galleryCursorArt       = null;
    galleryLoading_flag   = false;
    galleryAllDone        = false;
    gallerySeenCids       = new Set(); // reset blob-CID dedup for this session
    galleryFeed.innerHTML = '';
    galleryEmpty.hidden   = true;
    galleryLoading.hidden = true;
    if (galleryEndMsg) galleryEndMsg.hidden = true;
    setupGalleryScrollObserver();
    loadGalleryBatch();
  }

  /** Set up IntersectionObserver on the sentinel to trigger infinite scroll. */
  function setupGalleryScrollObserver() {
    if (galleryScrollObserver) galleryScrollObserver.disconnect();
    galleryScrollObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !galleryLoading_flag) {
          loadGalleryBatch();
        }
      },
      { root: viewGallery, rootMargin: '0px 0px 400px 0px', threshold: 0 }
    );
    if (gallerySentinel) galleryScrollObserver.observe(gallerySentinel);
  }

  if (navGalleryBtn) {
    navGalleryBtn.addEventListener('click', () => {
      showView('gallery');
      loadGallery();
    });
  }

  /* ================================================================
     READER VIEW
     Filters combined following+discover feeds for readable articles
     (link cards that are not GIFs, social media, or direct media files).
     Seen state is tracked per-URL and only marked when an article is opened.
  ================================================================ */

  const READER_SEEN_KEY = 'bsky_reader_seen';
  const READER_SEEN_MAX = 10000;

  // Load seen article URLs from localStorage
  function loadReaderSeen() {
    try {
      const raw = localStorage.getItem(READER_SEEN_KEY);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch { return new Set(); }
  }

  function saveReaderSeen() {
    try {
      const arr = [...readerSeenSet];
      localStorage.setItem(READER_SEEN_KEY, JSON.stringify(arr.slice(-READER_SEEN_MAX)));
    } catch { /* quota exceeded — skip */ }
  }

  let readerSeenSet = loadReaderSeen(); // Set<articleUrl> — only marked on open

  // Domains that are definitely NOT readable articles
  const READER_EXCLUDE_DOMAINS = new Set([
    'twitter.com','x.com','t.co',
    'instagram.com','facebook.com','fb.com','fb.watch',
    'youtube.com','youtu.be','vimeo.com','dailymotion.com',
    'tiktok.com','twitch.tv','kick.com',
    'reddit.com','redd.it',
    'imgur.com','giphy.com','tenor.com','klipy.com',
    'spotify.com','soundcloud.com','podcasts.apple.com','open.spotify.com',
    'music.apple.com','music.youtube.com',
    'linkedin.com','threads.net','mastodon.social',
    'amazon.com','ebay.com','etsy.com','shopify.com','aliexpress.com',
    'bsky.app','bsky.social','staging.bsky.app',
    'docs.google.com','drive.google.com','maps.google.com',
    'github.com','gitlab.com','bitbucket.org',
  ]);

  // Extensions that indicate non-article payloads
  const READER_MEDIA_EXT = /\.(jpg|jpeg|png|gif|webp|svg|ico|mp4|mp3|wav|ogg|flac|m4a|pdf|zip|exe|dmg|avi|mov|m4v|mkv|webm|ts)(\?.*)?$/i;

  /**
   * Returns the `external` embed object if this post is a "readable" article,
   * or null otherwise.
   */
  function getArticleEmbed(post) {
    const embed = post?.embed || {};
    const type  = embed.$type || '';
    let external = null;

    if (type === 'app.bsky.embed.external#view') {
      external = embed.external;
    } else if (type === 'app.bsky.embed.recordWithMedia#view') {
      const media = embed.media || {};
      if ((media.$type || '') === 'app.bsky.embed.external#view') {
        external = media.external;
      }
    }

    if (!external?.uri) return null;

    // Skip GIFs
    if (isGifExternalEmbed(external)) return null;

    try {
      const url  = new URL(external.uri);
      const host = url.hostname.replace(/^www\./, '');

      // Exclude known non-article domains and their subdomains
      if (READER_EXCLUDE_DOMAINS.has(host)) return null;
      for (const excluded of READER_EXCLUDE_DOMAINS) {
        if (host.endsWith('.' + excluded)) return null;
      }

      // Exclude direct media file links
      if (READER_MEDIA_EXT.test(url.pathname)) return null;

      // Must have a meaningful title (product pages often have short/empty titles)
      if (!external.title || external.title.trim().length < 12) return null;

    } catch { return null; }

    return external;
  }

  /**
   * Try to extract the article's publish date from the URL path.
   * Common patterns: /YYYY/MM/DD/, /YYYY-MM-DD, /YYYYMMDD
   * Returns a Date or null.
   */
  function extractArticleDate(uri) {
    try {
      const path = new URL(uri).pathname;
      // /YYYY/MM/DD/
      let m = path.match(/\/(\d{4})\/(\d{1,2})\/(\d{1,2})[\/\-_]/);
      if (m) {
        const d = new Date(+m[1], +m[2] - 1, +m[3]);
        if (!isNaN(d.getTime()) && d.getFullYear() >= 1990 && d.getFullYear() <= 2030) return d;
      }
      // /YYYY-MM-DD or _YYYY-MM-DD
      m = path.match(/[\/\-_](\d{4})-(\d{2})-(\d{2})[\/\-_\.]/);;
      if (m) {
        const d = new Date(+m[1], +m[2] - 1, +m[3]);
        if (!isNaN(d.getTime()) && d.getFullYear() >= 1990 && d.getFullYear() <= 2030) return d;
      }
      // /YYYYMMDD
      m = path.match(/\/(\d{4})(\d{2})(\d{2})[\/\-_\.]/);
      if (m) {
        const d = new Date(+m[1], +m[2] - 1, +m[3]);
        if (!isNaN(d.getTime()) && d.getFullYear() >= 1990 && d.getFullYear() <= 2030) return d;
      }
    } catch { /* invalid URL */ }
    return null;
  }

  /**
   * Format a date for display, using the article date if available,
   * otherwise the post's indexed/created time.
   */
  function formatArticleDate(articleDate, postIndexedAt) {
    const d = articleDate || (postIndexedAt ? new Date(postIndexedAt) : null);
    if (!d || isNaN(d.getTime())) return null;
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  /**
   * Given the current reader mode, return the URL to open for reading.
   */
  function getReaderOpenUrl(originalUrl) {
    switch (readerMode) {
      case 'archive':
        // archive.ph — use ?url= query param format (correct API)
        return `https://archive.ph/?url=${encodeURIComponent(originalUrl)}`;
      default: // 'direct'
        return originalUrl;
    }
  }

  // Reader view state
  const readerFeed       = $('reader-feed');
  const readerSentinel   = $('reader-load-sentinel');
  const readerLoadingEl  = $('reader-loading');
  const readerEmptyEl    = $('reader-empty');
  const readerEndEl      = $('reader-end');

  let readerCursorTimeline  = null;
  let readerCursorDiscover  = null;
  let readerCursorNews      = null;
  const NEWS_FEED_URI = 'at://did:plc:kkf4naxqmweop7dv4l2iqqf5/app.bsky.feed.generator/verified-news';
  let readerLoading_flag    = false;
  let readerAllDone         = false;
  let readerSeenUriSet      = new Set(); // dedup post URIs within this reader session
  let readerScrollObserver  = null;
  let readerMode            = 'direct'; // 'direct' | 'readable' | 'archive'

  /**
   * Build a single reader card for an article post.
   */
  function buildReaderCard(post, external) {
    const author     = post.author || {};
    const articleUrl = external.uri;
    const isSeen     = readerSeenSet.has(articleUrl);

    const card = document.createElement('article');
    card.className   = 'reader-card' + (isSeen ? ' reader-card-seen' : '');
    card.dataset.uri = post.uri;
    card.dataset.url = articleUrl;
    card.dataset.authorDid = author.did || '';

    // Thumbnail
    if (external.thumb) {
      const img  = document.createElement('img');
      img.src       = external.thumb;
      img.alt       = '';
      img.className = 'reader-card-thumb';
      img.loading   = 'lazy';
      card.appendChild(img);
    }

    // Card body
    const body = document.createElement('div');
    body.className = 'reader-card-body';

    // Domain + date row
    const meta = document.createElement('div');
    meta.className = 'reader-card-meta';

    let hostname = '';
    try { hostname = new URL(articleUrl).hostname.replace(/^www\./, ''); } catch { /* skip */ }

    const domainEl = document.createElement('span');
    domainEl.className   = 'reader-card-domain';
    domainEl.textContent = hostname;
    meta.appendChild(domainEl);

    const articleDate = extractArticleDate(articleUrl);
    const dateStr     = formatArticleDate(articleDate, post.indexedAt);
    if (dateStr) {
      const sep = document.createElement('span');
      sep.className   = 'reader-card-meta-sep';
      sep.textContent = '·';
      meta.appendChild(sep);
      const dateEl = document.createElement('span');
      dateEl.className   = 'reader-card-date';
      dateEl.textContent = dateStr;
      if (articleDate) dateEl.title = 'Publication date from URL';
      else             dateEl.title = 'Date shared on Bluesky';
      meta.appendChild(dateEl);
    }

    body.appendChild(meta);

    // Title
    const title = document.createElement('h3');
    title.className   = 'reader-card-title';
    title.textContent = external.title || '';
    body.appendChild(title);

    // Description
    if (external.description) {
      const desc = document.createElement('p');
      desc.className   = 'reader-card-desc';
      desc.textContent = external.description;
      body.appendChild(desc);
    }

    card.appendChild(body);

    // Author strip
    const strip = document.createElement('div');
    strip.className = 'reader-author-strip';

    const avatar = document.createElement('img');
    setAvatarSrc(avatar, author.avatar);
    avatar.alt       = '';
    avatar.className = 'reader-author-avatar';
    avatar.loading   = 'lazy';
    strip.appendChild(avatar);

    const authorMeta = document.createElement('div');
    authorMeta.className = 'reader-author-meta';
    const nameBtn = document.createElement('button');
    nameBtn.className   = 'reader-author-name';
    nameBtn.textContent = author.displayName || author.handle || '';
    nameBtn.addEventListener('click', (e) => { e.stopPropagation(); openProfile(author.handle); });
    const handleEl = document.createElement('span');
    handleEl.className   = 'reader-author-handle';
    handleEl.textContent = `@${author.handle || ''}`;
    authorMeta.appendChild(nameBtn);
    authorMeta.appendChild(handleEl);
    strip.appendChild(authorMeta);

    // Strip actions: reply → repost → like (matches system-wide order)
    const actions = document.createElement('div');
    actions.className = 'reader-strip-actions post-actions';

    // Reply button — opens the original Bluesky thread
    const replyBtn = document.createElement('button');
    replyBtn.className = 'reader-action-btn';
    replyBtn.title     = 'View post and replies';
    replyBtn.setAttribute('aria-label', 'View post and replies');
    replyBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg> <span class="action-count">${post.replyCount || 0}</span>`;
    replyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openThread(post.uri, post.cid || '', author.handle || '');
    });
    actions.appendChild(replyBtn);

    // Repost button
    const repostBtn = document.createElement('button');
    repostBtn.className = 'reader-action-btn repost-action-btn' + (post.viewer?.repost ? ' reposted' : '');
    repostBtn.title     = 'Repost or Quote Post';
    repostBtn.setAttribute('aria-label', 'Repost or Quote Post');
    repostBtn.dataset.uri       = post.uri;
    repostBtn.dataset.cid       = post.cid;
    repostBtn.dataset.repostUri = post.viewer?.repost || '';
    repostBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="${post.viewer?.repost ? 'var(--color-repost)' : 'currentColor'}" fill="none" stroke-width="2" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg> <span class="action-count">${post.repostCount || 0}</span>`;
    repostBtn.addEventListener('click', (e) => { e.stopPropagation(); showRepostActionSheet(repostBtn, post); });
    actions.appendChild(repostBtn);

    // Like button
    const likeBtn = document.createElement('button');
    likeBtn.className = 'reader-action-btn';
    likeBtn.title     = post.viewer?.like ? 'Unlike' : 'Like';
    likeBtn.setAttribute('aria-label', post.viewer?.like ? 'Unlike' : 'Like');
    likeBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="${post.viewer?.like ? 'currentColor' : 'none'}" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> <span class="action-count">${post.likeCount || 0}</span>`;
    likeBtn.dataset.uri     = post.uri;
    likeBtn.dataset.cid     = post.cid;
    likeBtn.dataset.likeUri = post.viewer?.like || '';
    likeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      if (btn.disabled) return;
      btn.disabled = true;
      const liked       = !!btn.dataset.likeUri;
      const prevLikeUri = btn.dataset.likeUri;
      const countSpan   = btn.querySelector('.action-count');
      const prevCount   = parseInt(countSpan.textContent, 10);
      if (liked) {
        btn.dataset.likeUri = '';
        btn.querySelector('svg').setAttribute('fill', 'none');
        countSpan.textContent = Math.max(0, prevCount - 1);
      } else {
        btn.querySelector('svg').setAttribute('fill', 'currentColor');
        countSpan.textContent = prevCount + 1;
      }
      try {
        if (liked) {
          await API.unlikePost(prevLikeUri);
        } else {
          const result = await API.likePost(btn.dataset.uri, btn.dataset.cid);
          btn.dataset.likeUri = result?.uri || '';
        }
      } catch {
        btn.dataset.likeUri = prevLikeUri;
        btn.querySelector('svg').setAttribute('fill', liked ? 'currentColor' : 'none');
        countSpan.textContent = prevCount;
      } finally {
        btn.disabled = false;
      }
    });
    actions.appendChild(likeBtn);

    // Mark-as-read button
    const markReadBtn = document.createElement('button');
    markReadBtn.className = 'reader-mark-read-btn';
    markReadBtn.title     = 'Mark as read';
    markReadBtn.setAttribute('aria-label', 'Mark as read');
    markReadBtn.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" fill="none" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
    markReadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      readerSeenSet.add(articleUrl);
      saveReaderSeen();
      card.classList.add('reader-card-seen');
    });
    actions.appendChild(markReadBtn);

    strip.appendChild(actions);
    card.appendChild(strip);

    // Clicking the card (body, not strip buttons) opens the article
    makeActivatable(card);
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      // Mark as seen on open
      readerSeenSet.add(articleUrl);
      saveReaderSeen();
      card.classList.add('reader-card-seen');
      if (readerMode === 'readable') {
        openInAppReader(articleUrl, external.title || '', post);
      } else {
        window.open(getReaderOpenUrl(articleUrl), '_blank', 'noopener,noreferrer');
      }
    });

    return card;
  }

  /**
   * Fetch one batch of posts, filter for articles, and render them.
   */
  async function loadReaderBatch() {
    if (readerLoading_flag || readerAllDone) return;
    readerLoading_flag = true;
    readerLoadingEl.hidden = false;

    try {
      const [timelineRes, discoverRes, newsRes] = await Promise.allSettled([
        readerCursorTimeline !== 'done' ? API.getTimeline(30, readerCursorTimeline || undefined) : Promise.resolve(null),
        readerCursorDiscover !== 'done' ? discoveryFeed(DISCOVER_FEED_URI, 20, readerCursorDiscover || undefined) : Promise.resolve(null),
        readerCursorNews !== 'done' ? discoveryFeed(NEWS_FEED_URI, 20, readerCursorNews || undefined) : Promise.resolve(null),
      ]);

      if (allSourcesFailed([timelineRes, discoverRes, newsRes])) throw timelineRes.reason || discoverRes.reason;

      const timelineData = timelineRes.status === 'fulfilled' ? timelineRes.value : null;
      const discoverData = discoverRes.status === 'fulfilled'  ? discoverRes.value  : null;
      const newsData     = newsRes.status === 'fulfilled' ? newsRes.value : null;

      readerCursorTimeline = advanceCursor(timelineRes, readerCursorTimeline);
      readerCursorDiscover = advanceCursor(discoverRes, readerCursorDiscover);
      readerCursorNews     = advanceCursor(newsRes, readerCursorNews);

      if (readerCursorTimeline === 'done' && readerCursorDiscover === 'done' && readerCursorNews === 'done') {
        readerAllDone = true;
      }

      const allItems = [
        ...(timelineData?.feed || []),
        ...(discoverData?.feed || []),
        ...(newsData?.feed || []),
      ];

      // First pass: dedup post URIs and collapse same article URLs to highest-engagement post
      const { items: shown } = await gateDiscovery(allItems.filter(({ post }) => post?.uri
        && !_isAdultPost(post) && getArticleEmbed(post)));
      const seenUris = new Set();
      // Map<articleUrl, { post, external, engagement }>
      const articleMap = new Map();
      for (const { post } of shown) {
        if (readerSeenUriSet.has(post.uri)) continue;
        if (seenUris.has(post.uri)) continue;
        const external = getArticleEmbed(post);

        // Filter on the ARTICLE's language (card text), not just the post's lang tag —
        // a missing tag must NOT default to English (that's how non-English leaked in).
        if (!_articleIsEnglish(post, external)) continue;

        seenUris.add(post.uri);
        readerSeenUriSet.add(post.uri);

        // Skip articles already marked as read
        if (readerSeenSet.has(external.uri)) continue;

        const engagement = (post.likeCount || 0) + (post.repostCount || 0) + (post.replyCount || 0);
        const existing   = articleMap.get(external.uri);
        if (!existing || engagement > existing.engagement) {
          articleMap.set(external.uri, { post, external, engagement });
        }
      }

      // Second pass: render deduplicated articles
      let rendered = 0;
      for (const { post, external } of articleMap.values()) {
        const card = buildReaderCard(post, external);
        readerFeed.appendChild(card);
        rendered++;
      }

      // If we got nothing and there's more, try another batch automatically
      if (rendered === 0 && !readerAllDone) {
        readerLoading_flag = false;
        readerLoadingEl.hidden = true;
        await loadReaderBatch();
        return;
      }

      if (readerFeed.children.length) readerEmptyEl.hidden = true;
      else renderState(readerEmptyEl, { kind: 'empty', title: 'No articles found in your feeds right now.', action: loadReader });
      if (readerAllDone) {
        if (readerEndEl) readerEndEl.hidden = !readerFeed.children.length;
        if (readerScrollObserver) readerScrollObserver.disconnect();
      }
    } catch (err) {
      console.warn('Reader load error:', err);
      if (!readerFeed.children.length) renderState(readerEmptyEl, { kind: 'error', title: loadFailedTitle('articles'), action: loadReader });
      else showBanner(navigator.onLine ? 'Couldn\'t load more articles — scroll to retry.' : 'You\'re offline — articles will load when you reconnect.', true);
    } finally {
      readerLoading_flag = false;
      readerLoadingEl.hidden = true;
    }
  }

  /** Reset reader state and load a fresh batch. */
  function loadReader() {
    readerCursorTimeline = null;
    readerCursorDiscover = null;
    readerCursorNews     = null;
    readerLoading_flag   = false;
    readerAllDone        = false;
    readerSeenUriSet     = new Set();
    readerFeed.innerHTML = '';
    readerEmptyEl.hidden   = true;
    readerLoadingEl.hidden = true;
    if (readerEndEl) readerEndEl.hidden = true;
    setupReaderScrollObserver();
    loadReaderBatch();
  }

  /** Set up IntersectionObserver on the sentinel for infinite scroll. */
  function setupReaderScrollObserver() {
    if (readerScrollObserver) readerScrollObserver.disconnect();
    readerScrollObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !readerLoading_flag) {
          loadReaderBatch();
        }
      },
      { root: viewReader, rootMargin: '0px 0px 400px 0px', threshold: 0 }
    );
    if (readerSentinel) readerScrollObserver.observe(readerSentinel);
  }

  /* ---- In-app Readability reader ---- */
  const inappReaderOverlay  = $('inapp-reader-overlay');
  const inappReaderClose    = $('inapp-reader-close');
  const inappReaderDomain   = $('inapp-reader-domain');
  const inappReaderOriginal = $('inapp-reader-original');
  const inappReaderLoading  = $('inapp-reader-loading');
  const inappReaderError    = $('inapp-reader-error');
  const inappReaderArticle  = $('inapp-reader-article');
  const inappReaderTitle    = $('inapp-reader-title');
  const inappReaderByline   = $('inapp-reader-byline');
  const inappReaderContent  = $('inapp-reader-content');

  function closeInAppReader() {
    // If URL currently shows an article, pop back to plain reader URL
    if (new URLSearchParams(window.location.search).get('url')) {
      replaceEntry({ view: 'reader' }, '?view=reader');
    }

    inappReaderOverlay.hidden = true;
    inappReaderArticle.hidden = true;
    inappReaderLoading.hidden = true;
    inappReaderError.hidden   = true;
    inappReaderContent.innerHTML = '';
    inappReaderTitle.textContent = '';
    inappReaderByline.textContent = '';
    const stepsEl = $('inapp-reader-steps');
    if (stepsEl) stepsEl.innerHTML = '';
    const bar = $('inapp-reader-progress-bar');
    if (bar) bar.style.width = '0%';
  }

  inappReaderClose.addEventListener('click', closeInAppReader);

  // Close on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !inappReaderOverlay.hidden) closeInAppReader();
  });

  /**
   * Fetch the article at `url`, parse with Readability, and display in the overlay.
   * Tries three CORS proxies in sequence; each has its own 18s AbortController timeout.
   * Shows live step-by-step progress through every phase.
   */
  async function openInAppReader(url, cardTitle, post) {
    if (!inappReaderOverlay) return;

    // Push (or replace if same URL already loaded) so Back closes the article
    const articleUrlParam = `?view=reader&url=${encodeURIComponent(url)}`;
    const alreadyHere = new URLSearchParams(window.location.search).get('url') === url;
    if (alreadyHere) {
      replaceEntry({ view: 'reader', url }, articleUrlParam);
    } else {
      pushEntry({ view: 'reader', url }, articleUrlParam);
    }

    const progressBar   = $('inapp-reader-progress-bar');
    const progressLabel = $('inapp-reader-progress-label');
    const stepsEl       = $('inapp-reader-steps');
    const PROXY_TIMEOUT = 18000; // ms per proxy attempt

    // Proxy list: codetabs first (most reliable), then fallbacks
    const PROXIES = [
      {
        label: 'codetabs',
        url:   (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
        extractHtml: async (res) => res.text(),
      },
      {
        label: 'corsproxy.io',
        url:   (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
        extractHtml: async (res) => res.text(),
      },
      {
        label: 'allorigins',
        url:   (u) => `https://api.allorigins.win/get?url=${encodeURIComponent(u)}`,
        extractHtml: async (res) => { const d = await res.json(); return d?.contents || null; },
      },
    ];

    // ---- UI helpers ----
    let stepItems = [];

    function addStep(label, state = 'active') {
      // Mark previous active step done
      stepItems.forEach((s) => {
        if (s.classList.contains('step-active')) {
          s.classList.replace('step-active', 'step-done');
          s.querySelector('.inapp-reader-step-icon').textContent = '✓';
        }
      });
      const li   = document.createElement('li');
      li.className = `inapp-reader-step step-${state}`;
      const icon = document.createElement('span');
      icon.className = 'inapp-reader-step-icon';
      if (state !== 'active') icon.textContent = state === 'done' ? '✓' : '✗';
      const text = document.createElement('span');
      text.textContent = label;
      li.appendChild(icon);
      li.appendChild(text);
      stepsEl.appendChild(li);
      stepItems.push(li);
      return li;
    }

    function failCurrentStep(msg) {
      const last = stepItems[stepItems.length - 1];
      if (!last) return;
      last.classList.remove('step-active');
      last.classList.add('step-error');
      last.querySelector('.inapp-reader-step-icon').textContent = '✗';
      last.querySelector('span:last-child').textContent = msg;
    }

    function setProgress(pct, label) {
      if (progressBar)   progressBar.style.width = pct + '%';
      if (progressLabel) progressLabel.textContent = label;
    }

    // ---- Initialise overlay ----
    inappReaderOverlay.hidden = false;
    inappReaderLoading.hidden = false;
    inappReaderError.hidden   = true;
    inappReaderArticle.hidden = true;
    inappReaderContent.innerHTML = '';
    stepsEl.innerHTML = '';
    stepItems = [];

    let hostname = '';
    try { hostname = new URL(url).hostname.replace(/^www\./, ''); } catch { /* skip */ }
    inappReaderDomain.textContent = hostname;

    const archiveLink = $('inapp-reader-archive');
    if (archiveLink) archiveLink.href = `https://archive.ph/?url=${encodeURIComponent(url)}`;
    inappReaderOriginal.href = safeUrl(url);

    // Wire up post action buttons if a post was passed
    const replyBtn  = $('inapp-reader-reply-btn');
    const repostBtn = $('inapp-reader-repost-btn');
    const likeBtn   = $('inapp-reader-like-btn');
    const replyCountEl  = $('inapp-reader-reply-count');
    const repostCountEl = $('inapp-reader-repost-count');
    const likeCountEl   = $('inapp-reader-like-count');

    if (post) {
      if (replyCountEl)  replyCountEl.textContent  = post.replyCount  || '';
      if (repostCountEl) repostCountEl.textContent = post.repostCount || '';
      if (likeCountEl)   likeCountEl.textContent   = post.likeCount   || '';

      if (replyBtn) {
        replyBtn.onclick = () => { closeInAppReader(); openThread(post.uri, post.cid || '', post.author?.handle || ''); };
        replyBtn.disabled = false;
      }
      if (repostBtn) {
        repostBtn.className = 'inapp-reader-action-btn' + (post.viewer?.repost ? ' reposted' : '');
        repostBtn.dataset.uri       = post.uri;
        repostBtn.dataset.cid       = post.cid;
        repostBtn.dataset.repostUri = post.viewer?.repost || '';
        repostBtn.onclick = (e) => { e.stopPropagation(); showRepostActionSheet(repostBtn, post); };
        repostBtn.disabled = false;
      }
      if (likeBtn) {
        likeBtn.dataset.uri     = post.uri;
        likeBtn.dataset.cid     = post.cid;
        likeBtn.dataset.likeUri = post.viewer?.like || '';
        likeBtn.querySelector('svg').setAttribute('fill', post.viewer?.like ? 'currentColor' : 'none');
        likeBtn.onclick = async (e) => {
          e.stopPropagation();
          if (likeBtn.disabled) return;
          likeBtn.disabled = true;
          const liked       = !!likeBtn.dataset.likeUri;
          const prevUri     = likeBtn.dataset.likeUri;
          const prevCount   = likeCountEl?.textContent || '';
          const prevFill    = likeBtn.querySelector('svg').getAttribute('fill');
          const newCount    = (post.likeCount || 0) + (liked ? -1 : 1);
          likeBtn.querySelector('svg').setAttribute('fill', liked ? 'none' : 'currentColor');
          if (likeCountEl) likeCountEl.textContent = newCount || '';
          try {
            if (liked) {
              await API.unlikePost(likeBtn.dataset.likeUri);
              likeBtn.dataset.likeUri = '';
            } else {
              const r = await API.likePost(likeBtn.dataset.uri, likeBtn.dataset.cid);
              likeBtn.dataset.likeUri = r.uri;
            }
          } catch {
            likeBtn.querySelector('svg').setAttribute('fill', prevFill);
            if (likeCountEl) likeCountEl.textContent = prevCount;
            likeBtn.dataset.likeUri = prevUri;
          } finally {
            likeBtn.disabled = false;
          }
        };
        likeBtn.disabled = false;
      }
    } else {
      if (replyBtn)  replyBtn.disabled  = true;
      if (repostBtn) repostBtn.disabled = true;
      if (likeBtn)   likeBtn.disabled   = true;
    }

    const bodyEl = inappReaderOverlay.querySelector('.inapp-reader-body');
    if (bodyEl) bodyEl.scrollTop = 0;

    // ---- Fetch with proxy fallback chain ----
    let html = null;
    const proxyCount = PROXIES.length;

    for (let i = 0; i < proxyCount; i++) {
      const proxy = PROXIES[i];
      const attempt = `${proxy.label} (${i + 1}/${proxyCount})`;
      const pctStart = 10 + i * 18; // space progress across attempts

      setProgress(pctStart, `Trying ${proxy.label}…`);
      addStep(`Fetching via ${attempt}`);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT);

      try {
        const res = await fetch(proxy.url(url), { signal: controller.signal });
        clearTimeout(timer);

        if (!res.ok) {
          failCurrentStep(`${attempt} returned HTTP ${res.status} — trying next`);
          continue;
        }

        setProgress(pctStart + 10, `Downloading from ${proxy.label}…`);
        const candidate = await proxy.extractHtml(res);
        if (!candidate || candidate.trim().length < 500) {
          failCurrentStep(`${attempt} returned empty/short response — trying next`);
          continue;
        }

        html = candidate;
        // Mark the successful proxy step done
        const last = stepItems[stepItems.length - 1];
        if (last) {
          last.classList.replace('step-active', 'step-done');
          last.querySelector('.inapp-reader-step-icon').textContent = '✓';
          last.querySelector('span:last-child').textContent =
            `Downloaded ${Math.round(html.length / 1024)} KB via ${proxy.label}`;
        }
        break; // got HTML — stop trying proxies

      } catch (fetchErr) {
        clearTimeout(timer);
        const reason = controller.signal.aborted
          ? `timed out after ${PROXY_TIMEOUT / 1000}s`
          : (fetchErr.message || 'network error');
        failCurrentStep(`${attempt} failed: ${reason}${i + 1 < proxyCount ? ' — trying next' : ''}`);
      }
    }

    if (!html) {
      setProgress(parseInt(progressBar?.style.width) || 0, 'Failed');
      inappReaderError.hidden = false;
      inappReaderError.textContent =
        'All proxies failed to retrieve the article. Try opening it directly or via Archive.';
      return;
    }

    // ---- Parse + extract ----
    try {
      setProgress(72, 'Parsing HTML…');
      addStep('Parsing HTML document');

      const parser = new DOMParser();
      const doc    = parser.parseFromString(html, 'text/html');
      const base   = doc.createElement('base');
      base.href = url;
      doc.head.prepend(base);

      setProgress(84, 'Extracting article…');
      addStep('Running Readability');

      if (typeof Readability === 'undefined') throw new Error('Readability library not loaded');
      const reader  = new Readability(doc);
      const article = reader.parse();

      if (!article) throw new Error('Could not extract article content — the page may require JavaScript or a login');

      setProgress(96, 'Rendering…');
      addStep(
        `"${article.title || cardTitle || 'Article'}"` +
        (article.byline ? ` · ${article.byline}` : ''),
        'done'
      );

      inappReaderTitle.textContent  = article.title  || cardTitle || 'Article';
      inappReaderByline.textContent = article.byline || '';
      inappReaderContent.replaceChildren(sanitizeArticleHtml(article.content));

      setProgress(100, 'Done');
      await new Promise((r) => setTimeout(r, 300));

      inappReaderLoading.hidden = true;
      inappReaderArticle.hidden = false;

    } catch (err) {
      failCurrentStep(err.message || 'Unknown error');
      setProgress(parseInt(progressBar?.style.width) || 0, 'Failed');
      inappReaderError.hidden = false;
      inappReaderError.textContent =
        `${err.message || 'Unknown error'}. Try opening it directly or via Archive.`;
    }
  }

  // Wire up archive mode toggle buttons
  document.querySelectorAll('.reader-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      readerMode = btn.dataset.mode;
      document.querySelectorAll('.reader-mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // Wire up "Mark all read" button
  const readerMarkAllBtn = $('reader-mark-all-btn');
  if (readerMarkAllBtn) {
    readerMarkAllBtn.addEventListener('click', () => {
      const cards = readerFeed.querySelectorAll('.reader-card[data-url]');
      cards.forEach((card) => {
        const url = card.dataset.url;
        if (url) readerSeenSet.add(url);
        card.classList.add('reader-card-seen');
      });
      saveReaderSeen();
    });
  }

  /* ================================================================
     INIT — check stored session on page load
  ================================================================ */
  async function init() {
    const urlParams = new URLSearchParams(window.location.search);
    // Seed history preserving any existing URL params
    if (!window.location.search) {
      replaceEntry({ view: 'feed' }, '?view=feed');
    }

    if (AUTH.isLoggedIn()) {
      // On cold launch the access token may already be expired.  Proactively
      // restore it before enterApp fires any API calls with a stale token.
      const session = AUTH.getSession();
      // Recorded before the session can run out, so sign-in can tell whose data is here.
      if (session?.did) localStorage.setItem(DATA_OWNER_KEY, session.did);
      const exp = session?.accessJwt ? getJwtExp(session.accessJwt) : null;
      if (exp !== null && exp - Date.now() < 0) {
        await tryRestoreSession(session);
        if (!AUTH.isLoggedIn()) return; // auth screen is now shown — stop here
      }
      await enterApp(urlParams);
    } else {
      openPublicRoute(urlParams);
    }
    // Auth screen visible by default
  }

  /* ----------------------------------------------------------------
     A shared post or profile link, read without signing in
  ---------------------------------------------------------------- */
  const publicScreen  = $('public-screen');
  const publicContent = $('public-content');
  const needsSignIn = (author) => (author?.labels || []).some((l) => l.val === '!no-unauthenticated');

  function showSignIn() {
    publicScreen.hidden = true;
    authScreen.hidden = false;
    authForm.handle.focus();
  }
  $('public-signin').addEventListener('click', showSignIn);
  // Everything that acts or navigates on a card asks for sign-in; the address
  // stays, so signing in lands on the same post.
  publicContent.addEventListener('click', (e) => {
    if (!e.target.closest('.post-actions button, .post-timestamp, .author-link, [data-mention-did], [data-hashtag], .quoted-post-card')) return;
    e.preventDefault();
    e.stopPropagation();
    showSignIn();
  }, true);

  function publicCard(post) {
    if (!post?.author) return null;
    if (needsSignIn(post.author) || hasAdultContent(post)) {
      const card = document.createElement('article');
      card.className = 'post-card';
      card.textContent = 'Sign in to see this post';
      return card;
    }
    // A quoted author's wish is honored too.
    const quoted = post.embed?.record?.record || post.embed?.record;
    return buildPostCard(needsSignIn(quoted?.author) ? { ...post, embed: undefined } : post);
  }

  async function openPublicRoute(params) {
    const view = params.get('view');
    const uri = params.get('uri');
    const actor = params.get('actor');
    if (!(view === 'post' && uri) && !(view === 'profile' && actor)) return;
    authScreen.hidden = true;
    publicScreen.hidden = false;
    publicContent.innerHTML = '<div class="feed-loading">Loading…</div>';
    const cards = [];
    try {
      if (view === 'post') {
        const { thread } = await API.getPublicThread(uri);
        for (let node = thread.parent; node?.post; node = node.parent) cards.unshift(publicCard(node.post));
        const add = (node, depth) => {
          if (!node?.post) return;
          const card = publicCard(node.post);
          card.style.marginLeft = `${depth * 12}px`;
          cards.push(card);
          if (depth < 3) (node.replies || []).forEach((r) => add(r, depth + 1));
        };
        add(thread, 0);
      } else {
        const profile = await API.getPublicProfile(actor);
        const head = document.createElement('article');
        head.className = 'post-card';
        const name = document.createElement('h2');
        name.className = 'post-display-name';
        name.textContent = profile.displayName || profile.handle;
        const handle = document.createElement('div');
        handle.className = 'post-handle';
        handle.textContent = `@${profile.handle}`;
        head.append(name, handle);
        cards.push(head);
        if (needsSignIn(profile)) {
          const note = document.createElement('p');
          note.textContent = 'Sign in to see these posts';
          head.appendChild(note);
        } else {
          if (profile.description) {
            const bio = document.createElement('p');
            bio.className = 'post-text';
            bio.textContent = profile.description;
            head.appendChild(bio);
          }
          const { feed } = await API.getPublicAuthorFeed(actor);
          cards.push(...(feed || []).map((item) => publicCard(item.post)));
        }
      }
      publicContent.replaceChildren(...cards.filter(Boolean));
      // A deleted or blocked post answers with no post at all.
      if (!publicContent.childElementCount) renderState(publicContent, { kind: 'empty', title: 'This post isn’t available.' });
    } catch (err) {
      console.warn('Public load error:', err.message);
      renderState(publicContent, {
        kind: 'error',
        title: loadFailedTitle(view === 'post' ? 'this post' : 'this profile'),
        action: () => openPublicRoute(params),
      });
    }
  }

  /* ================================================================
     AUTH
  ================================================================ */
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError(authError);
    const handle   = authForm.handle.value.trim();
    const password = authForm.password.value.trim();
    const missing = [authForm.handle, authForm.password].filter((f) => !f.value.trim());
    missing.forEach((f) => f.setAttribute('aria-invalid', 'true'));
    if (missing.length) { missing[0].focus(); return; }

    authSubmit.disabled = true;
    authSubmit.textContent = 'Signing in…';

    try {
      await signIn(handle, password);
    } catch (err) {
      showError(authError, err.message || 'Sign in failed. Check your handle and app password.');
    } finally {
      authSubmit.disabled = false;
      authSubmit.textContent = 'Sign in';
    }
  });

  [authForm.handle, authForm.password].forEach((field) => {
    field.addEventListener('input', () => field.removeAttribute('aria-invalid'));
  });

  /**
   * Sign in. After a session ran out the last account's seen posts, channels
   * and filters are still here; a different account gets none of them, and a
   * fresh page so nothing of them is left in memory either.
   */
  async function signIn(handle, password) {
    const session = await AUTH.login(handle, password);
    AUTH.saveCredentials(handle, password); // enables silent re-login if refresh token expires
    const owner = localStorage.getItem(DATA_OWNER_KEY);
    if (owner && owner !== session.did) {
      clearAccountData();
      location.reload();
      return;
    }
    localStorage.setItem(DATA_OWNER_KEY, session.did);
    await enterApp(new URLSearchParams(window.location.search));
  }

  async function enterApp(urlParams) {
    $('public-screen').hidden = true;
    $('public-content').innerHTML = '';
    authScreen.hidden = true;
    appScreen.hidden  = false;
    showLoading();
    try {
      ownProfile = await API.getOwnProfile();
      renderNav(ownProfile);
      renderComposeAvatars(ownProfile);
    } catch {
      // Non-fatal — app still usable without profile data
    } finally {
      hideLoading();
    }

    // Render channels sidebar and kick off background tasks
    renderChannelsSidebar();
    checkChannelUnreads();    // async background unread check
    refreshNotifCount();
    loadPrefsFromCloud();     // M20: merge cloud prefs (channels, filters, uiPrefs) with localStorage
    loadSeenFromCloud();      // M20+: merge cloud seen-posts (7-day window) with localStorage
    loadFeedFilters();        // M39: restore persisted filter settings (localStorage fallback)

    // M52: apply saved default feed tab preference. Migrate legacy 'discover' → 'conversations'.
    let savedTab = localStorage.getItem('bsky_default_tab');
    if (savedTab === 'discover' || savedTab === 'network') savedTab = 'conversations';
    if (savedTab === 'following' || savedTab === 'conversations' || savedTab === 'trending') {
      setFeedMode(savedTab);
    } else {
      // No saved default — reflect the persisted/migrated feedMode in the tab UI.
      renderFeedTabs();
    }

    // M43: populate sidebar own-profile section
    updateSidebarProfile(ownProfile);

    // Route to the view specified by the URL (deep-link / bookmark support)
    await openRoute(urlParams instanceof URLSearchParams ? urlParams : new URLSearchParams(), history.state);
  }

  /* How each address is shown. The key is the ?view= name; `state` adds what the URL can't hold. */
  const show = (name) => showView(name, true);
  const ROUTES = {
    feed: () => {
      show('feed');
      if (!feedLoaded) loadFeed();
      else if (feedHasMore()) setupFeedScrollObserver();
    },
    search: (p) => {
      const q = p.get('q') || '';
      const filter = p.get('filter') || 'posts';
      show('search');
      searchInput.value = q;
      if (q && (q !== lastSearchQuery || filter !== activeFilter || !searchResults.childElementCount)) {
        setSearchFilter(filter);
        searchForm.requestSubmit();
      }
    },
    post: (p, state) => openThread(p.get('uri'), state?.cid || '', p.get('handle') || '', { fromHistory: true }),
    profile: (p) => openProfile(p.get('actor'), { fromHistory: true }),
    compose: (p) => {
      show('compose');
      const shareText = p.get('shareText');
      if (!shareText) return;
      composeText.value = shareText;
      updateCharCount(composeText, composeCount);
      // Trigger link-preview immediately (no debounce) for share-to-compose
      const urlMatch = shareText.match(/https?:\/\/[^\s]+/);
      if (urlMatch) fetchLinkPreview(urlMatch[0]);
      composeText.dispatchEvent(new Event('input', { bubbles: true }));
      // Strip share params from URL so Back doesn't re-trigger compose pre-fill
      replaceEntry({ view: 'compose' }, '?view=compose');
    },
    notifications: () => { show('notifications'); if (!notifLoaded) loadNotifications(); },
    tv:      () => show('tv'),
    stream:  () => show('stream'),
    dms:     () => show('dms'),
    gallery: () => {
      show('gallery');
      if (!galleryFeed.children.length) loadGallery();
      else if (!galleryAllDone) setupGalleryScrollObserver();
    },
    reader: (p) => {
      show('reader');
      const url = p.get('url');
      if (!url) closeInAppReader();
      if (!readerFeed.children.length) loadReader();
      else if (!readerAllDone) setupReaderScrollObserver();
      if (url) openInAppReader(url, '', null);
    },
    analytics: (p) => {
      show('analytics');
      const actor = p.get('actor');
      if (actor) $('analytics-actor-input').value = actor;
      loadAnalytics(actor || ownProfile?.handle);
    },
    timeline: (p) => { show('timeline'); openTimelineFor(p.get('q')); },
    constellation: (p) => {
      show('constellation');
      openConstellationFor(p.get('actor') ? '@' + p.get('actor') : p.get('q'));
    },
  };

  function openRoute(params, state) {
    let name = params.get('view') || (params.get('q') ? 'search' : 'feed');
    if ((name === 'post' && !params.get('uri')) || (name === 'profile' && !params.get('actor'))) name = 'feed';
    return (ROUTES[name] || ROUTES.feed)(params, state);
  }

  function renderNav(profile) {
    if (!profile) return;
    setAvatarSrc(navAvatar, profile.avatar);
    navAvatar.alt = profile.displayName || profile.handle || '';
    navHandle.textContent = `@${profile.handle}`;
    menuDisplayName.textContent = profile.displayName || profile.handle;
    menuHandle.textContent = `@${profile.handle}`;
  }

  function renderComposeAvatars(profile) {
    if (!profile) return;
    [composeAvatar].forEach((el) => {
      setAvatarSrc(el, profile.avatar);
      el.alt = profile.displayName || profile.handle || '';
    });
  }

  /* ================================================================
     NAVIGATION
  ================================================================ */
  function showView(name, fromHistory = false) {
    currentView = name;

    const views = {
      feed:          viewFeed,
      search:        viewSearch,
      compose:       viewCompose,
      thread:        viewThread,
      profile:       viewProfile,
      notifications: viewNotifications,
      tv:            viewTv,
      stream:        viewStream,
      gallery:       viewGallery,
      analytics:     viewAnalytics,
      timeline:      viewTimeline,
      reader:        viewReader,
      dms:           viewDms,
      constellation: viewConstellation,
    };
    const navBtns = {
      feed:          navFeedBtn,
      search:        navSearchBtn,
      compose:       navComposeBtn,
      notifications: navNotifBtn,
      tv:            navTvBtn,
      stream:        navStreamBtn,
      gallery:       navGalleryBtn,
      analytics:     navAnalyticsBtn,
      timeline:      navTimelineBtn,
      reader:        navReaderBtn,
      dms:           navDmsBtn,
      constellation: navConstellationBtn,
    };

    Object.entries(views).forEach(([n, el]) => {
      el.hidden  = n !== name;
      el.classList.toggle('active', n === name);
      // Exactly one main landmark: whichever view is showing (skip link target).
      if (n === name) { el.setAttribute('role', 'main'); el.tabIndex = -1; }
      else el.removeAttribute('role');
    });

    Object.entries(navBtns).forEach(([n, btn]) => {
      btn.classList.toggle('active', n === name);
      btn.setAttribute('aria-current', n === name ? 'page' : 'false');
    });

    // M43: close mobile sidebar drawer on any navigation
    closeSidebar();

    // Remove any stale "Save as channel" button when leaving search view
    if (name !== 'search') {
      document.querySelector('.save-channel-area')?.remove();
    }

    // The draft stays until it is posted; only the last post's notices go.
    if (name === 'compose') {
      hideError(composeError);
      composeSuccess.hidden = true;
    }

    if (!fromHistory) {
      const state = { view: name };
      let url = `?view=${name}`;
      if (name === 'search') {
        state.query  = searchInput.value;
        state.filter = activeFilter;
        if (searchInput.value) {
          url = `?q=${encodeURIComponent(searchInput.value)}&filter=${encodeURIComponent(activeFilter)}`;
        }
      }
      pushEntry(state, url);
    }

    // Pause TV playback when leaving the TV view
    if (name !== 'tv') {
      window.tvStop?.();
    }
    // Stop stream when leaving stream view
    if (name !== 'stream') {
      window.streamStop?.();
    }

    // M44: disconnect feed seen observer when leaving the feed view
    if (name !== 'feed' && feedSeenObserver) {
      feedSeenObserver.disconnect();
      feedSeenObserver = null;
    }

    // disconnect feed infinite-scroll observer when leaving feed view
    if (name !== 'feed' && feedScrollObserver) {
      feedScrollObserver.disconnect();
    }

    // M37: disconnect gallery scroll observer when leaving gallery view
    if (name !== 'gallery' && galleryScrollObserver) {
      galleryScrollObserver.disconnect();
      galleryScrollObserver = null;
    }

    // disconnect reader scroll observer when leaving reader view
    if (name !== 'reader' && readerScrollObserver) {
      readerScrollObserver.disconnect();
      readerScrollObserver = null;
    }

    // disconnect profile scroll observer when leaving profile view
    if (name !== 'profile' && profileScrollObserver) {
      profileScrollObserver.disconnect();
    }

    // disconnect notifications scroll observer when leaving notifications view
    if (name !== 'notifications' && notifScrollObserver) {
      notifScrollObserver.disconnect();
    }

    // disconnect search scroll observer when leaving search view
    if (name !== 'search' && searchScrollObserver) {
      searchScrollObserver.disconnect();
    }

    // Re-arm paging when RETURNING to a view — disconnect() above is reversible,
    // and without this Search/Notifications/Profile infinite scroll died after
    // one trip to a post and back.
    if (name === 'search' && searchScrollObserver && searchCursor && searchSentinel) searchScrollObserver.observe(searchSentinel);
    if (name === 'notifications' && notifScrollObserver && notifCursor && notifSentinel) notifScrollObserver.observe(notifSentinel);
    if (name === 'profile' && profileScrollObserver && profileCursor && profileSentinel) profileScrollObserver.observe(profileSentinel);

    // Inline post videos keep playing (with sound) in a hidden view otherwise.
    Object.entries(views).forEach(([n, el]) => {
      if (n !== name && n !== 'tv' && n !== 'stream') el.querySelectorAll('video').forEach((v) => v.pause());
    });

    // M14: dismiss constellation focus card when leaving constellation view
    if (name !== 'constellation') {
      dismissConstellationPanel();
    }

    // M16: stop DMs polling when leaving DMs view
    if (name !== 'dms') {
      stopDmsPolling();
    }

    // M16: on entering DMs view, load list or resume chat polling
    if (name === 'dms') {
      if (dmsActiveConvoId) {
        startDmsPolling(); // resume polling if returning to an open chat
      } else {
        loadDmsList();
      }
    }

    // Show/hide scroll-to-top button based on the newly active view's scroll position
    const SCROLL_SHOW_THRESHOLD = 300;
    const nextView = document.getElementById('view-' + name);
    scrollToTopBtn.hidden = !nextView || nextView.scrollTop < SCROLL_SHOW_THRESHOLD;
  }

  // Logo / title click always returns to feed and refreshes
  $('nav-home-btn').addEventListener('click', () => {
    showView('feed', true);
    loadFeed();
  });

  navFeedBtn.addEventListener('click', () => {
    showView('feed');
    if (!feedLoaded) {
      loadFeed();
    } else {
      // Feed already loaded — restore the scroll observer that showView disconnected.
      const hasMore = feedHasMore();
      if (hasMore) setupFeedScrollObserver();
    }
  });
  navSearchBtn.addEventListener('click', () => showView('search'));
  navComposeBtn.addEventListener('click', () => showView('compose'));
  navNotifBtn.addEventListener('click', () => {
    const hasNew = !notifBadge.hidden;
    showView('notifications');
    clearNotifBadge();
    if (hasNew || !notifLoaded) loadNotifications();
  });
  navTvBtn.addEventListener('click', () => showView('tv'));
  navStreamBtn.addEventListener('click', () => showView('stream'));
  navAnalyticsBtn.addEventListener('click', () => {
    showView('analytics');
    loadAnalytics();
  });
  navTimelineBtn.addEventListener('click', () => { showView('timeline'); openTimelineFor(); });
  navReaderBtn.addEventListener('click', () => {
    showView('reader');
    if (readerFeed.children.length === 0) {
      loadReader();
    } else if (!readerAllDone) {
      setupReaderScrollObserver();
    }
  });
  navDmsBtn.addEventListener('click', () => showView('dms'));
  navConstellationBtn.addEventListener('click', () => { showView('constellation'); openConstellationFor(); });

  // Back goes back through the app. On a page opened from a link there is
  // nothing of ours behind it, so it goes Home instead of leaving.
  function goBackInApp() {
    if (history.state?.depth > 0) { history.back(); return; }
    replaceEntry({ view: 'feed' }, '?view=feed');
    showView('feed', true);
    if (!feedLoaded) loadFeed();
  }
  threadBackBtn.addEventListener('click',  goBackInApp);
  profileBackBtn.addEventListener('click', goBackInApp);

  // Restore state on browser Back/Forward
  window.addEventListener('popstate', async (e) => {
    if (!AUTH.isLoggedIn()) { openPublicRoute(new URLSearchParams(window.location.search)); return; }
    await openRoute(new URLSearchParams(window.location.search), e.state);
  });

  /* ================================================================
     PROFILE DROPDOWN
  ================================================================ */
  navProfileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    profileMenu.hidden = !profileMenu.hidden;
  });

  document.addEventListener('click', () => {
    profileMenu.hidden = true;
  });

  $('menu-settings').addEventListener('click', () => {
    profileMenu.hidden = true;
    openSettings();
  });

  menuSignOut.addEventListener('click', signOut);

  /* ================================================================
     SEARCH
  ================================================================ */
  /** The one place the type chips change, so their pressed state is never stale. */
  function setSearchFilter(name) {
    activeFilter = name;
    filterChips.forEach((c) => {
      const on = c.dataset.filter === name;
      c.classList.toggle('active', on);
      c.setAttribute('aria-pressed', String(on));
    });
  }
  setSearchFilter(activeFilter);

  filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      setSearchFilter(chip.dataset.filter);
      if (searchInput.value.trim()) searchForm.requestSubmit();
    });
  });

  // Adult content toggle — re-render cached results immediately
  adultToggle.addEventListener('change', () => {
    hideAdultContent = adultToggle.checked;
    if (lastSearchType === 'posts' && lastSearchResults.length) {
      renderPostFeed(lastSearchResults, searchResults);
    }
    schedulePrefsSync(); // M20
  });

  // Advanced panel toggle
  advToggleBtn.addEventListener('click', () => {
    const open = advPanel.hidden;
    advPanel.hidden = !open;
    advToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // M49: media filter chip toggle
  document.querySelectorAll('.adv-media-chip').forEach((chip) => {
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => {
      const key = chip.dataset.media;
      if (searchMediaFilters.has(key)) {
        searchMediaFilters.delete(key);
        chip.classList.remove('active');
      } else {
        searchMediaFilters.add(key);
        chip.classList.add('active');
      }
      chip.setAttribute('aria-pressed', String(searchMediaFilters.has(key)));
      if (lastSearchType === 'posts') {
        lastSearchResults = applyMediaFilter(searchFetched);
        renderPostFeed(lastSearchResults, searchResults);
      }
    });
  });

  // Trigger a post search programmatically (used by hashtag clicks)
  function triggerSearch(query) {
    searchInput.value = query;
    // Switch to Posts filter for hashtag/keyword searches
    setSearchFilter('posts');
    showView('search');
    searchForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  /* ---- M49: Apply client-side media type filter to post array ---- */
  function applyMediaFilter(posts) {
    if (!searchMediaFilters.size) return posts;
    return posts.filter((post) => {
      const embed = post.embed;
      if (!embed) return false;
      const t = embed.$type || '';
      if (searchMediaFilters.has('image')  && (t.includes('images') || (embed.media?.$type || '').includes('images'))) return true;
      if (searchMediaFilters.has('video')  && (t.includes('video')  || (embed.media?.$type || '').includes('video')))  return true;
      if (searchMediaFilters.has('link')   && (t.includes('external') || (post.record?.facets || []).some(
        (f) => f.features?.[0]?.$type === 'app.bsky.richtext.facet#link'))) return true;
      return false;
    });
  }

  /* ---- M48 (updated): Infinite scroll for search results ---- */
  let searchFetched        = [];   // loaded post results before the media filter
  let searchSeq            = 0;    // only the newest search may draw
  let searchScrollObserver = null;
  let searchScrollLoading  = false;

  function setupSearchScrollObserver(type) {
    if (searchScrollObserver) searchScrollObserver.disconnect();
    searchScrollObserver = new IntersectionObserver(
      async (entries) => {
        if (!entries[0]?.isIntersecting || !searchCursor || searchScrollLoading) return;
        searchScrollLoading = true;
        try {
          if (type === 'actors') {
            const data   = await API.searchActors(lastSearchQuery, 25, searchCursor);
            const actors = data.actors || [];
            searchCursor  = data.cursor || null;
            lastSearchResults = [...(lastSearchResults || []), ...actors];
            renderActorResultsAppend(actors);
          } else {
            const data = await API.searchPosts(lastSearchQuery, lastSearchSort, 25, searchCursor, lastSearchOpts);
            let posts  = data.posts || [];
            searchCursor = data.cursor || null;
            searchFetched = [...searchFetched, ...posts];
            posts = applyMediaFilter(posts);
            lastSearchResults = [...(lastSearchResults || []), ...posts];
            renderPostFeed(posts, searchResults, true);
          }
          if (searchCursor) {
            setupSearchScrollObserver(type);
          } else if (searchScrollObserver) {
            searchScrollObserver.disconnect();
          }
        } catch (err) {
          console.error('Search infinite scroll error:', err.message); showBanner('Couldn\'t load more results.', true);
        } finally {
          searchScrollLoading = false;
        }
      },
      { root: viewSearch, rootMargin: '0px 0px 400px 0px', threshold: 0 }
    );
    if (searchSentinel) searchScrollObserver.observe(searchSentinel);
  }

  searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (!q) return;

    const seq = ++searchSeq;
    showLoading();
    searchResults.innerHTML = '<div class="feed-loading">Searching…</div>';

    try {
      // Detect bsky.app URLs and redirect to the appropriate view instead of searching
      if (q.includes('bsky.app/profile/')) {
        const postPattern    = /bsky\.app\/profile\/[^/\s]+\/post\/[^?&#\s]+/;
        const profilePattern = /bsky\.app\/profile\/([^/\s?&#]+)(?:[/?#]|$)/;
        if (postPattern.test(q)) {
          // Paste of a bsky.app post URL → resolve AT URI and open thread
          const atUri = await API.resolvePostUrl(q);
          const hMatch = q.match(/bsky\.app\/profile\/([^/\s]+)\//);
          await openThread(atUri, '', hMatch?.[1] || '');
          return;
        }
        const pm = q.match(profilePattern);
        if (pm) {
          // Paste of a bsky.app profile URL → open profile view
          await openProfile(pm[1]);
          return;
        }
      }

      // Reset cursor, observer, and media filters on new search
      searchCursor = null;
      if (searchScrollObserver) { searchScrollObserver.disconnect(); searchScrollObserver = null; }
      lastSearchQuery = q;
      document.querySelector('.search-load-more')?.remove();

      if (activeFilter === 'users') {
        const data = await API.searchActors(q);
        if (seq !== searchSeq) return;
        lastSearchResults = data.actors || [];
        lastSearchType    = 'actors';
        searchCursor      = data.cursor || null;
        renderActorResults(lastSearchResults);
        if (searchCursor) setupSearchScrollObserver('actors');
      } else {
        const sort = activeFilter === 'latest' ? 'latest' : 'top';
        lastSearchSort = sort;

        // Collect advanced filter values
        const since = advSinceEl.value ? new Date(advSinceEl.value).toISOString() : undefined;
        const until = advUntilEl.value ? new Date(advUntilEl.value).toISOString() : undefined;
        const opts  = {
          author:   advAuthorEl.value.trim()   || undefined,
          mentions: advMentionsEl.value.trim() || undefined,
          lang:     advLangEl.value.trim()     || undefined,
          domain:   advDomainEl.value.trim()   || undefined,
          since,
          until,
        };
        lastSearchOpts = opts;

        const data = await API.searchPosts(q, sort, 25, undefined, opts);
        if (seq !== searchSeq) return;
        let posts = data.posts || [];
        searchCursor = data.cursor || null;
        searchFetched = posts;
        // M49: apply client-side media filter
        posts = applyMediaFilter(posts);
        lastSearchResults = posts;
        lastSearchType    = 'posts';
        renderPostFeed(posts, searchResults);
        if (searchCursor) setupSearchScrollObserver('posts');
      }

      // Show "Save as channel" button above results
      showSaveChannelBtn(q);

      // Update URL so this search is bookmarkable / shareable
      const searchUrl = `?q=${encodeURIComponent(q)}&filter=${encodeURIComponent(activeFilter)}`;
      replaceEntry({ view: 'search', query: q, filter: activeFilter }, searchUrl);
    } catch (err) {
      if (seq !== searchSeq) return;
      searchResults.innerHTML = `<div class="feed-empty"><p>Search failed: ${escHtml(err.message)}</p></div>`;
    } finally {
      hideLoading();
    }
  });

  function renderActorResults(actors) {
    if (!actors.length) {
      searchResults.innerHTML = '<div class="feed-empty"><p>No users found.</p></div>';
      return;
    }
    searchResults.innerHTML = '';
    actors.forEach((actor) => {
      const card = document.createElement('article');
      card.className = 'post-card';

      const followUri   = actor.viewer?.following || '';
      const isFollowing = !!followUri;
      const isSelf      = ownProfile && actor.did === ownProfile.did;

      // --- Header row: avatar | meta | follow button ---
      const header = document.createElement('div');
      header.className = 'actor-card-header';

      const avatar = document.createElement('img');
      setAvatarSrc(avatar, actor.avatar);
      avatar.alt       = '';
      avatar.className = 'post-avatar';
      avatar.loading   = 'lazy';
      header.appendChild(avatar);

      const meta = document.createElement('div');
      meta.className = 'post-meta';
      const nameEl = document.createElement('div');
      nameEl.className   = 'post-display-name';
      nameEl.textContent = actor.displayName || actor.handle;
      const handleEl = document.createElement('div');
      handleEl.className   = 'post-handle';
      handleEl.textContent = `@${actor.handle}`;
      meta.appendChild(nameEl);
      meta.appendChild(handleEl);
      header.appendChild(meta);

      if (!isSelf) {
        const followBtn = document.createElement('button');
        followBtn.className    = isFollowing ? 'follow-btn following' : 'follow-btn';
        followBtn.textContent  = isFollowing ? 'Following' : 'Follow';
        followBtn.dataset.did       = actor.did;
        followBtn.dataset.followUri = followUri;
        followBtn.setAttribute('aria-label', isFollowing
          ? `Unfollow @${actor.handle}` : `Follow @${actor.handle}`);

        followBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const btn        = e.currentTarget;
          const curUri     = btn.dataset.followUri;
          const nowFollow  = btn.classList.contains('following');
          btn.disabled = true;
          try {
            if (nowFollow && curUri) {
              await API.unfollowActor(curUri);
              btn.classList.remove('following');
              btn.textContent       = 'Follow';
              btn.dataset.followUri = '';
              btn.setAttribute('aria-label', `Follow @${actor.handle}`);
            } else {
              const result = await API.followActor(actor.did);
              btn.classList.add('following');
              btn.textContent       = 'Following';
              btn.dataset.followUri = result.uri || '';
              btn.setAttribute('aria-label', `Unfollow @${actor.handle}`);
            }
          } catch (err) {
            console.error('Follow error:', err.message); showBanner('Couldn\'t update follow.', true);
          } finally {
            btn.disabled = false;
          }
        });
        header.appendChild(followBtn);
      }

      card.appendChild(header);

      if (actor.description) {
        const bio = document.createElement('p');
        bio.className   = 'post-text';
        bio.textContent = actor.description;
        card.appendChild(bio);
      }

      searchResults.appendChild(card);
    });
  }

  /* ---- M48: Append actor result cards without wiping the container ---- */
  function renderActorResultsAppend(actors) {
    actors.forEach((actor) => {
      const card = document.createElement('article');
      card.className = 'post-card post-card-clickable';
      card.style.cursor = 'default';

      const followUri   = actor.viewer?.following || '';
      const isFollowing = !!followUri;
      const isSelf      = ownProfile && actor.did === ownProfile.did;

      const header = document.createElement('div');
      header.className = 'actor-card-header';

      const av = document.createElement('img');
      setAvatarSrc(av, actor.avatar); av.alt = ''; av.className = 'post-avatar'; av.loading = 'lazy';
      header.appendChild(av);

      const meta = document.createElement('div');
      meta.className = 'post-meta';
      const nameEl = document.createElement('div');
      nameEl.className = 'post-display-name'; nameEl.textContent = actor.displayName || actor.handle;
      const handleEl = document.createElement('div');
      handleEl.className = 'post-handle'; handleEl.textContent = `@${actor.handle}`;
      meta.appendChild(nameEl); meta.appendChild(handleEl);
      header.appendChild(meta);

      if (!isSelf) {
        const followBtn = document.createElement('button');
        followBtn.className = isFollowing ? 'follow-btn following' : 'follow-btn';
        followBtn.textContent = isFollowing ? 'Following' : 'Follow';
        followBtn.dataset.did = actor.did; followBtn.dataset.followUri = followUri;
        followBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const btn = e.currentTarget; const curUri = btn.dataset.followUri; const nowFollow = btn.classList.contains('following');
          btn.disabled = true;
          try {
            if (nowFollow && curUri) { await API.unfollowActor(curUri); btn.classList.remove('following'); btn.textContent = 'Follow'; btn.dataset.followUri = ''; }
            else { const r = await API.followActor(actor.did); btn.classList.add('following'); btn.textContent = 'Following'; btn.dataset.followUri = r.uri || ''; }
          } catch (err) { console.error('Follow error:', err.message); showBanner('Couldn\'t update follow.', true); }
          finally { btn.disabled = false; }
        });
        header.appendChild(followBtn);
      }
      card.appendChild(header);
      if (actor.description) { const bio = document.createElement('p'); bio.className = 'post-text'; bio.textContent = actor.description; card.appendChild(bio); }
      makeActivatable(card);
      card.addEventListener('click', () => openProfile(actor.handle));
      searchResults.appendChild(card);
    });
  }

  /* ================================================================
     HOME / FOLLOWING FEED
  ================================================================ */

  // ---- Three flat top-level feed tabs: Following · Conversations · Trending ----
  // Matches the iOS FeedMode (following / conversations / trending) — no rank toggle,
  // no nesting. The selected tab is persisted; switching reloads the feed.
  const _FEED_MODES = [
    { key: 'following',     label: 'Following' },
    { key: 'conversations', label: 'Conversations' },
    { key: 'trending',      label: 'Trending' },
  ];

  function setFeedMode(mode) {
    feedMode = mode;
    localStorage.setItem('nb_feed_mode', mode);
    renderFeedTabs();
  }

  /** True when more feed pages can be fetched. Following paginates getTimeline; the
   *  discovery feeds (conversations/trending) paginate whats-hot + with-friends and may
   *  loop back to a fresh page once exhausted. */
  function feedHasMore() {
    return !!(feedCursor || feedCursorFriends || (feedMode !== 'following' && feedDiscoverLooped));
  }

  /** Rebuild the three feed tabs in place. The index.html ships two static buttons
   *  (#feed-tab-discover, #feed-tab-following) plus the Filters toggle; we repurpose the
   *  first two and inject a third so all three sit in the same `.feed-tabs` row, keeping
   *  the Filters button last. Editing happens in JS only (index.html is not touched). */
  function renderFeedTabs() {
    const tabs = document.querySelector('.feed-tabs');
    if (!tabs) return;
    tabs.classList.add('feed-tabs--triple');
    // The two existing static buttons, re-used in document order.
    const reusable = [feedTabDiscover, feedTabFollowing];
    _FEED_MODES.forEach((m, idx) => {
      let btn = tabs.querySelector(`.feed-tab[data-mode="${m.key}"]`);
      if (!btn) {
        // Reuse a static button if one is still free, otherwise create a fresh one.
        btn = reusable.find((b) => b && !b.dataset.mode) || null;
        if (!btn) {
          btn = document.createElement('button');
          btn.className = 'feed-tab';
          btn.setAttribute('role', 'tab');
          btn.setAttribute('aria-controls', 'feed-results');
          // Insert before the Filters toggle so it stays last in the row.
          const filterBtn = tabs.querySelector('.feed-filter-toggle-btn');
          if (filterBtn) tabs.insertBefore(btn, filterBtn);
          else tabs.appendChild(btn);
        }
        btn.type = 'button';
        btn.dataset.mode = m.key;
        btn.textContent = m.label;
        btn.addEventListener('click', () => {
          // No guard: clicking the active tab refreshes the feed.
          setFeedMode(m.key);
          loadFeed();
        });
      }
      // Ensure correct order: each tab should precede the next mode / the filter button.
      const next = tabs.querySelector(`.feed-tab[data-mode="${_FEED_MODES[idx + 1]?.key}"]`)
                || tabs.querySelector('.feed-filter-toggle-btn');
      if (next && btn.nextSibling !== next) tabs.insertBefore(btn, next);
      const selected = feedMode === m.key;
      btn.classList.toggle('feed-tab-active', selected);
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
  }

  function buildDiscoverWhyChip(text) {
    const chip = document.createElement('div');
    chip.className = 'discover-why-chip';
    let icon = '✨';
    if (text.startsWith('From someone you follow') || text.startsWith('Followed by')) icon = '🫂';
    else if (text.startsWith('Reposted by')) icon = '🔁';
    else if (text.startsWith('Matches your interest')) icon = '#';
    else if (text.startsWith('Active conversation')) icon = '💬';
    else if (text.startsWith('Popular in your network')) icon = '🫂';
    const iconSpan = document.createElement('span');
    iconSpan.className = 'discover-why-icon';
    iconSpan.setAttribute('aria-hidden', 'true');
    iconSpan.textContent = icon;
    const textSpan = document.createElement('span');
    textSpan.className = 'discover-why-text';
    textSpan.textContent = text;
    chip.appendChild(iconSpan);
    chip.appendChild(textSpan);
    chip.setAttribute('aria-label', `Why you're seeing this: ${text}`);
    return chip;
  }

  /** True if a post carries any adult/NSFW content label. */
  const _ADULT_LABELS = new Set(['porn', 'sexual', 'nudity', 'graphic-media', 'adult', 'gore', 'nsfw']);
  function _isAdultPost(post) {
    return (post?.labels || []).some(l => _ADULT_LABELS.has(l.val));
  }

  /** True if a post is in English (or has no language tag). */
  function _isEnglishPost(post) {
    const langs = post?.record?.langs;
    if (!langs || !langs.length) return true;
    return langs.some(l => l.startsWith('en'));
  }

  // Unicode ranges for clearly-non-English scripts (CJK, Hangul, Cyrillic, Greek,
  // Arabic, Hebrew, Thai, Devanagari). Used to reject obviously non-English articles.
  const _NON_LATIN_RE = /[぀-ヿ㐀-鿿가-힯Ѐ-ӿͰ-Ͽ؀-ۿ֐-׿฀-๿ऀ-ॿ]/g;
  // Common English function words — English prose is dense with these; their near-absence
  // in a Latin-script sentence is a strong "not English" signal.
  const _EN_STOPWORDS = new Set(['the','and','of','to','in','is','for','on','with','that','this','as','are','was','at','by','an','be','it','from','or','you','your','we','our','has','have','will','not','but','they','their','more','about','how','what','when','who','can','all','new','has','his','her','its','than','out','up','one']);

  /**
   * Decide whether a Reader ARTICLE is English. The browser has no NLLanguageRecognizer,
   * so we use: strict lang tags → reject obvious non-Latin scripts → an English-stopword
   * density heuristic for Latin-script text. Errs toward ALLOWING when genuinely unsure.
   */
  function _articleIsEnglish(post, external) {
    const langs = post?.record?.langs;
    if (langs && langs.length) return langs.some(l => (l || '').toLowerCase().startsWith('en'));

    const text = `${external?.title || ''}. ${external?.description || ''}. ${post?.record?.text || ''}`.trim();
    if (text.length < 16) return true;  // too little to judge

    // Non-Latin script → not English.
    const letters = (text.match(/\p{L}/gu) || []).length;
    const nonLatin = (text.match(_NON_LATIN_RE) || []).length;
    if (letters > 0 && nonLatin / letters > 0.12) return false;

    // Latin script → English function-word density. Only judge with enough words so we
    // don't false-reject short headlines.
    const words = (text.toLowerCase().match(/[a-z][a-z']+/g) || []);
    if (words.length >= 8) {
      const hits = words.filter(w => _EN_STOPWORDS.has(w)).length;
      if (hits / words.length < 0.05) return false;  // almost no English function words
    }
    return true;
  }

  /* ================================================================
     DiscoverEngine — personalized, conversation-weighted Discover
     (ports BskyDreams-iOS DiscoverEngine exactly). The intent: reward
     conversation over virality, personalize from the user's OWN signals
     (their network + their topics), honor the user's own moderation, and
     tell them WHY each post is shown — no opaque "for you" box.
  ================================================================ */

  // Adult/violent labels always hidden when the user has adult content disabled.
  const _DISCOVER_ADULT_LABELS = new Set([
    'porn', 'sexual', 'nudity', 'graphic-media', 'adult', 'gore', 'nsfw', 'sexual-figurative',
  ]);

  /** Hashtags for a post — from the structured `tags` field plus any `#word` in the text. */
  function _discoverHashtags(post) {
    const out = new Set();
    (post?.record?.tags || []).forEach((t) => { if (t) out.add(String(t).toLowerCase()); });
    const text = post?.record?.text || '';
    const re = /#([A-Za-z0-9_]{2,})/g;
    let m;
    while ((m = re.exec(text)) !== null) out.add(m[1].toLowerCase());
    return out;
  }

  /** Moderation gate: true = hide this post from Discover. */
  function _discoverShouldHide(item, prefs) {
    const post = item?.post;
    if (!post) return true;
    const viewer = post.author?.viewer || {};
    // Author muted/blocked (by you or them).
    if (viewer.muted || viewer.blocking || viewer.blockedBy) return true;
    // Post + author labels.
    const labels = (post.labels || []).concat(post.author?.labels || []);
    for (const lbl of labels) {
      if (lbl?.neg === true) continue;
      const val = lbl?.val;
      if (!val) continue;
      if (prefs.hiddenLabels.has(val)) return true;
      if (!prefs.adultEnabled && _DISCOVER_ADULT_LABELS.has(val)) return true;
    }
    // Muted words, wherever the post says them: text, tags, alt text, link card, quote.
    if (prefs.mutedWords.length) {
      const hay = _postWords(post).toLowerCase();
      for (const w of prefs.mutedWords) { if (w && hay.includes(w)) return true; }
    }
    return false;
  }

  /* ---- What blocks and mutes teach the feeds (DECISIONS.md, 2026-12-29) ----
   * Same rules as FeedLessons in the iPhone's AppStore.swift; tools/lesson-cases.json
   * holds both to them. Words only, learned and kept in this browser, never published. */
  const LESSON_MIN_ACCOUNTS = 3;
  const LESSON_MAX_TERMS    = 12;

  /** The words in a name, bio or post. Links and other people's handles are not theirs. */
  function _lessonTokens(text) {
    const out = new Set();
    for (const word of String(text || '').toLowerCase().split(/\s+/)) {
      if (word.includes('://') || word.startsWith('@') || /[\p{L}\p{N}]\.[\p{L}\p{N}]/u.test(word)) continue;
      for (const t of word.split(/[^\p{L}\p{N}]+/u)) {
        if (t.length >= 3 && t.length <= 24 && /\p{L}/u.test(t)) out.add(t);
      }
    }
    return out;
  }

  /** The part of a handle its owner chose: "stamp-fan" in stamp-fan.bsky.social. */
  function _handleName(handle) {
    return String(handle || '').toLowerCase().split('.')[0];
  }

  /** The words an account uses about itself. */
  function _selfDescription(profile) {
    return _lessonTokens([_handleName(profile?.handle), profile?.displayName, profile?.description]
      .filter(Boolean).join(' '));
  }

  /**
   * The words the blocked and muted accounts share and the followed ones don't, most
   * shared first. `words.identity` (who someone is) and `words.broad` (words that fit
   * half of Bluesky) are never learned, nor is anything the person posts about.
   */
  function _learnFromBlocks({ blocked, follows, own, removed, words }) {
    if (!words) return [];
    const never = new Set([...words.identity, ...words.broad, ...(own || []), ...(removed || [])]);
    const count = (profiles) => {
      const counts = new Map();
      profiles.forEach((p) => _selfDescription(p).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
      return counts;
    };
    const theirs = count(blocked);
    const friends = count(follows);
    const enough = Math.max(LESSON_MIN_ACCOUNTS, Math.ceil(blocked.length * 0.03));
    return [...theirs]
      .filter(([t, n]) => n >= enough && !never.has(t)
        && (n / blocked.length) >= 4 * ((friends.get(t) || 0) + 0.5) / (follows.length + 1))
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, LESSON_MAX_TERMS)
      .map(([t]) => t);
  }

  /** Everything a post says: its words, its pictures' descriptions, its link card and quote. */
  function _postWords(post) {
    const parts = [post?.record?.text, ...(post?.record?.tags || [])];
    const read = (e) => {
      if (!e) return;
      (e.images || []).forEach((i) => parts.push(i.alt));
      parts.push(e.alt, e.external?.title, e.external?.description);
      read(e.media);
      const quoted = e.record?.record || e.record;
      if (quoted?.value) { parts.push(quoted.value.text); (quoted.embeds || []).forEach(read); }
    };
    read(post?.embed);
    return parts.filter(Boolean).join(' ');
  }

  /** True when a post quotes an account the person has blocked or muted. */
  function _quotesHidden(post) {
    const e = post?.embed;
    const quoted = e?.record?.record || e?.record;
    const viewer = quoted?.author?.viewer || {};
    return !!(viewer.blocking || viewer.muted);
  }

  /**
   * What the lessons say about a post: 'leaveOut' when a stranger uses a learned word
   * about themselves, tags the post with it, or quotes an account the person has blocked
   * or muted; 'lower' when the post only mentions a learned word. People the person
   * follows, and what those people pass along, are always 'keep'.
   */
  function _lessonVerdict(item, profile, terms) {
    const post = item.post;
    const author = { ...post.author, ...(profile || {}) };
    if (post.author?.viewer?.following || item.reason?.by?.viewer?.following) return 'keep';
    if (_quotesHidden(post)) return 'leaveOut';
    const name = _handleName(author.handle);
    const self = _selfDescription(author);
    const tags = [..._discoverHashtags(post)];
    if (terms.some((t) => self.has(t) || (t.length >= 5 && name.includes(t))
      || tags.some((h) => h === t || (t.length >= 5 && h.startsWith(t))))) return 'leaveOut';
    const said = _lessonTokens(_postWords(post));
    return terms.some((t) => said.has(t)) ? 'lower' : 'keep';
  }

  const LESSONS_KEY = 'bsky_feed_lessons';
  /** on: use them at all. learned: a lesson has been worked out at least once. */
  let lessons = { on: true, learned: false, terms: [], removed: [] };
  try { lessons = { ...lessons, ...JSON.parse(localStorage.getItem(LESSONS_KEY) || '{}') }; } catch { /* start over */ }

  function saveLessons() {
    if (leavingAccount) return;
    try { localStorage.setItem(LESSONS_KEY, JSON.stringify(lessons)); } catch { /* storage unavailable */ }
    renderLessons();
  }

  /** Read the newest blocks, mutes and follows and work out what the first two share. */
  async function learnFromBlocks() {
    const did = AUTH.getSession()?.did;
    if (!did || !lessons.on) return;
    const pages = async (get, key) => {
      const all = [];
      let cursor;
      for (let i = 0; i < 3; i++) {
        const page = await get(cursor);
        all.push(...(page[key] || []));
        cursor = page.cursor;
        if (!cursor) break;
      }
      return all;
    };
    try {
      const [blocks, mutes, follows, words] = await Promise.all([
        pages((c) => API.getBlocks(100, c), 'blocks'),
        pages((c) => API.getMutes(100, c), 'mutes'),
        pages((c) => API.getActorFollows(did, 100, c), 'follows'),
        fetch('js/lesson-words.json').then((r) => r.json()),
      ]);
      const blocked = [...new Map([...blocks, ...mutes].map((p) => [p.did, p])).values()];
      lessons.terms = _learnFromBlocks({ blocked, follows, own: interestTags, removed: lessons.removed, words });
      lessons.learned = true;
      saveLessons();
    } catch (err) {
      console.warn('Lessons not updated:', err.message); // the last ones stay in use
    }
  }

  const strangers = new Map(); // did -> profile with bio, for accounts met in discovery

  /** Look up strangers' bios, and who the person knows among their followers. */
  async function meetStrangers(items) {
    const dids = [...new Set(items.filter((i) => !i.post.author?.viewer?.following)
      .map((i) => i.post.author?.did).filter((d) => d && !strangers.has(d)))];
    const groups = [];
    for (let i = 0; i < dids.length; i += 25) groups.push(dids.slice(i, i + 25));
    await Promise.all(groups.map(async (group) => {
      const found = await API.getProfiles(group).catch(() => null); // without bios, handles and tags still count
      (found?.profiles || []).forEach((p) => strangers.set(p.did, p));
    }));
    items.forEach(({ post }) => {
      const known = strangers.get(post.author?.did)?.viewer?.knownFollowers;
      if (known) post.author.viewer = { ...post.author.viewer, knownFollowers: known };
    });
  }

  /**
   * The gate in front of every feed that can hold strangers: the person's moderation
   * settings, then what their blocks and mutes teach. Search and Following skip the second.
   */
  async function gateDiscovery(items) {
    await buildDiscoverContext();
    const allowed = items.filter((i) => !_discoverShouldHide(i, moderationPrefs)
      && !hiddenAuthors.has(i.post.author?.did));
    if (!lessons.on) return { items: allowed, leftOut: 0 };
    await meetStrangers(allowed);
    const me = AUTH.getSession()?.did;
    const kept = allowed.filter((item) => {
      const did = item.post.author?.did;
      const verdict = did === me ? 'keep' : _lessonVerdict(item, strangers.get(did), lessons.terms);
      item.lowered = verdict === 'lower';
      return verdict !== 'leaveOut';
    });
    return { items: kept, leftOut: allowed.length - kept.length };
  }

  const feedOrigins  = new Map(); // did -> posts of theirs that a feed service picked
  const feedServices = new Map(); // feed URI -> DID that takes "less of this", or ''

  /** A feed service's page, remembering whose posts it picked in case the person blocks one. */
  async function discoveryFeed(feed, limit, cursor) {
    const page = await API.getFeed(feed, limit, cursor);
    (page.feed || []).forEach((i) => {
      const did = i.post?.author?.did;
      if (!did) return;
      const origin = { feed, item: i.post.uri, feedContext: i.feedContext, reqId: i.reqId };
      feedOrigins.set(did, [...(feedOrigins.get(did) || []), origin].slice(-5));
    });
    return page;
  }

  /** Tell the feeds that picked an account's posts to show less like them. */
  async function askForLess(did) {
    const origins = feedOrigins.get(did) || [];
    for (const feed of new Set(origins.map((o) => o.feed))) {
      try {
        if (!feedServices.has(feed)) {
          const { view } = await API.getFeedGenerator(feed);
          feedServices.set(feed, view?.acceptsInteractions ? view.did : '');
        }
        if (!feedServices.get(feed)) continue;
        await API.sendInteractions(feedServices.get(feed), feed, origins.filter((o) => o.feed === feed)
          .map(({ item, feedContext, reqId }) => ({ item, event: 'app.bsky.feed.defs#requestLess', feedContext, reqId })));
      } catch (err) {
        console.warn('Feed was not told:', err.message); // the block itself stands
      }
    }
    feedOrigins.delete(did);
  }

  /** After a mute or block has outlasted its Undo, the feeds and the lessons hear of it. */
  function teachFeeds(author) {
    setTimeout(() => {
      const { muted, blocking } = relationTo(author);
      if (!lessons.on || leavingAccount || !(muted || blocking)) return;
      askForLess(author.did);
      learnFromBlocks();
    }, 10000);
  }

  /** The learned words in the Filters panel, each with a way to drop it. */
  function renderLessons() {
    const box = $('feed-lessons');
    if (!box) return;
    $('feed-lessons-on').checked = lessons.on;
    $('feed-lessons-words').hidden = !lessons.on || !lessons.terms.length;
    $('feed-lessons-restore').hidden = !lessons.on || !lessons.removed.length;
    $('feed-lessons-list').replaceChildren(...lessons.terms.map((term) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'feed-filter-chip';
      chip.setAttribute('aria-label', `Stop leaving out ${term}`);
      chip.innerHTML = `${escHtml(term)} <span aria-hidden="true">✕</span>`;
      chip.addEventListener('click', () => {
        lessons.terms = lessons.terms.filter((t) => t !== term);
        lessons.removed.push(term);
        saveLessons();
      });
      return chip;
    }));
  }
  $('feed-lessons-on')?.addEventListener('change', (e) => {
    lessons.on = e.target.checked;
    saveLessons();
    learnFromBlocks();
  });
  $('feed-lessons-restore')?.addEventListener('click', () => {
    lessons.removed = [];
    saveLessons();
    learnFromBlocks();
  });
  renderLessons();

  /**
   * Personalized score for a discovery post. `conversational === true` = the Conversations
   * feed (rewards discussion); otherwise the Trending feed (rewards popularity). Both apply
   * the same network + topic personalization — they differ only in the base signal.
   * (Ports iOS DiscoverEngine.score; the old 'network'/network^2 mode was removed.)
   */
  function _discoverScore(item, conversational, tags) {
    const post = item.post;
    const likes = post.likeCount || 0;
    const replies = post.replyCount || 0;

    const hours = Math.max(0, (Date.now() - new Date(post.indexedAt || 0).getTime()) / 3600000);
    const recency = Math.pow(hours + 2, 1.6);

    // Network boost — your graph is the input, not a hidden model.
    let network = 1.0;
    const viewer = post.author?.viewer || {};
    if (viewer.following) network += 1.2;
    else {
      const kf = viewer.knownFollowers?.count || 0;
      if (kf > 0) network += Math.min(kf * 0.15, 0.9);
    }

    // Topic boost — overlap with the user's own hashtags.
    let topic = 1.0;
    if (tags.size) {
      const ht = _discoverHashtags(post);
      for (const t of ht) { if (tags.has(t)) { topic += 0.8; break; } }
    }

    // A stranger's post that mentions a word the person's blocks share comes later.
    const learned = item.lowered ? 0.3 : 1;

    if (!conversational) {
      // Trending: popularity over time, still personalized.
      return ((likes + replies - 1) / recency) * network * topic * learned;
    }

    // Conversations: replies dominate; reply-to-like ratio rewards genuine discussion
    // over applause. Raw likes are intentionally de-emphasized.
    const replyRatio = replies / Math.max(1, likes);
    let conversation = (replies * 3 + likes * 0.4) * (1 + Math.min(replyRatio, 2));
    const isReply = !!post.record?.reply;
    const isRepost = !!item.reason;
    if ((post.record?.text || '').includes('?') && !isReply) conversation *= 1.25;  // questions
    if (isRepost) conversation *= 0.5;                                               // penalize re-sharing
    else if (!isReply) conversation *= 1.15;                                         // reward originals
    return (conversation / recency) * network * topic * learned;
  }

  /** A short, honest reason this post is in Discover — shown as a chip. null = no chip. */
  function _discoverWhy(item, tags) {
    const post = item.post;
    const reasonBy = item.reason?.by;
    if (reasonBy) {
      const name = reasonBy.displayName || reasonBy.handle;
      if (name) return `Reposted by ${name}`;
    }
    const viewer = post.author?.viewer || {};
    if (viewer.following) return 'From someone you follow';
    const kf = viewer.knownFollowers;
    if (kf && kf.count > 0) {
      const first = kf.followers?.[0];
      const firstName = first?.displayName || first?.handle;
      if (firstName) {
        return kf.count === 1 ? `Followed by ${firstName}` : `Followed by ${firstName} +${kf.count - 1} you know`;
      }
      return 'Popular in your network';
    }
    if (tags.size) {
      const ht = _discoverHashtags(post);
      for (const t of ht) { if (tags.has(t)) return `Matches your interest in #${t}`; }
    }
    if ((post.replyCount || 0) >= 5) return `Active conversation · ${post.replyCount} replies`;
    return null;
  }

  /** Preferences, interests and lessons, once per session, before any feed shows a post. */
  function buildDiscoverContext() {
    if (!discoverContext) discoverContext = fetchDiscoverContext();
    return discoverContext;
  }

  /** Failures degrade gracefully: feeds still work, with weaker personalization/moderation. */
  async function fetchDiscoverContext() {
    try {
      const prefs = await API.getPreferences().catch(() => null);
      if (prefs && Array.isArray(prefs.preferences)) {
        const m = { adultEnabled: false, hiddenLabels: new Set(), mutedWords: [] };
        const labelers = [];
        for (const p of prefs.preferences) {
          switch (p.$type) {
            case 'app.bsky.actor.defs#adultContentPref':
              m.adultEnabled = !!p.enabled;
              break;
            case 'app.bsky.actor.defs#contentLabelPref':
              if ((p.visibility === 'hide' || p.visibility === 'warn') && p.label) m.hiddenLabels.add(p.label);
              break;
            case 'app.bsky.actor.defs#mutedWordsPref':
              (p.items || []).forEach((it) => {
                const v = (it.value || '').toLowerCase();
                const ended = it.expiresAt && Date.parse(it.expiresAt) < Date.now();
                if (v && !ended) m.mutedWords.push(v);
              });
              break;
            case 'app.bsky.actor.defs#labelersPref':
              (p.labelers || []).forEach((l) => { if (l.did) labelers.push(l.did); });
              break;
            default: break;
          }
        }
        moderationPrefs = m;
        API.setAcceptLabelers(labelers);
      }
    } catch (_) { /* moderation stays at defaults */ }

    // Interest tags from the user's own recent posts (what THEY choose to post about).
    try {
      const did = AUTH.getSession()?.did;
      if (did) {
        const mine = await API.getAuthorFeed(did, 60, undefined).catch(() => null);
        if (mine && Array.isArray(mine.feed)) {
          const tags = new Set();
          mine.feed.forEach((it) => {
            // posts_no_replies equivalent: skip replies so interests come from originals
            if (it.post?.record?.reply) return;
            _discoverHashtags(it.post).forEach((t) => tags.add(t));
          });
          interestTags = tags;
        }
      }
    } catch (_) { /* interests stay empty */ }

    // Only the first lesson is worth waiting for; after that the last one serves meanwhile.
    const learning = learnFromBlocks();
    if (!lessons.learned) await learning;
  }

  async function loadFeed(append = false, { showSeen = false } = {}) {
    // Guard: prevent concurrent append calls. The IntersectionObserver fires immediately
    // when observe() is called on an already-visible sentinel (e.g. after an all-filtered
    // batch adds nothing to the DOM), which would exhaust the Discovery cursor silently.
    if (append && feedLoading) return;

    if (!append) {
      feedCursor         = null;
      feedCursorFriends  = null;
      feedLoaded         = false;
      feedSeenBypass     = showSeen; // M40: a fresh load hides seen posts unless asked
      feedDiscoverLooped = false;    // reset loop-back flag on fresh load / tab switch
      discoverWhy        = {};       // reset why-chip reasons on fresh load
      feedLeftOut        = 0;
      feedResults.innerHTML = '<div class="feed-loading">Loading your feed…</div>';
      document.querySelector('.feed-seen-hint')?.remove();
    }

    feedLoading = true;
    showLoading();
    try {
      let items;

      // The user's own moderation (muted words, label/adult prefs, labelers) + interest
      // model is built once per session and applied to ALL feeds — including Following.
      await buildDiscoverContext();
      const prefs = moderationPrefs;
      const tags  = interestTags;

      if (feedMode === 'following') {
        // Following = your follows, chronological. Pure getTimeline (reverse-chron of the
        // people you follow) — a clean "catch up on your people" feed, distinct from the
        // ranked discovery feeds. Honors your moderation; does NOT re-rank.
        const apiCursor = (append && feedCursor) ? feedCursor : undefined;
        const timeline = await API.getTimeline(40, apiCursor);
        feedCursor = timeline.cursor || null;
        const seen = new Set();
        items = (timeline.feed || []).filter((i) => {
          const u = i.post?.uri;
          if (!u || seen.has(u) || !_isEnglishPost(i.post) || _discoverShouldHide(i, prefs)) return false;
          seen.add(u);
          return true;
        });
        // Keep the API's chronological order (do NOT re-rank).
      } else {
        // Personalized discovery (Conversations | Trending). Sources are whats-hot (trending)
        // + with-friends (social graph). Conversations rewards discussion; Trending rewards
        // popularity. Both apply the same network + topic personalization + moderation.
        const apiCursor = (append && feedCursor) ? feedCursor : undefined;
        const [primary, friends] = await Promise.all([
          discoveryFeed(DISCOVER_FEED_URI, 40, apiCursor),
          discoveryFeed(WITH_FRIENDS_URI, 30, append ? feedCursorFriends || undefined : undefined).catch(() => null),
        ]);
        feedCursor        = primary.cursor || null;
        feedCursorFriends = friends?.cursor || null;
        const conversational = feedMode === 'conversations';
        const all = [...(primary.feed || []), ...(friends?.feed || [])];
        const seen = new Set();
        const candidates = all.filter((i) => {
                  const u = i.post?.uri;
                  if (!u || seen.has(u) || !_isEnglishPost(i.post)) return false;
                  seen.add(u);
                  return true;
                });
        const gated = await gateDiscovery(candidates);
        feedLeftOut += gated.leftOut;
        updateFeedFilterCount();
        items = gated.items.sort((a, b) => _discoverScore(b, conversational, tags) - _discoverScore(a, conversational, tags));
        // Compute the "why" chip reasons for the merged set.
        items.forEach((i) => { discoverWhy[i.post.uri] = _discoverWhy(i, tags); });
      }
      feedLoaded   = true;

      if (!append) feedResults.innerHTML = '';

      // M40: filter out already-seen posts (unless bypass is active)
      let seenCount = 0;
      const displayItems = items.filter((item) => {
        const post = item.post;
        if (!post) return true;
        if (isFeedPostSeen(post.uri)) {
          seenCount++;
          return false;
        }
        return true;
      });

      if (!displayItems.length && !append) {
        const msg = seenCount
          ? 'You have seen every post here.'
          : feedMode === 'following'
          ? 'No posts yet. Follow some people to see their posts here.'
          : 'Nothing to discover right now. Try again in a moment.';
        feedResults.innerHTML = `<div class="feed-empty"><p>${msg}</p></div>`;
      } else {
        renderFeedItems(displayItems, feedResults, append);
      }

      if (seenCount && !append) showFeedSeenHint(seenCount);

      // M44: visual read indicator only — dedup marking happens at render time
      attachFeedSeenObserver(feedResults);

      // M60: update discovery loop state — observer setup is deferred to finally so that
      // feedLoading is guaranteed to be false when the observer first fires. Without this,
      // browsers that deliver the initial IntersectionObserver callback synchronously would
      // hit the feedLoading guard and never re-fire (no intersection change → stuck scroll).
      if (feedCursor && feedDiscoverLooped) {
        feedDiscoverLooped = false; // got a fresh cursor — back to normal pagination
      } else if (!feedCursor && append && feedMode !== 'following' && !feedDiscoverLooped && items.length > 0) {
        feedDiscoverLooped = true;  // cursor exhausted — queue one loop-back to fresh page 1
        feedCursor = null;          // ensure apiCursor resolves to undefined on next call
      }
    } catch (err) {
      if (!append) {
        feedResults.innerHTML = `<div class="feed-empty"><p>Could not load feed: ${escHtml(err.message)}</p></div>`;
      }
    } finally {
      feedLoading = false;
      hideLoading();
      // Set up or tear down the scroll observer AFTER feedLoading is cleared.
      // Doing it here also ensures the observer is restarted after API errors
      // (previously a failed append would leave the observer dead, requiring a PTR).
      const hasMore = feedHasMore();
      if (hasMore) {
        setupFeedScrollObserver();
      } else if (feedScrollObserver) {
        feedScrollObserver.disconnect();
      }
    }
  }

  /* ---- M44: Scroll-based visual read indicator (IntersectionObserver) ---- */
  // Posts are now marked seen immediately at render time (see renderFeedItems).
  // This observer is responsible only for adding the visual .post-seen dimming
  // style when a card scrolls above the viewport — dedup tracking is decoupled.
  let feedSeenObserver = null;

  function attachFeedSeenObserver(container) {
    if (feedSeenObserver) { feedSeenObserver.disconnect(); feedSeenObserver = null; }

    feedSeenObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting && entry.boundingClientRect.top < 0) {
          const card = entry.target;
          card.classList.add('post-seen');
          feedSeenObserver.unobserve(card);
        }
      });
    }, { root: null, rootMargin: '0px', threshold: 0 });

    container.querySelectorAll('.post-card[data-uri]').forEach((card) => {
      if (!card.classList.contains('post-seen')) feedSeenObserver.observe(card);
    });
  }

  /* ---- Pull-to-refresh on the home feed ---- */
  (() => {
    const PTR_THRESHOLD = 48;  // M65: reduced from 96px — original was too stiff on mobile
    const PTR_HOLD_MS   = 400; // M34: must hold at threshold for 400ms before triggering
    const PTR_HEIGHT    = 52;  // must match CSS height of .ptr-indicator
    let ptrStartY   = 0;
    let ptrDragging = false;
    let ptrActive   = false;   // true while refresh is in progress
    let ptrHoldTimer = null;   // M34: hold timer
    let ptrReadyToRelease = false; // M34: true after hold completes

    viewFeed.addEventListener('touchstart', (e) => {
      if (viewFeed.scrollTop === 0 && !ptrActive) {
        ptrStartY   = e.touches[0].clientY;
        ptrDragging = true;
        ptrReadyToRelease = false;
      }
    }, { passive: true });

    viewFeed.addEventListener('touchmove', (e) => {
      if (!ptrDragging) return;
      const dy = Math.max(0, e.touches[0].clientY - ptrStartY);
      if (dy <= 0) return;

      // Reveal the indicator by shrinking its negative top margin
      const pull = Math.min(dy * 0.5, PTR_HEIGHT); // dampen pull
      ptrIndicator.style.top = `${pull - PTR_HEIGHT}px`;

      if (dy >= PTR_THRESHOLD) {
        // M34: start hold timer if not already counting
        if (!ptrHoldTimer && !ptrReadyToRelease) {
          ptrHoldTimer = setTimeout(() => {
            ptrReadyToRelease = true;
            ptrIndicator.dataset.state = 'release';
          }, PTR_HOLD_MS);
        }
      } else {
        // Below threshold — cancel hold timer
        clearTimeout(ptrHoldTimer);
        ptrHoldTimer = null;
        ptrReadyToRelease = false;
        ptrIndicator.dataset.state = 'pull';
      }
    }, { passive: true });

    viewFeed.addEventListener('touchend', async () => {
      if (!ptrDragging) return;
      ptrDragging = false;
      clearTimeout(ptrHoldTimer);
      ptrHoldTimer = null;

      if (ptrReadyToRelease) {
        ptrReadyToRelease = false;
        ptrActive = true;
        ptrIndicator.style.top = '0px';
        ptrIndicator.dataset.state   = 'loading';
        await loadFeed(false);
        ptrActive = false;
      }

      // Snap back
      ptrIndicator.style.top = '';
      delete ptrIndicator.dataset.state;
    });
  })();

  // Build the three feed tabs (Following · Conversations · Trending). Click handlers are
  // wired per-tab inside renderFeedTabs() — no static listeners here.
  renderFeedTabs();

  /* ---- M47: Pull-to-refresh on Search + Profile views ---- */
  (() => {
    const PTR_THRESHOLD = 48; // M65: reduced from 96px
    const PTR_HOLD_MS   = 400;
    const PTR_HEIGHT    = 52;

    function makePTR(scrollEl, triggerFn) {
      let ptrStartY = 0, ptrDragging = false, ptrActive = false, ptrHoldTimer = null, ptrReadyToRelease = false;

      scrollEl.addEventListener('touchstart', (e) => {
        if (scrollEl.scrollTop === 0 && !ptrActive) {
          ptrStartY = e.touches[0].clientY; ptrDragging = true; ptrReadyToRelease = false;
        }
      }, { passive: true });

      scrollEl.addEventListener('touchmove', (e) => {
        if (!ptrDragging) return;
        const dy = Math.max(0, e.touches[0].clientY - ptrStartY);
        if (dy <= 0) return;
        const pull = Math.min(dy * 0.5, PTR_HEIGHT);
        ptrIndicator.style.top = `${pull - PTR_HEIGHT}px`;
        if (dy >= PTR_THRESHOLD) {
          if (!ptrHoldTimer && !ptrReadyToRelease) {
            ptrHoldTimer = setTimeout(() => { ptrReadyToRelease = true; ptrIndicator.dataset.state = 'release'; }, PTR_HOLD_MS);
          }
        } else {
          clearTimeout(ptrHoldTimer); ptrHoldTimer = null; ptrReadyToRelease = false;
          ptrIndicator.dataset.state = 'pull';
        }
      }, { passive: true });

      scrollEl.addEventListener('touchend', async () => {
        if (!ptrDragging) return;
        ptrDragging = false; clearTimeout(ptrHoldTimer); ptrHoldTimer = null;
        if (ptrReadyToRelease) {
          ptrReadyToRelease = false; ptrActive = true;
          ptrIndicator.style.top = '0px'; ptrIndicator.dataset.state = 'loading';
          await triggerFn();
          ptrActive = false;
        }
        ptrIndicator.style.top = ''; delete ptrIndicator.dataset.state;
      });
    }

    // Search view PTR: re-run the last search from scratch
    makePTR(viewSearch, () => {
      const q = searchInput.value.trim();
      if (q) {
        searchCursor = null;
        searchForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      }
    });

    // Profile view PTR: full profile feed refresh
    makePTR(viewProfile, () => {
      if (profileActor) loadProfileFeed(profileActor, false);
    });

    // M57: Gallery view PTR — reload gallery from scratch
    makePTR(viewGallery, () => loadGallery());
    makePTR(viewReader,  () => loadReader());
  })();

  /* ---- M34: Scroll-to-top button ---- */
  (() => {
    const SCROLL_SHOW_THRESHOLD = 300;
    const ALL_VIEWS = [viewFeed, viewSearch, viewCompose, viewThread, viewProfile, viewNotifications, viewTv, viewStream, viewGallery, viewAnalytics, viewTimeline, viewReader, viewDms, viewConstellation];

    ALL_VIEWS.forEach((view) => {
      view.addEventListener('scroll', () => {
        if (!view.hidden) {
          scrollToTopBtn.hidden = view.scrollTop < SCROLL_SHOW_THRESHOLD;
        }
      }, { passive: true });
    });

    scrollToTopBtn.addEventListener('click', () => {
      const active = ALL_VIEWS.find((v) => !v.hidden);
      if (active) active.scrollTo({ top: 0, behavior: 'smooth' });
    });
  })();

  /* M60: Infinite scroll for Following/Discover feed */
  let feedScrollObserver   = null;
  let feedLoading          = false; // guard: only one append in flight at a time
  let feedDiscoverLooped   = false; // true after Discovery cursor exhausted once (allows one fresh-start loop)

  function setupFeedScrollObserver() {
    if (feedScrollObserver) feedScrollObserver.disconnect();
    feedScrollObserver = new IntersectionObserver(
      (entries) => {
        // Fire when sentinel is visible AND there are more pages.
        // Also fire when Discovery has looped back (feedDiscoverLooped + null cursor = fresh fetch).
        const hasMore = feedHasMore();
        if (entries[0]?.isIntersecting && hasMore) loadFeed(true);
      },
      { root: viewFeed, rootMargin: '0px 0px 400px 0px', threshold: 0 }
    );
    if (feedSentinel) feedScrollObserver.observe(feedSentinel);
  }
  notifRefreshBtn.addEventListener('click', () => loadNotifications(false));

  /**
   * Render an array of timeline feed items (post + optional reason/reply context).
   * @param {Array}       items    - feed items from getTimeline
   * @param {HTMLElement} container
   * @param {boolean}     append   - if true, append instead of replacing
   */
  function renderFeedItems(items, container, append = false) {
    if (!append) container.innerHTML = '';

    items.forEach((item) => {
      const post = item.post;
      if (!post || hasAdultContent(post)) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'feed-item';

      // Discover "why" chip — an honest, transparent reason this post is shown,
      // ABOVE the card. Shown for the discovery feeds (Conversations + Trending), not
      // Following, and only when a reason exists.
      if (feedMode !== 'following') {
        const why = discoverWhy[post.uri];
        if (why) wrapper.appendChild(buildDiscoverWhyChip(why));
      }

      // Repost attribution
      if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
        const by = item.reason.by || {};
        const bar = document.createElement('div');
        bar.className = 'feed-repost-bar';
        bar.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`;
        // "Reposted by" prefix (plain text)
        bar.appendChild(document.createTextNode('Reposted by\u00a0'));
        // Reposter avatar + name as a clickable button
        const authorBtn = document.createElement('button');
        authorBtn.className = 'repost-author-link';
        authorBtn.setAttribute('aria-label', `View profile of ${by.displayName || by.handle || 'reposter'}`);
        {
          const avatar = document.createElement('img');
          setAvatarSrc(avatar, by.avatar);
          avatar.alt       = '';
          avatar.className = 'feed-repost-avatar';
          authorBtn.appendChild(avatar);
        }
        const nameSpan = document.createElement('span');
        nameSpan.textContent = by.displayName || by.handle || 'someone';
        authorBtn.appendChild(nameSpan);
        authorBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (by.handle) openProfile(by.handle);
        });
        bar.appendChild(authorBtn);
        wrapper.appendChild(bar);
      }

      // Reply context — compact parent preview card
      const rootUri = item.reply?.root?.uri || null;
      const rootCid = item.reply?.root?.cid || null;
      if (item.reply?.parent?.author) {
        const preview = buildParentPreview(item.reply.parent, rootUri, rootCid);
        wrapper.appendChild(preview);
      }

      // Root-first navigation: when this post is a reply, clicking opens from the root
      const card = buildPostCard(post, {
        clickable: true,
        openUri: rootUri || post.uri,
        openCid: rootCid || post.cid,
      });

      // M35: override reply button in feed to use inline reply (not navigate to thread)
      const replyBtnFeed = card.querySelector('.reply-action-btn');
      replyBtnFeed.addEventListener('click', (e) => {
        e.stopPropagation();
        expandInlineReply(card, post, () => {
          // On success: show "Replied ✓" briefly without navigating
          const countEl = replyBtnFeed.querySelector('.action-count');
          replyBtnFeed.classList.add('replied');
          const prev = replyBtnFeed.getAttribute('aria-label');
          replyBtnFeed.setAttribute('aria-label', 'Replied!');
          if (countEl) countEl.textContent = formatCount(parseFmtCount(countEl.textContent) + 1);
          setTimeout(() => {
            replyBtnFeed.classList.remove('replied');
            replyBtnFeed.setAttribute('aria-label', prev);
          }, 3000);
        });
      }, { capture: true });

      wrapper.appendChild(card);
      // Muted and blocked people leave the Home list, not their own profile.
      wrapper.hidden = container === feedResults && hiddenAuthors.has(post.author?.did);
      container.appendChild(wrapper);

      // Mark seen immediately at render time (unified cross-interface registry).
      // The scroll-based M44 observer is now only responsible for the visual
      // .post-seen dimming style; the dedup tracking happens here.
      markFeedPostSeen(post.uri);
    });

    // M39: re-apply content filters after every feed render
    if (container === feedResults) applyFeedFilters();

    // Persist seen-state synchronously so a hard refresh never loses the batch.
    saveFeedSeen();
  }

  /* ================================================================
     PROFILE VIEW
  ================================================================ */
  /**
   * Open the profile view for a given handle or DID.
   * Fetches the profile, renders the header, then loads their posts.
   * @param {string} actor       - handle or DID
   * @param {object} opts
   * @param {boolean} opts.fromHistory - if true, don't push a new history entry
   */
  async function openProfile(actor, opts = {}) {
    profileActor = actor;
    profileCursor = null;
    profileHeaderEl.innerHTML = '<div class="feed-loading">Loading profile…</div>';
    profileFeedEl.innerHTML   = '';
    showView('profile', true);

    if (!opts.fromHistory) {
      pushEntry({ view: 'profile', actor }, `?view=profile&actor=${encodeURIComponent(actor)}`);
    }

    showLoading();
    try {
      const profile = await API.getActorProfile(actor);
      renderProfileHeader(profile);
      // M15: load interaction graph asynchronously (fire-and-forget)
      loadProfileInteractionGraph(actor, ownProfile?.did);
      await loadProfileFeed(actor, false);
    } catch (err) {
      profileHeaderEl.innerHTML = `<div class="feed-empty"><p>Could not load profile: ${escHtml(err.message)}</p></div>`;
    } finally {
      hideLoading();
    }
  }

  /** Build and insert the profile header card from a profile object. */
  function renderProfileHeader(profile) {
    const isSelf      = ownProfile && profile.did === ownProfile.did;
    const followUri   = profile.viewer?.following || '';
    const isFollowing = !!followUri;

    const el = document.createElement('div');

    // Top row: avatar + identity
    const top = document.createElement('div');
    top.className = 'profile-top';

    const avatar = document.createElement('img');
    setAvatarSrc(avatar, profile.avatar);
    avatar.alt       = '';
    avatar.className = 'profile-avatar-lg';
    top.appendChild(avatar);

    const identity = document.createElement('div');
    identity.className = 'profile-identity';
    identity.innerHTML = `
      <div class="profile-display-name">${escHtml(profile.displayName || profile.handle)}</div>
      <div class="profile-handle">@${escHtml(profile.handle)}</div>
    `;
    top.appendChild(identity);
    el.appendChild(top);

    // Bio
    if (profile.description) {
      const bio = document.createElement('p');
      bio.className   = 'profile-bio';
      bio.textContent = profile.description;
      el.appendChild(bio);
    }

    // Stats
    const stats = document.createElement('div');
    stats.className = 'profile-stats';
    [
      { count: profile.postsCount     ?? 0, label: 'Posts' },
      { count: profile.followsCount   ?? 0, label: 'Following' },
      { count: profile.followersCount ?? 0, label: 'Followers' },
    ].forEach(({ count, label }) => {
      const stat = document.createElement('div');
      stat.className = 'profile-stat';
      stat.innerHTML = `
        <span class="profile-stat-count">${formatCount(count)}</span>
        <span class="profile-stat-label">${label}</span>
      `;
      stats.appendChild(stat);
    });
    el.appendChild(stats);

    // Follow / Unfollow button
    if (!isSelf) {
      const followBtn = document.createElement('button');
      followBtn.className    = isFollowing ? 'follow-btn following' : 'follow-btn';
      followBtn.textContent  = isFollowing ? 'Following' : 'Follow';
      followBtn.dataset.did       = profile.did;
      followBtn.dataset.followUri = followUri;
      followBtn.setAttribute('aria-label', isFollowing
        ? `Unfollow @${profile.handle}` : `Follow @${profile.handle}`);

      followBtn.addEventListener('click', async (e) => {
        const btn       = e.currentTarget;
        const curUri    = btn.dataset.followUri;
        const nowFollow = btn.classList.contains('following');
        btn.disabled = true;
        try {
          if (nowFollow && curUri) {
            await API.unfollowActor(curUri);
            btn.classList.remove('following');
            btn.textContent       = 'Follow';
            btn.dataset.followUri = '';
            btn.setAttribute('aria-label', `Follow @${profile.handle}`);
          } else {
            const result = await API.followActor(profile.did);
            btn.classList.add('following');
            btn.textContent       = 'Following';
            btn.dataset.followUri = result.uri || '';
            btn.setAttribute('aria-label', `Unfollow @${profile.handle}`);
          }
        } catch (err) {
          console.error('Follow error:', err.message); showBanner('Couldn\'t update follow.', true);
        } finally {
          btn.disabled = false;
        }
      });
      // Profile action buttons row (follow + tool buttons)
      const actionsRow = document.createElement('div');
      actionsRow.className = 'profile-actions-row';
      actionsRow.appendChild(followBtn);

      // More options button
      const reportActorBtn = document.createElement('button');
      reportActorBtn.type      = 'button';
      reportActorBtn.className = 'btn btn-ghost profile-tool-btn';
      reportActorBtn.title     = 'More options';
      reportActorBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>`;
      reportActorBtn.setAttribute('aria-label', `More options for @${profile.handle}`);
      reportActorBtn.addEventListener('click', () => {
        showPostActionsMenu(reportActorBtn, { uri: '', cid: '' }, profile);
      });
      actionsRow.appendChild(reportActorBtn);

      // Timeline button
      const viewTimelineBtn = document.createElement('button');
      viewTimelineBtn.type      = 'button';
      viewTimelineBtn.className = 'btn btn-ghost profile-tool-btn';
      viewTimelineBtn.title     = 'View timeline';
      viewTimelineBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true"><line x1="2" y1="12" x2="22" y2="12"/><line x1="6" y1="8" x2="6" y2="16"/><line x1="12" y1="6" x2="12" y2="18"/><line x1="18" y1="8" x2="18" y2="16"/></svg>`;
      viewTimelineBtn.setAttribute('aria-label', `View @${profile.handle} timeline`);
      viewTimelineBtn.addEventListener('click', () => {
        showView('timeline');
        $('timeline-search-input').value = '@' + profile.handle;
        tlQuery = '@' + profile.handle;
        tlDoSearch();
      });
      actionsRow.appendChild(viewTimelineBtn);

      // Constellation button
      const viewConstellationBtn = document.createElement('button');
      viewConstellationBtn.type      = 'button';
      viewConstellationBtn.className = 'btn btn-ghost profile-tool-btn';
      viewConstellationBtn.title     = 'View network constellation';
      viewConstellationBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="2"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="18" r="2"/><line x1="6" y1="7" x2="10" y2="11"/><line x1="14" y1="11" x2="18" y2="7"/><line x1="6" y1="17" x2="10" y2="13"/><line x1="14" y1="13" x2="18" y2="17"/></svg>`;
      viewConstellationBtn.setAttribute('aria-label', `View @${profile.handle} constellation`);
      viewConstellationBtn.addEventListener('click', () => {
        showView('constellation');
        $('constellation-search-input').value = '@' + profile.handle;
        runConstellation('@' + profile.handle);
      });
      actionsRow.appendChild(viewConstellationBtn);

      el.appendChild(actionsRow);
    }

    // M15: placeholder for interaction graph — populated asynchronously
    const interactionsEl = document.createElement('div');
    interactionsEl.className = 'profile-interactions';
    interactionsEl.hidden = true;
    el.appendChild(interactionsEl);

    profileHeaderEl.innerHTML = '';
    profileHeaderEl.appendChild(el);
  }

  /**
   * M15: Profile Interaction Graph
   * Fetches the last 100 posts (with replies) for actor, tallies who they
   * reply to most, and injects avatar chips into .profile-interactions.
   */
  async function loadProfileInteractionGraph(actor, selfDid) {
    const container = profileHeaderEl.querySelector('.profile-interactions');
    if (!container) return;
    try {
      const data  = await API.getAuthorFeedWithReplies(actor, 100);
      const items = data.feed || [];

      // Count reply-to authors (excluding self)
      const freq = new Map();
      for (const item of items) {
        const parentAuthor = item.reply?.parent?.author;
        if (!parentAuthor) continue;
        if (parentAuthor.did === selfDid) continue;
        const key = parentAuthor.did;
        if (!freq.has(key)) freq.set(key, { author: parentAuthor, count: 0 });
        freq.get(key).count++;
      }

      const top = [...freq.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);

      if (top.length === 0) return;

      const label = document.createElement('div');
      label.className = 'profile-interactions-label';
      label.textContent = 'Frequent conversations with';
      container.appendChild(label);

      const chips = document.createElement('div');
      chips.className = 'profile-interactions-chips';

      top.forEach(({ author, count }) => {
        const chip = document.createElement('button');
        chip.type      = 'button';
        chip.className = 'profile-interaction-chip';
        chip.setAttribute('aria-label', `View profile of @${author.handle} (${count} repl${count === 1 ? 'y' : 'ies'})`);
        chip.title = `${count} repl${count === 1 ? 'y' : 'ies'}`;

        const img = document.createElement('img');
        setAvatarSrc(img, author.avatar);
        img.alt       = '';
        img.className = 'profile-interaction-avatar';

        const handle = document.createElement('span');
        handle.className   = 'profile-interaction-handle';
        handle.textContent = `@${author.handle}`;

        chip.appendChild(img);
        chip.appendChild(handle);
        chip.addEventListener('click', () => openProfile(author.handle));
        chips.appendChild(chip);
      });

      container.appendChild(chips);
      container.hidden = false;
    } catch {
      // Non-fatal — interaction graph is decorative
    }
  }

  let profileScrollObserver = null;
  let profileScrollLoading  = false;

  function setupProfileScrollObserver() {
    if (profileScrollObserver) profileScrollObserver.disconnect();
    profileScrollObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && profileCursor && !profileScrollLoading) {
          profileScrollLoading = true;
          loadProfileFeed(profileActor, true).finally(() => { profileScrollLoading = false; });
        }
      },
      { root: viewProfile, rootMargin: '0px 0px 400px 0px', threshold: 0 }
    );
    if (profileSentinel) profileScrollObserver.observe(profileSentinel);
  }

  /** Load (or append) posts for the current profile view. */
  async function loadProfileFeed(actor, append = false) {
    if (!append) {
      profileCursor = null;
      profileFeedEl.innerHTML = '<div class="feed-loading">Loading posts…</div>';
      if (profileScrollObserver) profileScrollObserver.disconnect();
    }
    try {
      const data  = await API.getAuthorFeed(actor, 25, append ? profileCursor : undefined);
      const items = data.feed || [];
      profileCursor = data.cursor || null;

      if (!append) profileFeedEl.innerHTML = '';
      if (!items.length && !append) {
        profileFeedEl.innerHTML = '<div class="feed-empty"><p>No posts yet.</p></div>';
      } else {
        renderFeedItems(items, profileFeedEl, append);
      }
      if (profileCursor) {
        setupProfileScrollObserver();
      } else if (profileScrollObserver) {
        profileScrollObserver.disconnect();
      }
    } catch (err) {
      if (!append) {
        profileFeedEl.innerHTML = `<div class="feed-empty"><p>Could not load posts: ${escHtml(err.message)}</p></div>`;
      }
    }
  }

  /* ================================================================
     NOTIFICATIONS VIEW
  ================================================================ */
  let notifScrollObserver = null;
  let notifScrollLoading  = false;

  function setupNotifScrollObserver() {
    if (notifScrollObserver) notifScrollObserver.disconnect();
    notifScrollObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && notifCursor && !notifScrollLoading) {
          notifScrollLoading = true;
          loadNotifications(true).finally(() => { notifScrollLoading = false; });
        }
      },
      { root: viewNotifications, rootMargin: '0px 0px 400px 0px', threshold: 0 }
    );
    if (notifSentinel) notifScrollObserver.observe(notifSentinel);
  }

  async function loadNotifications(append = false) {
    if (!append) {
      notifCursor  = null;
      notifLoaded  = false;
      notifList.innerHTML = '<div class="feed-loading">Loading notifications…</div>';
      if (notifScrollObserver) notifScrollObserver.disconnect();
    }

    showLoading();
    try {
      const data   = await API.listNotifications(50, append ? notifCursor : undefined);
      const notifs = data.notifications || [];
      notifCursor  = data.cursor || null;
      notifLoaded  = true;

      if (!append) notifList.innerHTML = '';

      if (!notifs.length && !append) {
        notifList.innerHTML = '<div class="feed-empty"><p>No notifications yet.</p></div>';
      } else {
        renderNotifications(notifs, notifList, append);
      }

      // The list is on screen, so it is read.
      if (!append) {
        clearNotifBadge();
        API.updateSeen().catch(() => {});
      }

      if (notifCursor) {
        setupNotifScrollObserver();
      } else if (notifScrollObserver) {
        notifScrollObserver.disconnect();
      }
    } catch (err) {
      if (!append) {
        notifList.innerHTML = `<div class="feed-empty"><p>Could not load notifications: ${escHtml(err.message)}</p></div>`;
      }
    } finally {
      hideLoading();
    }
  }

  /** Clear the notification badge (called after viewing notifications). */
  function clearNotifBadge() {
    notifCountAsk += 1; // a count still on its way is older than this
    notifBadge.hidden = true;
  }

  /** Ask Bluesky how many notifications are unread and show that beside the bell. */
  async function refreshNotifCount() {
    if (!AUTH.isLoggedIn()) return;
    const ask = ++notifCountAsk;
    try {
      const { count } = await API.getUnreadCount();
      if (ask !== notifCountAsk) return;
      notifBadge.textContent = count > 99 ? '99+' : String(count);
      notifBadge.hidden = !(count > 0);
    } catch { /* the last known count stays */ }
  }

  /**
   * Render notification items into a container.
   */
  /* ----------------------------------------------------------------
     Long-press helper — fires callback after 500ms hold, cancels on move/release
  ---------------------------------------------------------------- */
  function attachLongPress(el, callback) {
    if (!el) return;
    let timer = null;
    const cancel = () => { clearTimeout(timer); timer = null; };
    el.addEventListener('pointerdown', (e) => {
      timer = setTimeout(() => {
        timer = null;
        e.target.releasePointerCapture?.(e.pointerId);
        callback();
      }, 500);
    });
    el.addEventListener('pointerup',    cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointermove',  cancel);
  }

  /* ----------------------------------------------------------------
     Engagers overlay — who liked or reposted a post
  ---------------------------------------------------------------- */
  const engagersOverlay  = $('engagers-overlay');
  const engagersList     = $('engagers-list');
  const engagersTitle    = $('engagers-title');
  const engagersLoading  = $('engagers-loading');
  const engagersBackBtn  = $('engagers-back');

  if (engagersBackBtn) {
    engagersBackBtn.addEventListener('click', () => {
      engagersOverlay.hidden = true;
    });
  }

  async function showEngagers(type, postUri) {
    if (!engagersOverlay) return;
    engagersTitle.textContent = type === 'like' ? 'Liked by' : 'Reposted by';
    engagersList.innerHTML    = '';
    engagersLoading.hidden    = false;
    engagersOverlay.hidden    = false;

    try {
      const data = type === 'like'
        ? await API.getLikes(postUri, 100)
        : await API.getRepostedBy(postUri, 100);

      const actors = type === 'like'
        ? (data.likes || []).map((l) => l.actor)
        : (data.repostedBy || []);

      engagersLoading.hidden = true;

      if (!actors.length) {
        engagersList.innerHTML = '<div class="notif-item" style="color:var(--color-text-muted);padding:var(--space-lg)">No one yet.</div>';
        return;
      }

      actors.forEach((actor) => {
        const item = document.createElement('div');
        item.className = 'notif-item engager-item';

        const icon = document.createElement('div');
        icon.className = `notif-icon notif-icon-${type}`;
        icon.innerHTML = type === 'like'
          ? `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`
          : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`;
        item.appendChild(icon);

        const avatar = document.createElement('img');
        setAvatarSrc(avatar, actor.avatar);
        avatar.alt = ''; avatar.className = 'notif-avatar'; avatar.loading = 'lazy';
        item.appendChild(avatar);

        const body = document.createElement('div');
        body.className = 'notif-body';
        const meta = document.createElement('div');
        meta.className = 'notif-meta';
        const name = document.createElement('span');
        name.className   = 'notif-author';
        name.textContent = actor.displayName || actor.handle || 'Someone';
        const handle = document.createElement('span');
        handle.className   = 'notif-action';
        handle.textContent = `@${actor.handle || ''}`;
        meta.appendChild(name);
        meta.appendChild(handle);
        body.appendChild(meta);
        item.appendChild(body);

        item.style.cursor = 'pointer';
        item.addEventListener('click', () => {
          engagersOverlay.hidden = true;
          openProfile(actor.handle);
        });
        engagersList.appendChild(item);
      });
    } catch (err) {
      engagersLoading.hidden = true;
      engagersList.innerHTML = `<div class="notif-item" style="color:var(--color-text-muted);padding:var(--space-lg)">Failed to load: ${escHtml(err.message)}</div>`;
    }
  }

  function renderNotifications(notifs, container, append = false) {
    if (!append) container.innerHTML = '';

    const ICONS = {
      like:    `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
      repost:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
      follow:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
      reply:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
      mention: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>`,
      quote:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    };
    const ACTION_TEXT = {
      like:    'liked your post',
      repost:  'reposted your post',
      follow:  'followed you',
      reply:   'replied to your post',
      mention: 'mentioned you',
      quote:   'quoted your post',
    };

    notifs.forEach((notif) => {
      const reason = notif.reason || 'mention';
      const author = notif.author || {};
      const item = document.createElement('div');
      item.className = `notif-item${notif.isRead ? '' : ' notif-unread'}`;

      // Icon
      const icon = document.createElement('div');
      icon.className = `notif-icon notif-icon-${reason}`;
      icon.innerHTML = ICONS[reason] || ICONS.mention;
      item.appendChild(icon);

      // Avatar
      const avatar = document.createElement('img');
      setAvatarSrc(avatar, author.avatar);
      avatar.alt       = '';
      avatar.className = 'notif-avatar';
      avatar.loading   = 'lazy';
      item.appendChild(avatar);

      // Body
      const body = document.createElement('div');
      body.className = 'notif-body';

      const meta = document.createElement('div');
      meta.className = 'notif-meta';

      const authorEl = document.createElement('span');
      authorEl.className   = 'notif-author';
      authorEl.textContent = author.displayName || author.handle || 'Someone';
      meta.appendChild(authorEl);

      const action = document.createElement('span');
      action.className   = 'notif-action';
      action.textContent = ACTION_TEXT[reason] || reason;
      meta.appendChild(action);

      const time = document.createElement('span');
      time.className   = 'notif-time';
      time.textContent = formatTimestamp(notif.indexedAt);
      meta.appendChild(time);

      body.appendChild(meta);

      // Post preview text (for reply/mention/quote/like/repost)
      const postText = notif.record?.text;
      if (postText && reason !== 'follow') {
        const preview = document.createElement('div');
        preview.className   = 'notif-preview';
        preview.textContent = postText;
        body.appendChild(preview);
      }

      item.appendChild(body);

      // Click to open profile for follows; for likes/reposts open the subject post;
      // for replies/mentions/quotes open the notification post itself (M63)
      item.addEventListener('click', () => {
        if (reason === 'follow') {
          openProfile(author.handle);
        } else if ((reason === 'like' || reason === 'repost') && notif.reasonSubject) {
          // reasonSubject is the AT URI of the post that was liked/reposted
          openThread(notif.reasonSubject, '', '');
        } else if (notif.uri) {
          openThread(notif.uri, notif.cid, author.handle);
        }
      });

      container.appendChild(item);
    });
  }

  /* ================================================================
     POST FEED RENDERER
  ================================================================ */
  /**
   * Render an array of post objects into a container element.
   * Each card is clickable to open the thread view.
   */
  function renderPostFeed(posts, container, append = false) {
    if (!append) container.innerHTML = '';
    const filtered = posts.filter((p) => !hasAdultContent(p));
    if (!filtered.length && !append) {
      container.innerHTML = '<div class="feed-empty"><p>No results found.</p></div>';
      return;
    }
    filtered.forEach((post) => {
      const card = buildPostCard(post, { clickable: true });
      card.hidden = hiddenAuthors.has(post.author?.did); // search results only
      container.appendChild(card);
    });
  }

  /* ================================================================
     BSKY DREAMS TV — continuous video feed
  ================================================================ */
  (() => {
    /* ---- DOM refs ---- */
    const tvSetup        = $('tv-setup');
    const tvPlayer       = $('tv-player');
    const tvTopicInput   = $('tv-topic-input');
    const tvSlides       = [$('tv-slide-a'), $('tv-slide-b')];
    const tvVideos       = [$('tv-video'),   $('tv-video-b')];
    const tvAuthorAvatar = $('tv-author-avatar');
    const tvAuthorName   = $('tv-author-name');
    const tvAuthorHandle = $('tv-author-handle');
    const tvPostText     = $('tv-post-text');
    const tvLikeBtn      = $('tv-like-btn');
    const tvLikeCount    = $('tv-like-count');
    const tvRepostBtn    = $('tv-repost-btn');
    const tvRepostCount  = $('tv-repost-count');
    const tvOpenBtn      = $('tv-open-btn');
    const tvMuteBtn      = $('tv-mute-btn');
    const tvPauseBtn     = $('tv-pause-btn');  // M36 pause
    const tvStopBtn      = $('tv-stop-btn');
    const tvOverlayMeta  = $('tv-overlay-meta');
    const tvTopicBadge   = $('tv-topic-badge');
    const tvQueueCount   = $('tv-queue-count');
    const tvPrevBtn      = $('tv-prev-btn');
    const tvNextBtn      = $('tv-next-btn');
    const tvState        = $('tv-state');
    let tvLoadError      = null;

    /* ---- State ---- */
    let tvQueue    = [];
    let tvIndex    = 0;
    let tvCursor   = null;
    let tvTopic    = '';
    const tvHlsArr   = [null, null];
    let tvSlot           = 0;       // which slide slot is currently visible (0 = a, 1 = b)
    let tvSliding        = false;   // true while a slide transition is in progress
    let tvRunning        = false;
    let tvPaused         = false;    // M36 pause
    let tvUserWantsMuted = false;   // explicit user preference; survives slot transitions
    let tvCurrent    = null;
    let tvAllowAdult = false;
    let tvHideTimer  = null;
    const tvSeen     = loadSeen();  // URIs of videos already shown — loaded from localStorage

    /* ---- Slot helpers ---- */
    function activeVideo() { return tvVideos[tvSlot]; }
    function nextSlot()    { return 1 - tvSlot; }
    function destroyHls(s) { if (tvHlsArr[s]) { tvHlsArr[s].destroy(); tvHlsArr[s] = null; } }

    /* ---- Build HLS playlist URL from author DID + blob CID ---- */
    function buildPlaylistUrl(did, cid) {
      return `https://video.bsky.app/watch/${encodeURIComponent(did)}/${encodeURIComponent(cid)}/playlist.m3u8`;
    }

    /* ---- Resolve the best available video embed from a post ---- *
     * Handles all four cases seen in the wild:
     *   1. post.embed.$type === 'app.bsky.embed.video#view'   → hydrated view, has .playlist
     *   2. post.embed.$type === 'app.bsky.embed.video'        → record embed, has .cid or .video.ref
     *   3. Same two patterns wrapped in recordWithMedia
     *   4. post.record.embed.$type === 'app.bsky.embed.video' → raw record only (search results)
     */
    function getVideoEmbed(post) {
      const did = post.author?.did || '';

      function resolve(e) {
        if (!e) return null;
        const t = e.$type || '';
        if (t === 'app.bsky.embed.video#view' || t === 'app.bsky.embed.video') {
          // Case A: already has a ready-made playlist URL
          if (e.playlist) return e;
          // Case B: has a CID but no playlist — construct the URL
          const cid = e.cid || e.video?.ref?.$link;
          if (cid && did) return { ...e, playlist: buildPlaylistUrl(did, cid) };
        }
        if (t === 'app.bsky.embed.recordWithMedia#view' || t === 'app.bsky.embed.recordWithMedia') {
          return resolve(e.media);
        }
        return null;
      }

      return resolve(post.embed) || resolve(post.record?.embed);
    }

    function hasVideo(post) { return !!getVideoEmbed(post); }

    /* ---- Deduplicate posts already in the queue ---- */
    function dedup(posts) {
      const seen = new Set(tvQueue.map((p) => p.uri));
      return posts.filter((p) => p.uri && !seen.has(p.uri));
    }

    /* ---- Persistent "seen videos" store ---- */
    const TV_SEEN_KEY = 'bsky_tv_seen';
    const TV_SEEN_MAX = 1000;   // FIFO cap — oldest URI evicted when full

    function loadSeen() {
      try {
        const raw = localStorage.getItem(TV_SEEN_KEY);
        return raw ? new Set(JSON.parse(raw)) : new Set();
      } catch { return new Set(); }
    }

    function saveSeen() {
      try { localStorage.setItem(TV_SEEN_KEY, JSON.stringify([...tvSeen])); } catch {}
    }

    function markSeen(post) {
      const uri = post?.uri || post; // accept post object or bare URI
      if (!uri || tvSeen.has(uri)) return;
      tvSeen.add(uri);
      if (tvSeen.size > TV_SEEN_MAX) tvSeen.delete(tvSeen.values().next().value);
      saveSeen();
      // Also mark in the unified cross-interface registry and persist immediately.
      markFeedPostSeen(uri);
      saveFeedSeen();
    }

    /* ---- Show overlay meta and start auto-hide timer (3 s) ---- */
    function showTvMeta() {
      tvOverlayMeta.classList.remove('tv-meta-hidden');
      clearTimeout(tvHideTimer);
      tvHideTimer = setTimeout(() => {
        tvOverlayMeta.classList.add('tv-meta-hidden');
      }, 3000);
    }

    /* ---- Adult content filter ---- */
    const TV_ADULT_LABELS = new Set(['porn', 'sexual', 'nudity', 'graphic-media', 'gore', 'nsfw', 'adult']);
    function isAdultPost(post) {
      const labels = post.labels || [];
      return labels.some((l) => TV_ADULT_LABELS.has(l.val));
    }

    /* ---- Fetch more video posts ---- */
    async function fetchMore() {
      tvLoadError = null;
      try {
        let posts = [];
        let items = [];

        if (!tvTopic) {
          // No topic: pull from Timeline AND Discover in parallel for more video variety (M36).
          // Both feeds are seeded from the user's account, so content is personalized.
          const [rTimeline, rDiscover] = await Promise.allSettled([
            API.getTimeline(100, tvCursor || undefined),
            discoveryFeed(DISCOVER_FEED_URI, 50),
          ]);
          if (allSourcesFailed([rTimeline, rDiscover])) throw rTimeline.reason;
          if (rTimeline.status === 'fulfilled') {
            tvCursor = rTimeline.value.cursor || null;
            items = items.concat(rTimeline.value.feed || []);
          }
          if (rDiscover.status === 'fulfilled') {
            items = items.concat(rDiscover.value.feed || []);
          }
          // Dedup by URI before adding to queue
          const uriSet = new Set();
          items = items.filter(({ post: p }) => p?.uri && !uriSet.has(p.uri) && uriSet.add(p.uri) && hasVideo(p));
          posts = (await gateDiscovery(items)).items.map((item) => item.post);
        } else {
          // Topic mode: run hashtag search (#topic) AND free-text search (topic) in
          // parallel. People who post videos typically tag them explicitly, so the
          // hashtag search surfaces more video content; the text search catches posts
          // that mention the topic without a hashtag. Combining both maximises hits.
          const bare = tvTopic.replace(/^#/, ''); // strip leading # if user typed one
          const [rHash, rText] = await Promise.allSettled([
            API.searchPosts(`#${bare}`, 'latest', 50),                        // hashtag: always fresh
            API.searchPosts(bare,        'latest', 50, tvCursor || undefined), // text: paginated
          ]);
          if (allSourcesFailed([rHash, rText])) throw rText.reason;
          tvCursor = rText.status === 'fulfilled' ? (rText.value.cursor || null) : tvCursor;
          const hashPosts = rHash.status === 'fulfilled' ? (rHash.value.posts || []) : [];
          const textPosts = rText.status === 'fulfilled' ? (rText.value.posts || []) : [];
          // Hashtag results first — higher topical precision for video content
          const seen = new Set();
          for (const p of [...hashPosts, ...textPosts]) {
            if (p.uri && !seen.has(p.uri)) { seen.add(p.uri); posts.push(p); }
          }
          await buildDiscoverContext();
          posts = posts.filter((p) => !_discoverShouldHide({ post: p }, moderationPrefs));
        }

        const found = dedup(posts).filter((p) =>
          hasVideo(p) &&
          (tvAllowAdult || !isAdultPost(p)) &&
          !tvSeen.has(p.uri) &&
          !feedSeenMap.has(p.uri)  // skip posts already seen in feed or gallery
        );
        tvQueue = tvQueue.concat(found);
        updateQueueCount();
      } catch (err) {
        tvLoadError = err;
        console.warn('TV fetch error:', err.message);
        if (tvCurrent) showBanner('Couldn\'t load more videos.', true);
      }
    }

    function updateQueueCount() {
      const remaining = tvQueue.length - tvIndex;
      tvQueueCount.textContent = remaining > 0
        ? `${remaining} video${remaining !== 1 ? 's' : ''} queued` : '';
    }

    /* ---- Load a video into a specific slot ---- */
    function loadVideoInSlot(s, src, thumb) {
      destroyHls(s);
      const vid = tvVideos[s];
      vid.pause();
      vid.removeAttribute('src');
      vid.load();
      vid.muted = true;  // always mute preloaded slot so autoplay succeeds; restored on transition
      if (thumb) vid.poster = thumb;

      // M36: Skip GIF URLs (they autoplay as images, not true videos)
      if (/\.gif(\?|$)/i.test(src)) { if (s === tvSlot) advanceToNext(); return; }

      if (typeof Hls !== 'undefined' && Hls.isSupported()) {
        const hls = new Hls({ lowLatencyMode: false, enableWorker: false });
        hls.loadSource(src);
        hls.attachMedia(vid);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
        vid.play().catch(() => {
          // Autoplay blocked (e.g. browser policy); retry muted so video still plays
          vid.muted = true;
          if (s === tvSlot) syncMuteBtn(); // M58: only update icon for the currently active slot
          vid.play().catch(() => {});
        });
      });
        hls.on(Hls.Events.ERROR, (ev, data) => {
          if (data.fatal) { destroyHls(s); if (s === tvSlot) advanceToNext(); }
        });
        tvHlsArr[s] = hls;
      } else if (vid.canPlayType('application/vnd.apple.mpegurl')) {
        vid.src = src;
        vid.play().catch(() => { vid.muted = true; if (s === tvSlot) syncMuteBtn(); vid.play().catch(() => {}); }) // M58;
      }

      // M36: Short-clip filter — skip videos shorter than 5 seconds
      const onDuration = () => {
        vid.removeEventListener('durationchange', onDuration);
        if (isFinite(vid.duration) && vid.duration < 5) {
          if (s === tvSlot) advanceToNext();
        }
      };
      vid.addEventListener('durationchange', onDuration);
    }

    /* ---- Slide transition: animates current slot out, next slot in ---- */
    function slideTransition(direction, onComplete) {
      const DURATION = 320;
      const ns       = nextSlot();
      const curSlide = tvSlides[tvSlot];
      const nxtSlide = tvSlides[ns];

      // Snap next slide to off-screen with no transition
      nxtSlide.style.transition = 'none';
      nxtSlide.style.transform  = direction === 'up' ? 'translateY(100%)' : 'translateY(-100%)';

      // Force reflow so browser registers the starting position before we animate
      void nxtSlide.offsetHeight;

      // Animate both slides simultaneously
      const t = `transform ${DURATION}ms cubic-bezier(0.25, 0.46, 0.45, 0.94)`;
      curSlide.style.transition = t;
      nxtSlide.style.transition = t;
      curSlide.style.transform  = direction === 'up' ? 'translateY(-100%)' : 'translateY(100%)';
      nxtSlide.style.transform  = 'translateY(0)';

      setTimeout(() => {
        tvSlot = ns;
        tvVideos[1 - ns].pause();  // pause the now-offscreen slot
        activeVideo().muted = tvUserWantsMuted; // restore user's mute preference on new active slot
        tvSliding = false;
        onComplete();
      }, DURATION);
    }

    /* ---- Sync mute-button icon with current video.muted state ---- */
    function syncMuteBtn() {
      const muted = activeVideo().muted;
      tvMuteBtn.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
      tvMuteBtn.querySelectorAll('.tv-muted-x').forEach((l) => {
        l.style.display = muted ? '' : 'none';
      });
      tvMuteBtn.querySelectorAll('.tv-sound-waves').forEach((l) => {
        l.style.display = muted ? 'none' : '';
      });
    }

    /* ---- Sync pause-button icon with paused state (M36) ---- */
    function syncPauseBtn() {
      tvPauseBtn.setAttribute('aria-label', tvPaused ? 'Play' : 'Pause');
      // Show play triangle or pause bars depending on state
      tvPauseBtn.innerHTML = tvPaused
        ? `<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" width="20" height="20" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;
    }

    /* ---- Show a post in the overlay ---- */
    function showOverlay(post) {
      tvCurrent = post;
      tvPlayer.classList.remove('tv-no-video');
      tvPrevBtn.disabled = tvIndex === 0;
      const author = post.author || {};
      setAvatarSrc(tvAuthorAvatar, author.avatar);
      tvAuthorAvatar.alt             = author.displayName || author.handle || '';
      tvAuthorName.textContent       = author.displayName || author.handle || '';
      tvAuthorHandle.textContent     = `@${author.handle || ''}`;
      tvPostText.textContent         = post.record?.text || '';
      tvLikeBtn.classList.toggle('tv-action-liked', !!post.viewer?.like);
      tvLikeBtn.dataset.uri          = post.uri;
      tvLikeBtn.dataset.cid          = post.cid;
      tvLikeBtn.dataset.likeUri      = post.viewer?.like || '';
      tvLikeCount.textContent        = formatCount(post.likeCount   || 0);
      tvRepostBtn.classList.toggle('tv-action-reposted', !!post.viewer?.repost);
      tvRepostBtn.dataset.uri        = post.uri;
      tvRepostBtn.dataset.cid        = post.cid;
      tvRepostBtn.dataset.repostUri  = post.viewer?.repost || '';
      tvRepostCount.textContent      = formatCount(post.repostCount || 0);
      showTvMeta();
    }

    /* ---- Play video at idx with optional slide direction ('up'|'down'|'none') ---- */
    async function playAt(idx, direction) {
      if (idx < 0) { tvSliding = false; return; }
      if (idx >= tvQueue.length) {
        const before = tvQueue.length;
        await fetchMore();
        if (tvQueue.length === before) {
          const none = tvTopic ? `No more videos found for "${tvTopic}".` : 'No more videos in your feed right now.';
          if (!tvCurrent) {
            tvQueueCount.textContent = '';
            renderState(tvState, {
              kind: tvLoadError ? 'error' : 'empty',
              title: tvLoadError ? loadFailedTitle('videos') : none,
              action: () => startTV(tvTopic),
            });
          } else if (!tvLoadError) {
            tvQueueCount.textContent = none;
          }
          tvSliding = false;
          return;
        }
      }
      tvIndex = idx;
      const post  = tvQueue[idx];
      const embed = getVideoEmbed(post);
      if (!embed?.playlist) { tvSliding = false; advanceToNext(); return; }

      markSeen(post); // marks in both tvSeen and unified feedSeenMap
      showOverlay(post);

      if (!direction || direction === 'none') {
        // First load — no animation, load directly into the active slot
        loadVideoInSlot(tvSlot, embed.playlist, embed.thumbnail);
        updateQueueCount();
        if (tvQueue.length - tvIndex < 5) fetchMore();
      } else {
        // Load into the incoming slot, then animate it into view
        loadVideoInSlot(nextSlot(), embed.playlist, embed.thumbnail);
        slideTransition(direction, () => {
          syncMuteBtn(); // sync button with the new active slot's actual mute state
          updateQueueCount();
          if (tvQueue.length - tvIndex < 5) fetchMore();
        });
      }
    }

    /* A person moving to another video wants it playing. */
    function unpause() {
      tvPaused = false;
      syncPauseBtn();
    }
    function userNext() { if (tvRunning && !tvSliding) { unpause(); advanceToNext(); } }
    function userPrev() { if (tvRunning && !tvSliding && tvIndex > 0) { unpause(); goBack(); } }
    function togglePause() {
      tvPaused = !tvPaused;
      if (tvPaused) activeVideo().pause();
      else activeVideo().play().catch(() => {});
      syncPauseBtn();
    }

    function advanceToNext() {
      if (!tvRunning || tvSliding || tvPaused) return;
      tvSliding = true;
      playAt(tvIndex + 1, 'up');
    }

    function goBack() {
      if (!tvRunning || tvSliding || tvIndex === 0) return;
      tvSliding = true;
      playAt(tvIndex - 1, 'down');
    }

    /* ---- Start TV (shared by main button, topic form, and chips) ---- */
    function startTV(topic) {
      tvTopic      = (topic || '').trim();
      tvQueue      = [];
      tvIndex      = 0;
      tvCursor     = null;
      tvSlot       = 0;
      tvSliding    = false;
      tvPaused     = false;
      tvAllowAdult = !$('tv-adult-toggle').checked; // checkbox = "Hide adult" so invert
      tvCurrent    = null;
      tvState.hidden = true;
      tvPlayer.classList.add('tv-no-video');
      tvTopicBadge.textContent = tvTopic || 'All videos';

      // Reset slides: A at 0 (visible), B below screen (ready for next)
      tvSlides[0].style.transition = 'none';
      tvSlides[0].style.transform  = 'translateY(0)';
      tvSlides[1].style.transition = 'none';
      tvSlides[1].style.transform  = 'translateY(100%)';

      tvSetup.hidden  = true;
      tvPlayer.hidden = false;
      tvRunning       = true;

      // Start unmuted — the click that called startTV() IS the user gesture
      tvUserWantsMuted = false;
      tvVideos.forEach((v) => { v.muted = false; });
      syncMuteBtn();
      syncPauseBtn();

      fetchMore().then(() => playAt(0, 'none'));
    }

    /* ---- Public stop function (called from showView) ---- */
    window.tvStop = function () {
      if (!tvRunning) return;
      tvRunning = false;
      tvSliding = false;
      tvPaused  = false;
      clearTimeout(tvHideTimer);
      destroyHls(0);
      destroyHls(1);
      tvVideos.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
      tvPlayer.hidden = true;
      tvSetup.hidden  = false;
      updateSeenBtn();
      tvQueue   = [];
      tvIndex   = 0;
      tvCursor  = null;
      tvCurrent = null;
    };

    /* ---- "Start Bsky Dreams TV" (no topic) ---- */
    $('tv-start-main-btn').addEventListener('click', () => startTV(''));

    /* ---- Topic form (optional custom topic) ---- */
    $('tv-form').addEventListener('submit', (e) => {
      e.preventDefault();
      startTV(tvTopicInput.value);
    });

    /* ---- Topic chips ---- */
    document.querySelectorAll('.tv-chip').forEach((chip) => {
      chip.addEventListener('click', () => startTV(chip.dataset.topic));
    });

    /* ---- "Clear watch history" button — shown only when history is non-empty ---- */
    function updateSeenBtn() {
      const btn = $('tv-clear-history-btn');
      if (tvSeen.size > 0) {
        btn.textContent = `Clear watch history (${tvSeen.size.toLocaleString()} seen)`;
        btn.hidden = false;
      } else {
        btn.hidden = true;
      }
    }
    updateSeenBtn();  // set initial state on load

    $('tv-clear-history-btn').addEventListener('click', () => {
      // Remove TV-watched URIs from the unified feed seen map so those
      // videos can resurface in the home feed and gallery after clearing history.
      tvSeen.forEach((uri) => feedSeenMap.delete(uri));
      saveFeedSeen();
      tvSeen.clear();
      saveSeen();
      updateSeenBtn();
    });

    // Auto-advance when either slot's video ends
    tvVideos.forEach((v) => v.addEventListener('ended', advanceToNext));

    /* ---- Mute toggle ---- */
    tvMuteBtn.addEventListener('click', () => {
      tvUserWantsMuted = !tvUserWantsMuted;
      tvVideos.forEach((v) => { v.muted = tvUserWantsMuted; });
      syncMuteBtn();
    });

    /* ---- Previous, next, pause ---- */
    tvPauseBtn.addEventListener('click', togglePause);
    tvPrevBtn.addEventListener('click', userPrev);
    tvNextBtn.addEventListener('click', userNext);

    document.addEventListener('keydown', (e) => {
      if (currentView !== 'tv' || tvPlayer.hidden || e.defaultPrevented) return;
      if (e.target.closest?.('input, textarea, select, dialog, [role="dialog"], .app-menu')) return;
      if (e.key === 'ArrowDown') userNext();
      else if (e.key === 'ArrowUp') userPrev();
      else if (e.key === ' ' && !e.target.closest('button, [role="button"]')) togglePause();
      else if (e.key === 'm' || e.key === 'M') tvMuteBtn.click();
      else if (e.key === 'Escape') window.tvStop();
      else return;
      e.preventDefault();
      showTvMeta();
    });

    /* ---- Stop ---- */
    tvStopBtn.addEventListener('click', () => window.tvStop());

    /* ---- Swipe up → next video (mobile) ---- */
    let tvTouchStartY = 0;
    const tvWrap = $('tv-video-wrap');
    tvWrap.addEventListener('touchstart', (e) => {
      tvTouchStartY = e.touches[0].clientY;
      showTvMeta();
    }, { passive: true });
    tvWrap.addEventListener('touchend', (e) => {
      const dy = e.changedTouches[0].clientY - tvTouchStartY;
      if (dy < -60)      userNext();        // swipe up   → next video
      else if (dy > 60)  userPrev();        // swipe down → previous video
    });

    /* ---- Scroll → navigate videos (desktop) ---- */
    tvWrap.addEventListener('wheel', (e) => {
      e.preventDefault();
      if      (e.deltaY > 30)  userNext();   // scroll down → next
      else if (e.deltaY < -30) userPrev();   // scroll up   → previous
    }, { passive: false });

    /* ---- M53: Prevent long-press context menu / text-selection during 2× speed hold ---- */
    tvWrap.addEventListener('contextmenu', (e) => e.preventDefault());

    /* ---- 2× speed hold (M36): hold pointer on the video area for fast-forward ---- */
    tvWrap.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || e.target.closest('[role="button"]')) return;
      if (!tvPaused) activeVideo().playbackRate = 2;
    });
    const restoreSpeed = () => { activeVideo().playbackRate = 1; };
    tvWrap.addEventListener('pointerup',     restoreSpeed);
    tvWrap.addEventListener('pointercancel', restoreSpeed);

    /* ---- Tap or mouse move → reveal meta overlay ---- */
    tvWrap.addEventListener('click', (e) => {
      if (!e.target.closest('button') && !e.target.closest('[role="button"]')) showTvMeta();
    });
    tvWrap.addEventListener('mousemove', showTvMeta);

    /* ---- Author click → profile ---- */
    $('tv-author').addEventListener('click', (e) => {
      e.stopPropagation();
      if (tvCurrent?.author?.handle) openProfile(tvCurrent.author.handle);
    });
    $('tv-author').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (tvCurrent?.author?.handle) openProfile(tvCurrent.author.handle);
      }
    });

    /* ---- Like (in-view) ---- */
    tvLikeBtn.addEventListener('click', async () => {
      if (!tvCurrent) return;
      const isLiked = tvLikeBtn.classList.contains('tv-action-liked');
      tvLikeBtn.disabled = true;
      try {
        if (isLiked && tvLikeBtn.dataset.likeUri) {
          await API.unlikePost(tvLikeBtn.dataset.likeUri);
          tvLikeBtn.classList.remove('tv-action-liked');
          tvLikeBtn.dataset.likeUri = '';
          tvLikeCount.textContent = formatCount(Math.max(0, (tvCurrent.likeCount || 1) - 1));
        } else {
          const r = await API.likePost(tvLikeBtn.dataset.uri, tvLikeBtn.dataset.cid);
          tvLikeBtn.classList.add('tv-action-liked');
          tvLikeBtn.dataset.likeUri = r.uri || '';
          tvLikeCount.textContent = formatCount((tvCurrent.likeCount || 0) + 1);
        }
      } catch (err) { console.error('TV like error:', err.message); showBanner('Couldn\'t like video.', true); }
      tvLikeBtn.disabled = false;
    });

    /* ---- Repost (in-view) ---- */
    tvRepostBtn.addEventListener('click', async () => {
      if (!tvCurrent) return;
      const isReposted = tvRepostBtn.classList.contains('tv-action-reposted');
      tvRepostBtn.disabled = true;
      try {
        if (isReposted && tvRepostBtn.dataset.repostUri) {
          await API.unrepost(tvRepostBtn.dataset.repostUri);
          tvRepostBtn.classList.remove('tv-action-reposted');
          tvRepostBtn.dataset.repostUri = '';
          tvRepostCount.textContent = formatCount(Math.max(0, (tvCurrent.repostCount || 1) - 1));
        } else {
          const r = await API.repost(tvRepostBtn.dataset.uri, tvRepostBtn.dataset.cid);
          tvRepostBtn.classList.add('tv-action-reposted');
          tvRepostBtn.dataset.repostUri = r.uri || '';
          tvRepostCount.textContent = formatCount((tvCurrent.repostCount || 0) + 1);
        }
      } catch (err) { console.error('TV repost error:', err.message); showBanner('Couldn\'t repost video.', true); }
      tvRepostBtn.disabled = false;
    });

    /* ---- Open post ---- */
    tvOpenBtn.addEventListener('click', () => {
      if (!tvCurrent) return;
      openThread(tvCurrent.uri, tvCurrent.cid, tvCurrent.author?.handle || '');
    });
  })();

  /* ================================================================
     STREAM — full-screen post slideshow
  ================================================================ */
  (() => {
    const stSetup      = $('stream-setup');
    const stPlayer     = $('stream-player');
    const stSlide      = $('stream-slide');
    const stLoading    = $('stream-loading-indicator');
    const stProgress   = $('stream-progress');
    const stDots       = $('stream-dots');
    const stCtrlTop    = $('stream-controls-top');
    const stPauseBtn   = $('stream-pause-btn');
    const stPauseIcon  = $('stream-pause-icon');
    const stStopBtn    = $('stream-stop-btn');
    const stReplyBtn   = $('stream-reply-btn');
    const stSourceBtn  = $('stream-source-btn');
    const stSourceLbl  = $('stream-source-label');
    const stSourcePicker = $('stream-source-picker');
    const stStartBtn   = $('stream-start-btn');

    const escapeHTML = (str) => escHtml(str ?? '');

    const PALETTE = [
      { hex: '#FF5C35', light: true  },
      { hex: '#0047FF', light: true  },
      { hex: '#B8E04A', light: false },
      { hex: '#AF52DE', light: true  },
      { hex: '#FF2D55', light: true  },
      { hex: '#FF9500', light: false },
      { hex: '#34C759', light: false },
    ];
    const LIGHT_HEX = new Set(['#FF5C35','#0047FF','#AF52DE','#FF2D55']);
    const ST_KEY = 'bsky_stream_';

    let stSource    = 'discover';
    let stDuration  = 8;
    let stFilter    = 'all';
    let stBgMode    = 'random';
    let stMetrics   = true;
    let stAltText   = true;
    let stCombine   = false;
    let stWake      = false;
    let slides      = [];
    let curIdx      = 0;
    let paused      = false;
    let timerAF     = null;
    let timerStart  = 0;
    let feedCursor  = null;
    let loadingMore = false;
    let loadRun     = 0;       // a new source or a stop makes older loads stale
    let ctrlTimer   = null;
    let wakeLock    = null;
    let touchSX = 0, touchSY = 0;

    /* ---- Settings persistence ---- */
    function saveOpts() {
      try {
        localStorage.setItem(ST_KEY + 'dur', stDuration);
        localStorage.setItem(ST_KEY + 'filter', stFilter);
        localStorage.setItem(ST_KEY + 'bg', stBgMode);
        localStorage.setItem(ST_KEY + 'metrics', stMetrics ? '1' : '0');
        localStorage.setItem(ST_KEY + 'alt', stAltText ? '1' : '0');
        localStorage.setItem(ST_KEY + 'combine', stCombine ? '1' : '0');
        localStorage.setItem(ST_KEY + 'wake', stWake ? '1' : '0');
      } catch {}
    }
    function loadOpts() {
      stDuration = +(localStorage.getItem(ST_KEY + 'dur') || 8);
      stFilter   = localStorage.getItem(ST_KEY + 'filter') || 'all';
      stBgMode   = localStorage.getItem(ST_KEY + 'bg') || 'random';
      stMetrics  = localStorage.getItem(ST_KEY + 'metrics') !== '0';
      stAltText  = localStorage.getItem(ST_KEY + 'alt') !== '0';
      stCombine  = localStorage.getItem(ST_KEY + 'combine') === '1';
      stWake     = localStorage.getItem(ST_KEY + 'wake') === '1';
      syncSetupUI();
    }
    function syncSetupUI() {
      document.querySelectorAll('[data-stream-source]').forEach(b => b.classList.toggle('active', b.dataset.streamSource === stSource));
      document.querySelectorAll('[data-stream-dur]').forEach(b => b.classList.toggle('active', +b.dataset.streamDur === stDuration));
      document.querySelectorAll('[data-stream-filter]').forEach(b => b.classList.toggle('active', b.dataset.streamFilter === stFilter));
      document.querySelectorAll('[data-stream-bg]').forEach(b => b.classList.toggle('active', b.dataset.streamBg === stBgMode));
      document.querySelectorAll('.stream-color-swatch').forEach(b => b.classList.toggle('active', b.dataset.streamBg === stBgMode));
      const m = $('stream-opt-metrics'); if (m) m.checked = stMetrics;
      const a = $('stream-opt-alt');     if (a) a.checked = stAltText;
      const c = $('stream-opt-combine'); if (c) c.checked = stCombine;
      const w = $('stream-opt-wake');    if (w) w.checked = stWake;
    }

    /* ---- Slide building ---- */
    function stripURLs(t) {
      return t.replace(/https?:\/\/\S+/g, '').replace(/\n\s*\n/g, '\n').trim();
    }
    function extractImages(post) {
      const e = post.embed;
      if (!e) return [];
      const t = e.$type || '';
      if (t === 'app.bsky.embed.images#view') return e.images || [];
      if (t === 'app.bsky.embed.recordWithMedia#view') {
        const m = e.media || {};
        if ((m.$type || '') === 'app.bsky.embed.images#view') return m.images || [];
      }
      return [];
    }
    function extractExternal(post) {
      const e = post.embed;
      if (!e) return null;
      const t = e.$type || '';
      let ext = null;
      if (t === 'app.bsky.embed.external#view') ext = e.external;
      else if (t === 'app.bsky.embed.recordWithMedia#view') {
        const m = e.media || {};
        if ((m.$type || '') === 'app.bsky.embed.external#view') ext = m.external;
      }
      if (!ext || !ext.uri) return null;
      if (isGifExternalEmbed(ext)) return null;
      try {
        const h = new URL(ext.uri).hostname.toLowerCase();
        const vhosts = ['youtube.com','youtu.be','vimeo.com','twitch.tv','tiktok.com','video.bsky.app'];
        if (vhosts.some(v => h === v || h.endsWith('.' + v))) return null;
      } catch { return null; }
      return ext;
    }
    function buildSlides(post, postIdx) {
      const text = stripURLs(post.record?.text || '');
      const images = extractImages(post);
      const card = extractExternal(post);
      const hasText = text.length > 0;
      const hasImages = images.length > 0;
      const out = [];

      if (stFilter === 'text' && !hasText) return out;
      if (stFilter === 'images' && !hasImages) return out;

      if (stCombine && hasText && hasImages) {
        out.push({ type: 'combined', post, text, image: images[0], postIdx });
        for (let i = 1; i < images.length; i++) out.push({ type: 'image', post, text: '', image: images[i], postIdx });
      } else {
        if (hasText) out.push({ type: 'text', post, text, postIdx });
        for (const img of images) out.push({ type: 'image', post, text: hasText ? text : '', image: img, postIdx });
      }
      if (card && stFilter !== 'images') out.push({ type: 'link', post, text, card, postIdx });
      if (!out.length && hasText && stFilter === 'all') out.push({ type: 'text', post, text, postIdx });
      return out;
    }

    /* ---- Colors ---- */
    function resolveColors(postIdx) {
      if (stBgMode === 'random') {
        const e = PALETTE[Math.abs(postIdx) % PALETTE.length];
        return { bg: e.hex, light: e.light };
      }
      return { bg: stBgMode, light: LIGHT_HEX.has(stBgMode.toUpperCase()) };
    }
    function applyColors(c) {
      stPlayer.style.backgroundColor = c.bg;
      stPlayer.classList.toggle('stream-light-text', c.light);
    }

    /* ---- Rendering ---- */
    function relTime(iso) {
      const d = new Date(iso);
      const s = Math.floor((Date.now() - d) / 1000);
      if (s < 60) return 'now';
      if (s < 3600) return Math.floor(s / 60) + 'm';
      if (s < 86400) return Math.floor(s / 3600) + 'h';
      return Math.floor(s / 86400) + 'd';
    }
    function authorBarHTML(post, colors) {
      const c = colors.light ? '#fff' : '#0A0A0A';
      return `<div class="stream-author-bar">
        <img class="stream-author-avatar" src="${escHtml(post.author?.avatar || '')}" alt="">
        <span class="stream-author-name" style="color:${c}">${escapeHTML(post.author?.displayName || post.author?.handle || '')}</span>
        <span class="stream-author-handle" style="color:${c}">@${escapeHTML(post.author?.handle || '')}</span>
        <span class="stream-author-time" style="color:${c}">${relTime(post.indexedAt)}</span>
      </div>`;
    }
    function metricsHTML(post, colors) {
      if (!stMetrics) return '';
      const c = colors.light ? 'color:#fff' : 'color:#0A0A0A';
      return `<div class="stream-metrics" style="${c}">
        <span class="stream-metric">&#x1F4AC; ${post.replyCount || 0}</span>
        <span class="stream-metric">&#x1F501; ${post.repostCount || 0}</span>
        <span class="stream-metric">&#x2764;&#xFE0F; ${post.likeCount || 0}</span>
      </div>`;
    }
    function textSizeClass(len) {
      if (len < 60) return 'stream-text-xl';
      if (len < 120) return 'stream-text-lg';
      if (len < 200) return 'stream-text-md';
      return 'stream-text-sm';
    }

    function renderSlide(s, dir) {
      const colors = resolveColors(s.postIdx);
      applyColors(colors);
      let html = '';
      switch (s.type) {
        case 'text': html = renderText(s, colors); break;
        case 'image': html = renderImage(s, colors); break;
        case 'combined': html = renderImage(s, colors); break;
        case 'link': html = renderLink(s, colors); break;
      }
      // Slide transition
      stSlide.className = 'stream-slide';
      stSlide.innerHTML = html;
      if (dir) {
        stSlide.classList.add(dir > 0 ? 'entering-right' : 'entering-left');
        stSlide.addEventListener('animationend', () => stSlide.classList.remove('entering-right', 'entering-left'), { once: true });
      }
      updateDots();
    }
    function renderText(s, colors) {
      const cls = textSizeClass(s.text.length);
      const c = colors.light ? 'color:#fff' : 'color:#0A0A0A';
      return authorBarHTML(s.post, colors)
        + `<div class="stream-main-text"><div class="stream-main-text-inner ${cls}" style="${c}">${escapeHTML(s.text)}</div></div>`
        + metricsHTML(s.post, colors);
    }
    function renderImage(s, colors) {
      const hasText = s.text && s.text.length > 0;
      const c = colors.light ? 'color:#fff' : 'color:#0A0A0A';
      const altBadge = (stAltText && s.image?.alt) ? `<div class="stream-alt-badge">${escapeHTML(s.image.alt)}</div>` : '';
      if (!hasText) {
        // Full-bleed image
        return `<div class="stream-slide-image-full">
          <div class="stream-author-bar"><img class="stream-author-avatar" src="${escHtml(s.post.author?.avatar || '')}" alt=""><span class="stream-author-name" style="color:#fff">${escapeHTML(s.post.author?.displayName || s.post.author?.handle || '')}</span><span class="stream-author-handle" style="color:#fff">@${escapeHTML(s.post.author?.handle || '')}</span><span class="stream-author-time" style="color:#fff">${relTime(s.post.indexedAt)}</span></div>
          <div class="stream-image-pane"><img src="${escHtml(s.image?.fullsize || s.image?.thumb || '')}" alt="${escapeHTML(s.image?.alt || '')}">${altBadge}</div>
          ${stMetrics ? `<div class="stream-metrics" style="color:#fff"><span class="stream-metric">&#x1F4AC; ${s.post.replyCount || 0}</span><span class="stream-metric">&#x1F501; ${s.post.repostCount || 0}</span><span class="stream-metric">&#x2764;&#xFE0F; ${s.post.likeCount || 0}</span></div>` : ''}
        </div>`;
      }
      // Split layout
      const cls = textSizeClass(s.text.length + 40); // slightly smaller for split
      return `${authorBarHTML(s.post, colors)}
        <div class="stream-slide-split">
          <div class="stream-image-pane"><img src="${escHtml(s.image?.fullsize || s.image?.thumb || '')}" alt="${escapeHTML(s.image?.alt || '')}">${altBadge}</div>
          <div class="stream-text-pane">
            <div class="stream-main-text"><div class="stream-main-text-inner ${cls}" style="${c}">${escapeHTML(s.text)}</div></div>
          </div>
        </div>
        ${metricsHTML(s.post, colors)}`;
    }
    function renderLink(s, colors) {
      const c = colors.light ? 'color:#fff' : 'color:#0A0A0A';
      const card = s.card;
      let domain = '';
      try { domain = new URL(card.uri).hostname; } catch {}
      const thumb = card.thumb ? `<img class="stream-link-card-thumb" src="${escHtml(safeUrl(card.thumb))}" alt="">` : '';
      return authorBarHTML(s.post, colors)
        + `<div class="stream-main-text">
            <a class="stream-link-card" href="${escHtml(safeUrl(card.uri))}" target="_blank" rel="noopener" style="${c}; text-decoration:none">
              ${thumb}
              <div class="stream-link-card-body">
                <div class="stream-link-card-domain">${escapeHTML(domain)}</div>
                <div class="stream-link-card-title">${escapeHTML(card.title || '')}</div>
                ${card.description ? `<div class="stream-link-card-desc">${escapeHTML(card.description)}</div>` : ''}
              </div>
            </a>
          </div>`
        + metricsHTML(s.post, colors);
    }

    /* ---- Dots ---- */
    function updateDots() {
      if (!slides.length) { stDots.innerHTML = ''; return; }
      const cur = slides[curIdx];
      const postSlides = slides.filter(s => s.post.uri === cur.post.uri);
      const ai = postSlides.indexOf(cur);
      stDots.innerHTML = postSlides.map((_, i) =>
        `<span class="stream-dot${i === ai ? ' active' : ''}"></span>`
      ).join('');
    }

    /* ---- Navigation ---- */
    function advance() {
      if (!slides.length) return;
      if (curIdx < slides.length - 1) { curIdx++; renderSlide(slides[curIdx], 1); }
      resetTimer();
      if (curIdx >= slides.length - 6) loadMore();
    }
    function retreat() {
      if (curIdx <= 0) return;
      curIdx--;
      renderSlide(slides[curIdx], -1);
      resetTimer();
    }

    /* ---- Timer ---- */
    function startTimer() {
      timerStart = performance.now();
      const dur = stDuration * 1000;
      function tick(now) {
        if (paused) return;
        const p = Math.min((now - timerStart) / dur, 1);
        stProgress.style.width = (p * 100) + '%';
        if (p >= 1) { advance(); return; }
        timerAF = requestAnimationFrame(tick);
      }
      timerAF = requestAnimationFrame(tick);
    }
    function stopTimer() { cancelAnimationFrame(timerAF); timerAF = null; }
    function resetTimer() {
      stopTimer();
      stProgress.style.width = '0%';
      if (!paused) startTimer();
    }
    function updatePauseIcon() {
      stPauseIcon.innerHTML = paused
        ? '<polygon points="5 3 19 12 5 21 5 3"/>'
        : '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
      stPauseBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    }

    /* ---- Controls auto-hide ---- */
    function showControls() {
      stCtrlTop.classList.remove('hidden');
      stDots.classList.remove('hidden');
    }
    function resetCtrlTimer() {
      clearTimeout(ctrlTimer);
      showControls();
      ctrlTimer = setTimeout(() => {
        if (!slides.length) return; // with nothing on screen the controls stay
        stCtrlTop.classList.add('hidden');
        stDots.classList.add('hidden');
      }, 3000);
    }

    /* ---- Wake lock ---- */
    async function acquireWake() {
      if (!stWake || !('wakeLock' in navigator)) return;
      try { wakeLock = await navigator.wakeLock.request('screen'); } catch {}
    }
    function releaseWake() { if (wakeLock) { wakeLock.release(); wakeLock = null; } }

    /* ---- Feed loading ---- */
    function resetSlides() {
      loadRun++;
      loadingMore = false;
      slides = []; curIdx = 0; feedCursor = null;
      stopTimer();
      stSlide.innerHTML = '';
      stProgress.style.width = '0%';
    }

    async function loadMore() {
      if (loadingMore) return;
      loadingMore = true;
      const run = loadRun;
      if (!slides.length) { stLoading.hidden = false; stSlide.innerHTML = ''; }
      const nextIdx = slides.length ? slides[slides.length - 1].postIdx + 1 : 0;
      let failed = false;
      try {
        let posts = [], nc = null;
        if (stSource === 'discover') {
          const r = await discoveryFeed(DISCOVER_FEED_URI, 20, feedCursor || undefined);
          posts = (await gateDiscovery(r.feed || [])).items.map(i => i.post); nc = r.cursor;
        } else if (stSource === 'following') {
          const r = await API.getTimeline(20, feedCursor || undefined);
          posts = (r.feed || []).map(i => i.post); nc = r.cursor;
        } else if (stSource.startsWith('search:')) {
          const r = await API.searchPosts(stSource.slice(7), 'latest', 20, feedCursor || undefined);
          posts = r.posts || []; nc = r.cursor;
        }
        // Stream honors the same mutes, blocks, labels and muted words as the feeds.
        await buildDiscoverContext();
        posts = posts.filter((p) => !_discoverShouldHide({ post: p }, moderationPrefs));
        if (run !== loadRun) return;
        const newSlides = posts.flatMap((p, i) => buildSlides(p, nextIdx + i));
        slides.push(...newSlides);
        feedCursor = nc;
      } catch (err) {
        if (run !== loadRun) return;
        failed = true;
        console.warn('Stream load error:', err.message);
      }
      loadingMore = false;
      stLoading.hidden = true;
      if (slides.length) {
        if (curIdx === 0 && stSlide.innerHTML === '') { renderSlide(slides[0], 0); resetTimer(); resetCtrlTimer(); }
      } else {
        const box = document.createElement('div');
        renderState(box, {
          kind: failed ? 'error' : 'empty',
          title: failed ? loadFailedTitle('posts') : 'Nothing to stream from this source.',
          action: () => { resetSlides(); loadMore(); },
        });
        stSlide.replaceChildren(box);
        showControls();
      }
    }

    /* ---- Start / Stop ---- */
    function setSource(source, label) {
      stSource = source;
      stSourceLbl.textContent = label.substring(0, 14).toUpperCase();
    }
    function startStream() {
      loadOpts();
      const q = $('stream-search-input').value.trim();
      if (q) setSource('search:' + q, q);
      else if (stSource.startsWith('search:')) setSource('discover', 'discover');
      paused = false;
      resetSlides();
      stSetup.hidden = true;
      stPlayer.hidden = false;
      updatePauseIcon();
      resetCtrlTimer();
      acquireWake();
      loadMore();
    }
    function stopStream() {
      stopTimer();
      clearTimeout(ctrlTimer);
      releaseWake();
      stPlayer.hidden = true;
      stSetup.hidden = false;
      resetSlides();
      stLoading.hidden = true;
      stSourcePicker.hidden = true;
    }
    window.streamStop = stopStream;

    /* ---- Event listeners ---- */
    $('stream-search-form').addEventListener('submit', (e) => { e.preventDefault(); startStream(); });
    stStartBtn.addEventListener('click', startStream);
    stStopBtn.addEventListener('click', stopStream);
    stPauseBtn.addEventListener('click', () => {
      paused = !paused;
      paused ? stopTimer() : startTimer();
      updatePauseIcon();
      resetCtrlTimer();
    });
    stReplyBtn.addEventListener('click', () => {
      if (!slides.length) return;
      const post = slides[curIdx].post;
      stopStream();
      openThread(post.uri, post.cid || '', post.author?.handle || '');
    });
    stSlide.addEventListener('click', (e) => {
      if (e.target.closest('a')) return; // don't intercept link clicks
      resetCtrlTimer();
    });

    // Source picker
    stSourceBtn.addEventListener('click', () => { stSourcePicker.hidden = !stSourcePicker.hidden; resetCtrlTimer(); });
    $('stream-picker-done').addEventListener('click', () => {
      stSourcePicker.hidden = true;
      if (!slides.length) loadMore();
    });
    $('stream-picker-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('stream-picker-search').value.trim();
      if (!q) return;
      setSource('search:' + q, q);
      stSourcePicker.hidden = true;
      resetSlides();
      loadMore();
    });
    document.querySelectorAll('[data-picker-src]').forEach(btn => {
      btn.addEventListener('click', () => {
        setSource(btn.dataset.pickerSrc, btn.dataset.pickerSrc);
        document.querySelectorAll('[data-picker-src]').forEach(b => b.classList.toggle('active', b === btn));
        stSourcePicker.hidden = true;
        resetSlides();
        loadMore();
      });
    });

    // Setup pill handlers
    const sourcePills = document.querySelectorAll('[data-stream-source]');
    sourcePills.forEach(btn => {
      btn.addEventListener('click', () => {
        setSource(btn.dataset.streamSource, btn.dataset.streamSource);
        $('stream-search-input').value = '';
        sourcePills.forEach(b => b.classList.toggle('active', b === btn));
      });
    });
    $('stream-search-input').addEventListener('input', () => {
      const typed = !!$('stream-search-input').value.trim();
      sourcePills.forEach(b => b.classList.toggle('active', !typed && b.dataset.streamSource === (stSource.startsWith('search:') ? 'discover' : stSource)));
    });
    document.querySelectorAll('[data-stream-dur]').forEach(btn => {
      btn.addEventListener('click', () => {
        stDuration = +btn.dataset.streamDur;
        document.querySelectorAll('[data-stream-dur]').forEach(b => b.classList.toggle('active', b === btn));
        saveOpts();
      });
    });
    document.querySelectorAll('[data-stream-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        stFilter = btn.dataset.streamFilter;
        document.querySelectorAll('[data-stream-filter]').forEach(b => b.classList.toggle('active', b === btn));
        saveOpts();
      });
    });
    $('stream-bg-row').querySelector('[data-stream-bg="random"]').addEventListener('click', () => {
      stBgMode = 'random';
      document.querySelectorAll('[data-stream-bg]').forEach(b => b.classList.toggle('active', b.dataset.streamBg === 'random'));
      document.querySelectorAll('.stream-color-swatch').forEach(b => b.classList.remove('active'));
      saveOpts();
    });
    document.querySelectorAll('.stream-color-swatch').forEach(btn => {
      btn.addEventListener('click', () => {
        stBgMode = btn.dataset.streamBg;
        document.querySelectorAll('.stream-color-swatch').forEach(b => b.classList.toggle('active', b === btn));
        $('stream-bg-row').querySelector('[data-stream-bg="random"]').classList.remove('active');
        saveOpts();
      });
    });
    ['stream-opt-metrics', 'stream-opt-alt', 'stream-opt-combine', 'stream-opt-wake'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('change', () => {
        stMetrics = $('stream-opt-metrics').checked;
        stAltText = $('stream-opt-alt').checked;
        stCombine = $('stream-opt-combine').checked;
        stWake    = $('stream-opt-wake').checked;
        saveOpts();
      });
    });

    // Touch swipe
    stPlayer.addEventListener('touchstart', e => { touchSX = e.touches[0].clientX; touchSY = e.touches[0].clientY; }, { passive: true });
    stPlayer.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - touchSX;
      const dy = e.changedTouches[0].clientY - touchSY;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) {
        dx < 0 ? advance() : retreat();
      }
      resetCtrlTimer();
    });

    // Keyboard
    document.addEventListener('keydown', e => {
      if (stPlayer.hidden || e.defaultPrevented) return;
      // Escape closes the source picker first; typing in it is only typing.
      if (e.key === 'Escape' && !stSourcePicker.hidden) {
        e.preventDefault();
        stSourcePicker.hidden = true;
        stSourceBtn.focus();
        return;
      }
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === ' ' && e.target.closest?.('button')) return;
      switch (e.key) {
        case 'ArrowRight': advance(); resetCtrlTimer(); break;
        case 'ArrowLeft':  retreat(); resetCtrlTimer(); break;
        case ' ':
          e.preventDefault();
          paused = !paused;
          paused ? stopTimer() : startTimer();
          updatePauseIcon();
          resetCtrlTimer();
          break;
        case 'Escape': stopStream(); break;
      }
    });

    // Load saved settings when view is shown
    loadOpts();
  })();

  /* ================================================================
     M30 — REPOST ACTION SHEET + QUOTE POST MODAL
  ================================================================ */
  function showRepostActionSheet(btn, post) {
    const isReposted = btn.classList.contains('reposted');
    const repostUri  = btn.dataset.repostUri;
    const countEl    = btn.querySelector('.action-count');

    openMenu(btn, [
      {
        label: isReposted ? ' Undo repost' : ' Repost',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
        run: async () => {
          btn.disabled = true;
          try {
            if (isReposted && repostUri) {
              await API.unrepost(repostUri);
              btn.classList.remove('reposted');
              btn.dataset.repostUri = '';
              countEl.textContent = formatCount(Math.max(0, parseFmtCount(countEl.textContent) - 1));
            } else {
              const result = await API.repost(post.uri, post.cid);
              btn.classList.add('reposted');
              btn.dataset.repostUri = result.uri || '';
              countEl.textContent = formatCount(parseFmtCount(countEl.textContent) + 1);
            }
          } catch (err) { console.error('Repost error:', err.message); showBanner('Couldn\'t repost.', true); }
          btn.disabled = false;
        },
      },
      {
        label: ' Quote Post',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
        run: () => openQuoteModal(post),
      },
    ]);
  }

  function openQuoteModal(post) {
    quoteModalPostRef = post;
    quoteModalText.value   = quoteDrafts.get(post.uri) || '';
    quoteModalCount.textContent = 300 - quoteModalText.value.length;
    quoteModalError.hidden = true;
    quoteModalSubmit.disabled = false;
    quoteModalSubmit.textContent = 'Quote Post';
    // Clear any leftover compose state from a previous quote
    clearQuoteImages();
    clearQuoteVideo();
    clearQuoteLinkPreview();
    clearTimeout(quoteLinkTimer);
    quoteGifPanel.hidden = true;
    quoteSettingsPanel.hidden = true;
    if (quoteReplyGate) quoteReplyGate.value = 'everyone';
    if (quoteQuoteGate) quoteQuoteGate.value = 'everyone';

    // Render quoted post preview
    quoteModalPreview.innerHTML = '';
    const preview = buildQuotedPost({
      uri:    post.uri,
      cid:    post.cid,
      author: post.author,
      value:  post.record,
    });
    // Prevent click navigation inside the modal preview
    preview.style.pointerEvents = 'none';
    quoteModalPreview.appendChild(preview);

    quoteModal.hidden = false;
    syncQuoteSubmit();
    quoteModalText.focus();
  }

  /* ---- Quote modal extended compose state ---- */
  const quoteImgBtn        = $('quote-img-btn');
  const quoteImgInput      = $('quote-img-input');
  const quoteImgPreview    = $('quote-images-preview');
  const quoteGifBtn        = $('quote-gif-btn');
  const quoteGifPanel      = $('quote-gif-panel');
  const quoteGifInput      = $('quote-gif-input');
  const quoteGifGrid       = $('quote-gif-grid');
  const quoteGifSearchBtn  = $('quote-gif-search-btn');
  const quoteSettingsBtn   = $('quote-settings-btn');
  const quoteSettingsPanel = $('quote-settings-panel');
  const quoteReplyGate     = $('quote-reply-gate');
  const quoteQuoteGate     = $('quote-quote-gate');
  const quoteLinkWrap      = $('quote-link-preview-wrap');

  let quoteImages    = [];
  let quoteLinkEmbed = null;
  let quoteLinkTimer = null;

  function clearQuoteImages() {
    quoteImages.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
    quoteImages = [];
    quoteImgPreview.innerHTML = '';
    quoteImgPreview.hidden = true;
    quoteImgBtn.disabled = false;
  }

  function refreshQuotePreview() {
    quoteImgPreview.innerHTML = '';
    quoteImgPreview.hidden = quoteImages.length === 0;
    quoteImgBtn.disabled = quoteImages.length >= 4;
    quoteImages.forEach((entry, idx) => {
      const item = document.createElement('div');
      item.className = 'compose-image-item';
      const thumb = document.createElement('img');
      thumb.src = entry.previewUrl; thumb.alt = ''; thumb.className = 'compose-image-thumb';
      item.appendChild(thumb);
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button'; removeBtn.className = 'compose-image-remove';
      removeBtn.setAttribute('aria-label', 'Remove image'); removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        URL.revokeObjectURL(entry.previewUrl);
        quoteImages.splice(idx, 1);
        refreshQuotePreview();
      });
      item.appendChild(removeBtn);
      const altInput = document.createElement('textarea');
      altInput.className = 'compose-alt-input'; altInput.placeholder = 'Alt text…';
      altInput.rows = 2; altInput.maxLength = 1000; altInput.value = entry.alt || '';
      altInput.addEventListener('input', () => { entry.alt = altInput.value; });
      item.appendChild(altInput);
      quoteImgPreview.appendChild(item);
    });
  }

  function clearQuoteLinkPreview() {
    quoteLinkEmbed = null;
    quoteLinkWrap.innerHTML = '';
  }

  function renderQuoteLinkPreviewCard(hostname) {
    const { title, description, _thumbUrl } = quoteLinkEmbed;
    quoteLinkWrap.innerHTML = `
      <div class="compose-link-preview">
        ${_thumbUrl ? `<img class="compose-link-preview-thumb" src="${escHtml(_thumbUrl)}" alt="" loading="lazy">` : ''}
        <div class="compose-link-preview-body">
          <input class="compose-link-preview-input compose-link-preview-title"
                 value="${escHtml(title)}" placeholder="Title" maxlength="300" aria-label="Link title">
          <input class="compose-link-preview-input compose-link-preview-desc"
                 value="${escHtml(description)}" placeholder="Description (optional)" maxlength="500" aria-label="Link description">
          <span class="compose-link-preview-host">${escHtml(hostname)}</span>
        </div>
        <button type="button" class="compose-link-preview-dismiss" aria-label="Remove link preview">✕</button>
      </div>
    `;
    quoteLinkWrap.querySelector('.compose-link-preview-title').addEventListener('input', (e) => { quoteLinkEmbed.title = e.target.value; });
    quoteLinkWrap.querySelector('.compose-link-preview-desc').addEventListener('input', (e) => { quoteLinkEmbed.description = e.target.value; });
    quoteLinkWrap.querySelector('.compose-link-preview-dismiss').addEventListener('click', clearQuoteLinkPreview);
  }

  /**
   * Open Graph metadata for a link-preview card, via the allorigins CORS proxy.
   * Returns { embed, hostname } or null. Shared by compose, quote and inline
   * reply (three copies before). Times out — a hung third-party proxy must not
   * leave a preview pending forever.
   */
  async function fetchOgEmbed(url) {
    try {
      const res  = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
                               { signal: AbortSignal.timeout(10000) });
      const data = await res.json();
      if (!data.contents) return null;
      const doc   = new DOMParser().parseFromString(data.contents, 'text/html');
      const getOg = (name) => doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') || '';
      const title = (getOg('og:title') || doc.title || url).trim();
      const desc  = (getOg('og:description') || getOg('description') || '').trim();
      const thumb = getOg('og:image') || getOg('twitter:image') || '';
      let hostname = url;
      try { hostname = new URL(url).hostname.replace(/^www\./, ''); } catch { /* keep url */ }
      // _thumbUrl is uploaded as a blob at submit time (uploadEmbedThumb).
      return { embed: { uri: url, title, description: desc, _thumbUrl: thumb }, hostname };
    } catch {
      return null;   // best-effort: no card is fine
    }
  }

  /** Why a post didn't send, in words: what happened and what to do. */
  function plainPostError(err) {
    const msg = err?.message || '';
    if (/blob too big/i.test(msg) || err?.status === 413) return 'A picture or video is too big. Take it off or pick another, then post again.';
    if (err?.status === 401 || err?.error === 'ExpiredToken') return 'You\u2019re signed out. Sign in again, then retry.';
    if (err?.status === 429) return 'Bluesky wants a short break. Wait a few minutes, then try again.';
    if (err?.status >= 500) return 'Bluesky is having trouble. Try again in a few minutes.';
    if (/failed to fetch|load failed|networkerror/i.test(msg)) return 'Couldn\u2019t reach Bluesky. Check your connection, then try again.';
    if (!msg || /app\.bsky|com\.atproto|\$\.|^(API|Upload) error/.test(msg)) return 'Bluesky didn\u2019t accept that. Change it, then try again.';
    return msg;
  }

  /** Upload an embed's _thumbUrl as a blob so native Bluesky renders a card. Non-fatal. */
  async function uploadEmbedThumb(embed) {
    if (!embed?._thumbUrl) return;
    try {
      const thumbBlob = await (await fetch(embed._thumbUrl, { signal: AbortSignal.timeout(15000) })).blob();
      // A link's picture has the smallest limit of all, and sites serve huge ones.
      const thumbFile = new File([thumbBlob], 'thumb.jpg', { type: thumbBlob.type || 'image/jpeg' });
      embed.thumb = await API.uploadBlob(await resizeImageFile(thumbFile));
    } catch { /* post without a thumbnail */ }
  }

  async function fetchQuoteLinkPreview(url) {
    if (quoteLinkEmbed) return;
    const og = await fetchOgEmbed(url);
    if (!og || quoteLinkEmbed) return;
    quoteLinkEmbed = og.embed;
    renderQuoteLinkPreviewCard(og.hostname);
  }


  function quoteSelectGif(embed) {
    const { uri, gifUrl, thumbUrl, alt } = embed;
    clearQuoteImages();
    clearQuoteVideo();
    quoteLinkEmbed = { uri, title: alt, description: 'ALT: ' + alt, _thumbUrl: thumbUrl || null };
    quoteLinkWrap.innerHTML = `
      <div class="compose-link-preview compose-gif-preview">
        <img class="compose-gif-preview-img" src="${escHtml(gifUrl)}" alt="${escHtml(alt)}">
        <button type="button" class="compose-link-preview-dismiss" aria-label="Remove GIF">✕</button>
      </div>
    `;
    quoteLinkWrap.querySelector('.compose-link-preview-dismiss').addEventListener('click', clearQuoteLinkPreview);
    quoteGifPanel.hidden = true;
  }

  // GIF panel toggle
  quoteGifBtn.addEventListener('click', () => {
    const willOpen = quoteGifPanel.hidden;
    quoteGifPanel.hidden = !willOpen;
    quoteSettingsPanel.hidden = true;
    if (willOpen) quoteGifInput.focus();
  });

  // Settings panel toggle
  quoteSettingsBtn.addEventListener('click', () => {
    quoteSettingsPanel.hidden = !quoteSettingsPanel.hidden;
    quoteGifPanel.hidden = true;
  });

  // GIF search for quote modal
  quoteGifSearchBtn.addEventListener('click', () => {
    const q = quoteGifInput.value.trim();
    if (q) searchKlipyGifs(q, quoteGifGrid, quoteSelectGif);
  });
  quoteGifInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); quoteGifSearchBtn.click(); }
  });

  // Image attachment for quote modal
  quoteImgBtn.addEventListener('click', () => {
    if (quoteImages.length >= 4) return;
    quoteImgInput.click();
  });
  quoteImgInput.addEventListener('change', async () => {
    const files = Array.from(quoteImgInput.files || []);
    const available = 4 - quoteImages.length;
    quoteImgInput.value = '';
    quoteImgBtn.disabled = true;
    quoteImgPreview.hidden = false;
    for (const file of files.slice(0, available)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const resized    = await resizeImageFile(file);
        const previewUrl = URL.createObjectURL(resized);
        quoteImages.push({ file: resized, previewUrl, alt: '' });
        refreshQuotePreview();
      } catch (err) {
        showError(quoteModalError, `Could not process image "${file.name}": ${err.message}`);
      }
    }
    refreshQuotePreview();
  });

  function closeQuoteModal() {
    quoteModal.hidden = true;
    quoteModalPostRef = null;
    clearQuoteImages();
    clearQuoteVideo();
    clearQuoteLinkPreview();
    clearTimeout(quoteLinkTimer);
    quoteGifPanel.hidden = true;
    quoteSettingsPanel.hidden = true;
    if (quoteReplyGate) quoteReplyGate.value = 'everyone';
    if (quoteQuoteGate) quoteQuoteGate.value = 'everyone';
  }

  async function dismissQuoteModal() {
    const uri = quoteModalPostRef?.uri;
    if (quoteModalText.value.trim() || quoteImages.length || quoteVideo) {
      if (!(await confirmDiscard())) return;
      quoteDrafts.delete(uri);
    }
    closeQuoteModal();
  }
  quoteModalClose.addEventListener('click', dismissQuoteModal);
  quoteModalCancel.addEventListener('click', dismissQuoteModal);
  quoteModal.addEventListener('click', (e) => { if (e.target === quoteModal) dismissQuoteModal(); });
  quoteModalText.addEventListener('input', () => {
    if (quoteModalPostRef) quoteDrafts.set(quoteModalPostRef.uri, quoteModalText.value);
  });
  const syncQuoteSubmit = bindSubmitState(quoteModalSubmit,
    () => !!(quoteModalText.value.trim() || quoteImages.length || quoteVideo),
    quoteModal, [$('quote-images-preview'), $('quote-video-preview')].filter(Boolean));

  // M61: attach @mention autocomplete to quote modal textarea
  attachMentionAutocomplete(quoteModalText);

  // Char count + link preview detection for quote textarea
  quoteModalText.addEventListener('input', () => {
    const remaining = 300 - quoteModalText.value.length;
    quoteModalCount.textContent = remaining;
    quoteModalCount.className = 'char-count' +
      (remaining <= 0 ? ' over' : remaining <= 20 ? ' warn' : '');
    clearTimeout(quoteLinkTimer);
    if (quoteLinkEmbed) return;
    const matches = quoteModalText.value.match(/https?:\/\/[^\s]+/g);
    if (!matches) return;
    quoteLinkTimer = setTimeout(() => fetchQuoteLinkPreview(matches[0]), 300);
  });
  quoteModalText.addEventListener('paste', () => {
    if (quoteLinkEmbed) return;
    clearTimeout(quoteLinkTimer);
    quoteLinkTimer = setTimeout(() => {
      const matches = quoteModalText.value.match(/https?:\/\/[^\s]+/g);
      if (matches) fetchQuoteLinkPreview(matches[0]);
    }, 0);
  });

  quoteModalSubmit.addEventListener('click', async () => {
    if (!quoteModalPostRef) return;
    const text = quoteModalText.value.trim();
    if (!text && quoteImages.length === 0 && !quoteVideo) { quoteModalText.focus(); return; }

    quoteModalSubmit.disabled    = true;
    quoteModalSubmit.textContent = 'Posting…';
    quoteModalError.hidden = true;

    try {
      // Upload images if attached
      let uploadedImages = [];
      if (quoteImages.length > 0) {
        quoteModalSubmit.textContent = `Uploading ${quoteImages.length} image${quoteImages.length > 1 ? 's' : ''}…`;
        uploadedImages = await Promise.all(
          quoteImages.map(async ({ file, alt }) => {
            const blob = await API.uploadBlob(file);
            return { blob, alt: alt || '' };
          })
        );
      }

      // M42: upload video if attached (mutually exclusive with images)
      let videoEmbed = null;
      if (quoteVideo && uploadedImages.length === 0) {
        quoteModalSubmit.textContent = 'Uploading video…';
        const altText = $('quote-video-alt')?.value?.trim() || '';
        const videoBlobRef = await API.uploadBlob(quoteVideo.file, quoteVideo.file.type || 'video/mp4');
        videoEmbed = {
          $type: 'app.bsky.embed.video',
          video: videoBlobRef,
          ...(altText ? { alt: altText } : {}),
          ...(quoteVideo.aspectRatio ? { aspectRatio: quoteVideo.aspectRatio } : {}),
        };
        incrementVideoDailyCount();
      }

      // External embed only when no images or video are attached
      const linkEmbed = uploadedImages.length === 0 && !videoEmbed ? quoteLinkEmbed : null;

      // Upload thumbnail for GIF / link previews
      if (linkEmbed?._thumbUrl) {
        quoteModalSubmit.textContent = 'Uploading preview…';
        await uploadEmbedThumb(linkEmbed);
      }

      quoteModalSubmit.textContent = 'Posting…';
      const embedRef = { uri: quoteModalPostRef.uri, cid: quoteModalPostRef.cid };
      const result = await API.createPost(text, null, uploadedImages, embedRef, linkEmbed, videoEmbed, await buildFacets(text));

      // Apply gate records if non-default
      const replyGateVal = quoteReplyGate?.value || 'everyone';
      const quoteGateVal = quoteQuoteGate?.value || 'everyone';
      if (result.uri && (replyGateVal !== 'everyone' || quoteGateVal === 'nobody')) {
        const session  = AUTH.getSession();
        const postRkey = result.uri.split('/').pop();
        if (replyGateVal !== 'everyone') {
          const allow = replyGateVal === 'mentioned'
            ? [{ $type: 'app.bsky.feed.threadgate#mentionRule' }]
            : [{ $type: 'app.bsky.feed.threadgate#followingRule' }];
          await API.putRecord(session.did, 'app.bsky.feed.threadgate', postRkey, {
            $type: 'app.bsky.feed.threadgate', post: result.uri, allow, createdAt: new Date().toISOString(),
          });
        }
        if (quoteGateVal === 'nobody') {
          await API.putRecord(session.did, 'app.bsky.feed.postgate', postRkey, {
            $type: 'app.bsky.feed.postgate', post: result.uri,
            detachedEmbeddingUris: [], embeddingRules: [{ $type: 'app.bsky.feed.postgate#disableRule' }],
            createdAt: new Date().toISOString(),
          });
        }
      }

      quoteDrafts.delete(quoteModalPostRef.uri);
      closeQuoteModal();
      // M51: show in-app success banner with link to new post
      if (result?.uri && ownProfile) {
        quoteSuccessBanner.hidden = false;
        let qTimer = setTimeout(() => { quoteSuccessBanner.hidden = true; }, 4000);
        quotePostLink.onclick = (e) => {
          e.preventDefault();
          clearTimeout(qTimer);
          quoteSuccessBanner.hidden = true;
          openThread(result.uri, result.cid || '', ownProfile.handle);
        };
      } else {
        quoteSuccessBanner.hidden = false;
        setTimeout(() => { quoteSuccessBanner.hidden = true; }, 3000);
      }
    } catch (err) {
      showError(quoteModalError, plainPostError(err));
      quoteModalSubmit.disabled    = false;
      quoteModalSubmit.textContent = 'Quote Post';
    }
  });

  // M51: dismiss quote success banner
  if (quoteSuccessClose) {
    quoteSuccessClose.addEventListener('click', () => { quoteSuccessBanner.hidden = true; });
  }

  /**
   * Build a single post card DOM element.
   * @param {object}  post            - post view object from BlueSky API
   * @param {object}  opts
   * @param {boolean} opts.clickable  - if true, clicking opens thread view
   * @param {boolean} opts.isRoot     - if true, adds thread-root class
   * @param {function} opts.onReply   - callback when reply button clicked
   */
  function buildPostCard(post, opts = {}) {
    const author = post.author || {};
    const record = post.record || {};
    const embed  = post.embed  || {};

    const card = document.createElement('article');
    card.className = 'post-card' +
      (opts.clickable ? ' post-card-clickable' : '') +
      (opts.isRoot    ? ' thread-root' : '');
    card.dataset.uri = post.uri;
    card.dataset.cid = post.cid;
    card.dataset.authorDid = author.did || '';

    // Header
    const ts   = record.createdAt ? formatTimestamp(record.createdAt) : '';
    card.innerHTML = `
      <div class="post-header">
        <img src="${escHtml(author.avatar || window._bskyAvatarFallback)}" alt="" class="post-avatar author-link" loading="lazy" title="View @${escHtml(author.handle || '')}">
        <div class="post-meta author-link" title="View @${escHtml(author.handle || '')}">
          <div class="post-display-name">${escHtml(author.displayName || author.handle || '')}</div>
          <div class="post-handle">@${escHtml(author.handle || '')}</div>
        </div>
        <button type="button" class="post-timestamp" aria-label="Open conversation, posted ${escHtml(ts)}"><time datetime="${escHtml(record.createdAt || '')}">${ts}</time></button>
      </div>
      <p class="post-text">${renderPostText(record.text || '', record.facets)}</p>
    `;

    card.querySelector('.post-timestamp').addEventListener('click', (e) => {
      e.stopPropagation();
      openThread(opts.openUri || post.uri, opts.openCid || post.cid, author.handle);
    });

    // Clicking the avatar or author name opens the profile view
    if (author.handle) {
      card.querySelectorAll('.author-link').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          openProfile(author.handle);
        });
      });
    }

    // Clicking a @mention span opens that user's profile (M33)
    card.querySelectorAll('[data-mention-did]').forEach((mention) => {
      mention.addEventListener('click', (e) => {
        e.stopPropagation();
        const did = mention.dataset.mentionDid;
        if (did) openProfile(did);
      });
      mention.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          const did = mention.dataset.mentionDid;
          if (did) openProfile(did);
        }
      });
    });

    // Embedded media — images, video, external links, and quoted posts
    const embedType = embed.$type;
    if (embedType === 'app.bsky.embed.images#view' && embed.images?.length) {
      card.appendChild(buildImageGrid(embed.images));
    } else if (embedType === 'app.bsky.embed.video#view') {
      card.appendChild(buildVideoEmbed(embed));
    } else if (embedType === 'app.bsky.embed.external#view' && embed.external) {
      // M29: route Tenor/Giphy/GIF URLs to animated <img> instead of link card
      if (isGifExternalEmbed(embed.external)) {
        card.appendChild(buildGifEmbed(embed.external));
      } else {
        const extEl = buildExternalEmbed(embed.external);
        if (extEl) card.appendChild(extEl);
      }
    } else if (embedType === 'app.bsky.embed.record#view') {
      // Pure quote-post (no attached media)
      card.appendChild(buildQuotedPost(embed.record));
    } else if (embedType === 'app.bsky.embed.recordWithMedia#view') {
      // Quoted post with attached media — render media first, then the quoted post
      const media = embed.media || {};
      if (media.$type === 'app.bsky.embed.images#view' && media.images?.length) {
        card.appendChild(buildImageGrid(media.images));
      } else if (media.$type === 'app.bsky.embed.video#view') {
        card.appendChild(buildVideoEmbed(media));
      } else if (media.$type === 'app.bsky.embed.external#view' && media.external) {
        if (isGifExternalEmbed(media.external)) {
          card.appendChild(buildGifEmbed(media.external));
        } else {
          const extEl = buildExternalEmbed(media.external);
          if (extEl) card.appendChild(extEl);
        }
      }
      // embed.record is app.bsky.embed.record#view; its .record is the viewRecord
      if (embed.record?.record) {
        card.appendChild(buildQuotedPost(embed.record.record));
      }
    }

    // Actions row
    const likeCount   = post.likeCount   || 0;
    const repostCount = post.repostCount || 0;
    const replyCount  = post.replyCount  || 0;

    const actions = document.createElement('div');
    actions.className = 'post-actions';
    actions.innerHTML = `
      <button class="action-btn reply-action-btn" aria-label="Reply (${replyCount})">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span class="action-count">${formatCount(replyCount)}</span>
      </button>
      <button class="action-btn repost-action-btn${post.viewer?.repost ? ' reposted' : ''}" aria-label="Repost (${repostCount})" data-uri="${escHtml(post.uri)}" data-cid="${escHtml(post.cid)}" data-repost-uri="${escHtml(post.viewer?.repost || '')}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
        <span class="action-count">${formatCount(repostCount)}</span>
      </button>
      <button class="action-btn like-action-btn${post.viewer?.like ? ' liked' : ''}" aria-label="Like (${likeCount})" data-uri="${escHtml(post.uri)}" data-cid="${escHtml(post.cid)}" data-like-uri="${escHtml(post.viewer?.like || '')}">
        <svg viewBox="0 0 24 24" fill="${post.viewer?.like ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        <span class="action-count">${formatCount(likeCount)}</span>
      </button>
    `;
    // Share / copy-link button
    const shareBtn = document.createElement('button');
    shareBtn.type      = 'button';
    shareBtn.className = 'action-btn share-action-btn';
    shareBtn.setAttribute('aria-label', 'Copy link to post');
    shareBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
    shareBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pageUrl = new URL(window.location.href);
      pageUrl.search = `?view=post&uri=${encodeURIComponent(post.uri)}`;
      navigator.clipboard.writeText(pageUrl.toString()).then(() => {
        shareBtn.setAttribute('aria-label', 'Copied!');
        shareBtn.style.color = 'var(--color-success-text)';
        setTimeout(() => {
          shareBtn.setAttribute('aria-label', 'Copy link to post');
          shareBtn.style.color = '';
        }, 1500);
      }).catch(() => {/* clipboard unavailable — silent */});
    });
    actions.appendChild(shareBtn);

    // Actions menu button (⋯ overflow → report/mute/block)
    const reportBtn = document.createElement('button');
    reportBtn.type      = 'button';
    reportBtn.className = 'action-btn report-action-btn';
    reportBtn.setAttribute('aria-label', 'Post actions');
    reportBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>`;
    reportBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showPostActionsMenu(reportBtn, post, author);
    });
    actions.appendChild(reportBtn);

    card.appendChild(actions);

    // Wire up click to open thread
    // opts.openUri/openCid allow feed items that are replies to navigate to the root
    const targetUri = opts.openUri || post.uri;
    const targetCid = opts.openCid || post.cid;

    if (opts.clickable) {
      makeActivatable(card);
      card.addEventListener('click', (e) => {
        // Hashtag links → trigger search instead of following href="#"
        const hashEl = e.target.closest('[data-hashtag]');
        if (hashEl) {
          e.preventDefault();
          e.stopPropagation();
          triggerSearch(`#${hashEl.dataset.hashtag}`);
          return;
        }
        // Regular links, action buttons, and quoted post cards → let them handle their own events
        if (e.target.closest('a') || e.target.closest('button') || e.target.closest('.quoted-post-card')) return;
        openThread(targetUri, targetCid, author.handle);
      });
    }

    // Reply button → open thread (inline reply available once inside)
    actions.querySelector('.reply-action-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      openThread(targetUri, targetCid, author.handle);
    });

    // Like button — optimistic UI update with rollback on error
    actions.querySelector('.like-action-btn').addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn      = e.currentTarget;
      const uri      = btn.dataset.uri;
      const cid      = btn.dataset.cid;
      const likeUri  = btn.dataset.likeUri;
      const countEl  = btn.querySelector('.action-count');
      const svgEl    = btn.querySelector('svg');
      const isLiked  = btn.classList.contains('liked');
      // Snapshot for rollback
      const prevLikeUri = likeUri;
      const prevCount   = countEl.textContent;

      // Optimistic update
      btn.disabled = true;
      if (isLiked) {
        btn.classList.remove('liked');
        btn.dataset.likeUri = '';
        countEl.textContent = formatCount(Math.max(0, parseFmtCount(prevCount) - 1));
        svgEl.setAttribute('fill', 'none');
      } else {
        btn.classList.add('liked');
        countEl.textContent = formatCount(parseFmtCount(prevCount) + 1);
        svgEl.setAttribute('fill', 'currentColor');
      }

      try {
        if (isLiked && likeUri) {
          await API.unlikePost(likeUri);
        } else if (!isLiked) {
          const result = await API.likePost(uri, cid);
          btn.dataset.likeUri = result.uri || '';
        }
      } catch (err) {
        // Roll back optimistic update
        if (isLiked) {
          btn.classList.add('liked');
          svgEl.setAttribute('fill', 'currentColor');
        } else {
          btn.classList.remove('liked');
          svgEl.setAttribute('fill', 'none');
        }
        btn.dataset.likeUri = prevLikeUri;
        countEl.textContent = prevCount;
        console.error('Like error:', err.message); showBanner('Couldn\'t update like.', true);
      } finally {
        btn.disabled = false;
      }
    });

    // Repost button (M30): show action sheet with Repost / Quote Post options
    actions.querySelector('.repost-action-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      showRepostActionSheet(btn, post);
    });

    // Long-press on repost → show who reposted
    attachLongPress(actions.querySelector('.repost-action-btn'), () => {
      showEngagers('repost', post.uri);
    });

    // Long-press on like → show who liked
    attachLongPress(actions.querySelector('.like-action-btn'), () => {
      showEngagers('like', post.uri);
    });

    return card;
  }

  /* ================================================================
     IMAGE GRID
  ================================================================ */
  function buildImageGrid(images) {
    const capped = images.slice(0, 4);
    const grid   = document.createElement('div');
    grid.className = `post-images count-${capped.length}`;

    // Build a shared lightbox payload for carousel navigation
    const lightboxPayload = capped.map((img) => ({
      src: img.fullsize || img.thumb || '',
      alt: img.alt || '',
    }));

    capped.forEach((img, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'post-image-wrap';
      wrap.setAttribute('role', 'button');
      wrap.setAttribute('tabindex', '0');
      wrap.setAttribute('aria-label', img.alt ? `View image: ${img.alt}` : 'View full-size image');

      const el = document.createElement('img');
      el.src     = img.thumb || img.fullsize || '';
      el.alt     = img.alt   || '';
      el.loading = 'lazy';
      wrap.appendChild(el);

      // Alt text displayed below the image
      if (img.alt) {
        const altEl = document.createElement('span');
        altEl.className   = 'post-image-alt';
        altEl.textContent = img.alt;
        wrap.appendChild(altEl);
      }

      // Click/keyboard → open lightbox carousel starting at this image
      wrap.addEventListener('click', (e) => {
        e.stopPropagation();
        openLightbox(lightboxPayload, idx);
      });
      wrap.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          openLightbox(lightboxPayload, idx);
        }
      });

      grid.appendChild(wrap);
    });

    return grid;
  }

  /* ================================================================
     VIDEO EMBED
  ================================================================ */
  function buildVideoEmbed(videoEmbed) {
    const wrap = document.createElement('div');
    wrap.className = 'post-video-wrap';
    // Prevent native video control clicks from bubbling to the post card click handler
    wrap.addEventListener('click', (e) => e.stopPropagation());

    const src   = videoEmbed.playlist;
    const thumb = videoEmbed.thumbnail;
    if (!src) return wrap;

    // Show thumbnail + play button; activate real player on click
    const poster = document.createElement('div');
    poster.className = 'post-video-poster';
    poster.setAttribute('role', 'button');
    poster.setAttribute('tabindex', '0');
    poster.setAttribute('aria-label', 'Play video');

    if (thumb) {
      const thumbImg = document.createElement('img');
      thumbImg.src     = thumb;
      thumbImg.alt     = videoEmbed.alt || 'Video thumbnail';
      thumbImg.className = 'post-video-thumb';
      thumbImg.loading = 'lazy';
      poster.appendChild(thumbImg);
    }

    const playBtn = document.createElement('div');
    playBtn.className = 'post-video-play-btn';
    playBtn.setAttribute('aria-hidden', 'true');
    playBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" width="32" height="32" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    poster.appendChild(playBtn);

    const showFallback = (reason) => {
      const fallback = document.createElement('p');
      fallback.className = 'post-video-fallback';
      const link = document.createElement('a');
      link.href        = src;
      link.target      = '_blank';
      link.rel         = 'noopener noreferrer';
      link.textContent = reason ? `Watch video ↗ (${reason})` : 'Watch video ↗';
      fallback.appendChild(link);
      wrap.appendChild(fallback);
    };

    const activateVideo = () => {
      poster.remove();
      const video = document.createElement('video');
      video.className   = 'post-video';
      video.controls    = true;
      video.playsInline = true;
      video.muted       = true;  // required for autoplay in Chrome/Firefox
      video.autoplay    = true;
      if (thumb) video.poster = thumb;

      if (typeof Hls !== 'undefined' && Hls.isSupported()) {
        const hls = new Hls({ lowLatencyMode: false, enableWorker: false });
        // Append video to DOM before loading — some browsers require it
        wrap.appendChild(video);
        hls.loadSource(src);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
        hls.on(Hls.Events.ERROR, (event, data) => {
          console.warn('HLS error:', data.type, data.details, data.fatal, src);
          if (data.fatal) {
            hls.destroy();
            video.remove();
            // Map HLS error types to readable labels so users can report them
            const typeLabels = {
              networkError: 'network error — possible CORS block',
              mediaError:   'media error — codec unsupported',
              keySystemError: 'DRM error',
              muxError:     'stream format error',
            };
            showFallback(typeLabels[data.type] || data.details || data.type);
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        // Safari: native HLS
        video.src = src;
        wrap.appendChild(video);
        video.play().catch(() => {});
      } else {
        showFallback();
      }
    };

    poster.addEventListener('click', (e) => { e.stopPropagation(); activateVideo(); });
    poster.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        activateVideo();
      }
    });

    wrap.appendChild(poster);

    if (videoEmbed.alt) {
      const altEl = document.createElement('span');
      altEl.className   = 'post-image-alt';
      altEl.textContent = videoEmbed.alt;
      wrap.appendChild(altEl);
    }

    return wrap;
  }

  /* ================================================================
     GIF EMBED (M29)
  ================================================================ */
  /** Return true if an external embed is an animated GIF from Tenor, Giphy, or Klipy. */
  function isGifExternalEmbed(external) {
    if (!external?.uri) return false;
    try {
      const url  = new URL(external.uri);
      const host = url.hostname;
      // Klipy GIF CDN — the parser-compatible embed uses static.klipy.com/ii/...
      if (host === 'static.klipy.com' && url.pathname.startsWith('/ii/')) return true;
      if (
        host === 'tenor.com'   || host.endsWith('.tenor.com') ||
        host === 'giphy.com'   || host.endsWith('.giphy.com') ||
        host === 'klipy.com'   || host.endsWith('.klipy.com')
      ) return true;
      // Direct .gif URL from any host
      if (url.pathname.toLowerCase().endsWith('.gif')) return true;
    } catch { /* invalid URL */ }
    return false;
  }

  /** Build an <img> element that plays the GIF directly. */
  function buildGifEmbed(external) {
    const wrap = document.createElement('div');
    wrap.className = 'post-gif-wrap';
    let src = external.uri;
    // Strip the Bluesky GIF-parser query (?hh=&ww=&mp4=&webm=) so the CDN serves
    // the raw .gif file cleanly instead of treating the params as part of the path.
    const qIdx = src.indexOf('?');
    if (qIdx !== -1) src = src.slice(0, qIdx);
    // Tenor/Klipy media URLs sometimes end in .mp4 — swap to .gif for animated display
    if ((src.includes('tenor.com') || src.includes('klipy.com')) && src.endsWith('.mp4')) {
      src = src.replace(/\.mp4$/, '.gif');
    }
    const img = document.createElement('img');
    img.src       = src;
    img.alt       = external.title || 'GIF';
    img.className = 'post-gif';
    img.loading   = 'lazy';
    wrap.appendChild(img);
    // Add KLIPY watermark for Klipy-sourced GIFs
    try {
      const host = new URL(external.uri).hostname;
      if (host === 'klipy.com' || host.endsWith('.klipy.com')) {
        const wm = document.createElement('img');
        wm.src       = 'assets/klipy-watermark.svg';
        wm.alt       = '';
        wm.className = 'post-gif-watermark';
        wm.setAttribute('aria-hidden', 'true');
        wrap.appendChild(wm);
      }
    } catch { /* invalid URL — skip watermark */ }
    return wrap;
  }

  /* ================================================================
     EXTERNAL LINK EMBED
  ================================================================ */
  function buildExternalEmbed(external) {
    if (!external?.uri) return null;

    const card = document.createElement('a');
    card.className = 'post-external-card';
    card.href      = safeUrl(external.uri);
    card.target    = '_blank';
    card.rel       = 'noopener noreferrer';

    if (external.thumb) {
      const img = document.createElement('img');
      img.src       = external.thumb;
      img.alt       = '';
      img.className = 'post-external-thumb';
      img.loading   = 'lazy';
      card.appendChild(img);
    }

    const info = document.createElement('div');
    info.className = 'post-external-info';

    if (external.title) {
      const title = document.createElement('div');
      title.className   = 'post-external-title';
      title.textContent = external.title;
      info.appendChild(title);
    }

    if (external.description) {
      const desc = document.createElement('div');
      desc.className   = 'post-external-desc';
      desc.textContent = external.description;
      info.appendChild(desc);
    }

    let hostname = '';
    try { hostname = new URL(external.uri).hostname; } catch { /* invalid URL */ }
    if (hostname) {
      const host = document.createElement('div');
      host.className   = 'post-external-hostname';
      host.textContent = hostname;
      info.appendChild(host);
    }

    card.appendChild(info);
    return card;
  }

  /* ================================================================
     PARENT POST PREVIEW (feed reply context)
  ================================================================ */
  /**
   * Build a compact preview of the parent post for a reply in the feed.
   * Clicking opens the thread from the root post.
   * @param {object} parentPost - PostView of the immediate parent
   * @param {string|null} rootUri - AT URI of the thread root (for navigation)
   * @param {string|null} rootCid
   */
  function buildParentPreview(parentPost, rootUri, rootCid) {
    const wrap = document.createElement('div');
    wrap.className = 'feed-parent-preview';

    // "Replying to" label
    const label = document.createElement('div');
    label.className = 'feed-reply-label';
    label.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
    const labelText = document.createElement('span');
    labelText.textContent = 'Replying to';
    label.appendChild(labelText);
    wrap.appendChild(label);

    // Parent post compact card
    const card = document.createElement('div');
    card.className = 'feed-parent-card';

    const pAuthor = parentPost.author || {};
    const pText   = parentPost.record?.text || '';

    const header = document.createElement('div');
    header.className = 'feed-parent-header';

    if (pAuthor.avatar) {
      const av = document.createElement('img');
      av.src       = pAuthor.avatar;
      av.alt       = '';
      av.className = 'feed-parent-avatar';
      header.appendChild(av);
    }

    const authorName = document.createElement('span');
    authorName.className   = 'feed-parent-author';
    authorName.textContent = pAuthor.displayName || pAuthor.handle || '';
    header.appendChild(authorName);

    const authorHandle = document.createElement('span');
    authorHandle.className   = 'feed-parent-handle';
    authorHandle.textContent = `@${pAuthor.handle || ''}`;
    header.appendChild(authorHandle);

    card.appendChild(header);

    if (pText) {
      const textEl = document.createElement('p');
      textEl.className   = 'feed-parent-text';
      textEl.textContent = pText;
      card.appendChild(textEl);
    }

    // Click opens thread from root (or parent if no root)
    const navUri = rootUri || parentPost.uri;
    const navCid = rootCid || parentPost.cid;
    makeActivatable(card);
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      openThread(navUri, navCid, pAuthor.handle);
    });

    wrap.appendChild(card);
    return wrap;
  }

  /* ================================================================
     QUOTED POST CARD
  ================================================================ */
  /**
   * Build a compact embedded card for a quoted post.
   * @param {object} record - app.bsky.embed.record#viewRecord
   */
  function buildQuotedPost(record) {
    const wrap = document.createElement('div');
    wrap.className = 'quoted-post-card';
    wrap.setAttribute('role', 'button');
    wrap.setAttribute('tabindex', '0');

    if (!record || !record.uri) {
      wrap.textContent = '[Quoted post unavailable]';
      wrap.classList.add('quoted-post-unavailable');
      return wrap;
    }

    const author = record.author || {};
    const value  = record.value  || {};

    // Author row: avatar + display name + handle
    const header = document.createElement('div');
    header.className = 'quoted-post-header';

    const avatar = document.createElement('img');
    setAvatarSrc(avatar, author.avatar);
    avatar.alt       = '';
    avatar.className = 'quoted-post-avatar';
    avatar.loading   = 'lazy';
    header.appendChild(avatar);

    const name = document.createElement('span');
    name.className   = 'quoted-post-author';
    name.textContent = author.displayName || author.handle || '';
    header.appendChild(name);

    const handle = document.createElement('span');
    handle.className   = 'quoted-post-handle';
    handle.textContent = `@${author.handle || ''}`;
    header.appendChild(handle);

    wrap.appendChild(header);

    if (value.text) {
      const text = document.createElement('p');
      text.className = 'quoted-post-text';
      text.textContent = value.text;
      wrap.appendChild(text);
    }

    // Click/keyboard → open THAT post's thread (not the outer post)
    const openQuoted = (e) => {
      e.stopPropagation();
      openThread(record.uri, record.cid, author.handle);
    };
    wrap.addEventListener('click', openQuoted);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openQuoted(e);
      }
    });

    return wrap;
  }

  /* ================================================================
     THREAD VIEW
  ================================================================ */
  async function openThread(uri, cid, handle, opts = {}) {
    showLoading();
    try {
      const data = await API.getPostThread(uri);
      renderThread(data.thread, handle);
      currentThread = {
        rootUri:      uri,
        rootCid:      cid,
        authorHandle: handle,
      };
      // M46: show "← Back to parent thread" breadcrumb when opened via "Continue this thread →"
      const existingCrumb = threadContent.querySelector('.thread-continue-crumb');
      if (existingCrumb) existingCrumb.remove();
      if (opts.fromContinue) {
        const crumb = document.createElement('button');
        crumb.className   = 'btn btn-ghost thread-continue-crumb';
        crumb.textContent = '← Back to the earlier conversation';
        crumb.addEventListener('click', () => history.back());
        threadContent.prepend(crumb);
      }
      // Switch to thread view without adding a second history entry;
      // push the thread state ourselves so Back/Forward knows the URI.
      showView('thread', true);
      if (!opts.fromHistory) {
        const threadUrl = `?view=post&uri=${encodeURIComponent(uri)}&handle=${encodeURIComponent(handle || '')}`;
        pushEntry({ view: 'thread', uri, cid, handle, fromContinue: !!opts.fromContinue }, threadUrl);
      }
    } catch (err) {
      threadContent.innerHTML = `<div class="feed-empty"><p>Couldn’t load this conversation: ${escHtml(err.message)}</p></div>`;
      showView('thread', true);
      if (!opts.fromHistory) {
        const threadUrl = `?view=post&uri=${encodeURIComponent(uri)}&handle=${encodeURIComponent(handle || '')}`;
        pushEntry({ view: 'thread', uri, cid, handle }, threadUrl);
      }
    } finally {
      hideLoading();
    }
  }

  /**
   * Recursively render a thread node returned by getPostThread.
   * @param {object}      node        - thread node ({ post, replies, ... })
   * @param {string}      authorHandle
   * @param {HTMLElement} container   - target container
   * @param {boolean}     isRoot
   * @param {number}      depth       - current nesting level (0 = root)
   */
  function renderThread(node, authorHandle, container, isRoot = true, depth = 0) {
    if (!container) {
      container = threadContent;
      container.innerHTML = '';
    }

    if (!node || !node.post) return;

    const card = buildPostCard(node.post, { isRoot });

    // Make reply button open the inline reply compose box under this card
    const replyBtn = card.querySelector('.reply-action-btn');
    replyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      expandInlineReply(card, node.post);
    }, { capture: true }); // override the existing listener

    container.appendChild(card);

    // Render replies recursively
    if (node.replies && node.replies.length) {
      const replies = node.replies.filter(
        (r) => r.$type !== 'app.bsky.feed.defs#blockedPost' && r.post
      );
      if (!replies.length) return;

      // M46: reduced depth cutoff from 8→5 to prevent horizontal overflow on narrow screens
      if (depth >= 4) {
        const best = replies[0];
        const continueBtn = document.createElement('button');
        continueBtn.className   = 'collapse-toggle continue-thread-btn';
        continueBtn.textContent = 'Continue this conversation →';
        continueBtn.addEventListener('click', () => {
          openThread(best.post.uri, best.post.cid, best.post.author.handle, { fromContinue: true });
        });
        container.appendChild(continueBtn);
        return;
      }

      const group = document.createElement('div');
      group.className = 'reply-group';
      group.dataset.depth = depth + 1;

      // Small circle collapse button positioned on the connector line
      const collapseBtn = document.createElement('button');
      collapseBtn.type      = 'button';
      collapseBtn.className = 'reply-collapse-btn';
      collapseBtn.textContent = '−';
      collapseBtn.setAttribute('aria-label', 'Collapse replies');
      collapseBtn.setAttribute('aria-expanded', 'true');

      // Body wrapper — all reply content lives here for easy hide/show
      const body = document.createElement('div');
      body.className = 'reply-group-body';

      // Expand button shown when the group is collapsed
      const expandBtn = document.createElement('button');
      expandBtn.type      = 'button';
      expandBtn.className = 'reply-expand-btn';
      expandBtn.hidden    = true;

      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const total = body.querySelectorAll('.post-card').length;
        body.hidden         = true;
        collapseBtn.hidden  = true;
        expandBtn.textContent = `↓ ${total} repl${total === 1 ? 'y' : 'ies'}`;
        expandBtn.hidden    = false;
      });

      expandBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        body.hidden        = false;
        collapseBtn.hidden = false;
        expandBtn.hidden   = true;
      });

      group.appendChild(collapseBtn);
      group.appendChild(body);
      group.appendChild(expandBtn);

      // Show up to 5 replies; collapse the rest behind a toggle
      const MAX_VISIBLE = 5;
      replies.slice(0, MAX_VISIBLE).forEach((reply) => {
        renderThread(reply, authorHandle, body, false, depth + 1);
      });

      if (replies.length > MAX_VISIBLE) {
        const remaining = replies.length - MAX_VISIBLE;
        const toggle = document.createElement('button');
        toggle.className   = 'collapse-toggle show-more-replies';
        toggle.textContent = `Show ${remaining} more repl${remaining === 1 ? 'y' : 'ies'}`;
        const revealReplies = () => {
          replies.slice(MAX_VISIBLE).forEach((reply) => {
            renderThread(reply, authorHandle, body, false, depth + 1);
          });
          toggle.remove();
        };
        toggle.addEventListener('click', revealReplies);
        // M50: auto-reveal when the toggle button nears the viewport (200px pre-trigger)
        const showMoreObserver = new IntersectionObserver((entries, obs) => {
          if (entries[0].isIntersecting) { obs.disconnect(); revealReplies(); }
        }, { rootMargin: '0px 0px 200px 0px', threshold: 0 });
        showMoreObserver.observe(toggle);
        body.appendChild(toggle);
      }

      container.appendChild(group);
    }
  }

  /* ================================================================
     M61 — @MENTION AUTOCOMPLETE
  ================================================================ */
  /**
   * Attach @mention autocomplete to any compose textarea.
   *
   * While typing, if the cursor is immediately after "@word", a dropdown of
   * matching Bluesky users is shown.  Selecting one inserts their handle.
   * Escape, blur, or clicking away dismisses the dropdown.
   *
   * @param {HTMLTextAreaElement} textarea - the textarea to augment
   */
  function attachMentionAutocomplete(textarea) {
    let dropdown = null;
    let debounceTimer = null;
    let activeIdx = -1;
    let lastQuery = '';

    function closeDropdown() {
      dropdown?.remove();
      dropdown = null;
      activeIdx = -1;
      lastQuery = '';
    }

    function getActiveMentionQuery() {
      const val  = textarea.value;
      const pos  = textarea.selectionStart;
      // Walk backwards from cursor to find the start of a @word
      let i = pos - 1;
      while (i >= 0 && val[i] !== '@' && val[i] !== ' ' && val[i] !== '\n') i--;
      if (i < 0 || val[i] !== '@') return null;
      // Make sure @ is not inside an existing handle (preceded by a letter)
      if (i > 0 && /\w/.test(val[i - 1])) return null;
      const query = val.slice(i + 1, pos);
      if (!query.length) return null;
      return { query, atStart: i, wordEnd: pos };
    }

    function showDropdown(items, atStart, wordEnd) {
      closeDropdown();
      if (!items.length) return;

      dropdown = document.createElement('div');
      dropdown.className = 'mention-dropdown';

      items.forEach((actor, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mention-item';
        btn.innerHTML = `
          <img class="mention-avatar" src="${escHtml(actor.avatar || '')}" alt="" loading="lazy">
          <span class="mention-name">${escHtml(actor.displayName || actor.handle || '')}</span>
          <span class="mention-handle">@${escHtml(actor.handle || '')}</span>
        `;
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault(); // don't blur textarea
          insertHandle(actor.handle, atStart, wordEnd);
        });
        dropdown.appendChild(btn);
      });

      // Position below textarea
      const rect = textarea.getBoundingClientRect();
      dropdown.style.top  = `${rect.bottom + window.scrollY + 4}px`;
      dropdown.style.left = `${rect.left  + window.scrollX}px`;
      document.body.appendChild(dropdown);
      setActive(0);
    }

    function setActive(idx) {
      if (!dropdown) return;
      const items = dropdown.querySelectorAll('.mention-item');
      items.forEach((el, i) => el.classList.toggle('mention-item-active', i === idx));
      activeIdx = idx;
    }

    function insertHandle(handle, atStart, wordEnd) {
      const val  = textarea.value;
      const insert = handle + ' ';
      textarea.value = val.slice(0, atStart + 1) + insert + val.slice(wordEnd);
      textarea.selectionStart = textarea.selectionEnd = atStart + 1 + insert.length;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      closeDropdown();
      textarea.focus();
    }

    textarea.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const match = getActiveMentionQuery();
      if (!match) { closeDropdown(); return; }
      if (match.query === lastQuery) return;
      lastQuery = match.query;
      debounceTimer = setTimeout(async () => {
        try {
          const result = await API.searchActors(match.query, 5);
          const actors = result?.actors || [];
          const fresh = getActiveMentionQuery();
          if (!fresh || fresh.query !== match.query) return; // cursor moved
          showDropdown(actors, fresh.atStart, fresh.wordEnd);
        } catch { /* non-fatal */ }
      }, 300);
    });

    textarea.addEventListener('keydown', (e) => {
      if (!dropdown) return;
      const items = dropdown.querySelectorAll('.mention-item');
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive(Math.min(activeIdx + 1, items.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(Math.max(activeIdx - 1, 0));
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        if (activeIdx >= 0) {
          e.preventDefault();
          items[activeIdx]?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        }
      } else if (e.key === 'Escape') {
        e.preventDefault(); // closes the suggestions, not the draft
        closeDropdown();
      }
    });

    textarea.addEventListener('blur', () => {
      // Small delay so mousedown on dropdown item fires first
      setTimeout(closeDropdown, 150);
    });
  }

  /* ================================================================
     INLINE REPLY COMPOSE (M9)
  ================================================================ */
  /** The conversation a reply to `post` belongs to. */
  function replyRootFor(post) {
    const root = post.record?.reply?.root;
    return root?.uri && root?.cid ? { uri: root.uri, cid: root.cid } : { uri: post.uri, cid: post.cid };
  }

  /**
   * Expand an inline reply compose box directly after `postCard`.
   * Calling again on the same card toggles it closed.
   *
   * @param {HTMLElement} postCard  - the post card element to reply to
   * @param {object}      post      - the AT Protocol PostView being replied to
   */
  function expandInlineReply(postCard, post, onSuccess = null) {
    // Close any existing inline reply box
    const existing = document.querySelector('.inline-reply-box');
    if (existing) {
      const samePost = existing.dataset.replyTo === post.uri;
      existing.remove();
      if (samePost) return; // toggle closed if same card clicked again
    }

    const effectiveRoot = replyRootFor(post);

    const author = post.author || {};
    const record = post.record || {};
    const text   = record.text || '';

    // ---- Per-instance compose state ----
    let replyImages      = [];   // [{ file, previewUrl, altText }]
    let replyGifEmbed    = null; // { uri, title, description, _thumbUrl }
    let replyLinkEmbed   = null; // { uri, title, description, _thumbUrl } — link preview card
    let replyLinkTimer   = null;
    let replyVideo       = null; // { file, objectUrl, duration, altText }

    const box = document.createElement('div');
    box.className     = 'inline-reply-box';
    box.dataset.replyTo = post.uri;

    // ---- Mini quote of the parent post ----
    const quoteEl = document.createElement('div');
    quoteEl.className = 'inline-reply-quote';
    const quoteAv = document.createElement('img');
    setAvatarSrc(quoteAv, author.avatar);
    quoteAv.alt = '';
    quoteAv.className = 'inline-reply-quote-avatar';
    quoteEl.appendChild(quoteAv);
    const quoteContent = document.createElement('div');
    quoteContent.className = 'inline-reply-quote-content';
    const quoteAuthor = document.createElement('span');
    quoteAuthor.className   = 'inline-reply-quote-author';
    quoteAuthor.textContent = `@${author.handle || ''}`;
    const quoteSnippet = text.length > 120 ? text.slice(0, 120) + '…' : text;
    quoteContent.appendChild(quoteAuthor);
    quoteContent.appendChild(document.createTextNode(' · ' + quoteSnippet));
    quoteEl.appendChild(quoteContent);
    box.appendChild(quoteEl);

    // ---- Compose row ----
    const composeEl = document.createElement('div');
    composeEl.className = 'inline-reply-compose';
    const myAv = document.createElement('img');
    setAvatarSrc(myAv, ownProfile?.avatar);
    myAv.alt = '';
    myAv.className = 'inline-reply-user-avatar';
    composeEl.appendChild(myAv);

    const body = document.createElement('div');
    body.className = 'inline-reply-body';

    // Textarea
    const textarea = document.createElement('textarea');
    textarea.className   = 'compose-textarea inline-reply-textarea';
    textarea.placeholder = `Reply to @${author.handle || ''}…`;
    textarea.maxLength   = 300;
    textarea.rows        = 3;
    textarea.setAttribute('aria-label', 'Reply text');
    textarea.setAttribute('autocorrect', 'on');
    textarea.setAttribute('autocapitalize', 'sentences');
    textarea.setAttribute('spellcheck', 'true');
    attachMentionAutocomplete(textarea);
    textarea.value = replyDrafts.get(post.uri) || '';
    textarea.addEventListener('input', () => replyDrafts.set(post.uri, textarea.value));
    body.appendChild(textarea);

    // Image preview area
    const imgPreviewEl = document.createElement('div');
    imgPreviewEl.className = 'compose-images-preview';
    imgPreviewEl.hidden = true;
    body.appendChild(imgPreviewEl);

    // Video preview area
    const videoPreviewEl = document.createElement('div');
    videoPreviewEl.className = 'compose-video-preview';
    videoPreviewEl.hidden = true;
    videoPreviewEl.innerHTML = `
      <div class="compose-video-preview-inner">
        <video class="compose-video-player" muted playsinline preload="metadata"></video>
        <button type="button" class="compose-video-remove-btn" aria-label="Remove video">✕</button>
      </div>
      <div class="compose-video-meta">
        <span class="compose-video-name"></span>
        <span class="compose-video-dur"></span>
      </div>
      <input type="text" class="compose-alt-input" placeholder="Video alt text (optional)">`;
    body.appendChild(videoPreviewEl);
    const videoPlayer  = videoPreviewEl.querySelector('.compose-video-player');
    const videoRemove  = videoPreviewEl.querySelector('.compose-video-remove-btn');
    const videoNameEl  = videoPreviewEl.querySelector('.compose-video-name');
    const videoDurEl   = videoPreviewEl.querySelector('.compose-video-dur');
    const videoAltEl   = videoPreviewEl.querySelector('.compose-alt-input');

    // GIF preview area
    const gifPreviewEl = document.createElement('div');
    gifPreviewEl.className = 'inline-reply-gif-preview';
    gifPreviewEl.hidden = true;
    body.appendChild(gifPreviewEl);

    // Link preview card area
    const linkPreviewEl = document.createElement('div');
    linkPreviewEl.className = 'compose-link-preview-wrap';
    body.appendChild(linkPreviewEl);

    // GIF picker panel
    const gifPanel = document.createElement('div');
    gifPanel.className = 'compose-gif-panel';
    gifPanel.hidden    = true;
    gifPanel.innerHTML = `
      <div class="compose-gif-search-row">
        <input type="search" class="compose-gif-input" placeholder="Search KLIPY…" autocomplete="off" spellcheck="false">
        <button type="button" class="btn btn-ghost">Search</button>
        <a href="https://klipy.com" target="_blank" rel="noopener noreferrer" class="klipy-attribution" aria-label="Powered by KLIPY">
          <img src="assets/klipy-powered-by.svg" alt="Powered by KLIPY" class="klipy-attribution-logo">
        </a>
      </div>
      <div class="compose-gif-grid"><p class="compose-gif-empty">Type above to search for GIFs</p></div>`;
    // gifPanel is NOT appended to body here — it gets appended directly to box
    // after composeEl so it spans the full reply box width (including avatar column)
    const gifInput     = gifPanel.querySelector('.compose-gif-input');
    const gifSearchBtn = gifPanel.querySelector('.btn');
    const gifGrid      = gifPanel.querySelector('.compose-gif-grid');

    // ---- Toolbar row (image / video / GIF buttons) ----
    const toolbarEl = document.createElement('div');
    toolbarEl.className = 'inline-reply-toolbar-row';

    // Hidden file inputs
    const imgFileInput = document.createElement('input');
    imgFileInput.type     = 'file';
    imgFileInput.accept   = 'image/jpeg,image/png,image/webp,image/gif';
    imgFileInput.multiple = true;
    imgFileInput.hidden   = true;
    imgFileInput.setAttribute('aria-hidden', 'true');

    const videoFileInput = document.createElement('input');
    videoFileInput.type   = 'file';
    videoFileInput.accept = 'video/mp4,video/webm,video/quicktime';
    videoFileInput.hidden = true;
    videoFileInput.setAttribute('aria-hidden', 'true');

    const imgBtn = document.createElement('button');
    imgBtn.type      = 'button';
    imgBtn.className = 'compose-attach-btn';
    imgBtn.title     = 'Attach images (up to 4)';
    imgBtn.setAttribute('aria-label', 'Attach images');
    imgBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;

    const videoBtn = document.createElement('button');
    videoBtn.type      = 'button';
    videoBtn.className = 'compose-attach-btn';
    videoBtn.title     = 'Attach video (MP4/WebM, max 3 min, 50 MB)';
    videoBtn.setAttribute('aria-label', 'Attach video');
    videoBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><rect x="2" y="7" width="15" height="10" rx="2" ry="2"/><polygon points="22 7 16 12 22 17 22 7"/></svg>`;

    const gifBtn = document.createElement('button');
    gifBtn.type      = 'button';
    gifBtn.className = 'compose-attach-btn';
    gifBtn.title     = 'Search GIFs';
    gifBtn.setAttribute('aria-label', 'Add GIF');
    gifBtn.innerHTML = `<span style="font-size:0.8rem;font-weight:700;letter-spacing:-0.5px">GIF</span>`;

    toolbarEl.appendChild(imgFileInput);
    toolbarEl.appendChild(videoFileInput);
    toolbarEl.appendChild(imgBtn);
    toolbarEl.appendChild(videoBtn);
    toolbarEl.appendChild(gifBtn);
    body.appendChild(toolbarEl);

    // ---- Footer row (char count + cancel + reply) ----
    const footer = document.createElement('div');
    footer.className = 'inline-reply-footer';

    const countSpan = document.createElement('span');
    countSpan.className   = 'char-count';
    countSpan.textContent = '300';

    const errorEl = document.createElement('div');
    errorEl.className = 'inline-reply-error';
    errorEl.hidden    = true;
    errorEl.setAttribute('role', 'alert');

    const cancelBtn = document.createElement('button');
    cancelBtn.type        = 'button';
    cancelBtn.className   = 'btn btn-ghost';
    cancelBtn.textContent = 'Cancel';

    const submitBtn = document.createElement('button');
    submitBtn.type        = 'button';
    submitBtn.className   = 'btn btn-primary';
    submitBtn.textContent = 'Reply';

    footer.appendChild(errorEl);
    footer.appendChild(countSpan);
    footer.appendChild(cancelBtn);
    footer.appendChild(submitBtn);
    body.appendChild(footer);

    composeEl.appendChild(body);
    box.appendChild(composeEl);
    box.appendChild(gifPanel); // full-width — spans under avatar column

    // Insert inline after the post card
    postCard.insertAdjacentElement('afterend', box);
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    textarea.focus();

    // ---- Helpers ----

    function refreshImgPreview() {
      imgPreviewEl.innerHTML = '';
      imgPreviewEl.hidden    = replyImages.length === 0;
      imgBtn.disabled        = replyImages.length >= 4;
      replyImages.forEach((entry, idx) => {
        const item = document.createElement('div');
        item.className = 'compose-image-item';
        const thumb = document.createElement('img');
        thumb.src = entry.previewUrl; thumb.alt = ''; thumb.className = 'compose-image-thumb';
        item.appendChild(thumb);
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button'; removeBtn.className = 'compose-image-remove';
        removeBtn.setAttribute('aria-label', 'Remove image'); removeBtn.textContent = '×';
        removeBtn.addEventListener('click', () => {
          URL.revokeObjectURL(entry.previewUrl);
          replyImages.splice(idx, 1);
          refreshImgPreview();
        });
        item.appendChild(removeBtn);
        const altInput = document.createElement('input');
        altInput.type = 'text'; altInput.className = 'compose-alt-input';
        altInput.placeholder = 'Alt text (optional)'; altInput.value = entry.altText || '';
        altInput.addEventListener('input', () => { entry.altText = altInput.value; });
        item.appendChild(altInput);
        imgPreviewEl.appendChild(item);
      });
    }

    function clearReplyVideo() {
      if (replyVideo?.objectUrl) URL.revokeObjectURL(replyVideo.objectUrl);
      replyVideo = null;
      videoPreviewEl.hidden = true;
      videoPlayer.pause(); videoPlayer.src = '';
      videoBtn.disabled = false;
    }

    function clearGifEmbed() {
      replyGifEmbed = null;
      gifPreviewEl.innerHTML = ''; gifPreviewEl.hidden = true;
    }

    function clearReplyLinkPreview() {
      replyLinkEmbed = null;
      clearTimeout(replyLinkTimer);
      linkPreviewEl.innerHTML = '';
    }

    function renderReplyLinkPreviewCard(hostname) {
      const { title, description, _thumbUrl } = replyLinkEmbed;
      linkPreviewEl.innerHTML = `
        <div class="compose-link-preview">
          ${_thumbUrl ? `
            <div style="position:relative;">
              <img class="compose-link-preview-thumb" src="${escHtml(_thumbUrl)}" alt="" loading="lazy">
              <button type="button" class="compose-link-preview-change-thumb" title="Change thumbnail"
                      style="position:absolute;bottom:6px;right:6px;background:rgba(0,0,0,0.5);color:#fff;border:none;border-radius:4px;font-size:11px;padding:2px 6px;cursor:pointer;">
                Change
              </button>
            </div>` : `
            <button type="button" class="compose-link-preview-change-thumb" title="Set thumbnail"
                    style="display:block;width:100%;padding:8px;background:none;border:none;color:var(--color-accent-text);font-size:0.8rem;cursor:pointer;text-align:left;">
              + Set thumbnail image
            </button>`}
          <div class="compose-link-preview-body">
            <input class="compose-link-preview-input compose-link-preview-title"
                   value="${escHtml(title)}" placeholder="Title" maxlength="300" aria-label="Link title">
            <input class="compose-link-preview-input compose-link-preview-desc"
                   value="${escHtml(description)}" placeholder="Description (optional)" maxlength="500" aria-label="Link description">
            <span class="compose-link-preview-host">${escHtml(hostname)}</span>
          </div>
          <button type="button" class="compose-link-preview-dismiss" aria-label="Remove link preview">✕</button>
        </div>
      `;
      linkPreviewEl.querySelector('.compose-link-preview-title').addEventListener('input', (e) => { replyLinkEmbed.title = e.target.value; });
      linkPreviewEl.querySelector('.compose-link-preview-desc').addEventListener('input', (e) => { replyLinkEmbed.description = e.target.value; });
      linkPreviewEl.querySelector('.compose-link-preview-dismiss').addEventListener('click', clearReplyLinkPreview);
      linkPreviewEl.querySelector('.compose-link-preview-change-thumb')?.addEventListener('click', () => {
        const newUrl = prompt('Enter image URL for thumbnail:', replyLinkEmbed._thumbUrl || '');
        if (newUrl !== null) { replyLinkEmbed._thumbUrl = newUrl.trim() || null; renderReplyLinkPreviewCard(hostname); }
      });
    }

    async function fetchReplyLinkPreview(url) {
      if (replyLinkEmbed || replyGifEmbed) return;
      const og = await fetchOgEmbed(url);
      if (!og || replyLinkEmbed || replyGifEmbed) return;
      replyLinkEmbed = og.embed;
      renderReplyLinkPreviewCard(og.hostname);
    }


    function selectGifEmbed(embed) {
      const { uri, gifUrl, thumbUrl, alt } = embed;
      replyImages.forEach((img) => { try { URL.revokeObjectURL(img.previewUrl); } catch {} });
      replyImages = [];
      refreshImgPreview();
      clearReplyVideo();
      clearReplyLinkPreview();
      replyGifEmbed = { uri, title: alt, description: 'ALT: ' + alt, _thumbUrl: thumbUrl || null };
      gifPanel.hidden = true;
      gifPreviewEl.innerHTML = `
        <div class="compose-link-preview compose-gif-preview">
          <img class="compose-gif-preview-img" src="${escHtml(gifUrl)}" alt="${escHtml(alt)}">
          <button type="button" class="compose-link-preview-dismiss" aria-label="Remove GIF">✕</button>
        </div>`;
      gifPreviewEl.hidden = false;
      gifPreviewEl.querySelector('.compose-link-preview-dismiss').addEventListener('click', clearGifEmbed);
    }

    // ---- Event handlers ----

    textarea.addEventListener('input', () => {
      const rem = 300 - textarea.value.length;
      countSpan.textContent = rem;
      countSpan.style.color = rem < 20 ? 'var(--color-error-text)' : '';
      clearTimeout(replyLinkTimer);
      if (replyLinkEmbed || replyGifEmbed) return;
      const matches = textarea.value.match(/https?:\/\/[^\s]+/g);
      if (!matches) return;
      replyLinkTimer = setTimeout(() => fetchReplyLinkPreview(matches[0]), 300);
    });
    textarea.addEventListener('paste', () => {
      if (replyLinkEmbed || replyGifEmbed) return;
      clearTimeout(replyLinkTimer);
      replyLinkTimer = setTimeout(() => {
        const matches = textarea.value.match(/https?:\/\/[^\s]+/g);
        if (matches) fetchReplyLinkPreview(matches[0]);
      }, 0);
    });

    imgBtn.addEventListener('click', () => {
      if (replyImages.length >= 4 || replyGifEmbed || replyVideo) return;
      imgFileInput.value = ''; imgFileInput.click();
    });

    imgFileInput.addEventListener('change', async () => {
      const files = [...(imgFileInput.files || [])].slice(0, 4 - replyImages.length);
      imgFileInput.value = '';
      for (const file of files) {
        if (replyImages.length >= 4) break;
        if (!file.type.startsWith('image/')) continue;
        let processed = file;
        if (file.size > 950_000) { try { processed = await resizeImageFile(file); } catch { continue; } }
        replyImages.push({ file: processed, previewUrl: URL.createObjectURL(processed), altText: '' });
        clearGifEmbed();
      }
      refreshImgPreview();
    });

    videoBtn.addEventListener('click', () => {
      if (replyVideo) return;
      videoFileInput.value = ''; videoFileInput.click();
    });

    videoFileInput.addEventListener('change', async () => {
      const file = videoFileInput.files?.[0];
      videoFileInput.value = '';
      if (!file) return;
      const { video, error } = await validateAndLoadVideo(file);
      if (error) { errorEl.textContent = error; errorEl.hidden = false; return; }
      replyImages.forEach((img) => { try { URL.revokeObjectURL(img.previewUrl); } catch {} });
      replyImages = []; refreshImgPreview();
      clearGifEmbed();
      replyVideo = video;
      videoPlayer.src = video.objectUrl; videoPlayer.load();
      if (videoNameEl) videoNameEl.textContent = file.name;
      if (videoDurEl)  videoDurEl.textContent  = video.duration != null ? `${Math.round(video.duration)}s` : '';
      videoPreviewEl.hidden = false;
      videoBtn.disabled = true;
      imgBtn.disabled   = true;
    });

    videoRemove.addEventListener('click', () => {
      clearReplyVideo();
      imgBtn.disabled = false;
    });

    gifBtn.addEventListener('click', () => {
      gifPanel.hidden = !gifPanel.hidden;
      if (!gifPanel.hidden) gifInput.focus();
    });
    gifSearchBtn.addEventListener('click', () => {
      const q = gifInput.value.trim();
      if (q) searchKlipyGifs(q, gifGrid, selectGifEmbed);
    });
    gifInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); gifSearchBtn.click(); }
    });

    function cleanup() {
      replyImages.forEach((img) => { try { URL.revokeObjectURL(img.previewUrl); } catch {} });
      if (replyVideo?.objectUrl) URL.revokeObjectURL(replyVideo.objectUrl);
      clearTimeout(replyLinkTimer);
    }

    async function dismiss() {
      if (textarea.value.trim() || replyImages.length || replyGifEmbed || replyVideo) {
        if (!(await confirmDiscard())) return;
        replyDrafts.delete(post.uri);
      }
      cleanup(); box.remove();
    }
    cancelBtn.addEventListener('click', dismiss);
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      dismiss();
    });
    const syncReplySubmit = bindSubmitState(submitBtn,
      () => !!(textarea.value.trim() || replyImages.length || replyGifEmbed || replyVideo),
      box, [imgPreviewEl, videoPreviewEl, gifPreviewEl]);

    submitBtn.addEventListener('click', async () => {
      const replyText = textarea.value.trim();
      if (!replyText && replyImages.length === 0 && !replyGifEmbed && !replyVideo) return;

      errorEl.hidden        = true;
      submitBtn.disabled    = true;
      submitBtn.textContent = 'Posting…';

      const replyRef = {
        root:   { uri: effectiveRoot.uri, cid: effectiveRoot.cid },
        parent: { uri: post.uri,          cid: post.cid },
      };

      try {
        let uploadedImages = [];
        if (replyImages.length > 0) {
          uploadedImages = await Promise.all(
            replyImages.map(async (img) => ({ blob: await API.uploadBlob(img.file), alt: img.altText || '' }))
          );
        }

        let videoEmbed = null;
        if (replyVideo) {
          const videoBlobRef = await API.uploadBlob(replyVideo.file, replyVideo.file.type || 'video/mp4');
          videoEmbed = {
            $type: 'app.bsky.embed.video',
            video: videoBlobRef,
            alt:   videoAltEl?.value.trim() || '',
          };
          if (replyVideo.aspectRatio) videoEmbed.aspectRatio    = replyVideo.aspectRatio;
        }

        // Use GIF embed or link preview card as the external embed (mutually exclusive)
        let externalEmbed = null;
        const embedSource = replyGifEmbed || (uploadedImages.length === 0 && !videoEmbed ? replyLinkEmbed : null);
        if (embedSource) {
          externalEmbed = { ...embedSource };
          await uploadEmbedThumb(externalEmbed);
        }

        await API.createPost(replyText, replyRef, uploadedImages, null, externalEmbed, videoEmbed, await buildFacets(replyText));
        replyDrafts.delete(post.uri);
        cleanup(); box.remove();
        if (onSuccess) {
          onSuccess();
        } else {
          showLoading();
          const data = await API.getPostThread(currentThread?.rootUri || effectiveRoot.uri);
          renderThread(data.thread, currentThread?.authorHandle || '');
        }
      } catch (err) {
        errorEl.textContent   = plainPostError(err);
        errorEl.hidden        = false;
        submitBtn.textContent = 'Reply';
        syncReplySubmit();
      } finally {
        hideLoading();
      }
    });
  }

  /* ================================================================
     COMPOSE — IMAGE ATTACHMENT
  ================================================================ */
  /** Clear all pending compose images and hide the preview area. */
  function clearComposeImages() {
    composeImages.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
    composeImages = [];
    composeImagesPreview.innerHTML = '';
    composeImagesPreview.hidden = true;
    composeImgBtn.disabled = false;
  }

  /** Re-render the compose image preview grid from composeImages state. */
  function refreshComposePreview() {
    composeImagesPreview.innerHTML = '';
    composeImagesPreview.hidden = composeImages.length === 0;
    composeImgBtn.disabled = composeImages.length >= 4;

    composeImages.forEach((entry, idx) => {
      const item = document.createElement('div');
      item.className = 'compose-image-item';

      const thumb = document.createElement('img');
      thumb.src       = entry.previewUrl;
      thumb.alt       = '';
      thumb.className = 'compose-image-thumb';
      item.appendChild(thumb);

      const removeBtn = document.createElement('button');
      removeBtn.type      = 'button';
      removeBtn.className = 'compose-image-remove';
      removeBtn.setAttribute('aria-label', 'Remove image');
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        URL.revokeObjectURL(entry.previewUrl);
        composeImages.splice(idx, 1);
        refreshComposePreview();
      });
      item.appendChild(removeBtn);

      const altInput = document.createElement('textarea');
      altInput.className   = 'compose-alt-input';
      altInput.placeholder = 'Alt text (describe image)…';
      altInput.rows        = 2;
      altInput.maxLength   = 1000;
      altInput.value       = entry.alt || '';
      altInput.addEventListener('input', () => { entry.alt = altInput.value; });
      item.appendChild(altInput);

      composeImagesPreview.appendChild(item);
    });
  }

  /* ================================================================
     M42 — VIDEO UPLOAD HELPERS
  ================================================================ */

  function getVideoDailyCount() {
    try {
      const stored = JSON.parse(localStorage.getItem(VIDEO_DAILY_KEY) || 'null');
      const today  = new Date().toISOString().slice(0, 10);
      if (stored?.date === today) return stored.count || 0;
    } catch {}
    return 0;
  }

  function incrementVideoDailyCount() {
    const today = new Date().toISOString().slice(0, 10);
    const count = getVideoDailyCount() + 1;
    localStorage.setItem(VIDEO_DAILY_KEY, JSON.stringify({ date: today, count }));
  }

  /** Clear compose video state and hide the preview element. */
  function clearComposeVideo() {
    if (composeVideo?.objectUrl) URL.revokeObjectURL(composeVideo.objectUrl);
    composeVideo = null;
    const wrap = $('compose-video-preview');
    if (wrap) wrap.hidden = true;
    const player = $('compose-video-player');
    if (player) { player.pause(); player.src = ''; }
    const videoBtnEl = $('compose-video-btn');
    if (videoBtnEl) videoBtnEl.disabled = false;
  }

  /** Render the compose video preview given current composeVideo state. */
  function renderComposeVideoPreview() {
    const wrap   = $('compose-video-preview');
    const player = $('compose-video-player');
    const name   = $('compose-video-name');
    const dur    = $('compose-video-dur');
    const removeBtn = $('compose-video-remove');
    if (!wrap || !player) return;

    if (!composeVideo) { wrap.hidden = true; return; }

    player.src  = composeVideo.objectUrl;
    player.load();
    if (name) name.textContent = composeVideo.file.name;
    if (dur)  dur.textContent  = composeVideo.duration != null
      ? `${Math.floor(composeVideo.duration)}s`
      : '';
    wrap.hidden = false;

    if (removeBtn) {
      removeBtn.onclick = () => {
        clearComposeVideo();
        composeImgBtn.disabled = false;
      };
    }
  }

  /** Clear quote modal video state and hide the preview element. */
  function clearQuoteVideo() {
    if (quoteVideo?.objectUrl) URL.revokeObjectURL(quoteVideo.objectUrl);
    quoteVideo = null;
    const wrap = $('quote-video-preview');
    if (wrap) wrap.hidden = true;
    const player = $('quote-video-player');
    if (player) { player.pause(); player.src = ''; }
    const videoBtnEl = $('quote-video-btn');
    if (videoBtnEl) videoBtnEl.disabled = false;
  }

  /** Render the quote video preview given current quoteVideo state. */
  function renderQuoteVideoPreview() {
    const wrap   = $('quote-video-preview');
    const player = $('quote-video-player');
    const name   = $('quote-video-name');
    const dur    = $('quote-video-dur');
    const removeBtn = $('quote-video-remove');
    if (!wrap || !player) return;

    if (!quoteVideo) { wrap.hidden = true; return; }

    player.src  = quoteVideo.objectUrl;
    player.load();
    if (name) name.textContent = quoteVideo.file.name;
    if (dur)  dur.textContent  = quoteVideo.duration != null
      ? `${Math.floor(quoteVideo.duration)}s`
      : '';
    wrap.hidden = false;

    if (removeBtn) {
      removeBtn.onclick = () => clearQuoteVideo();
    }
  }

  /**
   * Validate a chosen video file and populate the given state object.
   * Returns an error string on failure, or null on success.
   * @param {File} file
   * @returns {Promise<{video: object, error: string|null}>}
   */
  async function validateAndLoadVideo(file) {
    const MAX_BYTES = 50 * 1024 * 1024; // 50 MB
    const MAX_SECS  = 180;              // 3 minutes

    if (!file.type.startsWith('video/')) {
      return { video: null, error: 'Please choose a video file.' };
    }
    if (file.size > MAX_BYTES) {
      return { video: null, error: `Video is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum is 50 MB.` };
    }
    if (getVideoDailyCount() >= DAILY_VIDEO_LIMIT) {
      return { video: null, error: `You have reached the daily video limit of ${DAILY_VIDEO_LIMIT} uploads. Try again tomorrow.` };
    }

    const objectUrl = URL.createObjectURL(file);
    const duration  = await new Promise((resolve) => {
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      vid.onloadedmetadata = () => {
        URL.revokeObjectURL(vid.src);
        resolve(vid.duration);
      };
      vid.onerror = () => { URL.revokeObjectURL(vid.src); resolve(null); };
      vid.src = objectUrl;
    });

    if (duration != null && duration > MAX_SECS) {
      URL.revokeObjectURL(objectUrl);
      return { video: null, error: `Video is too long (${Math.floor(duration)}s). Maximum is 3 minutes (180s).` };
    }

    const aspectRatio = await new Promise((resolve) => {
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      vid.onloadedmetadata = () => {
        const w = vid.videoWidth;
        const h = vid.videoHeight;
        resolve(w && h ? { width: w, height: h } : null);
      };
      vid.onerror = () => resolve(null);
      vid.src = URL.createObjectURL(file);
    });

    return {
      video: { file, objectUrl, duration, aspectRatio },
      error: null,
    };
  }

  /* ---- Compose video button + input handlers ---- */
  const composeVideoBtn   = $('compose-video-btn');
  const composeVideoInput = $('compose-video-input');

  if (composeVideoBtn && composeVideoInput) {
    composeVideoBtn.addEventListener('click', () => {
      if (composeVideo) return; // already have one
      composeVideoInput.value = '';
      composeVideoInput.click();
    });

    composeVideoInput.addEventListener('change', async () => {
      const file = composeVideoInput.files?.[0];
      composeVideoInput.value = '';
      if (!file) return;

      const { video, error } = await validateAndLoadVideo(file);
      if (error) { showError(composeError, error); return; }

      // Video is mutually exclusive with images and link/GIF embeds
      clearComposeImages();
      clearLinkPreview();
      composeVideo = video;
      renderComposeVideoPreview();
      composeImgBtn.disabled = true;
    });
  }

  /* ---- Quote modal video button + input handlers ---- */
  const quoteVideoBtn   = $('quote-video-btn');
  const quoteVideoInput = $('quote-video-input');

  if (quoteVideoBtn && quoteVideoInput) {
    quoteVideoBtn.addEventListener('click', () => {
      if (quoteVideo) return;
      quoteVideoInput.value = '';
      quoteVideoInput.click();
    });

    quoteVideoInput.addEventListener('change', async () => {
      const file = quoteVideoInput.files?.[0];
      quoteVideoInput.value = '';
      if (!file) return;

      const { video, error } = await validateAndLoadVideo(file);
      if (error) { showError(quoteModalError, error); return; }

      clearQuoteImages();
      clearQuoteLinkPreview();
      quoteVideo = video;
      renderQuoteVideoPreview();
      quoteImgBtn.disabled = true;
    });
  }

  /**
   * Resize/recompress an image File to fit within maxBytes using the Canvas API.
   * - Files already under the limit are returned unchanged.
   * - Large images are scaled to a max of 2048px on the longest side, then
   *   JPEG quality is iteratively reduced until the target size is met.
   * - Transparent PNGs get a white background before conversion to JPEG.
   *
   * @param {File}   file
   * @param {number} maxBytes  target ceiling (default: 950 000 — just under AT Protocol's 1 MB)
   * @returns {Promise<File>}
   */
  function resizeImageFile(file, maxBytes = 950_000) {
    if (file.size <= maxBytes) return Promise.resolve(file);

    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        const MAX_DIM = 2048;
        let w = img.naturalWidth;
        let h = img.naturalHeight;

        // Scale so the longest side fits within MAX_DIM
        if (w > MAX_DIM || h > MAX_DIM) {
          const scale = Math.min(MAX_DIM / w, MAX_DIM / h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }

        const canvas = document.createElement('canvas');
        const ctx    = canvas.getContext('2d');

        // Encode at the given dimensions+quality; reduce until size target is met
        const tryEncode = (width, height, quality) => {
          canvas.width  = width;
          canvas.height = height;
          ctx.fillStyle = '#ffffff'; // white bg for transparent PNGs
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          canvas.toBlob((blob) => {
            if (!blob) { reject(new Error('Image encoding failed.')); return; }

            if (blob.size <= maxBytes) {
              // Success — wrap in a File so api.js sees a proper type
              resolve(new File(
                [blob],
                file.name.replace(/\.[^.]+$/, '.jpg'),
                { type: 'image/jpeg' }
              ));
            } else if (quality > 0.45) {
              // Drop quality in steps of 0.1
              tryEncode(width, height, quality - 0.1);
            } else {
              // Quality floor reached — shrink dimensions proportionally
              const scale = Math.sqrt(maxBytes / blob.size) * 0.9;
              tryEncode(
                Math.max(64, Math.round(width  * scale)),
                Math.max(64, Math.round(height * scale)),
                0.82
              );
            }
          }, 'image/jpeg', quality);
        };

        tryEncode(w, h, 0.85);
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not read image.'));
      };

      img.src = objectUrl;
    });
  }

  // Clicking the attach button triggers the hidden file input
  composeImgBtn.addEventListener('click', () => {
    if (composeImages.length >= 4) return;
    composeImgInput.click();
  });

  composeImgInput.addEventListener('change', async () => {
    const files = Array.from(composeImgInput.files || []);
    const available = 4 - composeImages.length;
    composeImgInput.value = ''; // reset so same file can be re-selected

    // Disable button and show brief processing state
    composeImgBtn.disabled = true;
    composeImagesPreview.hidden = false;

    for (const file of files.slice(0, available)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const resized    = await resizeImageFile(file);
        const previewUrl = URL.createObjectURL(resized);
        composeImages.push({ file: resized, previewUrl, alt: '' });
        refreshComposePreview();
      } catch (err) {
        showError(composeError, `Could not process image "${file.name}": ${err.message}`);
      }
    }

    refreshComposePreview();
  });

  /* ================================================================
     M41 — COMPOSE: LINK PREVIEW, GIF PICKER, POST SETTINGS
  ================================================================ */
  const composeGifBtn        = $('compose-gif-btn');
  const composeGifPanel      = $('compose-gif-panel');
  const composeGifInput      = $('compose-gif-input');
  const composeGifGrid       = $('compose-gif-grid');
  const composeGifSearchBtn  = $('compose-gif-search-btn');
  const composeSettingsBtn   = $('compose-settings-btn');
  const composeSettingsPanel = $('compose-settings-panel');
  const composeReplyGate     = $('compose-reply-gate');
  const composeQuoteGate     = $('compose-quote-gate');
  const composeLinkWrap      = $('compose-link-preview-wrap');

  // Klipy GIF API — key is a path segment: https://api.klipy.com/api/v1/{key}/gifs/search
  const KLIPY_KEY = 'g1rqkiKBPyzWEydf5K3syROxIGAFxusrnd6yD5Dj2TT8C8U3k9dtTD7qlClmHdNz';
  let composeLinkEmbed    = null;  // { uri, title, description } or null
  let linkPreviewTimer    = null;

  // GIF panel toggle
  composeGifBtn.addEventListener('click', () => {
    const willOpen = composeGifPanel.hidden;
    composeGifPanel.hidden     = !willOpen;
    composeSettingsPanel.hidden = true;
    if (willOpen) composeGifInput.focus();
  });

  // Settings panel toggle
  composeSettingsBtn.addEventListener('click', () => {
    composeSettingsPanel.hidden = !composeSettingsPanel.hidden;
    composeGifPanel.hidden = true;
  });

  /**
   * Build a Bluesky-compatible GIF embed descriptor from a Klipy API item.
   *
   * Official Bluesky only renders an external embed as an ANIMATED GIF when the
   * `external.uri` matches its Tenor/Klipy parser: the GIF file URL followed by
   * `?hh=<height>&ww=<width>&mp4=<mp4-slug>&webm=<webm-slug>`, where the slugs are
   * the filename (without extension) of the SAME size's mp4/webm files. The host
   * must stay `static.klipy.com` and the path must start with `/ii/`.
   *
   * Returns null if the item lacks a usable animated size.
   *
   * @param {object} item Klipy data item ({ title, file: { hd, md, sm, xs } })
   * @returns {{ uri:string, gifUrl:string, thumbUrl:(string|null), alt:string } | null}
   */
  function buildKlipyGifEmbed(item) {
    const file = item?.file || {};
    // Prefer sm (~220px) — parser-valid for Bluesky and keeps embeds/previews light;
    // md (498px) GIFs are needlessly heavy. The chosen size must be internally
    // consistent (gif/mp4/webm/jpg all from the same size object).
    const size = file.sm || file.md || file.xs || file.hd || null;
    const gif  = size?.gif;
    if (!gif?.url) return null;

    const alt  = item.title || '';
    const w    = Math.max(1, Math.round(gif.width  || 0)) || undefined;
    const h    = Math.max(1, Math.round(gif.height || 0)) || undefined;

    // Slug = the filename of the mp4/webm WITHOUT its extension.
    const slugOf = (url) => {
      if (!url) return '';
      try {
        const path = new URL(url).pathname;
        const name = path.substring(path.lastIndexOf('/') + 1);
        return name.replace(/\.[^.]+$/, '');
      } catch { return ''; }
    };
    const mp4Slug  = slugOf(size?.mp4?.url);
    const webmSlug = slugOf(size?.webm?.url);

    // Build `<gif.url>?hh=&ww=&mp4=&webm=` — only append params we actually have.
    const params = [];
    if (h) params.push(`hh=${h}`);
    if (w) params.push(`ww=${w}`);
    if (mp4Slug)  params.push(`mp4=${mp4Slug}`);
    if (webmSlug) params.push(`webm=${webmSlug}`);
    const uri = params.length ? `${gif.url}?${params.join('&')}` : gif.url;

    // Still image (jpg) of the SAME size — uploaded as the thumb blob at post time.
    const thumbUrl = size?.jpg?.url || file.xs?.jpg?.url || null;

    return { uri, gifUrl: gif.url, thumbUrl, alt };
  }

  // GIF search via Klipy — accepts target grid element and selection callback
  // Response: { result: true, data: { data: [ { title, file: { xs, gif, hd } } ] } }
  async function searchKlipyGifs(q, gridEl, onSelect) {
    gridEl.innerHTML = '<p class="compose-gif-empty">Searching…</p>';
    try {
      const res  = await fetch(`https://api.klipy.com/api/v1/${encodeURIComponent(KLIPY_KEY)}/gifs/search?q=${encodeURIComponent(q)}&per_page=16`);
      const data = await res.json();
      const items = data?.data?.data;
      if (!items?.length) {
        gridEl.innerHTML = '<p class="compose-gif-empty">No results. Try a different search.</p>';
        return;
      }
      gridEl.innerHTML = '';
      items.forEach((item) => {
        const embed = buildKlipyGifEmbed(item);
        if (!embed) return;
        // Use a small (xs) animated preview for the grid — the chosen embed size
        // (md/sm) is used only at post time.
        const previewUrl = item.file?.xs?.gif?.url || item.file?.sm?.gif?.url || embed.gifUrl;
        const wrap = document.createElement('div');
        wrap.className = 'compose-gif-item-wrap';
        const img = document.createElement('img');
        img.src       = previewUrl;
        img.alt       = embed.alt;
        img.className = 'compose-gif-item';
        img.loading   = 'lazy';
        const watermark = document.createElement('img');
        watermark.src       = 'assets/klipy-watermark.svg';
        watermark.alt       = '';
        watermark.className = 'compose-gif-item-watermark';
        watermark.setAttribute('aria-hidden', 'true');
        wrap.appendChild(img);
        wrap.appendChild(watermark);
        wrap.addEventListener('click', () => onSelect(embed));
        gridEl.appendChild(wrap);
      });
    } catch (err) {
      gridEl.innerHTML = `<p class="compose-gif-empty">Search failed: ${escHtml(err.message)}</p>`;
    }
  }

  composeGifSearchBtn.addEventListener('click', () => {
    const q = composeGifInput.value.trim();
    if (q) searchKlipyGifs(q, composeGifGrid, selectGif);
  });
  composeGifInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); composeGifSearchBtn.click(); }
  });

  /**
   * Attach a Klipy GIF to the compose form as an external embed.
   *
   * BlueSky's CDN transcodes every uploaded image blob to JPEG, stripping GIF
   * animation. The correct approach (matching the official app's Tenor/Giphy
   * integration) is to store the CDN URL as app.bsky.embed.external so the GIF
   * is served directly from Klipy — no upload, no re-encoding, animation intact.
   *
   * @param {{ uri:string, gifUrl:string, thumbUrl:(string|null), alt:string }} embed
   *        Bluesky-ready GIF embed from buildKlipyGifEmbed(). `uri` is the parser
   *        URL (?hh=&ww=&mp4=&webm=); `gifUrl` is the bare animated URL for preview;
   *        `thumbUrl` is the static jpg uploaded as a blob at post time.
   */
  function selectGif(embed) {
    const { uri, gifUrl, thumbUrl, alt } = embed;
    // Clear any existing images, video, or link preview — GIF is mutually exclusive
    composeImages.forEach((img) => { try { URL.revokeObjectURL(img.previewUrl); } catch {} });
    composeImages = [];
    refreshComposePreview();
    clearComposeVideo();

    // _thumbUrl is a private hint used by the submit handler to upload a static
    // preview blob — it is not sent to the AT Protocol API directly.
    // description "ALT: <alt>" is the load-bearing prefix Bluesky's GIF parser expects.
    composeLinkEmbed = { uri, title: alt, description: 'ALT: ' + alt, _thumbUrl: thumbUrl || null };

    // Show an animated preview in the link-preview slot with a dismiss button
    composeLinkWrap.innerHTML = `
      <div class="compose-link-preview compose-gif-preview">
        <img class="compose-gif-preview-img" src="${escHtml(gifUrl)}" alt="${escHtml(alt)}">
        <button type="button" class="compose-link-preview-dismiss" aria-label="Remove GIF">✕</button>
      </div>
    `;
    composeLinkWrap.querySelector('.compose-link-preview-dismiss')
      .addEventListener('click', clearLinkPreview);

    composeGifPanel.hidden = true;
    composeGifGrid.innerHTML = '<p class="compose-gif-empty">Type above to search for GIFs</p>';
    composeGifInput.value = '';
  }

  /**
   * Build AT Protocol facets (links, hashtags, mentions) with UTF-8 byte
   * offsets. A mention whose handle does not resolve stays plain text. Without
   * the mention facet nobody is notified.
   */
  async function buildFacets(text) {
    if (!text) return undefined;
    const encoder = new TextEncoder();
    const facets  = [];

    // URL facets — strip trailing punctuation that isn't part of the URL
    const urlRe = /https?:\/\/[^\s\u0000-\u001f<>"{}|\\^`[\]]+/g;
    let m;
    while ((m = urlRe.exec(text)) !== null) {
      let url = m[0].replace(/[.,;:!?)"']+$/, ''); // trim trailing punctuation
      const byteStart = encoder.encode(text.slice(0, m.index)).length;
      const byteEnd   = byteStart + encoder.encode(url).length;
      facets.push({ index: { byteStart, byteEnd }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }] });
    }

    // Hashtag facets (any script; at least one letter)
    const tagRe = /(?<![&\p{L}\p{M}\p{N}_])#([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu;
    while ((m = tagRe.exec(text)) !== null) {
      const full      = m[0];
      const byteStart = encoder.encode(text.slice(0, m.index)).length;
      const byteEnd   = byteStart + encoder.encode(full).length;
      // "#section" inside a link belongs to the link; facets must not overlap.
      if (facets.some((f) => byteStart < f.index.byteEnd && byteEnd > f.index.byteStart)) continue;
      facets.push({ index: { byteStart, byteEnd }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: m[1] }] });
    }

    // Mention facets: @name.domain at the start, after a space or "("
    const mentionRe = /(?<=^|[\s(])@((?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)/g;
    const mentions = [...text.matchAll(mentionRe)];
    await Promise.all(mentions.map(async (match) => {
      let did;
      try { did = (await API.resolveHandle(match[1]))?.did; } catch { return; }
      if (!did) return;
      const byteStart = encoder.encode(text.slice(0, match.index)).length;
      const byteEnd   = byteStart + encoder.encode(match[0]).length;
      facets.push({ index: { byteStart, byteEnd }, features: [{ $type: 'app.bsky.richtext.facet#mention', did }] });
    }));

    facets.sort((a, b) => a.index.byteStart - b.index.byteStart);
    return facets.length ? facets : undefined;
  }

  // Link preview helpers
  function clearLinkPreview() {
    composeLinkEmbed = null;
    composeLinkWrap.innerHTML = '';
  }

  async function fetchLinkPreview(url) {
    if (composeLinkEmbed) return;
    const og = await fetchOgEmbed(url);
    if (!og || composeLinkEmbed) return;
    composeLinkEmbed = og.embed;
    renderLinkPreviewCard(og.hostname);
  }


  function renderLinkPreviewCard(hostname) {
    const { title, description, _thumbUrl } = composeLinkEmbed;
    composeLinkWrap.innerHTML = `
      <div class="compose-link-preview">
        ${_thumbUrl ? `
          <div style="position:relative;">
            <img class="compose-link-preview-thumb" src="${escHtml(_thumbUrl)}" alt="" loading="lazy">
            <button type="button" class="compose-link-preview-change-thumb" title="Change thumbnail image"
                    style="position:absolute;bottom:6px;right:6px;background:rgba(0,0,0,0.5);color:#fff;border:none;border-radius:4px;font-size:11px;padding:2px 6px;cursor:pointer;">
              Change
            </button>
          </div>` : `
          <button type="button" class="compose-link-preview-change-thumb" title="Set thumbnail image"
                  style="display:block;width:100%;padding:8px;background:none;border:none;color:var(--color-accent-text);font-size:0.8rem;cursor:pointer;text-align:left;">
            + Set thumbnail image
          </button>`}
        <div class="compose-link-preview-body">
          <input class="compose-link-preview-input compose-link-preview-title"
                 value="${escHtml(title)}" placeholder="Title" maxlength="300" aria-label="Link title">
          <input class="compose-link-preview-input compose-link-preview-desc"
                 value="${escHtml(description)}" placeholder="Description (optional)" maxlength="500" aria-label="Link description">
          <span class="compose-link-preview-host">${escHtml(hostname)}</span>
        </div>
        <button type="button" class="compose-link-preview-dismiss" aria-label="Remove link preview">✕</button>
      </div>
    `;
    composeLinkWrap.querySelector('.compose-link-preview-title').addEventListener('input', (e) => {
      composeLinkEmbed.title = e.target.value;
    });
    composeLinkWrap.querySelector('.compose-link-preview-desc').addEventListener('input', (e) => {
      composeLinkEmbed.description = e.target.value;
    });
    composeLinkWrap.querySelector('.compose-link-preview-dismiss').addEventListener('click', clearLinkPreview);
    composeLinkWrap.querySelector('.compose-link-preview-change-thumb')?.addEventListener('click', () => {
      const newUrl = prompt('Enter image URL for thumbnail:', composeLinkEmbed._thumbUrl || '');
      if (newUrl !== null) {
        composeLinkEmbed._thumbUrl = newUrl.trim() || null;
        renderLinkPreviewCard(hostname); // re-render with new thumb
      }
    });
  }

  // M61: attach @mention autocomplete to main compose textarea
  attachMentionAutocomplete(composeText);

  /* ================================================================
     COMPOSE — SUBMIT
  ================================================================ */
  composeText.addEventListener('input', () => {
    updateCharCount(composeText, composeCount);
    clearTimeout(linkPreviewTimer);
    if (composeLinkEmbed) return;
    const matches = composeText.value.match(/https?:\/\/[^\s]+/g);
    if (!matches) return;
    linkPreviewTimer = setTimeout(() => fetchLinkPreview(matches[0]), 300);
  });
  // Trigger immediately on paste so the card appears as soon as the URL lands
  composeText.addEventListener('paste', () => {
    if (composeLinkEmbed) return;
    clearTimeout(linkPreviewTimer);
    linkPreviewTimer = setTimeout(() => {
      const matches = composeText.value.match(/https?:\/\/[^\s]+/g);
      if (matches) fetchLinkPreview(matches[0]);
    }, 0);
  });

  composeForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError(composeError);
    const text = composeText.value.trim();
    if (!text && composeImages.length === 0 && !composeVideo) return;

    const btn = composeForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Posting…';
    composeImgBtn.disabled = true;

    try {
      // Upload any attached images first
      let uploadedImages = [];
      if (composeImages.length > 0) {
        btn.textContent = `Uploading ${composeImages.length} image${composeImages.length > 1 ? 's' : ''}…`;
        uploadedImages = await Promise.all(
          composeImages.map(async ({ file, alt }) => {
            const blob = await API.uploadBlob(file);
            return { blob, alt: alt || '' };
          })
        );
      }

      // M42: upload video if attached (mutually exclusive with images)
      let videoEmbed = null;
      if (composeVideo && uploadedImages.length === 0) {
        btn.textContent = 'Uploading video…';
        const altText = $('compose-video-alt')?.value?.trim() || '';
        const videoBlobRef = await API.uploadBlob(composeVideo.file, composeVideo.file.type || 'video/mp4');
        videoEmbed = {
          $type: 'app.bsky.embed.video',
          video: videoBlobRef,
          ...(altText ? { alt: altText } : {}),
          ...(composeVideo.aspectRatio ? { aspectRatio: composeVideo.aspectRatio } : {}),
        };
        incrementVideoDailyCount();
      }

      // M41: external embed only when no images or video are attached
      const linkEmbed = uploadedImages.length === 0 && !videoEmbed ? composeLinkEmbed : null;

      // If the external embed is a GIF, upload the static xs.jpg thumbnail so
      // native Bluesky renders an image card rather than a bare text link.
      if (linkEmbed?._thumbUrl) {
        btn.textContent = 'Uploading GIF preview…';
        await uploadEmbedThumb(linkEmbed);
      }

      btn.textContent = 'Posting…';
      const result = await API.createPost(text, null, uploadedImages, null, linkEmbed, videoEmbed, await buildFacets(text));

      // M41: apply thread gate and quote gate records if non-default
      const replyGateVal = composeReplyGate.value;
      const quoteGateVal = composeQuoteGate.value;
      if (result.uri && (replyGateVal !== 'everyone' || quoteGateVal === 'nobody')) {
        const session  = AUTH.getSession();
        const postRkey = result.uri.split('/').pop();
        if (replyGateVal !== 'everyone') {
          const allow = replyGateVal === 'mentioned'
            ? [{ $type: 'app.bsky.feed.threadgate#mentionRule' }]
            : [{ $type: 'app.bsky.feed.threadgate#followingRule' }];
          await API.putRecord(session.did, 'app.bsky.feed.threadgate', postRkey, {
            $type:     'app.bsky.feed.threadgate',
            post:      result.uri,
            allow,
            createdAt: new Date().toISOString(),
          });
        }
        if (quoteGateVal === 'nobody') {
          await API.putRecord(session.did, 'app.bsky.feed.postgate', postRkey, {
            $type:                 'app.bsky.feed.postgate',
            post:                  result.uri,
            detachedEmbeddingUris: [],
            embeddingRules:        [{ $type: 'app.bsky.feed.postgate#disableRule' }],
            createdAt:             new Date().toISOString(),
          });
        }
      }

      composeForm.reset();
      composeCount.textContent = '300';
      clearComposeImages();
      clearComposeVideo();
      clearLinkPreview();
      composeGifPanel.hidden      = true;
      composeSettingsPanel.hidden = true;
      composeReplyGate.value = 'everyone';
      composeQuoteGate.value = 'everyone';
      composeLinkEmbed = null;
      composeSuccess.hidden = false;

      // M51: wire "View post →" button to open the new post in-app
      if (result.uri && ownProfile) {
        const postLink = $('compose-post-link');
        const newUri   = result.uri;
        postLink.onclick = (e) => {
          e.preventDefault();
          composeSuccess.hidden = true;
          openThread(newUri, result.cid || '', ownProfile.handle);
        };
        // Auto-dismiss after 4 seconds
        const timer = setTimeout(() => { composeSuccess.hidden = true; }, 4000);
        postLink.addEventListener('click', () => clearTimeout(timer), { once: true });
      }
    } catch (err) {
      showError(composeError, plainPostError(err));
    } finally {
      btn.textContent = 'Post';
      composeImgBtn.disabled = composeImages.length >= 4;
      syncComposeSubmit();
    }
  });

  const syncComposeSubmit = bindSubmitState($('compose-submit'),
    () => !!(composeText.value.trim() || composeImages.length || composeVideo),
    composeForm, [composeImagesPreview, $('compose-video-preview')]);

  /* ================================================================
     UTILITIES
  ================================================================ */
  function updateCharCount(textarea, countEl) {
    const remaining = 300 - textarea.value.length;
    countEl.textContent = remaining;
    countEl.className = 'char-count' +
      (remaining <= 0  ? ' over' :
       remaining <= 20 ? ' warn' : '');
  }

  /**
   * Escape HTML special characters.
   */
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Only http(s) URLs may become links or media sources. Post facets, link
   * cards and fetched articles are author-controlled; a `javascript:` or
   * `data:` URI there must never reach an href. Returns '#' when unsafe.
   */
  function safeUrl(url) {
    try {
      const u = new URL(String(url), location.href);
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
    } catch { return '#'; }
  }

  /**
   * Readability output comes from third-party pages via third-party CORS
   * proxies — untrusted HTML. Drop active/structural elements, inline event
   * handlers, styles, and non-http(s) links/sources before it touches the DOM.
   */
  function sanitizeArticleHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html || '';
    tpl.content.querySelectorAll(
      'script,style,link,meta,base,form,input,button,textarea,select,iframe,frame,object,embed,svg,math'
    ).forEach((el) => el.remove());
    tpl.content.querySelectorAll('*').forEach((el) => {
      for (const attr of [...el.attributes]) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'style' || name === 'srcdoc' || name === 'formaction') {
          el.removeAttribute(attr.name);
        } else if (name === 'href' || name === 'src' || name === 'poster' || name === 'xlink:href') {
          el.setAttribute(attr.name, safeUrl(attr.value));
        } else if (name === 'srcset') {
          el.removeAttribute(attr.name);
        }
      }
      if (el.tagName === 'A') { el.target = '_blank'; el.rel = 'noopener noreferrer'; }
    });
    return tpl.content;
  }

  /**
   * Render post text, using AT Protocol facets for accurate link/hashtag/mention
   * detection. Falls back to URL-only regex when no facets are present.
   *
   * Facets use UTF-8 byte offsets; we convert using TextEncoder/TextDecoder.
   * All output is HTML-escaped before insertion into innerHTML.
   *
   * @param {string}       text   - raw post text
   * @param {Array|null}   facets - record.facets from the AT Protocol post record
   */
  function renderPostText(text, facets) {
    if (!facets || facets.length === 0) {
      // No facets: escape and linkify bare URLs only
      return escHtml(text).replace(
        /(https?:\/\/[^\s<>"]+)/g,
        '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
      );
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const bytes   = encoder.encode(text);

    // Sort facets by byteStart ascending; skip invalid/backwards ones
    const sorted = [...facets]
      .filter((f) => f.index?.byteStart != null && f.index.byteEnd > f.index.byteStart)
      .sort((a, b) => a.index.byteStart - b.index.byteStart);

    let html    = '';
    let bytePos = 0;

    for (const facet of sorted) {
      const { byteStart, byteEnd } = facet.index;
      if (byteStart < bytePos) continue; // skip overlapping facets

      // Plain text before this facet
      if (byteStart > bytePos) {
        html += escHtml(decoder.decode(bytes.slice(bytePos, byteStart)));
      }

      const segText = decoder.decode(bytes.slice(byteStart, byteEnd));
      const feature = facet.features?.[0];

      if (!feature) {
        html += escHtml(segText);
      } else if (feature.$type === 'app.bsky.richtext.facet#link') {
        const href = escHtml(safeUrl(feature.uri || segText));
        html += `<a href="${href}" target="_blank" rel="noopener noreferrer">${escHtml(segText)}</a>`;
      } else if (feature.$type === 'app.bsky.richtext.facet#tag') {
        const tag = escHtml(feature.tag || segText.replace(/^#/, ''));
        html += `<a href="#" class="hashtag-link" data-hashtag="${tag}">${escHtml(segText)}</a>`;
      } else if (feature.$type === 'app.bsky.richtext.facet#mention') {
        const did = escHtml(feature.did || '');
        html += `<span class="mention-text mention-link" role="button" tabindex="0" data-mention-did="${did}">${escHtml(segText)}</span>`;
      } else {
        html += escHtml(segText);
      }

      bytePos = byteEnd;
    }

    // Remaining plain text after last facet
    if (bytePos < bytes.length) {
      html += escHtml(decoder.decode(bytes.slice(bytePos)));
    }

    return html;
  }

  function formatTimestamp(isoString) {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      const now = new Date();
      const diff = now - d;

      if (diff < 60_000)          return 'just now';
      if (diff < 3_600_000)       return `${Math.floor(diff / 60_000)}m`;
      if (diff < 86_400_000)      return `${Math.floor(diff / 3_600_000)}h`;
      if (diff < 7 * 86_400_000)  return `${Math.floor(diff / 86_400_000)}d`;

      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch {
      return '';
    }
  }

  function formatCount(n) {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
  }

  function parseFmtCount(s) {
    const n = parseFloat(s);
    if (s.endsWith('K')) return Math.round(n * 1_000);
    if (s.endsWith('M')) return Math.round(n * 1_000_000);
    return isNaN(n) ? 0 : n;
  }

  /* ================================================================
     M22 — ANALYTICS DASHBOARD
  ================================================================ */
  (() => {
    let analyticsActor    = null; // handle/DID currently shown
    let analyticsPosts    = [];   // raw post objects fetched
    let analyticsSort     = 'likes'; // current top-posts sort key
    let analyticsChart    = null; // active canvas rendering context

    const actorForm       = $('analytics-actor-form');
    const actorInput      = $('analytics-actor-input');
    const ownBtn          = $('analytics-own-btn');
    const profileStrip    = $('analytics-profile-strip');
    const errEl           = $('analytics-error');
    const loadingEl       = $('analytics-loading');
    const contentEl       = $('analytics-content');
    const heatmapEl       = $('analytics-heatmap');
    const topPostsEl      = $('analytics-top-posts');
    const engCanvas       = $('analytics-engagement-chart');

    function showAnalyticsError(msg) {
      errEl.textContent = msg;
      errEl.hidden = false;
      loadingEl.hidden = true;
      contentEl.hidden = true;
      profileStrip.hidden = true;
    }

    /* -- Canvas bar chart -- */
    function drawEngagementChart(posts) {
      if (!engCanvas) return;
      const ctx = engCanvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      const W   = engCanvas.offsetWidth  || 300;
      // Height: read from CSS (aspect-ratio drives it), fallback to 40% of width
      const H   = engCanvas.offsetHeight || Math.max(160, Math.round(W * 0.4));
      engCanvas.width  = W * dpr;
      engCanvas.height = H * dpr;
      ctx.scale(dpr, dpr);

      const data = posts.slice(0, 25).map((p) => ({
        likes:   p.likeCount   || 0,
        reposts: p.repostCount || 0,
        date:    p.record?.createdAt || p.indexedAt || '',
      })).reverse(); // oldest first → left to right

      const maxVal = Math.max(...data.map((d) => d.likes + d.reposts), 1);
      const size = W >= 700 ? 13 : 11; // a wide chart gets larger words
      const k = size / 11;
      ctx.font = `${size}px Inter, sans-serif`;
      const padL = Math.max(32, Math.ceil(ctx.measureText(formatCount(maxVal)).width) + 6);
      const padR = 8, padT = 24, padB = 28; // the legend has its own line above the bars
      const chartW = W - padL - padR;
      const chartH = H - padT - padB;
      const barGroup = chartW / data.length;
      const barW     = Math.max(barGroup * 0.38, 2);
      const gap      = Math.max(barGroup * 0.05, 1);
      const dateEvery = Math.ceil(48 * k / barGroup); // "Dec 31" is about 40px wide

      // Background
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim() || '#fff';
      ctx.fillRect(0, 0, W, H);

      // Y gridlines
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-border').trim() || '#e0e0e0';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = padT + chartH - (chartH * i / 4);
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-text-muted').trim() || '#555';
        ctx.font = `${size}px Inter, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(formatCount(Math.round(maxVal * i / 4)), padL - 3, y + 3);
      }

      const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim() || '#0047FF';
      const green  = '#00B37D';

      data.forEach((d, i) => {
        const x      = padL + i * barGroup + gap;
        const likeH  = (d.likes   / maxVal) * chartH;
        const rpH    = (d.reposts / maxVal) * chartH;
        const totalH = ((d.likes + d.reposts) / maxVal) * chartH;

        // Repost bar (bottom)
        ctx.fillStyle = green;
        ctx.fillRect(x, padT + chartH - rpH, barW, rpH);
        // Like bar (stacked on top)
        ctx.fillStyle = accent;
        ctx.fillRect(x, padT + chartH - totalH, barW, likeH);

        // A date under every bar it fits under, and otherwise under as many as fit.
        if (i % dateEvery === 0 && d.date) {
          const label = new Date(d.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
          ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-text-muted').trim() || '#555';
          ctx.font = `${size}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          const half = ctx.measureText(label).width / 2;
          ctx.fillText(label, Math.min(x + barW / 2, W - half), H - 4); // the last one stays whole
        }
      });

      // Legend
      const legendX = W - padR - 120 * k;
      ctx.fillStyle = accent;
      ctx.fillRect(legendX, 4, 10, 8);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-text').trim() || '#0a0a0a';
      ctx.font = `${size}px Inter, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('Likes', legendX + 13 * k, 12);
      ctx.fillStyle = green;
      ctx.fillRect(legendX + 50 * k, 4, 10, 8);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-text').trim() || '#0a0a0a';
      ctx.fillText('Reposts', legendX + 63 * k, 12);
    }

    /* -- GitHub-style heatmap -- */
    function renderHeatmap(posts) {
      if (!heatmapEl) return;
      heatmapEl.innerHTML = '';

      const now     = new Date();
      const days    = 84; // 12 weeks
      const counts  = {};

      posts.forEach((p) => {
        const d = p.record?.createdAt || p.indexedAt;
        if (!d) return;
        const key = new Date(d).toISOString().slice(0, 10);
        counts[key] = (counts[key] || 0) + 1;
      });

      const maxCount = Math.max(...Object.values(counts), 1);

      // Day-of-week labels (Mon first column)
      const dowLabels = ['M', '', 'W', '', 'F', '', ''];
      const labelCol  = document.createElement('div');
      labelCol.className = 'heatmap-dow-labels';
      dowLabels.forEach((l) => {
        const s = document.createElement('span');
        s.textContent = l;
        labelCol.appendChild(s);
      });
      heatmapEl.appendChild(labelCol);

      // Grid: weeks × 7 days
      const grid = document.createElement('div');
      grid.className = 'heatmap-grid';

      const startDate = new Date(now);
      startDate.setDate(startDate.getDate() - days + 1);

      for (let w = 0; w < 12; w++) {
        const col = document.createElement('div');
        col.className = 'heatmap-col';
        for (let d = 0; d < 7; d++) {
          const cellDate = new Date(startDate);
          cellDate.setDate(startDate.getDate() + w * 7 + d);
          const key   = cellDate.toISOString().slice(0, 10);
          const count = counts[key] || 0;
          const cell  = document.createElement('span');
          cell.className = 'analytics-heatmap-cell heatmap-cell';
          cell.title = `${key}: ${count} post${count !== 1 ? 's' : ''}`;
          const level = count === 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : count <= 7 ? 3 : 4;
          cell.dataset.level = level;
          col.appendChild(cell);
        }
        grid.appendChild(col);
      }
      heatmapEl.appendChild(grid);
    }

    /* -- Top posts (full feed cards with rank label outside) -- */
    function renderTopPosts(posts, sort) {
      if (!topPostsEl) return;
      topPostsEl.innerHTML = '';
      const sorted = [...posts].sort((a, b) => {
        if (sort === 'reposts') return (b.repostCount || 0) - (a.repostCount || 0);
        if (sort === 'replies') return (b.replyCount  || 0) - (a.replyCount  || 0);
        return (b.likeCount || 0) - (a.likeCount || 0);
      }).slice(0, 15);

      if (!sorted.length) {
        topPostsEl.innerHTML = '<p class="feed-empty-text">No posts found.</p>';
        return;
      }

      sorted.forEach((post, i) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'analytics-ranked-post';
        wrapper.setAttribute('role', 'listitem');

        // Rank label shown outside (above) the card
        const rank = document.createElement('div');
        rank.className = 'analytics-post-rank';
        rank.textContent = `#${i + 1}`;

        // Full feed card — same rendering as Discovery/Following feed
        const card = buildPostCard(post, { clickable: true });

        wrapper.appendChild(rank);
        wrapper.appendChild(card);
        topPostsEl.appendChild(wrapper);
      });
    }

    /* -- Main load function -- */
    window.loadAnalytics = async function loadAnalytics(actorOverride) {
      const actor = actorOverride || analyticsActor || ownProfile?.handle;
      if (!actor) return;
      analyticsActor = actor;

      // Update URL so this analysis is bookmarkable/shareable
      replaceEntry(
        { view: 'analytics', actor },
        
        `?view=analytics&actor=${encodeURIComponent(actor)}`
      );

      errEl.hidden     = true;
      contentEl.hidden = true;
      profileStrip.hidden = true;
      loadingEl.hidden = false;

      try {
        const [profileData, feedData] = await Promise.all([
          API.getActorProfile(actor),
          API.getAuthorFeed(actor, 100),
        ]);

        analyticsPosts = feedData.feed?.filter((item) => !item.reason || item.reason.$type !== 'app.bsky.feed.defs#reasonRepost').map((item) => item.post).filter(Boolean) || [];

        // Populate profile strip
        setAvatarSrc($('analytics-profile-avatar'), profileData.avatar);
        $('analytics-profile-avatar').alt = '';
        $('analytics-profile-name').textContent   = profileData.displayName || profileData.handle || '';
        $('analytics-profile-handle').textContent = `@${profileData.handle || ''}`;
        $('analytics-followers').textContent   = formatCount(profileData.followersCount || 0);
        $('analytics-following').textContent   = formatCount(profileData.followsCount   || 0);
        $('analytics-posts-count').textContent = formatCount(profileData.postsCount     || 0);
        profileStrip.hidden = false;

        loadingEl.hidden = true;
        contentEl.hidden = false;

        drawEngagementChart(analyticsPosts);
        renderHeatmap(analyticsPosts);
        renderTopPosts(analyticsPosts, analyticsSort);
      } catch (err) {
        showAnalyticsError(`Could not load analytics: ${err.message}`);
      }
    };

    // Own profile button
    if (ownBtn) {
      ownBtn.addEventListener('click', () => {
        if (ownProfile) loadAnalytics(ownProfile.handle);
      });
    }

    // Actor search form
    if (actorForm) {
      actorForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = actorInput.value.trim();
        if (val) loadAnalytics(val);
      });
    }

    // Sort buttons
    if (contentEl) {
      contentEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.analytics-sort-btn');
        if (!btn) return;
        contentEl.querySelectorAll('.analytics-sort-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        analyticsSort = btn.dataset.sort;
        renderTopPosts(analyticsPosts, analyticsSort);
      });
    }

    // Redraw canvas on resize
    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!viewAnalytics.hidden && analyticsPosts.length) {
          drawEngagementChart(analyticsPosts);
        }
      }, 150);
    });
  })();

  /* ================================================================
     TIMELINE (M13)
  ================================================================ */
  // Each zoom level: [windowMs, label, minEngagement]
  // windowMs = total time window shown; minEngagement = min likes+reposts+replies to show post
  const TL_ZOOM_LEVELS = [
    [7 * 86400000,   '7d',  50],   // 0: 7 days   — top posts only
    [3 * 86400000,   '3d',  25],   // 1: 3 days
    [1 * 86400000,   '1d',  10],   // 2: 1 day    ← default
    [12 * 3600000,   '12h',  5],   // 3: 12 hours
    [4  * 3600000,   '4h',   2],   // 4: 4 hours
    [1  * 3600000,   '1h',   0],   // 5: 1 hour   — show all
    [20 * 60000,     '20m',  0],   // 6: 20 minutes
  ];

  let tlZoomLevel = 2;       // default: 1 day
  let tlAllPosts  = [];      // posts for the current window
  let tlQuery     = '';
  let tlWindowEnd = Date.now();                               // right edge (ms)
  let tlWindowStart = tlWindowEnd - TL_ZOOM_LEVELS[2][0];   // left edge (ms)

  function tlUpdateZoomLabel() {
    $('timeline-zoom-label').textContent = TL_ZOOM_LEVELS[tlZoomLevel][1];
  }

  function tlSyncDateInputs() {
    const fmt = (ms) => {
      const d = new Date(ms);
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    $('timeline-start-input').value = fmt(tlWindowStart);
    $('timeline-end-input').value   = fmt(tlWindowEnd);
  }

  // Pre-fill the date inputs with the default window (yesterday → now) so they
  // are never blank when the timeline interface is first opened.
  tlUpdateZoomLabel();
  tlSyncDateInputs();

  $('timeline-zoom-in-btn').addEventListener('click', () => {
    if (!tlQuery) return;
    if (tlZoomLevel < TL_ZOOM_LEVELS.length - 1) {
      tlZoomLevel++;
      // Keep the right (most-recent) edge fixed so we stay in daytime hours
      tlWindowStart = tlWindowEnd - TL_ZOOM_LEVELS[tlZoomLevel][0];
      tlUpdateZoomLabel();
      tlSyncDateInputs();
      tlFetch();
    }
  });

  $('timeline-zoom-out-btn').addEventListener('click', () => {
    if (!tlQuery) return;
    if (tlZoomLevel > 0) {
      tlZoomLevel--;
      tlWindowStart = tlWindowEnd - TL_ZOOM_LEVELS[tlZoomLevel][0];
      tlUpdateZoomLabel();
      tlSyncDateInputs();
      tlFetch();
    }
  });

  // Auto-apply when either datetime input changes
  const tlApplyRange = () => {
    const s = new Date($('timeline-start-input').value).getTime();
    const e = new Date($('timeline-end-input').value).getTime();
    if (!isNaN(s) && !isNaN(e) && s < e && tlQuery) {
      tlWindowStart = s;
      tlWindowEnd   = e;
      const span = e - s;
      let best = 0;
      TL_ZOOM_LEVELS.forEach((z, i) => {
        if (Math.abs(z[0] - span) < Math.abs(TL_ZOOM_LEVELS[best][0] - span)) best = i;
      });
      tlZoomLevel = best;
      tlUpdateZoomLabel();
      tlFetch();
    }
  };
  $('timeline-start-input').addEventListener('change', tlApplyRange);
  $('timeline-end-input').addEventListener('change',   tlApplyRange);

  $('timeline-search-btn').addEventListener('click', tlDoSearch);
  $('timeline-search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') tlDoSearch();
  });

  const tlRangeControls = ['timeline-zoom-in-btn', 'timeline-zoom-out-btn', 'timeline-start-input', 'timeline-end-input'].map($);
  tlRangeControls.forEach((el) => { el.disabled = true; });

  /** Open the timeline on a query; the first visit is the person's own. */
  function openTimelineFor(query) {
    const q = query || (!tlQuery && ownProfile ? '@' + ownProfile.handle : '');
    if (!q) return;
    $('timeline-search-input').value = q;
    tlDoSearch();
  }

  async function tlDoSearch() {
    const raw = $('timeline-search-input').value.trim();
    if (!raw) return;
    tlQuery = raw;
    tlRangeControls.forEach((el) => { el.disabled = false; });

    // Update URL so this timeline search is bookmarkable/shareable
    replaceEntry(
      { view: 'timeline', q: tlQuery },
      
      `?view=timeline&q=${encodeURIComponent(tlQuery)}`
    );

    // Reset window to default zoom (1 day ending now)
    tlZoomLevel   = 2;
    tlWindowEnd   = Date.now();
    tlWindowStart = tlWindowEnd - TL_ZOOM_LEVELS[2][0];
    tlUpdateZoomLabel();
    tlSyncDateInputs();
    tlFetch();
  }

  async function tlFetch() {
    if (!tlQuery) return;

    const loadingEl = $('timeline-loading');
    const errorEl   = $('timeline-error');
    const emptyEl   = $('timeline-empty');
    const wrapEl    = $('timeline-canvas-wrap');

    loadingEl.hidden = false;
    errorEl.hidden   = true;
    emptyEl.hidden   = true;
    wrapEl.hidden    = true;
    tlAllPosts = [];

    try {
      let posts = [];
      const raw = tlQuery;

      if (raw.startsWith('@')) {
        // Author feed: walk pages until all posts are before window start
        const handle = raw.replace(/^@/, '');
        let cursor;
        outer: for (let i = 0; i < 6; i++) {
          const data = await API.getAuthorFeedFull(handle, 50, cursor);
          const items = (data.feed || []).filter(item =>
            !item.reason || item.reason.$type !== 'app.bsky.feed.defs#reasonRepost'
          );
          for (const item of items) {
            const t = new Date(item.post?.record?.createdAt || 0).getTime();
            if (t < tlWindowStart) break outer; // newest-first feed; past the window
            if (t <= tlWindowEnd) posts.push(item.post);
          }
          cursor = data.cursor;
          if (!cursor || items.length < 50) break;
        }
      } else {
        // Search: fetch latest + top (English only), client-filter to window
        const [r1, r2] = await Promise.allSettled([
          API.searchPosts(raw, 'latest', 100, undefined, { lang: 'en' }),
          API.searchPosts(raw, 'top',    100, undefined, { lang: 'en' }),
        ]);
        if (allSourcesFailed([r1, r2])) throw r1.reason;
        const all = [
          ...(r1.status === 'fulfilled' ? r1.value.posts || [] : []),
          ...(r2.status === 'fulfilled' ? r2.value.posts || [] : []),
        ];
        const seen = new Set();
        for (const p of all) {
          if (seen.has(p.uri)) continue;
          seen.add(p.uri);
          const t = new Date(p.record?.createdAt || 0).getTime();
          if (t >= tlWindowStart && t <= tlWindowEnd) posts.push(p);
        }
      }

      if (!posts.length) {
        renderState(emptyEl, { kind: 'empty', title: 'No posts found for this search.', action: tlFetch });
      } else {
        tlAllPosts = posts;
        wrapEl.hidden = false;
        requestAnimationFrame(tlRender);
      }
    } catch (err) {
      console.warn('Timeline load error:', err.message);
      renderState(errorEl, { kind: 'error', title: loadFailedTitle('the timeline'), action: tlFetch });
    } finally {
      loadingEl.hidden = true;
    }
  }

  function tlRender() {
    const scrollInner = $('timeline-scroll-inner');
    const wrapEl      = $('timeline-canvas-wrap');
    scrollInner.innerHTML = '';

    const [, , minEngagement] = TL_ZOOM_LEVELS[tlZoomLevel];

    // Sort by engagement descending, then apply minEngagement filter
    // Show top-N posts that fit in the available lanes — most engaged always visible
    let allSorted = [...tlAllPosts].sort((a, b) =>
      ((b.likeCount||0) + (b.repostCount||0) + (b.replyCount||0)) -
      ((a.likeCount||0) + (a.repostCount||0) + (a.replyCount||0))
    );

    // If minEngagement > 0, keep only posts meeting threshold (fall back to all if none)
    let filtered = allSorted.filter(p =>
      (p.likeCount||0) + (p.repostCount||0) + (p.replyCount||0) >= minEngagement
    );
    if (!filtered.length) filtered = allSorted;
    if (!filtered.length) return;

    // Sort filtered posts chronologically for placement
    const posts = [...filtered].sort((a, b) =>
      new Date(a.record?.createdAt||0) - new Date(b.record?.createdAt||0)
    );

    // Time axis: the selected window spans the full canvas width.
    // Canvas = 3 × viewport so posts have 3× more horizontal room (fewer collisions)
    // and the user can scroll one full screen left (earlier) or right (later).
    //   x = 0          → tlWindowStart  (one screen to the left of initial view)
    //   x = wrapW      → midpoint of left-third / start of middle-third
    //   x = 2*wrapW    → midpoint / start of right-third
    //   x = 3*wrapW    → tlWindowEnd    (one screen to the right of initial view)
    const timeStart  = tlWindowStart;
    const timeEnd    = tlWindowEnd;
    const windowSpan = timeEnd - timeStart || 3600000;

    const wrapW  = wrapEl.clientWidth  || 600;
    const wrapH  = wrapEl.clientHeight || Math.max(300, Math.round(window.innerHeight * 0.65));

    // Canvas is always 3× the visible width; pxPerMs is derived from that.
    const containerW = Math.max(3 * wrapW, 900);
    const pxPerMs    = containerW / windowSpan;

    const CARD_W   = 158;
    // CARD_H must match the actual CSS-rendered card height exactly.
    // Card = border(4) + padding(8) + author-row(18) + gap(2) + text-4lines(56) + footer(14) + 2 spare = 104px
    const CARD_H   = 104;
    const LANE_H   = CARD_H + 4;  // 108px per lane — 4px breathing room between adjacent lanes
    const GAP_AXIS = 8;            // gap between axis line and nearest card edge; clears the dot
    // Tick labels sit at AXIS_Y+18; allow 26px below axis before cards start
    const TICK_H   = 26;
    const AXIS_Y   = Math.round(wrapH / 2);

    // Compute max lanes separately for above vs below, using actual available space
    const MAX_LANES_ABOVE = Math.max(1, Math.floor((AXIS_Y - GAP_AXIS) / LANE_H));
    // No lane below when a short window has no room for a whole card there: it would be cut off.
    const MAX_LANES_BELOW = Math.floor(Math.max(0, wrapH - AXIS_Y - TICK_H + 4) / LANE_H);

    scrollInner.style.width  = containerW + 'px';
    scrollInner.style.height = wrapH + 'px';

    // ── SVG: axis + ticks + connectors + dots ──
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width',  containerW);
    svg.setAttribute('height', wrapH);
    svg.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:1';

    const axisLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    axisLine.setAttribute('x1', 0); axisLine.setAttribute('y1', AXIS_Y);
    axisLine.setAttribute('x2', containerW); axisLine.setAttribute('y2', AXIS_Y);
    axisLine.setAttribute('stroke', 'var(--nb-black)'); axisLine.setAttribute('stroke-width', '2');
    svg.appendChild(axisLine);

    // Smart tick interval
    const TICK_CANDIDATES = [60000, 300000, 600000, 900000, 1800000, 3600000,
                              7200000, 21600000, 43200000, 86400000];
    const targetTicks   = Math.max(4, Math.min(10, Math.floor(containerW / 80)));
    const idealInterval = windowSpan / targetTicks;
    const tickInterval  = TICK_CANDIDATES.reduce((best, iv) =>
      Math.abs(iv - idealInterval) < Math.abs(best - idealInterval) ? iv : best
    );

    const firstTick = Math.ceil(timeStart / tickInterval) * tickInterval;
    for (let t = firstTick; t <= timeEnd; t += tickInterval) {
      const x = Math.round((t - timeStart) * pxPerMs);
      if (x < 0 || x > containerW) continue;

      const tick = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      tick.setAttribute('x1', x); tick.setAttribute('y1', AXIS_Y - 6);
      tick.setAttribute('x2', x); tick.setAttribute('y2', AXIS_Y + 6);
      tick.setAttribute('stroke', 'var(--nb-black)'); tick.setAttribute('stroke-width', '1');
      svg.appendChild(tick);

      const d    = new Date(t);
      const h12  = d.getHours() % 12 || 12;
      const ampm = d.getHours() >= 12 ? 'PM' : 'AM';
      const mm   = String(d.getMinutes()).padStart(2, '0');
      let lbl;
      if (tickInterval >= 86400000)      lbl = `${d.getMonth()+1}/${d.getDate()}`;
      else if (d.getMinutes() === 0)     lbl = `${h12}${ampm}`;
      else                               lbl = `${h12}:${mm}${ampm}`;

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', x); label.setAttribute('y', AXIS_Y + 18);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('font-size', '10');
      label.setAttribute('fill', 'var(--color-text-muted)');
      label.setAttribute('font-family', 'Inter, sans-serif');
      label.textContent = lbl;
      svg.appendChild(label);
    }

    scrollInner.appendChild(svg);

    // ── Cards: strict non-overlap placement ──
    // Each lane tracks the x right-edge of its last placed card.
    // Above and below have independent lane counts from available space.
    const laneAboveEnd = new Array(MAX_LANES_ABOVE).fill(-Infinity);
    const laneBelowEnd = new Array(MAX_LANES_BELOW).fill(-Infinity);
    const CARD_MARGIN  = 6; // min px gap between horizontally adjacent cards in same lane
    let preferAbove = true;

    posts.forEach(post => {
      const t   = new Date(post.record?.createdAt || 0).getTime();
      const cx  = Math.round((t - timeStart) * pxPerMs);
      const cardLeft  = Math.max(0, Math.min(cx - Math.floor(CARD_W / 2), containerW - CARD_W));
      const cardRight = cardLeft + CARD_W;

      const freeAbove = () => {
        for (let i = 0; i < MAX_LANES_ABOVE; i++)
          if (cardLeft >= laneAboveEnd[i] + CARD_MARGIN) return i;
        return -1;
      };
      const freeBelow = () => {
        for (let i = 0; i < MAX_LANES_BELOW; i++)
          if (cardLeft >= laneBelowEnd[i] + CARD_MARGIN) return i;
        return -1;
      };

      let isAbove, laneIdx;
      if (preferAbove) {
        laneIdx = freeAbove();
        if (laneIdx >= 0) { isAbove = true; }
        else { laneIdx = freeBelow(); isAbove = false; }
      } else {
        laneIdx = freeBelow();
        if (laneIdx >= 0) { isAbove = false; }
        else { laneIdx = freeAbove(); isAbove = true; }
      }
      preferAbove = !preferAbove;

      if (laneIdx < 0) return; // no lanes free — skip (zoom in to see this post)

      if (isAbove) laneAboveEnd[laneIdx] = cardRight;
      else         laneBelowEnd[laneIdx] = cardRight;

      // Y position: above counts from axis upward, below starts after tick-label zone
      const cardY = isAbove
        ? AXIS_Y - GAP_AXIS - CARD_H - laneIdx * LANE_H   // above: grows upward
        : AXIS_Y + TICK_H + laneIdx * LANE_H;              // below: starts after tick labels

      // Connector and dot — only for this card
      const connY = isAbove ? cardY + CARD_H : cardY;
      const conn = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      conn.setAttribute('x1', cx); conn.setAttribute('y1', AXIS_Y);
      conn.setAttribute('x2', cx); conn.setAttribute('y2', connY);
      conn.setAttribute('stroke', 'var(--color-accent-text)');
      conn.setAttribute('stroke-width', '1.5');
      conn.setAttribute('stroke-dasharray', '3 2');
      svg.appendChild(conn);

      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', cx); dot.setAttribute('cy', AXIS_Y);
      dot.setAttribute('r', '4');
      dot.setAttribute('fill', '#FF5C35');
      dot.setAttribute('stroke', 'var(--nb-black)');
      dot.setAttribute('stroke-width', '1.5');
      svg.appendChild(dot);

      // Card
      const author = post.author || {};
      const record = post.record || {};
      const text   = (record.text || '').slice(0, 140) + ((record.text||'').length > 140 ? '…' : '');
      const eng    = (post.likeCount||0) + (post.repostCount||0) + (post.replyCount||0);

      const card = document.createElement('div');
      card.className = 'timeline-post-card';
      card.style.cssText = `position:absolute;left:${cardLeft}px;top:${cardY}px;width:${CARD_W}px;z-index:2`;
      card.innerHTML = `
        <div class="timeline-card-author">
          <img src="${escHtml(author.avatar || window._bskyAvatarFallback)}" class="timeline-card-avatar" alt="">
          <span class="timeline-card-handle">@${escHtml(author.handle||'')}</span>
        </div>
        <div class="timeline-card-text">${escHtml(text)}</div>
        <div class="timeline-card-footer">
          <span class="timeline-card-eng">
            <svg viewBox="0 0 24 24" width="11" height="11" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>${formatCount(post.replyCount||0)}
            <svg viewBox="0 0 24 24" width="11" height="11" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>${formatCount(post.repostCount||0)}
            <svg viewBox="0 0 24 24" width="11" height="11" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>${formatCount(post.likeCount||0)}
          </span>
        </div>
      `;
      makeActivatable(card);
      card.addEventListener('click', () => openThread(post.uri, post.cid, author.handle));
      scrollInner.appendChild(card);
    });

    // Initial scroll: show the MIDDLE third of the canvas.
    // tlWindowStart is at x=0  → one full screen to the left  of the viewport.
    // tlWindowEnd   is at x=3W → one full screen to the right of the viewport.
    // Viewport shows x=[wrapW … 2*wrapW], i.e. the middle third of the time window.
    // When no whole card falls there, the one nearest the middle is centered instead.
    const lefts   = [...scrollInner.querySelectorAll('.timeline-post-card')].map(c => parseFloat(c.style.left));
    const offMid  = left => Math.abs(left + CARD_W / 2 - 1.5 * wrapW);
    const nearest = lefts.length ? lefts.reduce((a, b) => (offMid(b) < offMid(a) ? b : a)) : null;
    const whole   = nearest === null || (nearest >= wrapW && nearest + CARD_W <= 2 * wrapW);
    requestAnimationFrame(() => {
      wrapEl.scrollLeft = whole ? wrapW : nearest + CARD_W / 2 - wrapW / 2;
    });
  }

  // Save timeline as channel
  $('timeline-save-btn').addEventListener('click', () => {
    if (!tlQuery) return;
    const name = prompt('Save timeline as channel:', tlQuery);
    if (!name?.trim()) return;
    const list = channelsLoad();
    if (list.some(c => c.query === tlQuery && c.type === 'timeline')) {
      showBanner('Already saved!');
      return;
    }
    const id = String(Date.now());
    list.push({
      id, name: name.trim(), query: tlQuery, type: 'timeline',
      lastSeenAt: new Date().toISOString(), unreadCount: 0,
    });
    channelsSave(list);
    renderChannelsSidebar();
    showBanner('Saved to channels!');
  });

  // Re-render timeline on resize (recalculates wrapH and containerW)
  let tlResizeTimer;
  window.addEventListener('resize', () => {
    if (!tlAllPosts.length) return;
    clearTimeout(tlResizeTimer);
    tlResizeTimer = setTimeout(tlRender, 150);
  });

  // Attach autocomplete to timeline search
  attachMentionAutocomplete($('timeline-search-input'));

  /* ================================================================
     M16: DIRECT MESSAGES
  ================================================================ */
  let dmsActiveConvoId  = null;
  let dmsActiveConvo    = null;
  let dmsMessageCursor  = null;
  let dmsOwnDid         = null;
  let dmsPollTimer      = null;
  let dmsLastMessageId  = null;
  let dmsConvoCursor    = null;
  let dmsMessages       = [];   // current chat's message objects (for reaction updates)

  const DM_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

  /* ---- Group helpers (parity with iOS Conversation model) ---- */
  // A convo is a group when convo.kind?.$type ends with "#groupConvo".
  function _convoIsGroup(convo) {
    const t = convo?.kind?.['$type'] || '';
    if (t) return t.includes('groupConvo');
    return (convo?.members || []).length > 2;
  }
  function _convoMemberCount(convo) {
    return convo?.kind?.memberCount ?? (convo?.members || []).length;
  }
  function _convoJoinLink(convo) {
    return convo?.kind?.joinLink || null;
  }
  function _convoOthers(convo) {
    return (convo?.members || []).filter(m => m.did !== dmsOwnDid);
  }
  // Title to show in the convo list / chat header.
  function _convoTitle(convo) {
    if (_convoIsGroup(convo)) return convo?.kind?.name || 'Group';
    const others = _convoOthers(convo);
    const m = others[0] || convo?.members?.[0] || {};
    return m.displayName || m.handle || 'Conversation';
  }
  // Resolve a DID to a display name using the convo's members.
  function _nameForDid(convo, did) {
    if (!did) return 'Someone';
    if (did === dmsOwnDid) return 'You';
    const m = (convo?.members || []).find(x => x.did === did);
    return m?.displayName || m?.handle || 'Someone';
  }

  // Render a #systemMessageView's data as a sentence (mirrors SystemMessageData.summary).
  function _systemMessageSummary(convo, data) {
    const t = data?.['$type'] || '';
    const nm = (key) => _nameForDid(convo, data?.[key]?.did);
    if (t.endsWith('AddMember'))    return `${nm('addedBy')} added ${nm('member')}`;
    if (t.endsWith('RemoveMember')) return `${nm('removedBy')} removed ${nm('member')}`;
    if (t.endsWith('MemberJoin')) {
      if (data?.approvedBy?.did) return `${nm('member')} joined · approved by ${nm('approvedBy')}`;
      return `${nm('member')} joined`;
    }
    if (t.endsWith('MemberLeave')) return `${nm('member')} left`;
    if (t.endsWith('EditGroup'))   return data?.newName ? `Group renamed to “${data.newName}”` : 'Group updated';
    if (t.endsWith('CreateJoinLink') || t.endsWith('EnableJoinLink')) return 'Invite link enabled';
    if (t.endsWith('DisableJoinLink')) return 'Invite link disabled';
    if (t.includes('Lock')) return 'Conversation locked';
    return 'Conversation updated';
  }

  // Message-type classification (3-way union: messageView | deletedMessageView | systemMessageView).
  function _msgIsSystem(msg)  { return !!msg?.data && !!msg.data['$type']; }
  function _msgIsDeleted(msg) { return !_msgIsSystem(msg) && (msg?.text == null || msg?.sender == null); }

  // Group reactions by emoji value, preserving first-seen order.
  function _groupReactions(reactions) {
    const order = [];
    const grouped = {};
    (reactions || []).forEach(r => {
      if (!grouped[r.value]) { grouped[r.value] = []; order.push(r.value); }
      grouped[r.value].push(r);
    });
    return order.map(value => ({ value, reactions: grouped[value] }));
  }

  function startDmsPolling() {
    stopDmsPolling();
    dmsPollTimer = setInterval(() => {
      if (dmsActiveConvoId) pollNewMessages();
    }, 30000);
  }

  function stopDmsPolling() {
    if (dmsPollTimer) { clearInterval(dmsPollTimer); dmsPollTimer = null; }
  }

  async function loadDmsList(append = false) {
    dmsOwnDid = ownProfile?.did;
    const listEl    = $('dms-list');
    const loadingEl = $('dms-loading');
    const emptyEl   = $('dms-empty');
    const errorEl   = $('dms-error');

    if (!append) {
      dmsConvoCursor   = null;
      listEl.innerHTML = '';
      loadingEl.hidden = false;
      emptyEl.hidden   = true;
      errorEl.hidden   = true;
    }

    try {
      const data   = await API.listConvos(append ? dmsConvoCursor : undefined);
      const convos = data.convos || [];
      dmsConvoCursor = data.cursor || null;
      loadingEl.hidden = true;

      // Requests inbox entry (only on the first page).
      if (!append) {
        try {
          const reqData = await API.listConvoRequests();
          // Keep only the convoView arms (they carry an "id").
          const requests = (reqData.requests || []).filter(r => r && r.id);
          if (requests.length) {
            listEl.appendChild(buildRequestsEntry(requests));
          }
        } catch { /* requests are best-effort */ }
      }

      if (!convos.length && !append && !listEl.children.length) {
        emptyEl.hidden = false;
        return;
      }

      convos.forEach(convo => {
        const li = buildConvoItem(convo);
        listEl.appendChild(li);
      });
    } catch (err) {
      loadingEl.hidden = true;
      errorEl.textContent = `Could not load messages: ${err.message}`;
      errorEl.hidden = false;
    }
  }

  // Up to 3 overlapping member avatars for a group row.
  function _avatarStackHtml(convo) {
    const avatars = _convoOthers(convo).slice(0, 3);
    const fb = window._bskyAvatarFallback || '';
    const imgs = avatars.map(m =>
      `<img class="dms-stack-avatar" src="${escHtml(m.avatar || fb)}" alt="">`
    ).join('');
    return `<div class="dms-avatar-stack">${imgs}</div>`;
  }

  function buildConvoItem(convo) {
    const li = document.createElement('li');
    li.className = 'dms-convo-item' + (convo.unreadCount > 0 ? ' dms-convo-unread' : '');
    li.dataset.convoId = convo.id;

    const isGroup = _convoIsGroup(convo);
    const lastMsg = convo.lastMessage;
    const previewRaw = _msgIsSystem(lastMsg)
      ? _systemMessageSummary(convo, lastMsg.data)
      : (lastMsg?.text || '');
    const preview = previewRaw ? previewRaw.slice(0, 60) + (previewRaw.length > 60 ? '\u2026' : '') : '';
    const ts = lastMsg?.sentAt ? formatTimestamp(lastMsg.sentAt) : '';
    const fb = window._bskyAvatarFallback || '';

    if (isGroup) {
      const name = _convoTitle(convo);
      const count = _convoMemberCount(convo);
      li.innerHTML = `
        ${_avatarStackHtml(convo)}
        <div class="dms-convo-info">
          <div class="dms-convo-name-row">
            <span class="dms-convo-name">${escHtml(name)}</span>
            <span class="dms-convo-ts">${escHtml(ts)}</span>
          </div>
          <div class="dms-convo-handle">${count} member${count === 1 ? '' : 's'}</div>
          <div class="dms-convo-preview">${escHtml(preview)}</div>
        </div>
        ${convo.unreadCount > 0 ? '<span class="dms-unread-dot" aria-label="Unread"></span>' : ''}
      `;
    } else {
      const others = _convoOthers(convo);
      const displayMember = others[0] || convo.members?.[0] || {};
      const name = displayMember.displayName || displayMember.handle || 'Unknown';
      const handle = displayMember.handle ? `@${displayMember.handle}` : '';
      const avatarSrc = displayMember.avatar || fb;
      li.innerHTML = `
        <img class="dms-convo-avatar" src="${escHtml(avatarSrc)}" alt="">\
        <div class="dms-convo-info">
          <div class="dms-convo-name-row">
            <span class="dms-convo-name">${escHtml(name)}</span>
            <span class="dms-convo-ts">${escHtml(ts)}</span>
          </div>
          <div class="dms-convo-handle">${escHtml(handle)}</div>
          <div class="dms-convo-preview">${escHtml(preview)}</div>
        </div>
        ${convo.unreadCount > 0 ? '<span class="dms-unread-dot" aria-label="Unread"></span>' : ''}
      `;
    }

    li.addEventListener('click', () => openDmsChat(convo));
    return li;
  }

  /* ---- Requests inbox ---- */
  function buildRequestsEntry(requests) {
    const li = document.createElement('li');
    li.className = 'dms-convo-item dms-requests-entry';
    li.innerHTML = `
      <div class="dms-requests-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
      </div>
      <div class="dms-convo-info">
        <div class="dms-convo-name">Requests</div>
        <div class="dms-convo-preview">${requests.length} message request${requests.length === 1 ? '' : 's'}</div>
      </div>
      <span class="dms-requests-badge">${requests.length}</span>
    `;
    li.addEventListener('click', () => openRequestsInbox(requests));
    return li;
  }

  function openRequestsInbox(requests) {
    const listEl = $('dms-list');
    listEl.innerHTML = '';
    $('dms-loading').hidden = true;
    $('dms-empty').hidden   = true;

    const header = document.createElement('li');
    header.className = 'dms-requests-header';
    header.innerHTML = `
      <button type="button" class="btn btn-ghost dms-requests-back" aria-label="Back to messages">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M15 18l-6-6 6-6"/></svg>
      </button>
      <span>Requests</span>
    `;
    header.querySelector('.dms-requests-back').addEventListener('click', () => loadDmsList());
    listEl.appendChild(header);

    requests.forEach(convo => listEl.appendChild(buildRequestRow(convo)));
  }

  function buildRequestRow(convo) {
    const li = document.createElement('li');
    li.className = 'dms-convo-item dms-request-row';
    const isGroup = _convoIsGroup(convo);
    const title = _convoTitle(convo);
    const fb = window._bskyAvatarFallback || '';
    const sub = isGroup
      ? `${_convoMemberCount(convo)} members`
      : (_convoOthers(convo)[0]?.handle ? `@${_convoOthers(convo)[0].handle}` : '');
    const avatarHtml = isGroup
      ? _avatarStackHtml(convo)
      : `<img class="dms-convo-avatar" src="${escHtml(_convoOthers(convo)[0]?.avatar || fb)}" alt="">`;

    li.innerHTML = `
      ${avatarHtml}
      <div class="dms-convo-info">
        <div class="dms-convo-name">${escHtml(title)}</div>
        <div class="dms-convo-handle">${escHtml(sub)}</div>
      </div>
      <div class="dms-request-actions">
        <button type="button" class="btn btn-primary dms-req-accept">Accept</button>
        <button type="button" class="btn btn-ghost dms-req-decline">Decline</button>
      </div>
    `;
    const acceptBtn  = li.querySelector('.dms-req-accept');
    const declineBtn = li.querySelector('.dms-req-decline');
    acceptBtn.addEventListener('click', async () => {
      acceptBtn.disabled = declineBtn.disabled = true;
      try {
        await API.acceptConvo(convo.id);
        li.remove();
        showBanner('Conversation accepted.');
        loadDmsList();
      } catch (err) {
        acceptBtn.disabled = declineBtn.disabled = false;
        showBanner(`Could not accept: ${err.message}`, true);
      }
    });
    declineBtn.addEventListener('click', async () => {
      acceptBtn.disabled = declineBtn.disabled = true;
      try {
        await API.leaveConvo(convo.id);
        li.remove();
        showBanner('Request declined.');
        loadDmsList();
      } catch (err) {
        acceptBtn.disabled = declineBtn.disabled = false;
        showBanner(`Could not decline: ${err.message}`, true);
      }
    });
    return li;
  }

  async function openDmsChat(convo) {
    dmsActiveConvoId = convo.id;
    dmsActiveConvo   = convo;
    dmsMessageCursor = null;
    dmsLastMessageId = null;
    dmsMessages      = [];

    const isGroup = _convoIsGroup(convo);
    $('dms-chat-title').textContent = _convoTitle(convo);
    setupChatHeader(convo);

    $('dms-list-panel').hidden  = true;
    $('dms-chat-panel').hidden  = false;
    $('dms-messages').innerHTML = '';
    $('dms-messages-loading').hidden = false;

    await loadMessages(false);
    startDmsPolling();
  }

  // Group convos get a member-count subtitle + a "Manage" button in the header
  // (in place of the 1:1 Leave button). Built dynamically since index.html is fixed.
  function setupChatHeader(convo) {
    const isGroup = _convoIsGroup(convo);
    const titleEl = $('dms-chat-title');
    const leaveBtn = $('dms-leave-btn');

    // Remove any previously injected group elements.
    document.getElementById('dms-manage-btn')?.remove();
    document.getElementById('dms-group-subtitle')?.remove();

    if (isGroup) {
      leaveBtn.hidden = true;
      const count = _convoMemberCount(convo);
      const sub = document.createElement('div');
      sub.id = 'dms-group-subtitle';
      sub.className = 'dms-group-subtitle';
      sub.textContent = `${count} member${count === 1 ? '' : 's'}`;
      titleEl.insertAdjacentElement('afterend', sub);

      const manageBtn = document.createElement('button');
      manageBtn.id = 'dms-manage-btn';
      manageBtn.type = 'button';
      manageBtn.className = 'btn btn-ghost dms-manage-btn';
      manageBtn.setAttribute('aria-label', 'Manage group');
      manageBtn.title = 'Manage group';
      manageBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/><circle cx="5" cy="12" r="1.6"/></svg>';
      manageBtn.addEventListener('click', () => openGroupManagePanel());
      leaveBtn.insertAdjacentElement('afterend', manageBtn);
    } else {
      leaveBtn.hidden = false;
    }
  }

  async function loadMessages(append = false) {
    const messagesEl = $('dms-messages');
    const loadingEl  = $('dms-messages-loading');

    try {
      const data = await API.getConvoMessages(dmsActiveConvoId, append ? dmsMessageCursor : undefined);
      const msgs = (data.messages || []).reverse();
      dmsMessageCursor = data.cursor || null;
      loadingEl.hidden = true;

      if (!msgs.length && !append) {
        messagesEl.innerHTML = '<div class="dms-no-msgs">No messages yet. Say hello!</div>';
        return;
      }

      const scrollBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight;
      const wasAtBottom  = scrollBottom < 60;

      msgs.forEach(msg => {
        if (append) {
          dmsMessages.unshift(msg);
          messagesEl.insertBefore(buildMessageBubble(msg), messagesEl.firstChild);
        } else {
          dmsMessages.push(msg);
          messagesEl.appendChild(buildMessageBubble(msg));
        }
      });

      if (!append && msgs.length > 0) {
        dmsLastMessageId = msgs[msgs.length - 1].id;
        API.updateRead(dmsActiveConvoId, dmsLastMessageId).catch(() => {});
        messagesEl.scrollTop = messagesEl.scrollHeight;
      } else if (wasAtBottom) {
        messagesEl.scrollTop = messagesEl.scrollHeight;
      }
    } catch (err) {
      loadingEl.hidden = true;
      console.warn('DM load error:', err.message); showBanner('Couldn\'t load this conversation.', true);
    }
  }

  async function pollNewMessages() {
    // Capture the convo BEFORE awaiting: switching chats mid-request used to
    // append the old chat's messages to the new one.
    const convoId = dmsActiveConvoId;
    if (!convoId) return;
    try {
      const data = await API.getConvoMessages(convoId);
      if (convoId !== dmsActiveConvoId) return;
      const msgs = (data.messages || []).reverse();
      if (!msgs.length) return;

      // Dedupe by id, not by "last seen id": a send advanced that id past other
      // people's unseen messages, and a burst bigger than one page never found it.
      const have = new Set(dmsMessages.map((m) => m.id));
      const fresh = msgs.filter((m) => m.id && !have.has(m.id));
      if (!fresh.length) return;

      const messagesEl = $('dms-messages');
      const wasAtBottom = (messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight) < 60;
      messagesEl.querySelector('.dms-no-msgs')?.remove();
      fresh.forEach((msg) => {
        dmsMessages.push(msg);
        messagesEl.appendChild(buildMessageBubble(msg));
      });

      dmsLastMessageId = msgs[msgs.length - 1].id;
      API.updateRead(convoId, dmsLastMessageId).catch(() => {});

      if (wasAtBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
    } catch (err) {
      // A 30s poll: one miss is fine, but don't hide it entirely.
      console.warn('DM poll failed:', err.message);
    }
  }

  function buildMessageBubble(msg) {
    // System messages render as centered pills (group events).
    if (_msgIsSystem(msg)) {
      const pill = document.createElement('div');
      pill.className = 'dms-system-pill';
      pill.textContent = _systemMessageSummary(dmsActiveConvo, msg.data);
      return pill;
    }

    const isMine   = msg.sender?.did === dmsOwnDid;
    const isGroup  = _convoIsGroup(dmsActiveConvo);
    const deleted  = _msgIsDeleted(msg);
    const wrap = document.createElement('div');
    wrap.className = 'dms-bubble-wrap ' + (isMine ? 'dms-bubble-mine' : 'dms-bubble-theirs');
    if (msg.id) wrap.dataset.messageId = msg.id;

    // Row: optional sender avatar (incoming group messages) + bubble.
    const row = document.createElement('div');
    row.className = 'dms-bubble-row';

    if (isGroup && !isMine) {
      const sender = (dmsActiveConvo?.members || []).find(m => m.did === msg.sender?.did);
      const img = document.createElement('img');
      img.className = 'dms-bubble-sender-avatar';
      img.src = sender?.avatar || window._bskyAvatarFallback || '';
      img.alt = '';
      img.onerror = function () { this.src = window._bskyAvatarFallback || ''; };
      row.appendChild(img);
    }

    const bubble = document.createElement('div');
    bubble.className = 'dms-bubble' + (deleted ? ' dms-bubble-deleted' : '');
    bubble.textContent = deleted ? 'Message deleted' : (msg.text || '');

    // Reaction picker — tapping the bubble reveals a small emoji bar.
    if (!deleted && msg.id) {
      const picker = document.createElement('div');
      picker.className = 'dms-reaction-picker';
      DM_REACTIONS.forEach(emoji => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dms-reaction-pick';
        b.textContent = emoji;
        b.addEventListener('click', (e) => { e.stopPropagation(); toggleReaction(msg, emoji); });
        picker.appendChild(b);
      });
      bubble.addEventListener('click', () => {
        const open = picker.classList.toggle('dms-reaction-picker-open');
        if (open) {
          document.querySelectorAll('.dms-reaction-picker-open').forEach(p => {
            if (p !== picker) p.classList.remove('dms-reaction-picker-open');
          });
        }
      });
      row.appendChild(bubble);
      row.appendChild(picker);
    } else {
      row.appendChild(bubble);
    }

    wrap.appendChild(row);

    // Existing reactions as pills.
    if (!deleted && msg.reactions && msg.reactions.length) {
      wrap.appendChild(buildReactionPills(msg));
    }

    const ts = document.createElement('time');
    ts.className = 'dms-bubble-ts';
    ts.textContent = msg.sentAt ? formatTimestamp(msg.sentAt) : '';
    wrap.appendChild(ts);

    return wrap;
  }

  // Grouped emoji-count pills; my own reactions highlighted; tap toggles.
  function buildReactionPills(msg) {
    const container = document.createElement('div');
    container.className = 'dms-reaction-pills';
    _groupReactions(msg.reactions).forEach(({ value, reactions }) => {
      const mine = reactions.some(r => r.sender?.did === dmsOwnDid);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'dms-reaction-pill' + (mine ? ' dms-reaction-pill-mine' : '');
      pill.innerHTML = `<span class="dms-reaction-emoji">${escHtml(value)}</span><span class="dms-reaction-count">${reactions.length}</span>`;
      pill.addEventListener('click', () => toggleReaction(msg, value));
      container.appendChild(pill);
    });
    return container;
  }

  // Add my reaction, or remove it if I've already reacted with this emoji.
  // The API returns the updated message; replace local state + rerender the bubble.
  async function toggleReaction(msg, emoji) {
    const alreadyMine = (msg.reactions || []).some(
      r => r.value === emoji && r.sender?.did === dmsOwnDid
    );
    try {
      const resp = alreadyMine
        ? await API.removeReaction(dmsActiveConvoId, msg.id, emoji)
        : await API.addReaction(dmsActiveConvoId, msg.id, emoji);
      const updated = resp?.message;
      if (!updated) return;
      // Replace in dmsMessages and rerender the corresponding bubble.
      const idx = dmsMessages.findIndex(m => m.id === msg.id);
      if (idx !== -1) dmsMessages[idx] = updated;
      const oldWrap = $('dms-messages').querySelector(`[data-message-id="${cssEscape(msg.id)}"]`);
      if (oldWrap) oldWrap.replaceWith(buildMessageBubble(updated));
    } catch (err) {
      showBanner(`Couldn't update reaction: ${err.message}`, true);
    }
  }

  // Minimal CSS.escape fallback for attribute selectors.
  function cssEscape(s) {
    if (window.CSS && CSS.escape) return CSS.escape(s);
    return String(s).replace(/["\\]/g, '\\$&');
  }

  /* ---- New conversation (multi-select → 1:1 or group) + join-via-link ---- */
  let dmsSelectedRecipients = [];   // [{did, handle, displayName, avatar}]

  // Lazily inject the extra new-convo UI (chips, group-name input, create + join)
  // into the existing #dms-new-search container, once.
  function ensureNewConvoUI() {
    if (document.getElementById('dms-new-chips')) return;
    const searchEl = $('dms-new-search');

    const chips = document.createElement('div');
    chips.id = 'dms-new-chips';
    chips.className = 'dms-new-chips';
    searchEl.insertBefore(chips, $('dms-new-input'));

    const groupRow = document.createElement('div');
    groupRow.id = 'dms-new-group-row';
    groupRow.className = 'dms-new-group-row';
    groupRow.hidden = true;
    groupRow.innerHTML = `
      <input type="text" id="dms-new-group-name" class="dms-new-input" placeholder="Group name…" maxlength="64" autocomplete="off">
      <button type="button" class="btn btn-primary dms-new-create-btn" id="dms-new-create-btn">Create group</button>
    `;
    searchEl.appendChild(groupRow);

    const startRow = document.createElement('div');
    startRow.id = 'dms-new-start-row';
    startRow.className = 'dms-new-start-row';
    startRow.hidden = true;
    startRow.innerHTML = `<button type="button" class="btn btn-primary dms-new-create-btn" id="dms-new-start-btn">Start conversation</button>`;
    searchEl.appendChild(startRow);

    const joinRow = document.createElement('div');
    joinRow.id = 'dms-new-join-row';
    joinRow.className = 'dms-new-join-row';
    joinRow.innerHTML = `
      <div class="dms-new-join-label">Join a group via invite link</div>
      <div class="dms-new-join-input-row">
        <input type="text" id="dms-new-join-input" class="dms-new-input" placeholder="bsky.app/messages/join/… or code" autocomplete="off">
        <button type="button" class="btn btn-secondary" id="dms-new-join-btn">Join</button>
      </div>
      <div id="dms-new-join-status" class="dms-new-join-status" hidden></div>
    `;
    searchEl.appendChild(joinRow);

    $('dms-new-create-btn').addEventListener('click', () => createGroupFromSelection());
    $('dms-new-start-btn').addEventListener('click', () => startOneToOne());
    $('dms-new-join-btn').addEventListener('click', () => joinViaLink());
    $('dms-new-join-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); joinViaLink(); } });
  }

  function resetNewConvoUI() {
    dmsSelectedRecipients = [];
    $('dms-new-input').value = '';
    $('dms-new-results').innerHTML = '';
    if (document.getElementById('dms-new-chips')) {
      $('dms-new-chips').innerHTML = '';
      $('dms-new-group-row').hidden = true;
      $('dms-new-start-row').hidden = true;
      $('dms-new-group-name').value = '';
      $('dms-new-join-input').value = '';
      $('dms-new-join-status').hidden = true;
    }
  }

  function renderRecipientChips() {
    const chips = $('dms-new-chips');
    chips.innerHTML = '';
    dmsSelectedRecipients.forEach(actor => {
      const chip = document.createElement('span');
      chip.className = 'dms-recipient-chip';
      chip.innerHTML = `<span>${escHtml(actor.displayName || actor.handle)}</span><button type="button" class="dms-chip-x" aria-label="Remove">×</button>`;
      chip.querySelector('.dms-chip-x').addEventListener('click', () => {
        dmsSelectedRecipients = dmsSelectedRecipients.filter(a => a.did !== actor.did);
        renderRecipientChips();
      });
      chips.appendChild(chip);
    });
    // Group name needed when 2+ recipients; otherwise a simple "Start conversation".
    const n = dmsSelectedRecipients.length;
    $('dms-new-group-row').hidden = n < 2;
    $('dms-new-start-row').hidden = n !== 1;
  }

  $('dms-new-btn').addEventListener('click', () => {
    const searchEl = $('dms-new-search');
    ensureNewConvoUI();
    searchEl.hidden = !searchEl.hidden;
    if (!searchEl.hidden) { resetNewConvoUI(); renderRecipientChips(); $('dms-new-input').focus(); }
  });

  let dmsNewSearchTimer = null;
  $('dms-new-input').addEventListener('input', (e) => {
    clearTimeout(dmsNewSearchTimer);
    const q = e.target.value.trim();
    if (!q) { $('dms-new-results').innerHTML = ''; return; }
    dmsNewSearchTimer = setTimeout(async () => {
      try {
        const data   = await API.searchActors(q, 8);
        const actors = data.actors || [];
        const resultsEl = $('dms-new-results');
        resultsEl.innerHTML = '';
        actors.forEach(actor => {
          if (dmsSelectedRecipients.some(a => a.did === actor.did)) return;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dms-new-result-btn';
          btn.innerHTML = `
            <img class="dms-convo-avatar" src="${escHtml(actor.avatar || '')}" alt="">
            <div>
              <div class="dms-convo-name">${escHtml(actor.displayName || actor.handle)}</div>
              <div class="dms-convo-handle">@${escHtml(actor.handle)}</div>
            </div>
          `;
          btn.addEventListener('click', () => {
            dmsSelectedRecipients.push({
              did: actor.did, handle: actor.handle,
              displayName: actor.displayName, avatar: actor.avatar,
            });
            $('dms-new-input').value = '';
            $('dms-new-results').innerHTML = '';
            renderRecipientChips();
            $('dms-new-input').focus();
          });
          resultsEl.appendChild(btn);
        });
      } catch { /* silent */ }
    }, 300);
  });

  async function startOneToOne() {
    if (dmsSelectedRecipients.length !== 1) return;
    const btn = $('dms-new-start-btn');
    btn.disabled = true;
    try {
      const convoData = await API.getConvoForMembers([dmsSelectedRecipients[0].did]);
      $('dms-new-search').hidden = true;
      resetNewConvoUI();
      await openDmsChat(convoData.convo);
    } catch (err) {
      showBanner(`Could not open conversation: ${err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  }

  async function createGroupFromSelection() {
    const name = $('dms-new-group-name').value.trim();
    if (dmsSelectedRecipients.length < 2) return;
    if (!name) { showBanner('Enter a group name.', true); return; }
    const btn = $('dms-new-create-btn');
    btn.disabled = true;
    try {
      // Creator is excluded from members per the lexicon.
      const dids = dmsSelectedRecipients.map(a => a.did);
      const resp = await API.createGroup(name, dids);
      $('dms-new-search').hidden = true;
      resetNewConvoUI();
      await openDmsChat(resp.convo);
    } catch (err) {
      showBanner(`Could not create group: ${err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  }

  // Extract a join code from a pasted bsky.app/messages/join/<code> URL or a raw code.
  function extractJoinCode(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    try {
      const u = new URL(trimmed);
      if (u.host) {
        const comps = u.pathname.split('/').filter(Boolean);
        if (comps.length) return comps[comps.length - 1];
      }
    } catch { /* not a URL */ }
    return trimmed;
  }

  async function joinViaLink() {
    const code = extractJoinCode($('dms-new-join-input').value);
    if (!code) return;
    const btn = $('dms-new-join-btn');
    const statusEl = $('dms-new-join-status');
    btn.disabled = true;
    statusEl.hidden = true;
    try {
      const resp = await API.requestJoinGroup(code);
      if (resp.status === 'joined' && resp.convo) {
        $('dms-new-search').hidden = true;
        resetNewConvoUI();
        await openDmsChat(resp.convo);
      } else {
        statusEl.textContent = "Request sent. You'll join once an admin approves.";
        statusEl.hidden = false;
        $('dms-new-join-input').value = '';
      }
    } catch (err) {
      statusEl.textContent = "Couldn't join with that link. Check the code and try again.";
      statusEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }

  $('dms-compose-text').addEventListener('input', (e) => {
    const len = e.target.value.length;
    $('dms-compose-count').textContent = `${len}/1000`;
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
  });

  $('dms-compose-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const textEl = $('dms-compose-text');
    const text   = textEl.value.trim();
    if (!text || !dmsActiveConvoId) return;
    const sendBtn = $('dms-send-btn');
    sendBtn.disabled = true;
    try {
      const msg = await API.sendMessage(dmsActiveConvoId, text);
      textEl.value = '';
      textEl.style.height = 'auto';
      $('dms-compose-count').textContent = '0/1000';
      const messagesEl = $('dms-messages');
      const noMsgs = messagesEl.querySelector('.dms-no-msgs');
      if (noMsgs) noMsgs.remove();
      const localMsg = { ...msg, sender: { did: dmsOwnDid }, reactions: msg.reactions || [] };
      dmsMessages.push(localMsg);
      messagesEl.appendChild(buildMessageBubble(localMsg));
      dmsLastMessageId = msg.id;
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } catch (err) {
      showBanner(`Send failed: ${err.message}`);
    } finally {
      sendBtn.disabled = false;
      textEl.focus();
    }
  });

  $('dms-back-btn').addEventListener('click', () => {
    stopDmsPolling();
    closeGroupManagePanel();
    dmsActiveConvoId = null;
    dmsActiveConvo   = null;
    dmsMessages      = [];
    document.getElementById('dms-manage-btn')?.remove();
    document.getElementById('dms-group-subtitle')?.remove();
    $('dms-leave-btn').hidden = false;
    $('dms-chat-panel').hidden = true;
    $('dms-list-panel').hidden = false;
    loadDmsList();
  });

  $('dms-leave-btn').addEventListener('click', async () => {
    if (!dmsActiveConvoId) return;
    const convoId = dmsActiveConvoId;
    const name    = $('dms-chat-title').textContent;
    if (!confirm(`Leave your conversation with ${name}? This cannot be undone.`)) return;
    const btn = $('dms-leave-btn');
    btn.disabled = true;
    try {
      await API.leaveConvo(convoId);
      stopDmsPolling();
      dmsActiveConvoId = null;
      dmsActiveConvo   = null;
      $('dms-chat-panel').hidden = true;
      $('dms-list-panel').hidden = false;
      loadDmsList();
      showBanner('Left conversation.');
    } catch (err) {
      showBanner(`Could not leave conversation: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  /* ---- Group manage panel (members, add/remove, invite link, leave) ---- */
  function closeGroupManagePanel() {
    document.getElementById('dms-group-panel-overlay')?.remove();
  }

  function openGroupManagePanel() {
    if (!dmsActiveConvo || !_convoIsGroup(dmsActiveConvo)) return;
    closeGroupManagePanel();
    const convo = dmsActiveConvo;

    const overlay = document.createElement('div');
    overlay.id = 'dms-group-panel-overlay';
    overlay.className = 'dms-group-panel-overlay';
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeGroupManagePanel(); });

    const panel = document.createElement('div');
    panel.className = 'dms-group-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Manage group');

    const link = _convoJoinLink(convo);
    const linkSection = link && link.code
      ? `<div class="dms-invite-url-row">
           <input type="text" class="dms-new-input dms-invite-url" id="dms-invite-url" readonly value="https://bsky.app/messages/join/${escHtml(link.code)}">
           <button type="button" class="btn btn-secondary" id="dms-invite-copy">Copy</button>
         </div>`
      : `<button type="button" class="btn btn-secondary" id="dms-invite-create">Create invite link</button>`;

    panel.innerHTML = `
      <div class="dms-group-panel-header">
        <h3>${escHtml(_convoTitle(convo))}</h3>
        <button type="button" class="btn btn-ghost dms-group-panel-close" id="dms-group-panel-close" aria-label="Close">×</button>
      </div>
      <div class="dms-group-panel-body">
        <div class="dms-group-section">
          <div class="dms-group-section-head">
            <span class="dms-group-section-title">Members (${_convoMemberCount(convo)})</span>
            <button type="button" class="btn btn-secondary dms-group-add-btn" id="dms-group-add-btn">Add people</button>
          </div>
          <div id="dms-group-add-search" class="dms-group-add-search" hidden>
            <input type="search" id="dms-group-add-input" class="dms-new-input" placeholder="Find a person (@handle)…" autocomplete="off">
            <div id="dms-group-add-results" class="dms-new-results"></div>
          </div>
          <ul class="dms-group-members" id="dms-group-members"></ul>
        </div>
        <div class="dms-group-section">
          <div class="dms-group-section-title">Invite link</div>
          <div id="dms-invite-section">${linkSection}</div>
        </div>
        <div class="dms-group-section">
          <button type="button" class="btn btn-danger dms-group-leave-btn" id="dms-group-leave-btn">Leave group</button>
        </div>
      </div>
    `;
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    renderGroupMembers(convo);

    $('dms-group-panel-close').addEventListener('click', () => closeGroupManagePanel());
    $('dms-group-add-btn').addEventListener('click', () => {
      const s = $('dms-group-add-search');
      s.hidden = !s.hidden;
      if (!s.hidden) $('dms-group-add-input').focus();
    });

    let addSearchTimer = null;
    $('dms-group-add-input').addEventListener('input', (e) => {
      clearTimeout(addSearchTimer);
      const q = e.target.value.trim();
      const resultsEl = $('dms-group-add-results');
      if (!q) { resultsEl.innerHTML = ''; return; }
      addSearchTimer = setTimeout(async () => {
        try {
          const data = await API.searchActors(q, 8);
          resultsEl.innerHTML = '';
          (data.actors || []).forEach(actor => {
            if ((dmsActiveConvo.members || []).some(m => m.did === actor.did)) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dms-new-result-btn';
            btn.innerHTML = `
              <img class="dms-convo-avatar" src="${escHtml(actor.avatar || '')}" alt="">
              <div>
                <div class="dms-convo-name">${escHtml(actor.displayName || actor.handle)}</div>
                <div class="dms-convo-handle">@${escHtml(actor.handle)}</div>
              </div>`;
            btn.addEventListener('click', () => addGroupMember(actor));
            resultsEl.appendChild(btn);
          });
        } catch { /* silent */ }
      }, 300);
    });

    $('dms-group-leave-btn').addEventListener('click', () => leaveGroup());

    if (link && link.code) {
      $('dms-invite-copy').addEventListener('click', () => {
        const url = `https://bsky.app/messages/join/${link.code}`;
        navigator.clipboard?.writeText(url).then(
          () => showBanner('Invite link copied.'),
          () => showBanner('Could not copy link.', true)
        );
      });
    } else {
      $('dms-invite-create').addEventListener('click', () => createInviteLink());
    }
  }

  function renderGroupMembers(convo) {
    const ul = document.getElementById('dms-group-members');
    if (!ul) return;
    ul.innerHTML = '';
    const fb = window._bskyAvatarFallback || '';
    (convo.members || []).forEach(member => {
      const li = document.createElement('li');
      li.className = 'dms-group-member';
      const isMe = member.did === dmsOwnDid;
      li.innerHTML = `
        <img class="dms-convo-avatar" src="${escHtml(member.avatar || fb)}" alt="">
        <div class="dms-group-member-info">
          <div class="dms-convo-name">${escHtml(member.displayName || member.handle || 'Unknown')}${isMe ? ' <span class="dms-you-tag">(you)</span>' : ''}</div>
          <div class="dms-convo-handle">@${escHtml(member.handle || '')}</div>
        </div>
        ${isMe ? '' : '<button type="button" class="btn btn-ghost dms-member-remove" aria-label="Remove member" title="Remove">×</button>'}
      `;
      const removeBtn = li.querySelector('.dms-member-remove');
      if (removeBtn) removeBtn.addEventListener('click', () => removeGroupMember(member));
      ul.appendChild(li);
    });
  }

  async function addGroupMember(actor) {
    try {
      const resp = await API.addGroupMembers(dmsActiveConvoId, [actor.did]);
      dmsActiveConvo = resp.convo;
      setupChatHeader(dmsActiveConvo);
      renderGroupMembers(dmsActiveConvo);
      const head = document.querySelector('.dms-group-section-title');
      if (head) head.textContent = `Members (${_convoMemberCount(dmsActiveConvo)})`;
      $('dms-group-add-search').hidden = true;
      $('dms-group-add-input').value = '';
      $('dms-group-add-results').innerHTML = '';
      showBanner(`Added ${actor.displayName || actor.handle}.`);
    } catch (err) {
      showBanner(`Could not add member: ${err.message}`, true);
    }
  }

  async function removeGroupMember(member) {
    if (!confirm(`Remove ${member.displayName || member.handle} from the group?`)) return;
    try {
      const resp = await API.removeGroupMembers(dmsActiveConvoId, [member.did]);
      dmsActiveConvo = resp.convo;
      setupChatHeader(dmsActiveConvo);
      renderGroupMembers(dmsActiveConvo);
      const head = document.querySelector('.dms-group-section-title');
      if (head) head.textContent = `Members (${_convoMemberCount(dmsActiveConvo)})`;
      showBanner(`Removed ${member.displayName || member.handle}.`);
    } catch (err) {
      showBanner(`Could not remove member: ${err.message}`, true);
    }
  }

  async function createInviteLink() {
    const btn = document.getElementById('dms-invite-create');
    if (btn) btn.disabled = true;
    try {
      const resp = await API.createJoinLink(dmsActiveConvoId);
      const code = resp.joinLink?.code;
      if (!code) throw new Error('No code returned');
      const section = document.getElementById('dms-invite-section');
      section.innerHTML = `
        <div class="dms-invite-url-row">
          <input type="text" class="dms-new-input dms-invite-url" id="dms-invite-url" readonly value="https://bsky.app/messages/join/${escHtml(code)}">
          <button type="button" class="btn btn-secondary" id="dms-invite-copy">Copy</button>
        </div>`;
      $('dms-invite-copy').addEventListener('click', () => {
        navigator.clipboard?.writeText(`https://bsky.app/messages/join/${code}`).then(
          () => showBanner('Invite link copied.'),
          () => showBanner('Could not copy link.', true)
        );
      });
      showBanner('Invite link created.');
    } catch (err) {
      if (btn) btn.disabled = false;
      showBanner(`Could not create invite link: ${err.message}`, true);
    }
  }

  async function leaveGroup() {
    if (!dmsActiveConvoId) return;
    if (!confirm('Leave this group? You will stop receiving its messages.')) return;
    const convoId = dmsActiveConvoId;
    try {
      await API.leaveConvo(convoId);
      stopDmsPolling();
      closeGroupManagePanel();
      document.getElementById('dms-manage-btn')?.remove();
      document.getElementById('dms-group-subtitle')?.remove();
      $('dms-leave-btn').hidden = false;
      dmsActiveConvoId = null;
      dmsActiveConvo   = null;
      dmsMessages      = [];
      $('dms-chat-panel').hidden = true;
      $('dms-list-panel').hidden = false;
      loadDmsList();
      showBanner('Left group.');
    } catch (err) {
      showBanner(`Could not leave group: ${err.message}`, true);
    }
  }

  /* ================================================================
     M14: NETWORK CONSTELLATION
  ================================================================ */
  let constellationSimulation    = null;
  let constellationSvg           = null;
  let constellationActiveNode    = null;
  let constellationAlwaysVisible = new Set(); // seed + top-N DIDs

  // Max nodes — keep it legible
  const CONSTELLATION_MAX_NODES = 60;

  function openConstellationFor(query) {
    if (!query && ($('constellation-graph').childElementCount || !$('constellation-loading').hidden)) return;
    const q = query || (ownProfile ? '@' + ownProfile.handle : '');
    if (!q) return;
    $('constellation-search-input').value = q;
    runConstellation(q);
  }

  async function runConstellation(query) {
    const graphEl   = $('constellation-graph');
    const loadingEl = $('constellation-loading');
    const emptyEl   = $('constellation-empty');
    const infoEl    = $('constellation-info');

    if (constellationSimulation) { constellationSimulation.stop(); constellationSimulation = null; }
    dismissConstellationPanel(); // clears activeNode + removes focus card
    if (constellationSvg) { constellationSvg.remove(); constellationSvg = null; }
    constellationAlwaysVisible = new Set();
    graphEl.innerHTML = '';
    loadingEl.hidden  = false;
    emptyEl.hidden    = true;
    infoEl.hidden     = true;

    try {
      const nodeMap = new Map();
      const edgeMap = new Map();

      const addNode = (author, bonus = 0) => {
        if (!author?.did) return;
        if (!nodeMap.has(author.did)) {
          nodeMap.set(author.did, {
            id:     author.did,
            handle: author.handle || '',
            name:   author.displayName || author.handle || '',
            avatar: author.avatar || '',
            count:  0,
          });
        }
        nodeMap.get(author.did).count += 1 + bonus;
      };

      const addEdge = (didA, didB, type = 'reply') => {
        if (!didA || !didB || didA === didB) return;
        const key = [didA, didB].sort().join('|');
        if (!edgeMap.has(key)) edgeMap.set(key, { source: didA, target: didB, weight: 0, type });
        const e = edgeMap.get(key);
        e.weight++;
        // Upgrade type: reply < follow < mutual
        if (type === 'mutual' || (type === 'follow' && e.type === 'reply')) e.type = type;
      };

      // Profile mode only for something handle-shaped (@x, x.bsky.social, did:…);
      // a bare topic word like "climate" is a search, not a handle lookup.
      const q0 = query.trim();
      const isProfileMode = !q0.includes(' ') && (q0.startsWith('@') || q0.startsWith('did:') || /^[\w-]+(\.[\w-]+)+$/.test(q0));
      const seedHandle    = isProfileMode ? query.trim().replace(/^@/, '') : null;

      // Update URL so this constellation is bookmarkable/shareable
      if (isProfileMode && seedHandle) {
        replaceEntry(
          { view: 'constellation', actor: seedHandle },
          
          `?view=constellation&actor=${encodeURIComponent(seedHandle)}`
        );
      } else {
        replaceEntry(
          { view: 'constellation', q: query.trim() },
          
          `?view=constellation&q=${encodeURIComponent(query.trim())}`
        );
      }

      if (isProfileMode && seedHandle) {
        const [postsData, followsData, followersData] = await Promise.allSettled([
          API.getAuthorFeedWithReplies(seedHandle, 100),
          API.getActorFollows(seedHandle, 100),
          API.getActorFollowers(seedHandle, 100),
        ]);

        let seedDid = null;

        // Posts → reply edges
        const posts = postsData.status === 'fulfilled' ? (postsData.value.feed || []) : [];
        posts.forEach(item => {
          const p = item.post;
          if (!p) return;
          addNode(p.author);
          if (!seedDid && p.author?.handle?.toLowerCase() === seedHandle.toLowerCase()) seedDid = p.author.did;
          // Feed-level reply context gives us the parent author object directly
          if (item.reply?.parent?.author) {
            addNode(item.reply.parent.author);
            addEdge(p.author.did, item.reply.parent.author.did, 'reply');
          } else {
            const m = (p.record?.reply?.parent?.uri || '').match(/^at:\/\/(did:[^/]+)\//);
            if (m) addEdge(p.author.did, m[1], 'reply');
          }
        });

        // Follows + followers → mutual detection
        const followsDids    = new Set();
        const followersDids  = new Set();

        const follows = followsData.status === 'fulfilled' ? (followsData.value.follows || []) : [];
        follows.forEach(a => { addNode(a, 1); followsDids.add(a.did); });

        const followers = followersData.status === 'fulfilled' ? (followersData.value.followers || []) : [];
        followers.forEach(a => { addNode(a, 1); followersDids.add(a.did); });

        // Resolve seed DID if not found from posts
        if (!seedDid) {
          const sp = await API.getActorProfile(seedHandle).catch(() => null);
          if (sp) { addNode(sp, 5); seedDid = sp.did; }
        }

        if (seedDid) {
          nodeMap.get(seedDid).isSeed = true;
          // Mutual follows — stronger edge
          followsDids.forEach(did => {
            const type = followersDids.has(did) ? 'mutual' : 'follow';
            addEdge(seedDid, did, type);
          });
          // Followers who don't follow back
          followersDids.forEach(did => {
            if (!followsDids.has(did)) addEdge(did, seedDid, 'follow');
          });
        }

      } else {
        // Keyword mode: search posts, reply edges only
        const data  = await API.searchPosts(query, 'latest', 100);
        const posts = data.posts || [];
        posts.forEach(p => {
          addNode(p.author);
          const m = (p.record?.reply?.parent?.uri || '').match(/^at:\/\/(did:[^/]+)\//);
          if (m) addEdge(p.author.did, m[1], 'reply');
        });
      }

      // Compute degree for each node (number of edges)
      nodeMap.forEach(n => { n.degree = 0; });
      edgeMap.forEach(e => {
        if (nodeMap.has(e.source)) nodeMap.get(e.source).degree++;
        if (nodeMap.has(e.target)) nodeMap.get(e.target).degree++;
      });

      // Prune: remove edges with very low weight in large graphs (keep weight ≥ 2 for reply, all for follow/mutual)
      const totalNodes = nodeMap.size;
      if (totalNodes > 30) {
        for (const [key, e] of edgeMap) {
          if (e.type === 'reply' && e.weight < 2) edgeMap.delete(key);
        }
      }

      // Remove edges where one end isn't in the node map
      for (const [key, e] of edgeMap) {
        if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) edgeMap.delete(key);
      }

      // Score nodes: seed > mutual > high-degree > count
      const scoreNode = n => {
        if (n.isSeed) return 1e9;
        const edgesFromMap = [...edgeMap.values()].filter(e =>
          (e.source === n.id || e.target === n.id)
        );
        const mutualScore = edgesFromMap.filter(e => e.type === 'mutual').length * 10;
        return mutualScore + n.degree * 3 + n.count;
      };

      let nodes = [...nodeMap.values()];
      if (nodes.length > CONSTELLATION_MAX_NODES) {
        nodes = nodes
          .sort((a, b) => scoreNode(b) - scoreNode(a))
          .slice(0, CONSTELLATION_MAX_NODES);
        const keepDids = new Set(nodes.map(n => n.id));
        for (const [key, e] of edgeMap) {
          if (!keepDids.has(e.source) || !keepDids.has(e.target)) edgeMap.delete(key);
        }
      }

      // After final node set, re-remove dangling edges
      for (const [key, e] of edgeMap) {
        if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) edgeMap.delete(key);
      }

      const links = [...edgeMap.values()];

      loadingEl.hidden = true;

      if (!nodes.length) {
        emptyEl.hidden = false;
        return;
      }

      const replyCount  = links.filter(l => l.type === 'reply').length;
      const mutualCount = links.filter(l => l.type === 'mutual').length;
      const followCount = links.filter(l => l.type === 'follow').length;
      let parts = [`${nodes.length} people`];
      if (replyCount)  parts.push(`${replyCount} repl${replyCount === 1 ? 'y' : 'ies'}`);
      if (mutualCount) parts.push(`${mutualCount} mutual${mutualCount === 1 ? '' : 's'}`);
      if (followCount) parts.push(`${followCount} follow${followCount === 1 ? '' : 's'}`);
      infoEl.textContent = parts.join(' · ');
      infoEl.hidden = false;

      renderConstellationGraph(graphEl, nodes, links, query);
    } catch (err) {
      loadingEl.hidden = true;
      emptyEl.hidden   = false;
      const p = emptyEl.querySelector('p');
      if (p) p.textContent = `Error: ${err.message}`;
    }
  }

  // Active node focus card state
  let constellationPanel = null;

  function dismissConstellationPanel() {
    if (constellationPanel) {
      const el = constellationPanel;
      el.classList.remove('is-open');
      // Remove label visibility for deselected node if not in always-visible set
      if (constellationActiveNode && constellationSvg) {
        if (!constellationAlwaysVisible.has(constellationActiveNode)) {
          constellationSvg.selectAll('.c-node-label')
            .filter(n => n.id === constellationActiveNode)
            .classed('c-node-label--visible', false);
        }
        constellationSvg.selectAll('.c-node')
          .classed('c-node--active', false);
      }
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
      constellationPanel = null;
    }
    constellationActiveNode = null;
  }

  function showNodeFocusCard(d) {
    dismissConstellationPanel();
    constellationActiveNode = d.id;

    // Highlight the selected node and show its label
    if (constellationSvg) {
      constellationSvg.selectAll('.c-node')
        .classed('c-node--active', n => n.id === d.id);
      constellationSvg.selectAll('.c-node-label')
        .filter(n => n.id === d.id)
        .classed('c-node-label--visible', true);
    }

    const viewEl = $('view-constellation');
    const card = document.createElement('div');
    card.className = 'c-node-focus';
    const exploreHtml = d.isSeed ? '' : `
        <button class="btn btn-primary cnf-btn" id="cnf-explore-btn">Explore connections</button>`;

    card.innerHTML = `
      <div class="cnf-header">
        <div class="cnf-avatar-wrap">
          <img class="cnf-avatar" src="${escHtml(d.avatar || '')}" alt="">
          <div class="cnf-avatar-placeholder" aria-hidden="true"></div>
        </div>
        <div class="cnf-info">
          <div class="cnf-name">${d.name ? d.name.replace(/</g,'&lt;') : '@' + d.handle}</div>
          <div class="cnf-handle">@${d.handle.replace(/</g,'&lt;')}</div>
          <div class="cnf-stats" id="cnf-stats-inner">
            <span class="cnf-stat-loading">···</span>
          </div>
        </div>
        <button class="cnf-close" aria-label="Dismiss">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="cnf-btns">${exploreHtml}
        <button class="btn btn-ghost cnf-btn" id="cnf-profile-btn">View profile</button>
      </div>
    `;

    viewEl.appendChild(card);
    constellationPanel = card;

    // Animate in after paint
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('is-open')));

    // Async: fetch follower/following counts
    API.getActorProfile(d.handle).then(p => {
      const statsEl = card.querySelector('#cnf-stats-inner');
      if (!statsEl || !p) return;
      statsEl.innerHTML =
        `<span>${formatCount(p.followersCount || 0)} <span class="cnf-stat-label">followers</span></span>` +
        `<span>${formatCount(p.followsCount || 0)} <span class="cnf-stat-label">following</span></span>`;
    }).catch(() => {
      const statsEl = card.querySelector('#cnf-stats-inner');
      if (statsEl) statsEl.innerHTML = '';
    });

    const exploreBtn = card.querySelector('#cnf-explore-btn');
    if (exploreBtn) {
      exploreBtn.addEventListener('click', e => {
        e.stopPropagation();
        dismissConstellationPanel();
        $('constellation-search-input').value = '@' + d.handle;
        runConstellation('@' + d.handle);
      });
    }

    card.querySelector('#cnf-profile-btn').addEventListener('click', e => {
      e.stopPropagation();
      dismissConstellationPanel();
      openProfile(d.handle);
    });

    card.querySelector('.cnf-close').addEventListener('click', e => {
      e.stopPropagation();
      dismissConstellationPanel();
    });

    // Prevent taps inside card from bubbling to SVG background dismiss handler
    makeActivatable(card);
    card.addEventListener('click', e => e.stopPropagation());
  }

  function renderConstellationGraph(container, nodes, links, query) {
    const W = container.offsetWidth  || 600;
    const H = container.offsetHeight || 500;

    // Compute radius per node: seed bigger, others scaled by degree
    const maxDeg = Math.max(...nodes.map(n => n.degree || 1), 1);
    const nodeR = d => {
      if (d.isSeed) return 18;
      const base = 7;
      const scale = Math.sqrt((d.degree || 1) / maxDeg);
      return Math.round(base + scale * 8);
    };

    const svg = d3.select(container)
      .append('svg')
      .attr('width', W)
      .attr('height', H)
      .attr('aria-label', `Network constellation for "${query}"`)
      .style('cursor', 'grab');

    constellationSvg = svg;

    const g = svg.append('g');
    const zoom = d3.zoom().scaleExtent([0.15, 6]).on('zoom', (event) => {
      g.attr('transform', event.transform);
    });
    svg.call(zoom);

    // Link distance varies by type
    const linkDist = l => {
      if (l.type === 'mutual') return 80;
      if (l.type === 'follow' || l.type === 'follower') return 110;
      return 70;
    };
    const linkStr = l => {
      if (l.type === 'mutual') return 0.8;
      if (l.type === 'follow' || l.type === 'follower') return 0.4;
      return 0.6;
    };

    const sim = d3.forceSimulation(nodes)
      .force('link',    d3.forceLink(links).id(d => d.id).distance(linkDist).strength(linkStr))
      .force('charge',  d3.forceManyBody().strength(d => d.isSeed ? -400 : -180))
      .force('center',  d3.forceCenter(W / 2, H / 2))
      .force('collide', d3.forceCollide(d => nodeR(d) + 6).strength(0.9));
    constellationSimulation = sim;

    const linkEls = g.append('g').attr('class', 'c-links')
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('class', d => `c-link c-link--${d.type || 'reply'}`)
      .attr('stroke-width', d => d.type === 'mutual' ? 2.5 : 1.5);

    const nodeEls = g.append('g').attr('class', 'c-nodes')
      .selectAll('g')
      .data(nodes)
      .join('g')
      .attr('class', d => `c-node${d.isSeed ? ' c-node--seed' : ''}`)
      .attr('tabindex', '0')
      .attr('aria-label', d => `@${d.handle}`);

    nodeEls.append('circle')
      .attr('r', d => nodeR(d))
      .attr('class', 'c-node-circle');

    // Clip paths for avatar images
    const defs = svg.append('defs');
    nodes.forEach(n => {
      defs.append('clipPath')
        .attr('id', `c-clip-${n.id.replace(/[^a-z0-9]/gi, '_')}`)
        .append('circle')
        .attr('r', nodeR(n));
    });

    nodeEls.append('image')
      .attr('href',   d => d.avatar || '')
      .attr('x',      d => -nodeR(d))
      .attr('y',      d => -nodeR(d))
      .attr('width',  d => 2 * nodeR(d))
      .attr('height', d => 2 * nodeR(d))
      .attr('clip-path', d => `url(#c-clip-${d.id.replace(/[^a-z0-9]/gi, '_')})`)
      .style('pointer-events', 'none');

    // Labels: always visible for seed + top 5 by degree; revealed on tap/click for others
    const topDids = new Set(
      [...nodes].sort((a, b) => (b.degree || 0) - (a.degree || 0)).slice(0, 5).map(n => n.id)
    );
    // Track for dismissConstellationPanel — which nodes always keep their label
    constellationAlwaysVisible = new Set([...topDids, ...nodes.filter(n => n.isSeed).map(n => n.id)]);

    const labelEls = nodeEls.append('text')
      .attr('class', d => `c-node-label${(d.isSeed || topDids.has(d.id)) ? ' c-node-label--visible' : ''}`)
      .attr('dy', d => nodeR(d) + 12)
      .text(d => `@${d.handle.split('.')[0]}`);

    // Drag with tap detection via spatial distance (no separate click handler needed)
    // D3 fires drag events even on simple taps, so we measure movement distance
    // rather than relying on timing flags.
    const drag = d3.drag()
      .on('start', (event, d) => {
        if (!event.active) sim.alphaTarget(0.3).restart();
        d.fx = d.x; d.fy = d.y;
        d._tapX = event.x;
        d._tapY = event.y;
        svg.style('cursor', 'grabbing');
      })
      .on('drag', (event, d) => {
        d.fx = event.x; d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) sim.alphaTarget(0);
        const dx = event.x - (d._tapX ?? event.x);
        const dy = event.y - (d._tapY ?? event.y);
        d.fx = null; d.fy = null;
        svg.style('cursor', 'grab');

        // If pointer barely moved, treat as a tap
        if (Math.sqrt(dx * dx + dy * dy) < 8) {
          if (constellationActiveNode === d.id) {
            dismissConstellationPanel();
          } else {
            showNodeFocusCard(d);
          }
        }
      });

    nodeEls.call(drag);

    // Tap on background SVG → dismiss focus card
    svg.on('click', (event) => {
      if (event.target === svg.node() || event.target.closest('.c-links')) {
        dismissConstellationPanel();
      }
    });

    sim.on('tick', () => {
      linkEls
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);
      nodeEls.attr('transform', d => `translate(${d.x},${d.y})`);
    });

    // Auto-show focus card for the seed node on initial render
    const seedNode = nodes.find(n => n.isSeed);
    if (seedNode) showNodeFocusCard(seedNode);
  }

  $('constellation-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('constellation-search-input').value.trim();
    if (q) runConstellation(q);
  });

  /* ================================================================
     BOOT
  ================================================================ */
  init();
})();
