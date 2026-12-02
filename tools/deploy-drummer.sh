#!/usr/bin/env bash
# File Purpose: Build and deploy a reviewed Geepers Git revision to a configured host.
# Primary Functions: Archive one commit, build it cleanly, install production dependencies, and atomically activate it.
# Inputs/Outputs: Accepts a Git ref; updates an immutable release/current symlink and prints rollback information.

set -euo pipefail

: "${GEEPERS_REMOTE:?Set GEEPERS_REMOTE to the deployment SSH destination}"
remote="$GEEPERS_REMOTE"
ref="${1:-master}"
release_root="${GEEPERS_RELEASE_ROOT:-/srv/geepers-chat-demo}"
sha="$(git rev-parse --verify "${ref}^{commit}")"
build_root="$(mktemp -d "${TMPDIR:-/tmp}/geepers-deploy.XXXXXX")"

cleanup() {
  rm -rf "$build_root"
}
trap cleanup EXIT

git archive "$sha" | tar -x -C "$build_root"
(
  cd "$build_root"
  pnpm install --frozen-lockfile
  pnpm build
)

release_dir="$release_root/releases/$sha"
ssh "$remote" "install -d -m 755 '$release_root/releases' '$release_dir/server'"
rsync -a --delete \
  "$build_root/dist" \
  "$build_root/deploy" \
  "$build_root/package.json" \
  "$build_root/pnpm-lock.yaml" \
  "$build_root/geepers.config.example.json" \
  "$remote:$release_dir/"
rsync -a \
  "$build_root/server/api-catalog.json" \
  "$remote:$release_dir/server/"

ssh "$remote" bash -s -- "$release_root" "$release_dir" <<'REMOTE_SCRIPT'
set -euo pipefail
release_root="$1"
release_dir="$2"

test -f /etc/geepers-chat-demo.env
test -f "$release_dir/deploy/geepers-chat-demo.service"
node --check "$release_dir/dist/index.js"
node -e '
  const fs = require("node:fs");
  const catalog = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  if (!Array.isArray(catalog) || catalog.length === 0) {
    throw new Error("Release API catalog must be a nonempty array");
  }
' "$release_dir/server/api-catalog.json"
cd "$release_dir"
cp geepers.config.example.json geepers.config.json
pnpm install --prod --frozen-lockfile

find "$release_dir" -type f -exec chmod a-w {} +
find "$release_dir" -type d -exec chmod a-w {} +

previous=""
if [[ -L "$release_root/current" ]]; then
  previous="$(readlink -f "$release_root/current")"
fi

next_current="$release_root/.current.next.$$"
ln -s "$release_dir" "$next_current"
mv -Tf "$next_current" "$release_root/current"

if [[ -n "$previous" && "$previous" != "$release_dir" ]]; then
  next_previous="$release_root/.previous.next.$$"
  ln -s "$previous" "$next_previous"
  mv -Tf "$next_previous" "$release_root/previous"
fi

restore_previous() {
  trap - ERR
  if [[ -z "$previous" || ! -d "$previous" ]]; then
    echo "Deployment failed and no previous release is available." >&2
    return
  fi
  next_restore="$release_root/.current.restore.$$"
  ln -s "$previous" "$next_restore"
  mv -Tf "$next_restore" "$release_root/current"
  sudo systemctl restart geepers-chat-demo.service
  echo "Deployment failed; restored $previous" >&2
}
trap restore_previous ERR

sudo install -o root -g root -m 644 \
  "$release_dir/deploy/geepers-chat-demo.service" \
  /etc/systemd/system/geepers-chat-demo.service
sudo systemctl daemon-reload
sudo systemctl restart geepers-chat-demo.service
curl --fail --silent --show-error http://127.0.0.1:3461/health >/dev/null
trap - ERR

echo "Activated Geepers release: $(basename "$release_dir")"
if [[ -n "$previous" && "$previous" != "$release_dir" ]]; then
  echo "Previous release: $previous"
fi
REMOTE_SCRIPT

public_health_failed=0
for url in \
  "https://dr.eamer.dev/geepers/" \
  "https://dr.eamer.dev/io/chat/" \
  "https://geepers.ai/"; do
  if [[ "$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' "$url")" != "200" ]]; then
    public_health_failed=1
  fi
done

if [[ "$public_health_failed" == "1" ]]; then
  ssh "$remote" bash -s -- "$release_root" <<'REMOTE_SCRIPT'
set -euo pipefail
release_root="$1"
test -L "$release_root/previous"
previous="$(readlink -f "$release_root/previous")"
test -d "$previous"
next_restore="$release_root/.current.public-restore.$$"
ln -s "$previous" "$next_restore"
mv -Tf "$next_restore" "$release_root/current"
sudo systemctl restart geepers-chat-demo.service
REMOTE_SCRIPT
  echo "Public health check failed; restored previous release." >&2
  exit 1
fi

echo "Public Geepers health checks passed."
