FROM python:3.11-slim

WORKDIR /app

# browser-use (current version) no longer bundles Playwright's own browser
# download — it drives whatever Chromium binary you point it at over CDP.
# Installing Debian's own `chromium` package pulls in every runtime shared
# library it needs automatically via apt's dependency resolution, instead
# of hand-maintaining a fragile, version-specific list of libnss3/libgbm1/etc.
# dbus: this container has no D-Bus daemon, so Chromium repeatedly logs
# "Failed to connect to the bus" to stderr while starting. browser-use
# launches Chromium with stderr=PIPE but never drains it while polling for
# readiness — once that spam fills the OS pipe buffer (64KB), Chromium's
# own stderr writes block and its startup stalls past browser-use's 30s
# timeout. A real D-Bus session eliminates the spam at the source.
RUN apt-get update && apt-get install -y --no-install-recommends chromium dbus \
    && rm -rf /var/lib/apt/lists/* \
    && which chromium

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py entrypoint.sh ./
RUN chmod +x entrypoint.sh

ENV PORT=8080
ENV CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
# Chromium needs a writable HOME for its profile dir; root's default (/root)
# exists in this image, but setting it explicitly avoids relying on that.
ENV HOME=/root
EXPOSE 8080

CMD ["./entrypoint.sh"]
