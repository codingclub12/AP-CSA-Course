# Judge0 on Railway

Self-hosted code execution engine. Supports Java 17, Python 3, and JavaScript
out of the box (and ~40 other languages we won't use).

## What you're deploying

Four Railway services in a single project:

1. **judge0-server** — public API (Dockerfile here, `./scripts/server`)
2. **judge0-workers** — background runners (same image, `./scripts/workers`)
3. **postgres** — Railway plugin
4. **redis** — Railway plugin

Expected cost: **~$10–20/month** on Railway's hobby plan (mostly the two
Judge0 containers running 24/7).

## Prerequisites

- Railway CLI: `npm i -g @railway/cli`
- Logged in: `railway login`
- `openssl` (for generating secrets)

## Deploy steps

### 1. Generate secrets

```bash
echo "AUTH_TOKEN=$(openssl rand -hex 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
echo "REDIS_PASSWORD=$(openssl rand -hex 24)"
```

Save these — you'll paste them into Railway and into the Worker proxy.

### 2. Create the Railway project

```bash
cd judge0
railway init        # create new project, name it "judge0"
railway add         # add Postgres plugin
railway add         # add Redis plugin
```

### 3. Deploy the server

```bash
railway up          # builds Dockerfile, deploys as judge0-server
```

After it deploys, set the env vars in the Railway dashboard (or via
`railway variables set KEY=VALUE`). Paste every key from `judge0.conf`,
filling in the secrets you generated. For Postgres/Redis, use Railway's
auto-injected `DATABASE_URL` and `REDIS_URL` by setting:

```
POSTGRES_HOST=${{Postgres.PGHOST}}
POSTGRES_PORT=${{Postgres.PGPORT}}
POSTGRES_DB=${{Postgres.PGDATABASE}}
POSTGRES_USER=${{Postgres.PGUSER}}
POSTGRES_PASSWORD=${{Postgres.PGPASSWORD}}
REDIS_HOST=${{Redis.REDISHOST}}
REDIS_PORT=${{Redis.REDISPORT}}
REDIS_PASSWORD=${{Redis.REDISPASSWORD}}
```

Then generate a public domain in the Railway service settings — you'll get
something like `judge0-server-production-XXXX.up.railway.app`.

### 4. Deploy the workers

In the Railway dashboard, **duplicate the judge0-server service** and rename
to `judge0-workers`. Override the start command to:

```
./scripts/workers
```

Copy all the same env vars. Workers don't need a public domain.

### 5. Verify

```bash
# Replace with your domain + token
curl -H "X-Auth-Token: $AUTH_TOKEN" \
     https://judge0-server-production-XXXX.up.railway.app/about

# Submit a hello-world (Python 3, language_id=71)
curl -X POST \
     -H "X-Auth-Token: $AUTH_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"language_id":71,"source_code":"print(\"hello\")"}' \
     'https://judge0-server-production-XXXX.up.railway.app/submissions?wait=true'
```

You should see `{"stdout":"hello\n", "status":{"id":3,"description":"Accepted"}, ...}`.

## Language IDs (Judge0 1.13.1)

| Language    | ID |
| ----------- | -- |
| Java 17     | 91 |
| Python 3.11 | 71 |
| JavaScript  | 93 |

Full list: `GET /languages` on your instance.

## Next step

Once you have a working URL + AUTH_TOKEN, plug them into `../proxy/wrangler.toml`
and deploy the Cloudflare Worker.
