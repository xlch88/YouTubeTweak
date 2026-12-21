import hashlib
import importlib.util
import io
import plistlib
import struct
import unittest
import unittest.mock
import zipfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("apple_package", Path(__file__).parents[1] / "build/store/apple-package.py")
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


class ApplePackageTest(unittest.TestCase):
    def setUp(self):
        self.data = bytearray(256)
        struct.pack_into("<6I", self.data, 0, 0xfeedfacf, 0x100000c, 0, 2, 3, 112)
        struct.pack_into("<II16sQQQQ", self.data, 32, 0x19, 72, b"__LINKEDIT", 0, 16384, 160, 96)
        struct.pack_into("<II", self.data, 104, 0x2c, 24)
        struct.pack_into("<4I", self.data, 128, 0x1d, 16, 192, 64)
        self.data[192:196] = bytes.fromhex("fade0cc0")

    def test_dmg_requires_verified_source_and_checksum(self):
        with zipfile.ZipFile(io.BytesIO(), "w") as archive:
            def add(name, data):
                entry = zipfile.ZipInfo("YouTweak.xcarchive/" + name)
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, data)

            add("Info.plist", b"")
            root = "Products/Applications/YouTweak.app/Contents/"
            for base, name, suffix in [(root, "YouTweak", ""), (root + package.EXT + "Contents/", "YouTweakExtension", ".Extension")]:
                add(base + "MacOS/" + name, bytes.fromhex("cafebabe"))
                add(base + "Info.plist", plistlib.dumps(dict(
                    CFBundleIdentifier="com.yttweak.appleapp" + suffix, CFBundleExecutable=name,
                    CFBundleShortVersionString="1.0.0", CFBundleVersion="42")))
            add(root + package.EXT + "Contents/Resources/manifest.json", b'{"version":"1.0.0"}')
            args = (archive, "1.0.0", "42")
            with self.assertRaisesRegex(ValueError, "DMG Recovery"):
                package.extract_dmg(*args, "commit")
            dmg = b"koly" + bytes(508)
            add("CustomArtifacts/YouTweak.dmg", dmg)
            add("CustomArtifacts/source.txt", b"commit\n42\nv1.0.0\n")
            add("CustomArtifacts/SHA256SUMS", (hashlib.sha256(dmg).hexdigest() + "  YouTweak.dmg\n").encode())
            self.assertEqual(package.extract_dmg(*args, "commit"), dmg)
            with self.assertRaisesRegex(ValueError, "commit"):
                package.extract_dmg(*args, "other")
            with unittest.mock.patch.object(package.hashlib, "sha256", return_value=hashlib.sha256(b"other")):
                with self.assertRaisesRegex(ValueError, "SHA-256"):
                    package.extract_dmg(*args, "commit")

    def test_unsigned_executable(self):
        result = package.unsigned_arm64(self.data)
        self.assertEqual(len(result), 192)
        self.assertEqual(struct.unpack_from("<II", result, 16), (2, 96))
        self.assertEqual(struct.unpack_from("<Q", result, 80)[0], 32)
        self.assertEqual(result[128:144], bytes(16))
        self.assertEqual(result[144:], self.data[144:192])

    def test_reject_unexpected_layouts_and_encrypted_input(self):
        for offset in [0, 4, 36, 80, 120, 128, 136, 140, 192]:
            with self.subTest(offset=offset):
                data = self.data.copy()
                data[offset] ^= 1
                with self.assertRaises(ValueError):
                    package.unsigned_arm64(data)

    def test_both_targets_match_and_profiles_removed(self):
        with zipfile.ZipFile(io.BytesIO(), "w") as archive:
            def add(name, data):
                entry = zipfile.ZipInfo("Payload/YouTweak.app/" + name)
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, data)

            for base, name, suffix in [("", "YouTweak", ""), (package.EXT, "YouTweakExtension", ".Extension")]:
                add(base + name, self.data)
                add(base + "Info.plist", plistlib.dumps(dict(
                    CFBundleIdentifier="com.yttweak.appleapp" + suffix, CFBundleExecutable=name,
                    CFBundleShortVersionString="1.0.0", CFBundleVersion="42")))
                add(base + "embedded.mobileprovision", b"profile")
                add(base + "_CodeSignature/CodeResources", b"signature")
            add(package.EXT + "manifest.json", b'{"version":"1.0.0"}')
            args = (archive, "Payload/YouTweak.app/", "1.0.0")
            files, binaries = package.bundle_files(*args, "42", False)
            self.assertEqual(len(files), 5)
            self.assertEqual(len(binaries), 2)
            for binary in binaries:
                self.assertEqual(len(files[binary]), 192)
            with self.assertRaises(ValueError):
                package.bundle_files(*args, "43", False)
            add("../bad", b"")
            with self.assertRaises(ValueError):
                package.bundle_files(*args, "42", False)


if __name__ == "__main__":
    unittest.main()
