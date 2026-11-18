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

# GitHub first (https://github.com/HaroonBangash/tecbro, private), so the
# repository is never behind the live site. If the upload fails, nothing goes
# live. Only in an emergency: SKIP_GITHUB=1 bash deploy.sh, then push after.
# Signs in with the GitHub CLI's login (this PC also remembers another account).
if [ "${SKIP_GITHUB:-}" != 1 ]; then
  GH_EXE=$(command -v gh || echo "C:/Program Files/GitHub CLI/gh.exe")
  echo "Uploading to GitHub..."
  if ! git -c credential.helper= -c "credential.helper=!'$GH_EXE' auth git-credential" push -q origin HEAD:master; then
    echo "GitHub upload failed, so nothing was deployed."
    exit 1
  fi
fi

# a backup first, so a bad release can be rolled back with the data intact
$SSH /usr/local/bin/tecbro-backup

# the code, over the old code; server/data is not in the archive.
# Unpacking over the old code leaves behind files the commit deleted, and the
# 360° views are read from whatever frames are in their folders, so those
# folders are cleared first -- they are wholly in git, nothing lives only there.
git archive HEAD | $SSH "rm -rf $APP/web/public/img/360 && tar -x -C $APP --exclude='server/data/*' && chown -R tecbro:tecbro $APP"
# which commit is live: the same one GitHub has
git log --format='%H %ad %s' --date=iso -1 | $SSH "cat > $APP/REVISION"

# install, build and reload (the steps live on the server: /usr/local/bin/tecbro-release)
$SSH /usr/local/bin/tecbro-release
echo "Live."
