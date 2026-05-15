# Cloudflare Worker — Judge0 proxy

Hides the Judge0 `AUTH_TOKEN`, rate-limits each student IP, restricts language
IDs to the three we teach, and caps source/stdin size.

## Endpoints

- `POST /run` — body `{ language_id, source_code, stdin? }`
- `GET  /health`

## Setup

```bash
cd proxy
npm install
npx wrangler login
```

## Configure

1. Edit `wrangler.toml`:
   - Set `JUDGE0_URL` to your Railway domain (no trailing slash).
   - Set `ALLOWED_ORIGINS` to the domain(s) hosting the lesson pages.

2. Create the KV namespace and paste the returned `id` into `wrangler.toml`:

   ```bash
   npx wrangler kv:namespace create RATE_LIMIT
   ```

3. Set the Judge0 auth token as a Worker secret:

   ```bash
   npx wrangler secret put JUDGE0_AUTH_TOKEN
   # paste the AUTH_TOKEN you generated for Judge0
   ```

## Deploy

```bash
npx wrangler deploy
```

You'll get back a URL like `https://apcs-judge0-proxy.<your-subdomain>.workers.dev`.

## Test

```bash
curl https://apcs-judge0-proxy.<sub>.workers.dev/health

curl -X POST https://apcs-judge0-proxy.<sub>.workers.dev/run \
  -H "Content-Type: application/json" \
  -d '{"language_id":71,"source_code":"print(2+2)"}'
```

Expect: `{"stdout":"4\n", "status":{"id":3,"description":"Accepted"}, ...}`.

## Local dev

```bash
npx wrangler dev
```

Then point the exercise lib at `http://localhost:8787/run`.
