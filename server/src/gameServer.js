const http = require("http");
const path = require("path");
const express = require("express");
const { Server } = require("socket.io");
const socketHandler = require("./socket");

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Browsers say which website a connection comes from (its Origin). Only the
 * site this server is on may connect. The port may differ, because
 * `npm run dev` serves the page on another one.
 */
function isFromOwnSite(req) {
  const { origin, host } = req.headers;
  if (!origin) return true; // not a browser, so no other website is involved
  try {
    return new URL(origin).hostname === new URL(`http://${host}`).hostname;
  } catch {
    return false;
  }
}

/** One server for everything online: the built client, and the game itself. */
function createGameServer({ clientDir }) {
  const app = express();
  app.disable("x-powered-by");

  // Render asks for this page to check that the server is working
  app.get("/health", (_req, res) => {
    res.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  // Files in assets/ get a new name whenever they change, so browsers can keep
  // them. Everything else is checked again on each visit.
  app.use(
    "/assets",
    express.static(path.join(clientDir, "assets"), {
      immutable: true,
      maxAge: YEAR_MS,
    })
  );
  app.use(express.static(clientDir));

  const server = http.createServer(app);
  const io = new Server(server, {
    // allowRequest decides who may connect, including over WebSockets, which
    // browsers don't apply CORS to
    cors: { origin: true },
    allowRequest: (req, callback) => callback(null, isFromOwnSite(req)),
  });
  socketHandler(io);

  return { server, io };
}

module.exports = { createGameServer };
