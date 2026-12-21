#!/bin/bash
set -euo pipefail
unset DEVELOPER_ID_P12_BASE64 DEVELOPER_ID_P12_PASSWORD
cd "$SRCROOT/.."
exec > .output/dmg.log 2>&1
{
    read -r chain
    read -r identity
} < .output/dmg-chain
work=$(mktemp -d)
trap 'security delete-keychain "$chain" >/dev/null 2>&1 || true; rm -rf -- "$work"' EXIT
app="$work/YouTweak.app"
ditto "$ARCHIVE_PATH/Products/Applications/YouTweak.app" "$app"
extension="$app/Contents/PlugIns/YouTweakExtension.appex"
for bundle in "$app" "$extension"; do
    rm -f "$bundle/Contents/embedded.provisionprofile"
done
for binary in "$app/Contents/MacOS/YouTweak" "$extension/Contents/MacOS/YouTweakExtension"; do
    architectures=$(/usr/bin/file -b "$binary")
    echo "$architectures"
    [[ "$architectures" == *arm64* && "$architectures" == *x86_64* ]]
done

sign=(codesign --keychain "$chain" --force --timestamp --sign "$identity")
"${sign[@]}" --options runtime --entitlements apple-app/YouTweakExtension/YouTweakExtension.entitlements "$extension"
"${sign[@]}" --options runtime --entitlements apple-app/YouTweak/YouTweak.entitlements "$app"
codesign --verify --deep --strict --verbose=2 "$app"

mkdir "$work/image"
ditto "$app" "$work/image/YouTweak.app"
ln -s /Applications "$work/image/Applications"
hdiutil create -volname YouTweak -srcfolder "$work/image" -format UDZO -fs HFS+ "$work/YouTweak.dmg"
"${sign[@]}" "$work/YouTweak.dmg"
codesign --verify --strict "$work/YouTweak.dmg"

for item in "$extension" "$app" "$work/YouTweak.dmg"; do
    codesign --verify --strict -R='anchor apple generic and certificate leaf[subject.OU] = "3XVDQP2MS6" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' "$item"
    codesign -dv --verbose=4 "$item" 2>&1 | grep -E '^(Identifier|Timestamp|TeamIdentifier|CodeDirectory)='
done
hdiutil verify "$work/YouTweak.dmg"
out="$ARCHIVE_PATH/CustomArtifacts"
mkdir "$out"
cp .output/dmg-source "$out/source.txt"
mv "$work/YouTweak.dmg" "$out/YouTweak.dmg"
cd "$out"
shasum -a 256 YouTweak.dmg | tee SHA256SUMS
