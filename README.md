# AP-CSA-Course

Code-execution stack for AP CS A / AP CSP lessons. Three pieces:

```
judge0/      Railway-hosted Judge0 execution engine (Java 17, Python 3, JS)
proxy/       Cloudflare Worker — hides AUTH_TOKEN, rate-limits 20 req/IP/hour
exercises/   apcs-exercise.js — drop-in <Run> widget for lesson pages
lessons/     (lesson HTML lands here)
```

## End-to-end deploy order

Each section's README has the detail; this is the full command sequence.

### 1. Judge0 on Railway

```bash
# Secrets
echo "AUTH_TOKEN=$(openssl rand -hex 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "REDIS_PASSWORD=$(openssl rand -hex 24)"

# Deploy
cd judge0
railway login
railway init                 # name it "judge0"
railway add                  # add Postgres plugin
railway add                  # add Redis plugin
railway up                   # deploys judge0-server from Dockerfile

# In the Railway dashboard:
#   - Set env vars from judge0.conf (use Railway template refs for DB/Redis)
#   - Generate a public domain on the server service
#   - Duplicate the service as "judge0-workers" with start command ./scripts/workers

# Verify
curl -H "X-Auth-Token: $AUTH_TOKEN" https://<your>.up.railway.app/about
```

See `judge0/README.md` for the full env-var list.

### 2. Cloudflare Worker proxy

```bash
cd ../proxy
npm install
npx wrangler login

# Edit wrangler.toml:
#   JUDGE0_URL      = your Railway domain
#   ALLOWED_ORIGINS = your lessons domain(s)

npx wrangler kv:namespace create RATE_LIMIT
# paste the returned id into wrangler.toml

npx wrangler secret put JUDGE0_AUTH_TOKEN
# paste the AUTH_TOKEN from step 1

npx wrangler deploy

# Verify
curl https://apcs-judge0-proxy.<sub>.workers.dev/health
curl -X POST https://apcs-judge0-proxy.<sub>.workers.dev/run \
  -H "Content-Type: application/json" \
  -d '{"language_id":71,"source_code":"print(2+2)"}'
```

### 3. Wire the exercise widget into a lesson

```html
<link rel="stylesheet" href="/exercises/apcs-exercise.css" />
<script src="/exercises/apcs-exercise.js"></script>

<div class="apcs-exercise" data-language="java"
     data-starter="public class Main { ... }"></div>

<script>
  ApcsExercise.configure({
    proxyUrl: "https://apcs-judge0-proxy.<sub>.workers.dev/run",
  });
  ApcsExercise.mountAll();
</script>
```

Open `exercises/demo.html` after step 2 to confirm the full chain works.

## Cost

- Railway: ~$10–20/month (two Judge0 containers + Postgres + Redis on hobby tier)
- Cloudflare Workers: free tier (100k requests/day)
- Per-execution: $0
