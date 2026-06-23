/* YouTube Channel Organizer — content script
 * ---------------------------------------------------------------------------
 * Runs on youtube.com. On your subscriptions page (youtube.com/feed/channels)
 * it scrolls to load every channel you follow, reads them off the page, sorts
 * them into niches by keyword, shows the result in a panel, and lets you
 * download it as JSON. No API key, no sign-in, nothing leaves your browser.
 * ------------------------------------------------------------------------- */

(function () {
  'use strict';

  // Only ever set up once per page.
  if (window.__ytNicheOrganizerLoaded) return;
  window.__ytNicheOrganizerLoaded = true;

  const CHANNELS_URL = 'https://www.youtube.com/feed/channels';
  const FALLBACK_NICHE = 'Other';

  // =========================================================================
  // NICHES — edit this list freely. Keywords must be lowercase. For each
  // channel, the niche whose keywords match the most wins; no match -> "Other".
  // =========================================================================
  const NICHE_KEYWORDS = {
    Gaming:     ['game', 'gaming', 'gameplay', 'gamer', 'esports', 'playthrough', 'walkthrough', 'speedrun', 'lets play', "let's play", 'video game', 'minecraft', 'fortnite', 'roblox'],
    Music:      ['music', 'song', 'songs', 'album', 'cover', 'remix', 'guitar', 'piano', 'beats', 'producer', 'rapper', 'singer', 'band', 'lyrics'],
    Vlogging:   ['vlog', 'vlogs', 'vlogger', 'daily', 'lifestyle', 'my life', 'day in the life', 'storytime'],
    Tech:       ['tech', 'technology', 'gadget', 'gadgets', 'unboxing', 'programming', 'coding', 'developer', 'software', 'hardware', 'pc build', 'smartphone', 'linux'],
    Education:  ['learn', 'learning', 'education', 'science', 'physics', 'biology', 'chemistry', 'explained', 'documentary', 'course', 'tutorial', 'history', 'math', 'lecture', 'facts'],
    Fitness:    ['fitness', 'workout', 'workouts', 'gym', 'bodybuilding', 'exercise', 'nutrition', 'wellness'],
    Food:       ['food', 'cooking', 'cook', 'recipe', 'recipes', 'baking', 'chef', 'kitchen', 'foodie', 'mukbang'],
    Sports:     ['sport', 'sports', 'football', 'soccer', 'basketball', 'nba', 'nfl', 'baseball', 'tennis', 'highlights', 'athlete'],
    Comedy:     ['comedy', 'funny', 'humor', 'sketch', 'skit', 'prank', 'pranks', 'meme', 'memes', 'parody'],
    Beauty:     ['beauty', 'makeup', 'cosmetics', 'skincare', 'fashion', 'style', 'haul', 'outfit', 'grwm'],
    Travel:     ['travel', 'traveling', 'adventure', 'explore', 'wanderlust', 'destination', 'backpacking', 'roadtrip'],
    Finance:    ['finance', 'investing', 'investment', 'stocks', 'stock market', 'crypto', 'cryptocurrency', 'bitcoin', 'business', 'entrepreneur', 'money', 'trading'],
    News:       ['news', 'politics', 'political', 'breaking', 'journalism', 'current events'],
    Film:       ['film', 'movie', 'movies', 'cinema', 'trailer', 'tv show', 'series', 'animation', 'short film'],
    Automotive: ['car', 'cars', 'automotive', 'motorcycle', 'racing', 'supercar', 'vehicle', 'engine', 'drift'],
    DIY:        ['diy', 'craft', 'crafts', 'woodworking', 'maker', 'art', 'drawing', 'painting'],
    Animals:    ['animal', 'animals', 'pet', 'pets', 'dog', 'cat', 'wildlife', 'nature', 'aquarium'],
    Kids:       ['kids', 'children', 'nursery', 'cartoon', 'toys'],
  };

  // Pre-compile a word-boundary matcher per keyword so "art" doesn't match
  // "start", "party", "heart", etc.
  const NICHE_MATCHERS = Object.entries(NICHE_KEYWORDS).map(([niche, kws]) => ({
    niche,
    res: kws.map((k) => new RegExp('\\b' + escapeRegExp(k) + '\\b', 'i')),
  }));

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function detectNiche(text) {
    let best = { niche: FALLBACK_NICHE, score: 0 };
    for (const { niche, res } of NICHE_MATCHERS) {
      let score = 0;
      for (const re of res) if (re.test(text)) score++;
      if (score > best.score) best = { niche, score };
    }
    return best;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // =========================================================================
  // Reading the channels off the page
  // =========================================================================

  function onChannelsPage() {
    return location.pathname.startsWith('/feed/channels');
  }

  function channelNodes() {
    return document.querySelectorAll('ytd-channel-renderer, ytd-grid-channel-renderer');
  }

  // Keep scrolling until the channel count stops growing (YouTube lazy-loads).
  async function autoScrollToLoadAll(setStatus) {
    let last = -1;
    let stable = 0;
    for (let i = 0; i < 80 && stable < 3; i++) {
      window.scrollTo(0, document.documentElement.scrollHeight);
      await sleep(700);
      const n = channelNodes().length;
      setStatus('Loading your channels… ' + n + ' found');
      if (n === last) stable++;
      else { stable = 0; last = n; }
    }
    window.scrollTo(0, 0);
  }

  function firstText(root, selectors) {
    for (const s of selectors) {
      const node = root.querySelector(s);
      if (node && node.textContent && node.textContent.trim()) return node.textContent.trim();
    }
    return '';
  }

  function scrapeChannels() {
    const out = [];
    const seen = new Set();
    channelNodes().forEach((el) => {
      const name = firstText(el, [
        '#channel-title #text', '#text.ytd-channel-name', 'ytd-channel-name #text',
        '#channel-title', '#title',
      ]);
      const link = el.querySelector('a#main-link, a#avatar-link, a[href^="/@"], a[href^="/channel/"]');
      let url = '';
      let handle = '';
      if (link) {
        url = link.href;
        const href = link.getAttribute('href') || '';
        if (href.startsWith('/@')) handle = href.split('/')[1];
      }
      const description = firstText(el, ['#description', '#description-container', '#metadata']);
      const key = url || name;
      if (name && !seen.has(key)) {
        seen.add(key);
        out.push({ name, url, handle, description });
      }
    });
    return out;
  }

  // =========================================================================
  // Grouping
  // =========================================================================

  function organize(channels) {
    const grouped = {};
    for (const ch of channels) {
      const { niche, score } = detectNiche(ch.name + ' ' + ch.description);
      (grouped[niche] = grouped[niche] || []).push({
        title: ch.name,
        url: ch.url,
        handle: ch.handle,
        niche,
        score,
      });
    }
    const order = Object.keys(grouped).sort((a, b) => grouped[b].length - grouped[a].length);
    const summary = {};
    const niches = {};
    for (const n of order) {
      grouped[n].sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
      niches[n] = grouped[n];
      summary[n] = grouped[n].length;
    }
    return { generatedAt: new Date().toISOString(), totalChannels: channels.length, summary, niches };
  }

  function downloadJSON(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'channels-by-niche.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // =========================================================================
  // UI panel
  // =========================================================================

  let resultData = null;

  function makeEl(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function buildPanel() {
    const panel = makeEl('div', 'ytno-panel');
    panel.id = 'ytno-panel';
    panel.innerHTML =
      '<div class="ytno-header">' +
      '  <span class="ytno-title">🗂️ Channel Organizer</span>' +
      '  <button class="ytno-collapse" title="Hide / show">–</button>' +
      '</div>' +
      '<div class="ytno-body">' +
      '  <p class="ytno-status"></p>' +
      '  <button class="ytno-primary"></button>' +
      '  <div class="ytno-results"></div>' +
      '</div>';
    document.body.appendChild(panel);
    panel.querySelector('.ytno-collapse').addEventListener('click', () => {
      panel.classList.toggle('ytno-collapsed');
    });
    return panel;
  }

  function refreshUI(panel) {
    const status = panel.querySelector('.ytno-status');
    const btn = panel.querySelector('.ytno-primary');
    if (onChannelsPage()) {
      status.textContent = 'Ready. Click to scan every channel you’re subscribed to.';
      btn.textContent = 'Organize my subscriptions →';
      btn.onclick = () => runFlow(panel);
    } else {
      status.textContent = 'Step 1: open your full subscriptions list.';
      btn.textContent = 'Go to my subscriptions';
      btn.onclick = () => { location.href = CHANNELS_URL; };
    }
  }

  async function runFlow(panel) {
    const status = panel.querySelector('.ytno-status');
    const btn = panel.querySelector('.ytno-primary');
    const results = panel.querySelector('.ytno-results');
    btn.disabled = true;
    results.innerHTML = '';
    const setStatus = (t) => { status.textContent = t; };
    try {
      await autoScrollToLoadAll(setStatus);
      const channels = scrapeChannels();
      if (channels.length === 0) {
        setStatus('No channels found. Make sure you’re on youtube.com/feed/channels, then try again.');
        return;
      }
      resultData = organize(channels);
      renderResults(panel, resultData);
      setStatus('Done! ' + resultData.totalChannels + ' channels sorted into ' +
        Object.keys(resultData.summary).length + ' niches.');
    } catch (err) {
      setStatus('Something went wrong: ' + (err && err.message ? err.message : err));
    } finally {
      btn.disabled = false;
    }
  }

  function renderResults(panel, data) {
    const results = panel.querySelector('.ytno-results');
    results.innerHTML = '';

    const actions = makeEl('div', 'ytno-actions');
    const dl = makeEl('button', 'ytno-btn', '⬇ Download JSON');
    dl.onclick = () => downloadJSON(data);
    const cp = makeEl('button', 'ytno-btn', '📋 Copy JSON');
    cp.onclick = async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
        cp.textContent = 'Copied!';
      } catch (e) {
        cp.textContent = 'Copy blocked';
      }
      setTimeout(() => { cp.textContent = '📋 Copy JSON'; }, 1500);
    };
    actions.append(dl, cp);
    results.appendChild(actions);

    for (const niche of Object.keys(data.niches)) {
      const list = data.niches[niche];
      const sec = makeEl('details', 'ytno-section');
      const head = makeEl('summary', 'ytno-section-head', niche + ' (' + list.length + ')');
      sec.appendChild(head);
      const box = makeEl('div', 'ytno-list');
      for (const ch of list) {
        const row = makeEl('a', 'ytno-row', ch.title);
        if (ch.url) {
          row.href = ch.url;
          row.target = '_blank';
          row.rel = 'noopener';
        }
        box.appendChild(row);
      }
      sec.appendChild(box);
      results.appendChild(sec);
    }
  }

  // =========================================================================
  // Init  (and re-check on YouTube's in-app navigation)
  // =========================================================================

  function init() {
    if (document.getElementById('ytno-panel')) return;
    const panel = buildPanel();
    refreshUI(panel);
    const onNav = () => {
      const p = document.getElementById('ytno-panel');
      if (p) refreshUI(p);
    };
    window.addEventListener('yt-navigate-finish', onNav);
    document.addEventListener('yt-navigate-finish', onNav);
  }

  if (document.body) init();
  else window.addEventListener('DOMContentLoaded', init);
})();
