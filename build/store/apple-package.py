"""Package only the YouTweak app and Safari extension from verified Xcode exports."""
import hashlib
import io
import json
import plistlib
import re
import stat
import struct
import sys
import zipfile
from pathlib import Path

APP = "YouTweak.app/"
EXT = "PlugIns/YouTweakExtension.appex/"


def unsigned_arm64(data):
    # Only handle the thin, unencrypted arm64 executables emitted by this project.
    magic, cpu, _, kind, count, size = struct.unpack_from("<6I", data)
    end = 32 + size
    if (magic, cpu, kind) != (0xfeedfacf, 0x100000c, 2) or end > len(data):
        raise ValueError("Expected a thin arm64 Mach-O executable")
    offset, link, signature = 32, None, None
    for _ in range(count):
        cmd, length = struct.unpack_from("<II", data, offset)
        if length < 8 or length % 8 or offset + length > end:
            raise ValueError("Invalid Mach-O load commands")
        if cmd == 0x2c and struct.unpack_from("<I", data, offset + 16)[0]:
            raise ValueError("Encrypted executable")
        if cmd == 0x19 and data[offset + 8:offset + 24].rstrip(b"\0") == b"__LINKEDIT":
            if link is not None or length < 72:
                raise ValueError("Invalid __LINKEDIT")
            link = offset
        if cmd == 0x1d:  # LC_CODE_SIGNATURE must be the final command and blob.
            if length != 16 or offset + length != end:
                raise ValueError("Unexpected signature layout")
            signature, length_on_disk = struct.unpack_from("<II", data, offset + 8)
        offset += length
    if offset != end or not link or not signature or signature + length_on_disk != len(data):
        raise ValueError("Missing or invalid signature")
    start, length = struct.unpack_from("<QQ", data, link + 40)
    if not end <= start < signature or start + length != len(data) or data[signature:signature+4] != b"\xfa\xde\x0c\xc0":
        raise ValueError("Invalid signature bounds")
    result = bytearray(data[:signature])
    struct.pack_into("<II", result, 16, count - 1, size - 16)
    result[end - 16:end] = bytes(16)
    new_size = signature - start
    struct.pack_into("<Q", result, link + 32, (new_size + 16383) & ~16383)
    struct.pack_into("<Q", result, link + 48, new_size)
    return result


def bundle_files(archive, prefix, version, build, mac):
    files = {}
    contents = "Contents/" if mac else ""
    for entry in archive.infolist():
        if not entry.filename.startswith(prefix) or entry.is_dir():
            continue
        name = entry.filename[len(prefix):]
        parts = name.split("/")
        if (any(p in ("", ".", "..") for p in parts) or "\\" in name or ":" in name
                or not stat.S_ISREG(entry.external_attr >> 16) or name in files):
            raise ValueError("Unsafe bundle entry")
        if "_CodeSignature" in parts or parts[-1] in ("embedded.mobileprovision", "embedded.provisionprofile"):
            continue
        files[name] = archive.read(entry)
    executables = set()
    for suffix, executable, bundle_id in [
        ("", "YouTweak", "com.yttweak.appleapp"),
        (EXT, "YouTweakExtension", "com.yttweak.appleapp.Extension"),
    ]:
        base = (contents + suffix if suffix else "") + contents
        info = plistlib.loads(files[base + "Info.plist"])
        if (info["CFBundleIdentifier"], info["CFBundleExecutable"], info["CFBundleShortVersionString"],
                info["CFBundleVersion"]) != (bundle_id, executable, version, build):
            raise ValueError("Wrong bundle, version or build for " + executable)
        binary = base + ("MacOS/" if mac else "") + executable
        executables.add(binary)
        if mac:
            if files[binary][:4] != b"\xca\xfe\xba\xbe":
                raise ValueError("Expected universal macOS executable")
        else:
            files[binary] = unsigned_arm64(files[binary])
    manifest = files[contents + EXT + contents + ("Resources/" if mac else "") + "manifest.json"]
    if json.loads(manifest)["version"] != version:
        raise ValueError("Wrong Safari extension version")
    for name, data in files.items():
        if name not in executables and data[:4] in (b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe"):
            raise ValueError("Unexpected nested binary " + name)
    return files, executables


def extract_dmg(archive, version, build, sha):
    root, = {n.split("/")[0] for n in archive.namelist() if n.endswith(".xcarchive/Info.plist")}
    bundle_files(archive, root + "/Products/Applications/" + APP, version, build, True)
    folder = root + "/CustomArtifacts/"
    for name in ("source.txt", "YouTweak.dmg", "SHA256SUMS"):
        if archive.namelist().count(folder + name) != 1:
            raise ValueError("Missing or duplicate " + name + ". Check Xcode Cloud signing logs or run DMG Recovery.")
    if archive.read(folder + "source.txt").decode().splitlines() != [sha, build, "v" + version]:
        raise ValueError("Wrong DMG commit, build or tag")
    data = archive.read(folder + "YouTweak.dmg")
    if data[-512:-508] != b"koly" or archive.read(folder + "SHA256SUMS").decode().split() != [
        hashlib.sha256(data).hexdigest(), "YouTweak.dmg"
    ]:
        raise ValueError("Invalid DMG trailer or SHA-256")
    return data


def package(directory, version, build, platform, sha):
    if not re.fullmatch(r"\d+\.\d+\.\d+", version) or not build.isdecimal():
        raise ValueError("Invalid version or build")
    if platform == "macOS":
        with zipfile.ZipFile(directory / "mac.zip") as archive:
            data = extract_dmg(archive, version, build, sha)
        with (directory / ("youtube-tweak-" + version + "-macos.dmg")).open("xb") as output:
            output.write(data)
        return
    if platform != "iOS":
        raise ValueError("Unknown platform")
    with zipfile.ZipFile(directory / "ios.zip") as export:
        ipa, = [i for i in export.infolist() if i.filename.endswith("/YouTweak.ipa")]
        with zipfile.ZipFile(io.BytesIO(export.read(ipa))) as archive:
            ios, ios_exec = bundle_files(archive, "Payload/" + APP, version, build, False)
    output = directory / ("youtube-tweak-" + version + "-ios-unsigned.ipa")
    with zipfile.ZipFile(output, "x", zipfile.ZIP_DEFLATED) as archive:
        for name, data in ios.items():
            entry = zipfile.ZipInfo("Payload/" + APP + name)
            entry.create_system = 3
            entry.external_attr = (0o100755 if name in ios_exec else 0o100644) << 16
            archive.writestr(entry, data, zipfile.ZIP_DEFLATED)
    print(output)


if __name__ == "__main__":
    package(Path(sys.argv[1]), *sys.argv[2:])
