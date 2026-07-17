import os

from browser_use import Agent, Browser, ChatGoogle
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

app = FastAPI(title="ProudCV Browser Agent Service")

SHARED_SECRET = os.environ["BROWSER_AGENT_SECRET"]
# browser-use reads the Gemini key from GOOGLE_API_KEY (GEMINI_API_KEY is its
# deprecated name) — set this to the same value as the app's Gemini key.
GOOGLE_API_KEY = os.environ["GOOGLE_API_KEY"]


class RunTaskRequest(BaseModel):
    task: str
    start_url: str | None = None
    max_steps: int = 25


class RunTaskResponse(BaseModel):
    success: bool
    result: str
    steps_taken: int


@app.post("/run-task", response_model=RunTaskResponse)
async def run_task(req: RunTaskRequest, authorization: str = Header(None)):
    if authorization != f"Bearer {SHARED_SECRET}":
        raise HTTPException(status_code=401, detail="Unauthorized")

    task_text = req.task
    if req.start_url:
        task_text = f"Go to {req.start_url}. {task_text}"

    # CHROMIUM_EXECUTABLE_PATH is set to the Debian apt package's binary
    # inside the Docker image; left unset for local dev, where browser-use
    # falls back to its own auto-detected/downloaded browser.
    chromium_path = os.environ.get("CHROMIUM_EXECUTABLE_PATH")
    # --disable-dev-shm-usage: Docker's default /dev/shm is tiny (64MB) and
    # reliably hangs/crashes Chromium; --no-sandbox is required to run
    # Chromium as root, which this container does.
    # --remote-debugging-address=127.0.0.1: matches browser-use's own
    # hard-coded IPv4 readiness check (harmless to keep either way).
    #
    # enable_default_extensions=False: browser-use loads 3 extensions
    # (uBlock Origin, a cookie-consent blocker, a background-tab tool) into
    # Chromium on every launch by default. Loading them is slow on this
    # VM's shared CPU — confirmed via debug logs that browser startup alone
    # was eating ~26s of the 30s budget for the whole start handler, leaving
    # no time for the CDP connect step that follows and causing a cascading
    # timeout even though Chromium itself was healthy. We don't need these
    # extensions for scripted tasks.
    browser_kwargs = {
        "headless": True,
        "chromium_sandbox": False,
        "enable_default_extensions": False,
        "args": [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-gpu",
            "--remote-debugging-address=127.0.0.1",
        ],
    }
    if chromium_path:
        browser_kwargs["executable_path"] = chromium_path
    browser = Browser(**browser_kwargs)
    llm = ChatGoogle(model="gemini-2.5-flash")

    agent = Agent(task=task_text, llm=llm, browser=browser)

    try:
        history = await agent.run(max_steps=req.max_steps)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Agent run failed: {e}")

    # final_result() is the documented way to get the agent's answer, but
    # this is a fast-moving library — fall back to a raw string dump of the
    # history object if the method isn't present in whatever version ends up
    # installed, so a task never comes back completely empty-handed.
    try:
        result_text = history.final_result() or "(agent finished with no final result)"
    except AttributeError:
        result_text = str(history)

    steps_taken = len(getattr(history, "history", []) or [])

    return RunTaskResponse(success=True, result=result_text, steps_taken=steps_taken)


@app.get("/health")
async def health():
    return {"status": "ok"}
