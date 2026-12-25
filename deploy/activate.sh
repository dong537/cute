#!/usr/bin/env bash
set -euo pipefail

release_dir="${1:?release directory is required}"
app_dir=/opt/cute

cd "$release_dir"
npm ci
npm run build

previous_release="$(readlink -f "$app_dir/current" 2>/dev/null || true)"
chown -R cute:cute "$release_dir"
ln -sfn "$release_dir" "$app_dir/current"

if ! systemctl restart cute || ! systemctl is-active --quiet cute; then
  echo "Cute did not start after switching releases." >&2
else
  for attempt in {1..15}; do
    if curl --fail --silent --max-time 3 http://127.0.0.1:3000/ >/dev/null; then
      echo "Activated $release_dir"
      exit 0
    fi
    sleep 1
  done
  echo "Cute did not pass its HTTP health check." >&2
fi

if [[ -n "$previous_release" && -d "$previous_release" ]]; then
  ln -sfn "$previous_release" "$app_dir/current"
  systemctl restart cute || true
else
  rm -f "$app_dir/current"
  systemctl stop cute || true
fi
systemctl --no-pager -l status cute >&2 || true
exit 1
