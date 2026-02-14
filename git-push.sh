#!/bin/bash
# Push to GitHub using credentials from .env (GITHUB_TOKEN, optional GIT_USERNAME).
# Usage: ./git-push.sh

set -e
cd "$(dirname "$0")"

# Load .env from repo root or D/ (e.g. if you keep GITHUB_TOKEN in D/.env with AWS creds)
for f in .env D/.env; do
  if [ -f "$f" ]; then
    set -a
    source "$f"
    set +a
  fi
done

USER="${GIT_USERNAME:-${GITHUB_USERNAME:-alghotmya}}"
TOKEN="${GITHUB_TOKEN:-${GH_TOKEN:-$GIT_TOKEN}}"

if [ -z "$TOKEN" ]; then
  echo "No token set. Add GITHUB_TOKEN (or GH_TOKEN or GIT_TOKEN) to .env or D/.env (see .env.example)."
  exit 1
fi

git push "https://${USER}:${TOKEN}@github.com/alghotmya/newsor.git" main
