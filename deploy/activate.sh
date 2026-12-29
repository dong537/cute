#!/usr/bin/env bash
set -euo pipefail # Fail on command errors, unset variables, and pipeline failures

release_dir="${1:?release directory is required}"
release_commit="${2:?release commit is required}"
if [[ ! "$release_commit" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Release commit must be a full Git SHA." >&2
  exit 1
fi
app_dir=/opt/cute
service_unit=/etc/systemd/system/cute.service

cd "$release_dir"
npm ci
npm run build
printf '%s\n' "$release_commit" > .release-commit

previous_release="$(readlink -f "$app_dir/current" 2>/dev/null || true)"
chown -R cute:cute "$release_dir"
install -d -o cute -g cute -m 0750 "$app_dir/shared/articles"

unit_backup="$(mktemp)"
trap 'rm -f -- "$unit_backup"' EXIT
cp -- "$service_unit" "$unit_backup"
install -m 0644 "$release_dir/deploy/cute.service" "$service_unit"
if ! systemctl daemon-reload; then
  install -m 0644 "$unit_backup" "$service_unit"
  systemctl daemon-reload || true
  exit 1
fi

ln -sfn "$release_dir" "$app_dir/current"

if ! systemctl restart cute || ! systemctl is-active --quiet cute; then
  echo "Cute did not start after switching releases." >&2
else
  for attempt in {1..15}; do
    if curl --fail --silent --max-time 3 http://127.0.0.1:3000/api/release >/dev/null \
        && curl --fail --silent --max-time 3 http://127.0.0.1:3000/submissions >/dev/null \
        && curl --fail --silent --max-time 3 http://127.0.0.1:3000/ >/dev/null; then
      if node scripts/site/release-articles.mjs check-live "$release_commit" "$previous_release" &&
        curl --noproxy '*' --fail --silent --show-error --max-time 10 \
          --connect-to 43.142.180.38:443:127.0.0.1:443 https://43.142.180.38/api/release |
          node -e 'process.exit(JSON.parse(require("fs").readFileSync(0,"utf8")).commit === process.argv[1] ? 0 : 1)' "$release_commit"; then
        echo "Activated $release_dir"
        exit 0
      fi
      break
    fi
    sleep 1
  done
  echo "Cute did not pass its HTTP health check." >&2
fi

install -m 0644 "$unit_backup" "$service_unit"
systemctl daemon-reload || true
if [[ -n "$previous_release" && -d "$previous_release" ]]; then
  ln -sfn "$previous_release" "$app_dir/current"
  systemctl restart cute || true
else
  rm -f "$app_dir/current"
  systemctl stop cute || true
fi
systemctl --no-pager -l status cute >&2 || true
exit 1
