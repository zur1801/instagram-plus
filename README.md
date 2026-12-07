# Instagram Plus

- **Seekbar** on every Instagram video (reels, feed, posts, stories): hover to expand, click/drag to seek, hover preview time, buffered range, `current / total` time.
- **Buttons after Share** (cloned from Instagram's own Share button, so they match the theme and move with the action column when comments open):
  - 🔗 **Copy embed link** – copies `https://kkinstagram.com/reel/<code>/` (embeds in Discord/Telegram). **Right-click** it to pick another domain or enter a custom one.
  - ⬇ **Download** – the visible video/image (carousel-aware), saved as `username_code[_n].mp4/jpg`.
  - 🖼 **Copy image** – only shown when the post's visible media is an image; copies it as PNG.
- **Sort reels** button (bottom-right on any profile): shows the profile's reels sorted by most viewed / liked / commented / newest / oldest. It reuses the exact GraphQL query Instagram's own Reels tab sends (captured from the page, so it survives Instagram changing query ids) and pages through it. If it hasn't seen that query yet it opens the profile's Reels tab for you. Click a reel to open it in a new tab; Stop/Continue any time.
- **Restart guard**: when Instagram swaps its placeholder player for the real reels feed a few seconds after opening a reel link, the new player continues where the old one was.

## Install

**Userscript (recommended, auto-updates):** install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/), then open
**[https://raw.githubusercontent.com/zur1801/instagram-plus/main/instagram-plus.user.js](https://raw.githubusercontent.com/zur1801/instagram-plus/main/instagram-plus.user.js)** and click *Install*. The manager checks this URL for new versions automatically.

**Firefox, as an extension (temporary, needs Firefox 128+):** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* → pick `manifest.json`. Removed when Firefox restarts (unsigned extensions can't be installed permanently on release Firefox).

**Chrome/Edge:** `chrome://extensions` → Developer mode → *Load unpacked* → this folder. Or use Tampermonkey/Violentmonkey like above.

## If something breaks
Instagram changes its markup often. Open the console (F12) and look for `[Instagram Plus]` messages.
If embeds stop working in Discord, the embed domain is probably down — right-click the link button and switch.
