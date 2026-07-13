#!/bin/bash
# Convenience launcher for the hosted deployment. Production uses the systemd
# unit in deploy/geepers-chat-demo.service; both point at the immutable
# release symlink below.
cd /home/coolhand/deploy/geepers-chat-demo/current
exec node dist/index.js
