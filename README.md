# YouTube Channel Organizer (Edge / Chrome extension)

Sorts the channels you're **subscribed to** into niches (Gaming, Music, Tech, …)
right inside YouTube, and lets you download the result as JSON.

No Google sign-in, no API key — it just reads your subscriptions off the page.
Nothing leaves your browser.

---

## Install (Edge) — one time

1. Open **`edge://extensions/`** (or **⋯ menu → Extensions → Manage extensions**).
2. Turn on **Developer mode** (toggle, bottom-left).
3. Click **Load unpacked**.
4. Select **this folder** — `youtube-organizer-extension` (the one containing
   `manifest.json`).

That's it. (Same steps work in Chrome at `chrome://extensions/`.)

> ⚠️ Point "Load unpacked" at **this** folder, not the older `youtube-organizer`
> folder — that one was a terminal version and won't load as an extension.

---

## Use it

1. Go to YouTube. A small **🗂️ Channel Organizer** panel appears at the
   bottom-right of the page. (If you just installed it, refresh YouTube once.)
2. Click **Go to my subscriptions** — it opens your full channel list
   (`youtube.com/feed/channels`).
3. Click **Organize my subscriptions →**. It scrolls to load every channel,
   sorts them, and shows the groups in the panel.
4. Click **⬇ Download JSON** to save `channels-by-niche.json`, or **📋 Copy JSON**.

Re-run anytime — just click again.

---

## Customize the niches

Open **`content.js`** and edit the **`NICHE_KEYWORDS`** block near the top: add a
niche, add/remove keywords, or rename categories (keywords must be lowercase).
Then go back to `edge://extensions/` and click the **reload (↻)** icon on this
extension, and refresh YouTube.

---

## Notes & limits

- Niche detection is a **best guess** from each channel's name and the short
  description YouTube shows on the subscriptions page — mostly right, not perfect.
  The `score` in the JSON shows how strong each match was; anything it couldn't
  place goes under **Other**. Tweak `NICHE_KEYWORDS` to improve it.
- It reads whatever channels load on `youtube.com/feed/channels`, so you must be
  **signed in** to YouTube and on that page when you click Organize.
- If YouTube changes its page layout someday and the panel says "No channels
  found," that's the cause — the channel-reading selectors in `content.js`
  (`ytd-channel-renderer`) would need a small update.
