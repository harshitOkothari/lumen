"""Lumen watch-party server: static files + WebSocket relay (rooms of max 4)."""
import json, os, uuid
from pathlib import Path
from aiohttp import web, WSMsgType

BASE = Path(__file__).parent / "static"
MAX_PEOPLE = 4
rooms: dict[str, dict] = {}   # room code -> {peer_id: {"ws":..., "name":...}}

async def broadcast(room, msg, skip=None):
    for pid, p in list(room.items()):
        if pid != skip:
            try: await p["ws"].send_json(msg)
            except Exception: pass

async def ws_handler(req):
    code = "".join(c for c in req.query.get("room", "").lower() if c.isalnum())[:12]
    name = (req.query.get("name") or "Guest").strip()[:16] or "Guest"
    ws = web.WebSocketResponse(heartbeat=20, max_msg_size=64 * 1024)
    await ws.prepare(req)
    if len(code) < 3:
        await ws.close(); return ws
    room = rooms.setdefault(code, {})
    if len(room) >= MAX_PEOPLE:
        await ws.send_json({"t": "full"}); await ws.close(); return ws
    pid = uuid.uuid4().hex[:8]
    others = [{"id": i, "name": p["name"]} for i, p in room.items()]
    room[pid] = {"ws": ws, "name": name}
    await ws.send_json({"t": "hello", "id": pid, "peers": others})
    await broadcast(room, {"t": "join", "id": pid, "name": name}, skip=pid)
    try:
        async for m in ws:
            if m.type != WSMsgType.TEXT: continue
            try: d = json.loads(m.data)
            except ValueError: continue
            if not isinstance(d, dict): continue
            d["from"], d["name"] = pid, name          # server stamps identity
            if d.get("t") == "chat": d["text"] = str(d.get("text", ""))[:400]
            to = d.pop("to", None)
            if to:                                     # private message (WebRTC signalling)
                p = room.get(to)
                if p: await p["ws"].send_json(d)
            else:                                      # broadcast to everyone else
                await broadcast(room, d, skip=pid)
    finally:
        room.pop(pid, None)
        await broadcast(room, {"t": "leave", "id": pid})
        if not room: rooms.pop(code, None)
    return ws

async def index(_): return web.FileResponse(BASE / "index.html")

app = web.Application()
app.add_routes([web.get("/", index), web.get("/ws", ws_handler), web.static("/static", BASE)])

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8080))
    print(f"Lumen running on http://localhost:{port}")
    web.run_app(app, port=port, print=None)
