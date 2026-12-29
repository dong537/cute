#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
caddyfile=/etc/caddy/Caddyfile
binary=/usr/bin/caddy
public_ip=43.142.180.38
minimum_version=2.10.1
release_version=2.11.9

if [[ "$(id -u)" != 0 ]]; then
  echo "Run this script as root." >&2
  exit 1
fi

service_start="$(systemctl show --property=ExecStart --value caddy)"
if [[ ! -x "$binary" || -L "$binary" || ! -f "$caddyfile" || -L "$caddyfile" ||
      "$service_start" != *"path=$binary ;"* || "$service_start" != *"--config $caddyfile"* ]]; then
  echo "Article HTTPS expects the existing Caddy service and Caddyfile." >&2
  exit 1
fi

new_config="$script_dir/cute-https.caddy"
if ! cmp -s "$caddyfile" "$new_config"; then
  current_config="$("$binary" adapt --config "$caddyfile" --adapter caddyfile)"
  base_config="$("$binary" adapt --config "$script_dir/cute.caddy" --adapter caddyfile)"
  if [[ "$current_config" != "$base_config" ]]; then
    # An operator-managed proxy may also serve other sites. Leave it intact.
    "$binary" validate --config "$caddyfile" --adapter caddyfile
    systemctl is-active --quiet caddy
    curl --noproxy '*' --fail --silent --show-error --max-time 10 \
      --connect-to "$public_ip:443:127.0.0.1:443" "https://$public_ip/" >/dev/null
    response="$(curl --noproxy '*' --silent --show-error --max-time 5 \
      --output /dev/null --write-out '%{http_code} %{redirect_url}' \
      --connect-to "$public_ip:80:127.0.0.1:80" --request POST "http://$public_ip/api/articles")"
    case "$response" in
      "426 "|"308 https://$public_ip/api/articles"|"307 https://$public_ip/api/articles") ;;
      *) echo "Unexpected HTTP upload route. Leaving Caddy unchanged." >&2; exit 1 ;;
    esac
    echo "Verified existing HTTPS and HTTP upload handling. Keeping custom Caddy routes."
    exit 0
  fi
fi

workspace="$(mktemp -d)"
config_changed=false
binary_changed=false
activated=false

replace_file() {
  local source="$1" destination="$2" staged
  staged="$(mktemp "${destination}.cute.XXXXXXXX")"
  if ! cp --preserve=all -- "$source" "$staged" || ! mv -fT -- "$staged" "$destination"; then
    rm -f -- "$staged"
    return 1
  fi
}

cleanup() {
  local status="$?"
  if [[ "$activated" == false && ( "$config_changed" == true || "$binary_changed" == true ) ]]; then
    echo "Restoring the previous Caddy installation." >&2
    if [[ "$config_changed" == true ]]; then
      replace_file "$workspace/original-config" "$caddyfile" || status=1
    fi
    if [[ "$binary_changed" == true ]]; then
      replace_file "$workspace/original-binary" "$binary" || status=1
    fi
    systemctl restart caddy || status=1
  fi
  rm -rf -- "$workspace"
  exit "$status"
}
trap cleanup EXIT

installed_version="$("$binary" version | awk 'NR == 1 {sub(/^v/, "", $1); print $1}')"
candidate="$binary"
if ! printf '%s\n' "$minimum_version" "$installed_version" | sort -VC; then
  case "$(uname -m)" in
    x86_64)
      architecture=amd64
      digest=5b8cb7faf8726a2028ad96a66e54e6e81e8f361bc6175e5d22bbd997cc5177fb
      ;;
    aarch64)
      architecture=arm64
      digest=5e377cff994fc9362a6fcf695c53f226cfca3a3ef85bd3a3687cf252d6310165
      ;;
    *)
      echo "This architecture needs a Caddy $minimum_version or later installation." >&2
      exit 1
      ;;
  esac

  # Digests are pinned to the corresponding assets of the official Caddy release.
  archive="caddy_${release_version}_linux_${architecture}.tar.gz"
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --connect-timeout 10 --max-time 90 --retry 2 \
    "https://github.com/caddyserver/caddy/releases/download/v${release_version}/${archive}" \
    --output "$workspace/$archive"
  ( cd "$workspace" && printf '%s  %s\n' "$digest" "$archive" | sha256sum --check --status )
  tar -xzf "$workspace/$archive" -C "$workspace" -- caddy
  candidate="$workspace/caddy"
fi

"$candidate" validate --config "$new_config" --adapter caddyfile
if [[ "$candidate" != "$binary" ]]; then
  cp --preserve=all -- "$binary" "$workspace/original-binary"
  replace_file "$candidate" "$binary"
  binary_changed=true
fi
if ! cmp -s "$caddyfile" "$new_config"; then
  cp --preserve=all -- "$caddyfile" "$workspace/original-config"
  install -m 0644 "$new_config" "$workspace/new-config"
  replace_file "$workspace/new-config" "$caddyfile"
  config_changed=true
fi

if [[ "$binary_changed" == true ]]; then
  systemctl restart caddy
elif [[ "$config_changed" == true ]]; then
  systemctl reload caddy
fi
systemctl is-active --quiet caddy

for attempt in {1..25}; do
  if curl --noproxy '*' --fail --silent --max-time 3 http://127.0.0.1/ >/dev/null &&
    [[ "$(curl --noproxy '*' --silent --max-time 3 --output /dev/null --write-out '%{http_code}' \
      --request POST http://127.0.0.1/api/articles)" == 426 ]] &&
    curl --noproxy '*' --fail --silent --max-time 3 \
      --connect-to "$public_ip:443:127.0.0.1:443" "https://$public_ip/" >/dev/null; then
    activated=true
    echo "Caddy verified the existing HTTP site, plaintext upload rejection, and the trusted IP certificate."
    exit 0
  fi
  sleep 2
done

echo "Caddy did not pass the HTTP and trusted HTTPS checks." >&2
exit 1
