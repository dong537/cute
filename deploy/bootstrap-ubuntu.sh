#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" != "0" ]]; then
  echo "Run this script as root." >&2
  exit 1
fi

apt-get update
apt-get install -y ca-certificates curl nginx

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi

id -u cute >/dev/null 2>&1 || useradd --system --home-dir /opt/cute --create-home --shell /usr/sbin/nologin cute
install -d -o cute -g cute /opt/cute/releases /opt/cute/shared
install -m 0644 deploy/cute.service /etc/systemd/system/cute.service
install -m 0644 deploy/cute.nginx /etc/nginx/sites-available/cute
ln -sfn /etc/nginx/sites-available/cute /etc/nginx/sites-enabled/cute
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl daemon-reload
systemctl enable cute
systemctl enable nginx
systemctl restart nginx

echo "Bootstrap complete. Upload a release and run deploy/activate.sh next."
