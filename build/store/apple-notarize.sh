#!/bin/bash
set -euo pipefail
[[ $(uname -s) == Darwin && ${RUNNER_OS:-} == macOS && ${GITHUB_ACTIONS:-} == true ]]
[[ ${GITHUB_REPOSITORY:-} == xlch88/YouTubeTweak && ${GITHUB_REF:-} =~ ^refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$ ]]
version=${GITHUB_REF_NAME#v}
out="$PWD/.output/apple-$version"
dmg="$out/YouTweak.dmg"
[[ -f "$dmg" && ! -e "$out/youtube-tweak-$version-macos.dmg" ]]
codesign --verify --strict -R='anchor apple generic and certificate leaf[subject.OU] = "3XVDQP2MS6" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' "$dmg"

umask 077
work=$(mktemp -d "${RUNNER_TEMP:?}/notary.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
key="$work/AuthKey_${ASC_KEY_ID:?}.p8"
printf '%s' "${ASC_PRIVATE_KEY_BASE64:?}" | base64 -D | "$(brew --prefix openssl@3)/bin/openssl" pkcs8 -inform DER -nocrypt -topk8 -out "$key"
unset ASC_PRIVATE_KEY_BASE64
auth=(--key "$key" --key-id "$ASC_KEY_ID" --issuer "${ASC_ISSUER_ID:?}")
hdiutil verify "$dmg"
xcrun notarytool submit "$dmg" "${auth[@]}" --output-format json > "$work/submission.json"
id=$(jq -er '.id' "$work/submission.json")
[[ "$id" =~ ^[A-Fa-f0-9]{8}(-[A-Fa-f0-9]{4}){3}-[A-Fa-f0-9]{12}$ ]]
echo "Notary submission $id"
echo "$id" > "$out/notary-id"
mv "$dmg" "$out/youtube-tweak-$version-macos.dmg"
