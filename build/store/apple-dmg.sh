#!/bin/bash
set -euo pipefail

[[ $(uname -s) == Darwin && ${RUNNER_OS:-} == macOS && ${GITHUB_ACTIONS:-} == true ]]
[[ ${GITHUB_REPOSITORY:-} == xlch88/YouTubeTweak && ${GITHUB_REF:-} =~ ^refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$ ]]
version=${GITHUB_REF_NAME#v}
out="$PWD/.output/apple-$version"
app="$out/YouTweak.app"
extension="$app/Contents/PlugIns/YouTweakExtension.appex"
dmg="$out/youtube-tweak-$version-macos.dmg"
[[ -d "$extension" && ! -e "$dmg" ]]
for binary in "$app/Contents/MacOS/YouTweak" "$extension/Contents/MacOS/YouTweakExtension"; do
    lipo "$binary" -verify_arch arm64 x86_64
done

umask 077
work=$(mktemp -d "${RUNNER_TEMP:?}/youtweak.XXXXXXXX")
chain="$work/signing.keychain-db"
original=()
while IFS= read -r path; do
    original+=("$path")
done < <(security list-keychains -d user | sed -E 's/^[[:space:]]*"//;s/"[[:space:]]*$//')
[[ ${#original[@]} -gt 0 ]]
cleanup() {
    security list-keychains -d user -s "${original[@]}" || true
    security delete-keychain "$chain" >/dev/null 2>&1 || true
    rm -rf -- "$work"
}
trap cleanup EXIT
password=$(openssl rand -hex 32)
security create-keychain -p "$password" "$chain"
security list-keychains -d user -s "$chain" "${original[@]}"
security set-keychain-settings -lut 3600 "$chain"
security unlock-keychain -p "$password" "$chain"

# Re-wrap OpenSSL 3 AES P12 for older Keychain importers, without a plaintext key file.
ssl="$(brew --prefix openssl@3)/bin/openssl"
printf '%s' "${DEVELOPER_ID_P12_BASE64:?}" | base64 -D > "$work/source.p12"
"$ssl" pkcs12 -in "$work/source.p12" -passin env:DEVELOPER_ID_P12_PASSWORD -clcerts -nokeys -out "$work/cert.pem"
"$ssl" pkcs12 -in "$work/source.p12" -passin env:DEVELOPER_ID_P12_PASSWORD -nocerts -passout env:DEVELOPER_ID_P12_PASSWORD -out "$work/key.pem"
"$ssl" pkcs12 -export -in "$work/cert.pem" -inkey "$work/key.pem" -passin env:DEVELOPER_ID_P12_PASSWORD \
    -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -macalg sha1 -passout env:DEVELOPER_ID_P12_PASSWORD -out "$work/import.p12"
security import "$work/import.p12" -k "$chain" -P "${DEVELOPER_ID_P12_PASSWORD:?}" -T /usr/bin/codesign
unset DEVELOPER_ID_P12_PASSWORD DEVELOPER_ID_P12_BASE64
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$chain" >/dev/null
identity=$(security find-identity -v -p codesigning "$chain" | awk '/"Developer ID Application: .*\(3XVDQP2MS6\)"/ {print $2}')
[[ "$identity" =~ ^[0-9A-Fa-f]{40}$ ]] || { echo "Expected one trusted Developer ID Application for team 3XVDQP2MS6"; exit 1; }
security unlock-keychain -p "$password" "$chain"
sign=(codesign --force --timestamp --sign "$identity")
"${sign[@]}" --options runtime --entitlements apple-app/YouTweakExtension/YouTweakExtension.entitlements "$extension"
"${sign[@]}" --options runtime --entitlements apple-app/YouTweak/YouTweak.entitlements "$app"
codesign --verify --deep --strict --verbose=2 "$app"

mkdir "$work/image"
ditto "$app" "$work/image/YouTweak.app"
ln -s /Applications "$work/image/Applications"
hdiutil create -volname YouTweak -srcfolder "$work/image" -format UDZO -fs HFS+ "$work/YouTweak.dmg"
"${sign[@]}" "$work/YouTweak.dmg"
codesign --verify --strict "$work/YouTweak.dmg"

mv "$work/YouTweak.dmg" "$out/YouTweak.dmg"
