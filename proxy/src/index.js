// Cloudflare Worker: proxies student submissions to Judge0, hides the
// AUTH_TOKEN, and rate-limits each client IP.
//
// Public surface:
//   POST /run     { language_id, source_code, stdin? }  -> Judge0 result
//   GET  /health                                        -> { ok: true }
//
// Everything else 404s. We deliberately don't expose the full Judge0 API.

const ALLOWED_LANGUAGE_IDS = new Set([
  71, // Python 3
  91, // Java 17
  93, // JavaScript (Node)
]);

const MAX_SOURCE_BYTES = 64 * 1024; // 64KB student code cap
const MAX_STDIN_BYTES = 4 * 1024;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === "/run" && request.method === "POST") {
      return handleRun(request, env, cors);
    }

    return json({ error: "not_found" }, 404, cors);
  },
};

async function handleRun(request, env, cors) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";

  const allowed = await checkRateLimit(env, ip);
  if (!allowed.ok) {
    return json(
      { error: "rate_limited", retry_after_seconds: allowed.retryAfter },
      429,
      { ...cors, "Retry-After": String(allowed.retryAfter) },
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400, cors);
  }

  const { language_id, source_code, stdin } = body || {};

  if (!ALLOWED_LANGUAGE_IDS.has(language_id)) {
    return json(
      { error: "unsupported_language", allowed: [...ALLOWED_LANGUAGE_IDS] },
      400,
      cors,
    );
  }
  if (typeof source_code !== "string" || source_code.length === 0) {
    return json({ error: "missing_source_code" }, 400, cors);
  }
  if (byteLength(source_code) > MAX_SOURCE_BYTES) {
    return json({ error: "source_too_large", max_bytes: MAX_SOURCE_BYTES }, 413, cors);
  }
  if (stdin !== undefined && stdin !== null) {
    if (typeof stdin !== "string") {
      return json({ error: "invalid_stdin" }, 400, cors);
    }
    if (byteLength(stdin) > MAX_STDIN_BYTES) {
      return json({ error: "stdin_too_large", max_bytes: MAX_STDIN_BYTES }, 413, cors);
    }
  }

  const judgeUrl = `${env.JUDGE0_URL}/submissions?base64_encoded=true&wait=true`;
  const payload = {
    language_id,
    source_code: b64(source_code),
    stdin: stdin ? b64(stdin) : null,
  };

  let upstream;
  try {
    upstream = await fetch(judgeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Token": env.JUDGE0_AUTH_TOKEN,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    return json({ error: "upstream_unreachable" }, 502, cors);
  }

  if (!upstream.ok) {
    return json(
      { error: "upstream_error", status: upstream.status },
      502,
      cors,
    );
  }

  const result = await upstream.json();
  return json(
    {
      stdout: decode(result.stdout),
      stderr: decode(result.stderr),
      compile_output: decode(result.compile_output),
      message: decode(result.message),
      status: result.status,
      time: result.time,
      memory: result.memory,
    },
    200,
    cors,
  );
}

// Sliding-window-ish rate limit: one KV key per IP per hour bucket.
async function checkRateLimit(env, ip) {
  const limit = parseInt(env.RATE_LIMIT_PER_HOUR || "20", 10);
  const now = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(now / 3600);
  const key = `rl:${ip}:${bucket}`;

  const raw = await env.RATE_LIMIT.get(key);
  const count = raw ? parseInt(raw, 10) : 0;

  if (count >= limit) {
    return { ok: false, retryAfter: 3600 - (now % 3600) };
  }

  await env.RATE_LIMIT.put(key, String(count + 1), { expirationTtl: 3700 });
  return { ok: true };
}

function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim());
  const allow = allowed.includes(origin) ? origin : allowed[0] || "*";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function b64(s) {
  return btoa(unescape(encodeURIComponent(s)));
}

function decode(s) {
  if (!s) return "";
  try {
    return decodeURIComponent(escape(atob(s)));
  } catch {
    return s;
  }
}

function byteLength(s) {
  return new TextEncoder().encode(s).length;
}
