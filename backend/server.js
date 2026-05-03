import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { bus } from "./lib/eventBus.js";
import { notFound, readJson, sendJson } from "./lib/http.js";
import { createReviewStore } from "./store/index.js";
import { vendors } from "./domain/vendors.js";
import { summarizeVendors } from "./domain/ratings.js";
import { OrderManagementSkill } from "./skills/orderManagementSkill.js";
import { NotificationSkill } from "./skills/notificationSkill.js";
import { FigmaSkill } from "./skills/figmaSkill.js";
import { AgentAlphaTelemetryDecay } from "./agents/agentAlphaTelemetryDecay.js";
import { AgentBetaThresholdGuardian } from "./agents/agentBetaThresholdGuardian.js";
import { AgentGammaVibeSummarizer } from "./agents/agentGammaVibeSummarizer.js";
import { generateReview } from "./agents/simulator.js";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const publicDir = join(root, "public");
const clients = new Set();
const { store, mode } = await createReviewStore(config);
const orderSkill = new OrderManagementSkill({ posApiUrl: config.posApiUrl });
const notificationSkill = new NotificationSkill({ pushApiUrl: config.pushApiUrl });
const figmaSkill = new FigmaSkill();
const alpha = new AgentAlphaTelemetryDecay({ store, bus });
const beta = new AgentBetaThresholdGuardian({ orderSkill, notificationSkill, bus });
const gamma = new AgentGammaVibeSummarizer({ batchSize: config.vibeBatchSize, bus });
let vendorState = summarizeVendors(vendors, []);
let recentEvents = [];

bus.on("agent:event", (event) => {
  const enriched = { ...event, at: new Date().toISOString() };
  recentEvents.unshift(enriched);
  recentEvents = recentEvents.slice(0, 40);
  broadcast("agent:event", enriched);
});

async function recompute() {
  const reviews = await store.listLive();
  const previous = Object.fromEntries(vendorState.map((vendor) => [vendor.id, vendor]));
  vendorState = summarizeVendors(vendors, reviews, previous);
  await beta.inspect(vendorState);
  await gamma.summarize(vendorState, reviews);
  const heatmap = await figmaSkill.getHeatmap(vendorState);
  const payload = {
    vendors: vendorState,
    heatmap,
    reviewCount: reviews.length,
    storeMode: mode,
    events: recentEvents
  };
  broadcast("state", payload);
  return payload;
}

async function seedReview() {
  const review = generateReview(vendors);
  await store.add(review);
  bus.emit("agent:event", {
    agent: "Reviews_Stream",
    type: "review_received",
    vendorId: review.vendorId,
    message: `${review.rating}/5: ${review.text}`
  });
  await recompute();
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === "/api/state") return sendJson(res, 200, await recompute());
    if (url.pathname === "/api/reviews" && req.method === "POST") {
      const body = await readJson(req);
      const review = {
        id: `REV-${Date.now()}`,
        vendorId: body.vendorId,
        rating: Number(body.rating),
        freshness: Number(body.freshness || body.rating),
        waitMinutes: Number(body.waitMinutes || 8),
        text: String(body.text || "manual review"),
        createdAt: Date.now()
      };
      await store.add(review);
      bus.emit("agent:event", {
        agent: "Reviews_Stream",
        type: "review_received",
        vendorId: review.vendorId,
        message: `${review.rating}/5: ${review.text}`
      });
      return sendJson(res, 201, { review, state: await recompute() });
    }
    if (url.pathname === "/api/orders" && req.method === "POST") {
      const result = await orderSkill.orderFood(await readJson(req));
      if (result.accepted) await notificationSkill.orderReady(result.order);
      await recompute();
      return sendJson(res, result.accepted ? 201 : 409, result);
    }
    if (url.pathname === "/api/events") return streamEvents(res);
    return serveStatic(url.pathname, res);
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: error.message });
  }
});

function streamEvents(res) {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive"
  });
  clients.add(res);
  res.write(`event: hello\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  reqSafeClose(res, () => clients.delete(res));
}

function reqSafeClose(res, callback) {
  res.on("close", callback);
  res.on("error", callback);
}

function broadcast(event, payload) {
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) client.write(message);
}

async function serveStatic(pathname, res) {
  const cleanPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = join(publicDir, cleanPath);
  if (!filePath.startsWith(publicDir)) return notFound(res);
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "content-type": contentType(filePath) });
    res.end(data);
  } catch {
    notFound(res);
  }
}

function contentType(filePath) {
  return {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8"
  }[extname(filePath)] || "application/octet-stream";
}

setInterval(() => alpha.tick().then(recompute).catch(console.error), config.agentTickMs);
setInterval(() => seedReview().catch(console.error), 1800);
for (let i = 0; i < 24; i += 1) await store.add(generateReview(vendors));
await recompute();

server.listen(config.port, () => {
  console.log(`Bite-Sync running at http://localhost:${config.port}`);
  console.log(`Review store: ${mode}; TTL: ${Math.round(config.reviewTtlMs / 60000)} minutes`);
});
