#!/bin/bash
set -euo pipefail
cd "$CI_PRIMARY_REPOSITORY_PATH"
: "${DEVELOPER_ID_P12_PASSWORD:?}" "${DEVELOPER_ID_P12_BASE64:?}"
(
    unset DEVELOPER_ID_P12_BASE64 DEVELOPER_ID_P12_PASSWORD
    export HOMEBREW_NO_AUTO_UPDATE=1
    [[ -x "$(brew --prefix openssl@3)/bin/openssl" ]] || brew install openssl@3
)
umask 077
work=$(mktemp -d)
trap 'security delete-keychain "$chain" >/dev/null 2>&1 || true; rm -rf -- "$work"' EXIT
chain="$work/signing.keychain-db"
password=$(openssl rand -hex 32)
original=()
while IFS= read -r path; do
    [[ -z "$path" ]] || original+=("$path")
done < <(security list-keychains -d user | sed -E 's/^[[:space:]]*"//;s/"[[:space:]]*$//')
security create-keychain -p "$password" "$chain"
if [[ ${#original[@]} -gt 0 ]]; then
    security list-keychains -d user -s "$chain" "${original[@]}"
else
    security list-keychains -d user -s "$chain"
fi
security set-keychain-settings -lut 1200 "$chain"
security unlock-keychain -p "$password" "$chain"
security import apple-app/ci_scripts/DeveloperIDG2CA.cer -k "$chain"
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
security verify-cert -c "$work/cert.pem" -c apple-app/ci_scripts/DeveloperIDG2CA.cer -p codeSign
identity=$(security find-identity -v -p codesigning "$chain" | awk '/"Developer ID Application: .*\(3XVDQP2MS6\)"/ {print $2}')
[[ "$identity" =~ ^[0-9A-Fa-f]{40}$ ]] || { echo "Expected one trusted Developer ID Application for team 3XVDQP2MS6"; exit 1; }
security unlock-keychain -p "$password" "$chain"
rm -f "$work/source.p12" "$work/key.pem" "$work/import.p12" "$work/cert.pem"
printf '%s\n' "$CI_COMMIT" "$CI_BUILD_NUMBER" "$CI_TAG" > .output/dmg-source
printf '%s\n' "$chain" "$identity" > .output/dmg-chain
trap - EXIT
