#!/usr/bin/env bash
set -euo pipefail # Fail on command errors, unset variables, and pipeline failures

release_dir="${1:?release directory is required}"
app_dir=/opt/cute
service_unit=/etc/systemd/system/cute.service

cd "$release_dir"
npm ci
npm run build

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
    status="$(curl --silent --max-time 3 --output /dev/null --write-out '%{http_code}' \
      --request POST --header 'X-Forwarded-Proto: https' http://127.0.0.1:3000/api/articles || true)"
    if [[ "$status" =~ ^(401|503)$ ]] \
        && curl --fail --silent --max-time 3 http://127.0.0.1:3000/submissions >/dev/null \
        && curl --fail --silent --max-time 3 http://127.0.0.1:3000/ >/dev/null; then
      echo "Activated $release_dir"
      exit 0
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
