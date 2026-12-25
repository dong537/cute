#!/usr/bin/env bash
set -euo pipefail

release_dir="${1:?release directory is required}"
app_dir=/opt/cute

cd "$release_dir"
npm ci
npm run build

chown -R cute:cute "$release_dir"
ln -sfn "$release_dir" "$app_dir/current"
systemctl restart cute
systemctl is-active --quiet cute
curl --fail --silent --show-error --max-time 15 http://127.0.0.1:3000/ >/dev/null
echo "Activated $release_dir"
