#!/bin/bash
# Developer ID distribution is optional. Never block the App Store archive.
if [[ ${CI_PRODUCT_PLATFORM:-} == macOS && ${CI_TAG:-} =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ &&
      ( ${CI_WORKFLOW:-} == Default || ${CI_WORKFLOW:-} == "DMG Recovery" ) ]]; then
    python3 "$CI_PRIMARY_REPOSITORY_PATH/apple-app/ci_scripts/dmg-step.py" prepare ||
        echo "warning: Developer ID setup failed. Continuing with the store archive."
fi
exit 0
