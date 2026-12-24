#!/usr/bin/env bash
set -e

CACHE_DIR=$(jq -r '.cache // empty' config.json)

rm -rf "${CACHE_DIR:?}/"*
mkdir -p "$CACHE_DIR/tiles"
