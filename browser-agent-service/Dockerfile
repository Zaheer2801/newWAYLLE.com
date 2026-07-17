FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Installs headless Chromium plus the OS-level libraries it needs to run in
# a bare Linux container (no display, no pre-existing browser deps).
RUN playwright install --with-deps chromium

COPY main.py .

ENV PORT=8080
EXPOSE 8080

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
