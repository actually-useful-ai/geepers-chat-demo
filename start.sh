#!/bin/bash
# Convenience launcher for the hosted deployment. Production uses the systemd
# unit in deploy/geepers-chat-demo.service; run this script from the built release.
cd -- "$(dirname "$0")" || exit 1
exec node dist/index.js
