#!/bin/bash
set -euo pipefail
unset DEVELOPER_ID_P12_BASE64 DEVELOPER_ID_P12_PASSWORD

cd "${CI_PRIMARY_REPOSITORY_PATH:?Missing Xcode Cloud checkout}"
: "${CI_WORKFLOW:?Run only in Xcode Cloud}" "${CI_BUILD_NUMBER:?Missing Xcode Cloud build number}" "${CI_COMMIT:?Missing commit}"
test -f apple-app/Build.xcconfig
if ! command -v node >/dev/null || [[ "$(node -p 'process.versions.node.split(".")[0]')" != 24 ]]; then
    export HOMEBREW_NO_AUTO_UPDATE=1
    brew list --versions node@24 >/dev/null || brew install node@24
    export PATH="$(brew --prefix node@24)/bin:$PATH"
fi
node --version
npm ci --include=dev --registry=https://registry.npmjs.org --replace-registry-host=always --no-audit --no-fund
npm run apple:prepare

# Only in the disposable Cloud checkout. Let Xcode select its own archive and symbol paths.
cp .output/apple-cloud.xcconfig apple-app/Build.xcconfig
workspace=apple-app/YouTweakExtension.xcodeproj/project.xcworkspace/xcshareddata/WorkspaceSettings.xcsettings
if [[ -f "$workspace" ]]; then
    mv "$workspace" .output/WorkspaceSettings.xcsettings
fi
