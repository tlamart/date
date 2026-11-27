#!/bin/sh
set -eu

repository_dir=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
DATE_IMAGE_TAG=${DATE_IMAGE_TAG:-$(date +%Y%m%d)}
export DATE_IMAGE_TAG

exec docker compose --project-directory "$repository_dir" \
  -f "$repository_dir/docker-compose.yml" \
  -f "$repository_dir/docker-compose.dev.yml" "$@"
