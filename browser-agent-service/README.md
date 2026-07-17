# ProudCV Browser Agent Service

A standalone Python service that runs [browser-use](https://github.com/browser-use/browser-use)
tasks in a headless browser. This is intentionally kept separate from the
main app (which runs on Deno/Supabase Edge Functions and can't run Python
or a real browser) — the admin panel's Browser Agent tab calls this over
HTTP through a Supabase Edge Function proxy.

Status: experimental, admin-only. Not part of the deployed product's
regular user flow.

## Deploy to Fly.io

1. Install the Fly CLI and log in: `curl -L https://fly.io/install.sh | sh`, then `fly auth login`
2. From this directory: `fly launch --no-deploy` (it will detect `fly.toml` — keep the existing app name or change it)
3. Set secrets:
   ```
   fly secrets set BROWSER_AGENT_SECRET=$(openssl rand -hex 32)
   fly secrets set GOOGLE_API_KEY=<same value as the app's GEMINI_API_KEY>
   ```
4. Deploy: `fly deploy`
5. Note the deployed URL (e.g. `https://proudcv-browser-agent.fly.dev`) and the
   `BROWSER_AGENT_SECRET` you generated — both need to be set as Supabase
   secrets for the `browser-agent` edge function to reach this service:
   ```
   supabase secrets set BROWSER_AGENT_URL=https://proudcv-browser-agent.fly.dev
   supabase secrets set BROWSER_AGENT_SECRET=<the same secret from step 3>
   ```

## Local testing

```
cd browser-agent-service
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
playwright install --with-deps chromium
BROWSER_AGENT_SECRET=dev-secret GOOGLE_API_KEY=<your key> uvicorn main:app --reload
```

Then: `curl -X POST localhost:8000/run-task -H "Authorization: Bearer dev-secret" -H "Content-Type: application/json" -d '{"task": "Find the number of stars of the browser-use repo on GitHub"}'`

## Known limitation

Supabase Edge Functions have an execution time limit (commonly ~150s). A
complex multi-step browser task may exceed that even if this service is
still working — the admin panel call will time out while the task itself
completes fine. If this becomes a real constraint, the fix is to make
`/run-task` return immediately with a job ID and add a `/status/{id}`
endpoint for polling, rather than blocking the whole request on the task
finishing.
