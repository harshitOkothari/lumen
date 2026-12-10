# Lumen: watch party for up to 4 friends

One person shares a browser tab, a window or a video file. Everyone else watches it live,
talks over the mic, chats and sends emoji reactions.

## Files
| File | What it is |
|---|---|
| `server.py` | Python (aiohttp) server: serves the site and relays WebSocket messages between people in a room (max 4) |
| `static/index.html` | Page structure |
| `static/style.css` | Design (dark glass theme, light mode, mobile layout) |
| `static/app.js` | JavaScript: WebRTC video/voice, sharing, chat, emoji |
| `requirements.txt`, `Procfile` | Dependencies and deploy command |

## Run it
```bash
pip install -r requirements.txt
python server.py          # open http://localhost:8080
```
Open it in two browser windows (or on two devices on the same Wi-Fi) with the same room code.

## Put it online (so friends can join)
Camera, mic and screen sharing only work on **HTTPS** (localhost is the only exception).
Deploy to Render, Railway, Fly.io or any VPS (they give you HTTPS). Start command: `python server.py`.
The server uses the `PORT` environment variable.

## How it works
- Python only passes small messages (who joined, chat, WebRTC handshakes). Video and voice go directly browser-to-browser.
- The sharer's upload speed matters: each viewer receives a separate stream (3 viewers = 3x upload).
- STUN is configured. If friends are on strict networks (some mobile data, offices), add a TURN server in `app.js` (`ICE`).

## Netflix, Prime, Disney+ and DRM
## Watching a link inside the app
Paste a YouTube link or a direct .mp4/.webm link. It plays inside Lumen and play, pause and seeking stay in sync for all 4 people.

Streaming sites protect video with DRM. Sharing a tab usually works for YouTube, Twitch, Google Drive and local files.
For Netflix and similar, the shared video often turns **black** in Chrome and Edge (in Chrome, turning off
"Use graphics acceleration when available" can help; Safari generally will not work). Terms of service also apply.
The way Teleparty works around this is a browser extension where each person plays the show from their own subscription
and only play/pause is synced. That needs a separate Chrome extension project; it is not included here.

## Tips
- Tick **Share tab audio** in the Chrome share dialog, or friends will see the movie but not hear it.
- Use headphones when the mic is on to avoid echo.
