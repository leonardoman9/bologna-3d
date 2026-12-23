#!/bin/sh
# Double-click to open the map. Close this window to stop it.
cd "$(dirname "$0")" && exec python3 tools/serve.py --open
