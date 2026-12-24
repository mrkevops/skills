#!/usr/bin/env bash
set -e

WORKSPACE_DIR=$(jq -r '.workspace // empty' config.json)

rm -rf "$WORKSPACE_DIR/"*
mkdir -p "$WORKSPACE_DIR/incoming"
