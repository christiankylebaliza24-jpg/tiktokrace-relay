// Relay: TikFinity (webhook) -> eto -> Roblox (poll)
// Walang kailangang i-install na package. Node 18+ lang.
const http = require("http");

const KEY = process.env.SECRET_KEY || "change-me";
const PORT = process.env.PORT || 3000;

const events = [];
let nextId = 1;

function pick(o, names) {
  for (const n of names) {
    if (o[n] !== undefined && o[n] !== null && o[n] !== "") return String(o[n]);
  }
  return "";
}

function addEvent(p) {
  const user = pick(p, ["user", "uniqueId", "username", "nickname"]);
  const text = pick(p, ["text", "comment", "message"]);
  const gift = pick(p, ["gift", "giftName"]);
  const count = parseInt(pick(p, ["count", "repeatCount"]) || "1", 10) || 1;
  const diamonds = parseInt(pick(p, ["diamonds", "diamondCount"]) || "0", 10) || 0;
  const type = pick(p, ["type"]) || (gift ? "gift" : "chat");
  if (!user) return null;
  const e = { id: nextId++, type, user, text, gift, count, diamonds };
  events.push(e);
  if (events.length > 300) events.shift();
  console.log("EVENT", JSON.stringify(e));
  return e;
}

function send(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    let b = "";
    req.on("data", (c) => { b += c; if (b.length > 1e5) req.destroy(); });
    req.on("end", () => resolve(b));
  });
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://localhost");

  if (u.pathname === "/") return send(res, 200, { ok: true, msg: "relay is running" });

  if (u.searchParams.get("key") !== KEY) return send(res, 401, { error: "bad key" });

  if (u.pathname === "/event") {
    let params = Object.fromEntries(u.searchParams);
    if (req.method === "POST") {
      const body = await readBody(req);
      try { params = { ...params, ...JSON.parse(body) }; }
      catch { params = { ...params, ...Object.fromEntries(new URLSearchParams(body)) }; }
    }
    const e = addEvent(params);
    return send(res, e ? 200 : 400, e ? { ok: true, id: e.id } : { error: "missing user" });
  }

  if (u.pathname === "/poll") {
    const since = parseInt(u.searchParams.get("since") || "-1", 10);
    const last = nextId - 1;
    if (since < 0) return send(res, 200, { events: [], last });
    return send(res, 200, { events: events.filter((e) => e.id > since), last });
  }

  send(res, 404, { error: "not found" });
}).listen(PORT, () => console.log("Relay listening on " + PORT));
