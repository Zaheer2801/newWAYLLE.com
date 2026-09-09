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
2. From this directory: `fly apps create proudcv-browser-agent` (or `fly launch --no-deploy` to pick a different name)
3. Set secrets — use a **separate** Gemini API key from the main app's (create one in Google AI Studio under the same billing project), so this experimental service doesn't share blast radius with production:
   ```
   fly secrets set BROWSER_AGENT_SECRET=$(openssl rand -hex 32) --app proudcv-browser-agent
   fly secrets set GOOGLE_API_KEY=<a dedicated Gemini key for this service> --app proudcv-browser-agent
   fly secrets set TIMEOUT_BrowserStartEvent=90 --app proudcv-browser-agent
   ```
   The last one matters — see "Why TIMEOUT_BrowserStartEvent=90" below before skipping it.
4. Deploy: `fly deploy --app proudcv-browser-agent`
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
browser-use install   # downloads a local Chromium for browser-use to drive
BROWSER_AGENT_SECRET=dev-secret GOOGLE_API_KEY=<your key> uvicorn main:app --reload
```

(The Docker image doesn't use `browser-use install` — it installs Debian's
own `chromium` package instead and points `CHROMIUM_EXECUTABLE_PATH` at it,
since that resolves the OS-level runtime libraries automatically. Locally,
`browser-use install` downloads its own bundled browser instead.)

Then: `curl -X POST localhost:8000/run-task -H "Authorization: Bearer dev-secret" -H "Content-Type: application/json" -d '{"task": "Find the number of stars of the browser-use repo on GitHub"}'`

## Why TIMEOUT_BrowserStartEvent=90

browser-use's own default budget for starting a browser is a hard-coded
30 seconds (its `BrowserStartEvent` handler). On this VM, launching
Chromium through browser-use's full event-bus-driven startup sequence
(not Chromium's fault — confirmed via debug logs and an isolated repro
that a bare `asyncio.create_subprocess_exec` + CDP poll succeeds in
under 0.5s) consistently takes ~25-30s on its own, which regularly blew
past that 30s ceiling and made every task fail with a timeout even
though the browser was healthy. `TIMEOUT_BrowserStartEvent` is one of
several `TIMEOUT_<EventName>` env vars the library reads (see
`browser_use/browser/events.py`) — setting it to 90 gives enough
headroom. If tasks are still flaky, try bumping the VM to a
`performance` CPU (dedicated, not shared) instead of raising this
further — the underlying cause looks like scheduling overhead for
Chromium's several concurrent processes (GPU, renderer, utility) on a
shared/throttled vCPU, and a dedicated core is the more direct fix if
this recurs.

Also set for the same reason: `enable_default_extensions=False` on the
`Browser` instance in `main.py` — the 3 extensions browser-use loads by
default (uBlock Origin, a cookie-consent blocker, a background-tab tool)
aren't needed for scripted tasks and add avoidable startup time.

## Known limitation

Supabase Edge Functions have an execution time limit (commonly ~150s). A
complex multi-step browser task may exceed that even if this service is
still working — the admin panel call will time out while the task itself
completes fine. If this becomes a real constraint, the fix is to make
`/run-task` return immediately with a job ID and add a `/status/{id}`
endpoint for polling, rather than blocking the whole request on the task
finishing.
