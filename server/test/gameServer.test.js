const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { createGameServer } = require("../src/gameServer");

let clientDir;
let game;
let port;

before(async () => {
  clientDir = fs.mkdtempSync(path.join(os.tmpdir(), "twolet-client-"));
  fs.mkdirSync(path.join(clientDir, "assets"));
  fs.writeFileSync(path.join(clientDir, "index.html"), "<title>Twolet</title>");
  fs.writeFileSync(path.join(clientDir, "assets/index-abc.js"), "1;");

  game = createGameServer({ clientDir });
  await new Promise((resolve) => game.server.listen(0, resolve));
  port = game.server.address().port;
});

after(async () => {
  await game.io.close();
  fs.rmSync(clientDir, { recursive: true });
});

function get(urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ port, path: urlPath, headers }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () =>
        resolve({ status: res.statusCode, headers: res.headers, body })
      );
    });
    // A WebSocket that is let in answers with an upgrade, not a response
    req.on("upgrade", (res, socket) => {
      socket.destroy();
      resolve({ status: res.statusCode });
    });
    req.on("error", reject);
  });
}

const connect = (headers) =>
  get("/socket.io/?EIO=4&transport=polling", headers);

const connectByWebSocket = (headers) =>
  get("/socket.io/?EIO=4&transport=websocket", {
    Connection: "Upgrade",
    Upgrade: "websocket",
    "Sec-WebSocket-Version": "13",
    "Sec-WebSocket-Key": "dHdvbGV0LXRlc3Qta2V5IQ==",
    ...headers,
  });

test("the health check page says the server is working", async () => {
  const res = await get("/health");
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { status: "ok" });
});

test("the server hands out the client, checked again on each visit", async () => {
  const page = await get("/");
  assert.equal(page.status, 200);
  assert.match(page.body, /Twolet/);
  assert.match(page.headers["cache-control"], /max-age=0/);

  const script = await get("/assets/index-abc.js");
  assert.equal(script.status, 200);
  assert.match(script.headers["cache-control"], /immutable/);
});

test("Twolet's own page can connect", async () => {
  const headers = {
    Host: "twolet.onrender.com",
    Origin: "https://twolet.onrender.com",
  };
  assert.equal((await connect(headers)).status, 200);
  assert.equal((await connectByWebSocket(headers)).status, 101);
});

test("the dev page can connect from its own port", async () => {
  const res = await connect({
    Host: "localhost:3001",
    Origin: "http://localhost:5173",
  });
  assert.equal(res.status, 200);
});

test("other websites can't connect", async () => {
  for (const Origin of [
    "https://example.com",
    "https://twolet.onrender.com.example.com",
    "null",
  ]) {
    const headers = { Host: "twolet.onrender.com", Origin };
    assert.equal((await connect(headers)).status, 403, Origin);
    assert.notEqual((await connectByWebSocket(headers)).status, 101, Origin);
  }
});
