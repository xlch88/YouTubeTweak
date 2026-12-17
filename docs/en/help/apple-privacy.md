# YouTube Tweak / YouTweak Privacy Policy

**Effective date: December 15, 2026**

[English](../../en/help/apple-privacy.md) | [简体中文](../../zh-cn/help/apple-privacy.md) | [日本語](../../ja/help/apple-privacy.md)

This Privacy Policy applies to the **YouTube Tweak** browser extension across all supported platforms (Chrome / Chromium, Firefox, Microsoft Edge) as well as the **YouTweak** app and its bundled Safari extension on iOS, iPadOS, and macOS (collectively, "the Extension").

## Privacy Summary

The Extension is free and open-source. It does not require an account, contains no ads or monetization, never performs cross-site or cross-app tracking, and never sells or rents user data.

## Data We Never Collect

The developer **never** collects the following data.

- names, email addresses, phone numbers, or other personal contact information;
- YouTube or Google account information, login state, credentials, payment, or purchase history;
- browsing history, search history, YouTube watch history, video IDs, video titles, channel details, or page URLs;
- local or synchronized memory data (such as per-channel speed, subtitle state, or per-video subtitle language);
- free-text user content: blocked user handles and filter keywords (`comment.blockedUsers`, rule text inside `other.filters.items`), custom CSS code (`other.customCss.value`), or custom non-country logo labels (`other.logoCountryCode`);
- precise GPS location, contacts, photos, audio, camera, microphone data, or advertising identifiers.

## Network Requests, Standard Metadata, and Third-Party Services

- **Changelog service (`https://api.yttweak.com/v1/changelog`):** When you open General settings or view release notes, the Extension requests incremental or paginated release notes without credentials (`credentials: "omit"`). Query parameters include only version numbers, page limit, and UI language—never settings, or YouTube page data. Standard server access metadata (IP address, User-Agent, and timestamp) on this endpoint is used strictly for abuse prevention, rate limiting, and operational troubleshooting under short-term log rotation, and is not used to build personal or analytics profiles.
- **YouTube and Google services:** The Extension runs on `*.youtube.com` and sends requests to YouTube needed for enabled features. When translation features are enabled, selected page text, comments, or subtitles are sent directly to Google Translate; the developer does not receive or retain that content.
- **GitHub:** If the changelog service fails, the extension automatically downloads the public changelog from `raw.githubusercontent.com` without credentials, settings, or YouTube data. Links to source code, issues, documentation, and release notes also open GitHub in your browser.

Third-party services operate under their own privacy policies: [Google Privacy Policy](https://policies.google.com/privacy), [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), and [Apple Privacy Policy](https://www.apple.com/legal/privacy/).

## On-Device Processing and Local Storage

Core extension features (playback controls, UI customization, content filters, shortcuts, etc.) run locally in your browser. Settings, channel memory and changelog read state are stored in browser-provided local or sync storage.

## How Permissions Are Used

- **YouTube website access (`*://*.youtube.com/*`):** Used solely to provide enabled features on YouTube pages.
- **Storage (`storage`):** Saves settings and local memory.
- **Tabs (`tabs`):** Opens onboarding/help links, manages the standalone settings window, and reloads YouTube tabs when requested.

## Children's Privacy

The Extension is not directed to children and does not knowingly collect personally identifiable information from children.

## Changes to This Policy

If the Extension's data practices change, the developer will update this policy and store privacy disclosures before new practices take effect and obtain user consent where required by law or store policies. The latest version is always published at [https://yttweak.com/privacy](https://yttweak.com/privacy) and in this repository with a revised effective date.

## Contact

If you have questions about this Privacy Policy or data deletion requests, email [yttweak@dark495.me](mailto:yttweak@dark495.me) or reach out via the [YouTube Tweak GitHub repository](https://github.com/xlch88/YouTubeTweak).
