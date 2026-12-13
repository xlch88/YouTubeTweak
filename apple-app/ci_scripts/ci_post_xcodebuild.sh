#!/bin/bash
set -euo pipefail

# Preserve the original Xcode error when the archive action itself failed.
if [[ "${CI_XCODEBUILD_ACTION:-}" != archive || "${CI_XCODEBUILD_EXIT_CODE:-0}" != 0 ]]; then
    exit 0
fi
cd "${CI_PRIMARY_REPOSITORY_PATH:?Missing Xcode Cloud checkout}"
export PATH="/opt/homebrew/opt/node@24/bin:/usr/local/opt/node@24/bin:$PATH"
./node_modules/.bin/tsx build/apple.ts verify:archive "${CI_ARCHIVE_PATH:?Missing archive}"
