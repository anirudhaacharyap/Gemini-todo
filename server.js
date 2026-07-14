/**
 * ZenTask AI static server + Sarvam AI chat proxy.
 * Keys load only from .env — never baked into the client HTML.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

require("dotenv").config({ path: path.join(__dirname, ".env") });

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 5173);
const MODEL = process.env.SARVAM_MODEL || "sarvam-30b";
const SARVAM_URL = "https://api.sarvam.ai/v1/chat/completions";

function collectKeys() {
  return [
    process.env.SARVAM_API_KEY,
    process.env.SARVAM_API_KEY_2,
    process.env.SARVAM_API_KEY_3,
    process.env.SARVAM_SUBSCRIPTION_KEY,
  ]
    .map((k) => (k || "").trim())
    .filter(Boolean);
}

const ROOT = __dirname;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8",
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/**
 * Accept either OpenAI-style { messages } or legacy Gemini-style
 * { system_instruction, contents } from the client.
 */
function toSarvamPayload(body) {
  let messages = [];

  if (Array.isArray(body.messages) && body.messages.length) {
    messages = body.messages.map((m) => ({
      role: m.role === "model" ? "assistant" : m.role,
      content: typeof m.content === "string" ? m.content : String(m.content ?? ""),
    }));
  } else {
    const systemText =
      body.system_instruction?.parts?.map((p) => p.text).join("\n") ||
      body.system ||
      "";
    if (systemText) {
      messages.push({ role: "system", content: systemText });
    }
    const contents = Array.isArray(body.contents) ? body.contents : [];
    for (const c of contents) {
      const role = c.role === "model" ? "assistant" : c.role || "user";
      const text = (c.parts || []).map((p) => p.text || "").join("");
      if (text) messages.push({ role, content: text });
    }
    if (body.prompt && !messages.some((m) => m.role === "user")) {
      messages.push({ role: "user", content: String(body.prompt) });
    }
  }

  if (!messages.length) {
    throw new Error("No messages provided for Sarvam chat completion.");
  }

  const gen = body.generationConfig || {};
  return {
    model: body.model || MODEL,
    messages,
    temperature:
      typeof body.temperature === "number"
        ? body.temperature
        : typeof gen.temperature === "number"
          ? gen.temperature
          : 0.4,
    max_tokens:
      typeof body.max_tokens === "number"
        ? body.max_tokens
        : typeof gen.maxOutputTokens === "number"
          ? gen.maxOutputTokens
          : 2048,
  };
}

async function callSarvam(apiKey, payload) {
  const res = await fetch(SARVAM_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": apiKey,
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function shouldRotate(status, data) {
  if (status === 429 || status === 403 || status === 401) return true;
  const msg = JSON.stringify(data || {}).toLowerCase();
  return (
    msg.includes("quota") ||
    msg.includes("rate") ||
    msg.includes("exceeded") ||
    msg.includes("unauthorized") ||
    msg.includes("invalid api")
  );
}

/** Normalize Sarvam/OpenAI response so the client can also read Gemini-shaped text. */
function normalizeResponse(data, keyIndex) {
  const content =
    data?.choices?.[0]?.message?.content ||
    data?.choices?.[0]?.text ||
    "";
  return {
    ...data,
    // Gemini-compatible shape for existing app.js parser
    candidates: [
      {
        content: {
          parts: [{ text: typeof content === "string" ? content : String(content) }],
        },
      },
    ],
    _meta: { keyIndex, model: MODEL, provider: "sarvam" },
  };
}

async function handleChat(req, res) {
  const keys = collectKeys();
  if (!keys.length) {
    return send(
      res,
      503,
      JSON.stringify({
        error:
          "No Sarvam API keys configured. Add SARVAM_API_KEY (and optional SARVAM_API_KEY_2 / _3) in .env then restart.",
      }),
      "application/json; charset=utf-8"
    );
  }

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return send(
      res,
      400,
      JSON.stringify({ error: "Invalid JSON body" }),
      "application/json; charset=utf-8"
    );
  }

  let payload;
  try {
    payload = toSarvamPayload(body);
  } catch (e) {
    return send(
      res,
      400,
      JSON.stringify({ error: String(e.message || e) }),
      "application/json; charset=utf-8"
    );
  }

  let last = null;
  for (let i = 0; i < keys.length; i++) {
    last = await callSarvam(keys[i], payload);
    if (last.ok) {
      return send(
        res,
        200,
        JSON.stringify(normalizeResponse(last.data, i)),
        "application/json; charset=utf-8"
      );
    }
    if (!shouldRotate(last.status, last.data) || i === keys.length - 1) break;
  }

  const errMsg =
    last?.data?.error?.message ||
    last?.data?.message ||
    (typeof last?.data?.error === "string" ? last.data.error : null) ||
    "Sarvam request failed for all configured keys";

  return send(
    res,
    last?.status || 502,
    JSON.stringify(last?.data?.error ? last.data : { error: errMsg }),
    "application/json; charset=utf-8"
  );
}

function handleStatus(_req, res) {
  const keys = collectKeys();
  send(
    res,
    200,
    JSON.stringify({
      ok: true,
      provider: "sarvam",
      model: MODEL,
      keysConfigured: keys.length,
      hasKey: keys.length > 0,
    }),
    "application/json; charset=utf-8"
  );
}

function safePath(urlPath) {
  let p = decodeURIComponent(urlPath.split("?")[0]);
  if (p === "/") p = "/index.html";
  const full = path.normalize(path.join(ROOT, p));
  if (!full.startsWith(ROOT)) return null;
  return full;
}

async function requestListener(req, res) {
  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);

  if (req.method === "GET" && url.pathname === "/api/status") {
    return handleStatus(req, res);
  }
  // Primary + legacy alias
  if (
    req.method === "POST" &&
    (url.pathname === "/api/chat" || url.pathname === "/api/gemini")
  ) {
    try {
      return await handleChat(req, res);
    } catch (e) {
      return send(
        res,
        500,
        JSON.stringify({ error: String(e.message || e) }),
        "application/json; charset=utf-8"
      );
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "Method not allowed");
  }

  const filePath = safePath(url.pathname);
  if (!filePath) return send(res, 403, "Forbidden");

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (url.pathname !== "/index.html") {
        const index = path.join(ROOT, "index.html");
        return fs.readFile(index, (e2, html) => {
          if (e2) return send(res, 404, "Not found");
          return send(res, 200, html, MIME[".html"]);
        });
      }
      return send(res, 404, "Not found");
    }
    const ext = path.extname(filePath).toLowerCase();
    send(res, 200, data, MIME[ext] || "application/octet-stream");
  });
}

// Vercel serverless entry — do not call listen() on Vercel
module.exports = requestListener;

if (!process.env.VERCEL) {
  const server = http.createServer(requestListener);

  server.on("error", (err) => {
    if (err && err.code === "EADDRINUSE") {
      console.error(`\nPort ${PORT} is already in use.`);
      console.error("Fix (PowerShell):");
      console.error(
        `  Get-NetTCPConnection -LocalPort ${PORT} | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force }`
      );
      console.error(`Or set a free port in .env, e.g. PORT=5174\n`);
      process.exit(1);
    }
    throw err;
  });

  server.listen(PORT, HOST, () => {
    const keys = collectKeys().length;
    console.log(`ZenTask AI → http://${HOST}:${PORT}`);
    console.log(`Provider: Sarvam · model: ${MODEL}`);
    console.log(
      keys
        ? `Sarvam keys loaded: ${keys}`
        : "⚠ No SARVAM_API_KEY in .env — AI routes will fail until you add one."
    );
  });
}
