#!/bin/bash
set -euo pipefail
unset DEVELOPER_ID_P12_BASE64 DEVELOPER_ID_P12_PASSWORD

# Preserve the original Xcode error when the archive action itself failed.
if [[ "${CI_XCODEBUILD_ACTION:-}" != archive || "${CI_XCODEBUILD_EXIT_CODE:-0}" != 0 ]]; then
    exit 0
fi
cd "${CI_PRIMARY_REPOSITORY_PATH:?Missing Xcode Cloud checkout}"
export PATH="/opt/homebrew/opt/node@24/bin:/usr/local/opt/node@24/bin:$PATH"
./node_modules/.bin/tsx build/apple.ts verify:archive "${CI_ARCHIVE_PATH:?Missing archive}"

# Xcode Cloud captures the archive before this script runs.
if [[ -f .output/dmg-chain ]]; then
    cat .output/dmg.log || true
    (cd "$CI_ARCHIVE_PATH/CustomArtifacts" && shasum -a 256 -c SHA256SUMS) ||
        echo "warning: No verified DMG. Store submission can continue."
fi
