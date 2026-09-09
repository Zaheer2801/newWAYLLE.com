#!/bin/sh
set -e

# Provide a real D-Bus system bus so Chromium's dbus calls succeed instead
# of failing and flooding stderr (see the Dockerfile comment for why that
# matters — it isn't just log noise, it stalls browser startup).
mkdir -p /run/dbus
dbus-daemon --system --fork

# --loop asyncio: uvicorn[standard]'s default uvloop has known edge cases
# with asyncio.create_subprocess_exec (which browser-use relies on to spawn
# and monitor Chromium) in some versions — ruling that out as a suspect for
# the CDP-readiness hang before looking elsewhere.
exec uvicorn main:app --host 0.0.0.0 --port 8080 --loop asyncio
