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

    browser = Browser(headless=True)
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
