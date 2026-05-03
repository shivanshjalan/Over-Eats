import net from "node:net";

function encodeCommand(parts) {
  return `*${parts.length}\r\n${parts.map((part) => {
    const value = String(part);
    return `$${Buffer.byteLength(value)}\r\n${value}\r\n`;
  }).join("")}`;
}

function parseSimpleResp(buffer) {
  const text = buffer.toString("utf8");
  if (text.startsWith("-")) throw new Error(text.slice(1).trim());
  if (text.startsWith(":")) return Number(text.slice(1).trim());
  if (text.startsWith("+")) return text.slice(1).trim();
  if (text.startsWith("$-1")) return null;
  if (text.startsWith("$")) return text.split("\r\n")[1] || "";
  if (!text.startsWith("*")) return text;
  const lines = text.split("\r\n");
  const values = [];
  for (let i = 1; i < lines.length; i += 2) {
    if (lines[i]?.startsWith("$")) values.push(lines[i + 1]);
  }
  return values.filter((value) => value !== undefined && value !== "");
}

export class RedisReviewStore {
  constructor({ ttlMs, redisUrl }) {
    this.ttlMs = ttlMs;
    this.redisUrl = redisUrl;
    this.key = "bite-sync:reviews";
    this.url = new URL(redisUrl);
  }

  async command(parts) {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({
        host: this.url.hostname,
        port: Number(this.url.port || 6379)
      });
      const chunks = [];
      socket.setTimeout(1200);
      socket.on("connect", () => {
        const commands = [];
        if (this.url.password) commands.push(encodeCommand(["AUTH", this.url.password]));
        commands.push(encodeCommand(parts));
        socket.write(commands.join(""));
      });
      socket.on("data", (chunk) => chunks.push(chunk));
      socket.on("error", reject);
      socket.on("timeout", () => {
        socket.destroy();
        reject(new Error("Redis command timed out"));
      });
      socket.on("end", () => {
        try {
          resolve(parseSimpleResp(Buffer.concat(chunks)));
        } catch (error) {
          reject(error);
        }
      });
    });
  }

  async add(review) {
    await this.purgeExpired(Date.now());
    await this.command(["ZADD", this.key, review.createdAt, JSON.stringify(review)]);
    await this.command(["PEXPIRE", this.key, this.ttlMs + 60_000]);
    return review;
  }

  async listLive(now = Date.now()) {
    await this.purgeExpired(now);
    const values = await this.command(["ZRANGE", this.key, now - this.ttlMs, "+inf", "BYSCORE"]);
    return values.map((value) => JSON.parse(value));
  }

  async purgeExpired(now = Date.now()) {
    return this.command(["ZREMRANGEBYSCORE", this.key, "-inf", now - this.ttlMs]);
  }
}
