#!/usr/bin/env bash
# Puts the latest committed code live on the Hostinger server.
#
#   bash deploy.sh
#
# Uploads the last commit (not uncommitted changes), installs, builds and
# restarts. The server's own data -- the database, uploaded photos, enquiry
# files in server/data -- is never touched: it is not in git, and the copy
# on the server is the live one (orders and admin edits happen there).
set -euo pipefail

SERVER=root@179.236.248.110
KEY=~/.ssh/tecbro_vps
APP=/srv/tecbro/app
SSH="ssh -i $KEY -o BatchMode=yes $SERVER"

cd "$(dirname "$0")"
if [ -n "$(git status --porcelain -- server web)" ]; then
  echo "Note: there are uncommitted changes in server/ or web/; only the last commit goes live."
fi
echo "Deploying $(git log --oneline -1)"

# a backup first, so a bad release can be rolled back with the data intact
$SSH /usr/local/bin/tecbro-backup

# the code, over the old code; server/data is not in the archive
git archive HEAD | $SSH "tar -x -C $APP --exclude='server/data/*' && chown -R tecbro:tecbro $APP"

$SSH "cd $APP && sudo -u tecbro -H bash -c '
  set -e
  cd server && npm ci --omit=dev --no-audit --no-fund >/dev/null
  cd ../web && npm ci --no-audit --no-fund >/dev/null
  SITE_URL=\$(grep -oE \"https://[^'\\\"]+\" /srv/tecbro/ecosystem.config.cjs | head -1) NODE_ENV=production npm run build >/tmp/tecbro-build.log 2>&1 || { tail -30 /tmp/tecbro-build.log; exit 1; }
  cd /srv/tecbro && pm2 reload ecosystem.config.cjs --update-env >/dev/null
'"
sleep 5
$SSH "curl -s -o /dev/null -w 'site: %{http_code}  ' http://127.0.0.1:3000/ && curl -s -o /dev/null -w 'data server: %{http_code}\n' http://127.0.0.1:4000/api/health"
echo "Live."
