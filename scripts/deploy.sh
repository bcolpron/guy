#!/bin/sh
# Deploy the latest pushed commit of main to the home server.
# Usage (from the dev machine): ./scripts/deploy.sh [ssh-host]
set -eu
HOST="${1:-solo}"
ssh "$HOST" 'cd ~/guy && git pull --ff-only && docker compose up -d --build --remove-orphans && docker compose ps'
