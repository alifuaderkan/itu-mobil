#!/usr/bin/env bash
# Expo dev server reachable from a phone anywhere: Cloudflare quick tunnel → Metro on :8081.
# Prints the Expo Go URL and writes it to .dev/url. Logs in .dev/. Stop with: pkill -f dev-tunnel; pkill cloudflared
set -u
cd "$(dirname "$0")/.."
mkdir -p .dev
# Empty config: a ~/.cloudflared/config.yml with ingress rules would otherwise hijack the quick tunnel (404s).
printf 'no-autoupdate: true\n' > .dev/cf.yml
cloudflared --config .dev/cf.yml tunnel --url http://localhost:8081 > .dev/cf.log 2>&1 &
for _ in $(seq 60); do URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' .dev/cf.log | head -1); [ -n "$URL" ] && break; sleep 1; done
[ -z "${URL:-}" ] && { echo "tunnel failed, see .dev/cf.log"; exit 1; }
echo "exps://${URL#https://}" | tee .dev/url
# Expo SDK 58 needs Node >= 22.13; NODE22 lets a side-by-side install win over the system node.
PATH="${NODE22:-$HOME/.local/node22/bin}:$PATH" EXPO_PACKAGER_PROXY_URL="$URL" \
  script -qfc "npx expo start --port 8081" /dev/null < /dev/null > .dev/metro.log 2>&1
