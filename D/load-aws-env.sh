#!/bin/bash
# Load AWS credentials from .env in this folder and export them.
# Usage: source load-aws-env.sh   (then run: aws sts get-caller-identity)
# Or: ./load-aws-env.sh aws sts get-caller-identity

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "No .env file found. Copy .env.example to .env and add your AWS credentials."
  echo "  cp .env.example .env"
  exit 1
fi

set -a
source "$ENV_FILE"
set +a

if [ "$#" -gt 0 ]; then
  exec aws "$@"
fi
