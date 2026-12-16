# YouTube Tweak / YouTweak Privacy Policy

**Effective date: December 15, 2026**

[English](../../en/help/apple-privacy.md) | [简体中文](../../zh-cn/help/apple-privacy.md) | [日本語](../../ja/help/apple-privacy.md)

This Privacy Policy applies to the **YouTube Tweak** browser extension across all supported platforms (Chrome / Chromium, Firefox, Microsoft Edge) as well as the **YouTweak** app and its bundled Safari extension on iOS, iPadOS, and macOS (collectively, "the Extension").

## Privacy Summary

The Extension is free and open-source. It does not require an account, contains no ads or monetization, never performs cross-site or cross-app tracking, and never sells or rents user data.

- **Off by default:** For both new installations and updates, no usage statistics are sent until you explicitly opt in.
- **Optional usage statistics:** You can choose between **No thanks, not right now**, **Share basic info**, and **Share basic info & feature settings**, preview the exact JSON payload, or turn statistics completely off at any time in **General → Usage Statistics**. Private/Incognito windows never send usage statistics.
- **Dedicated domain separation:** Usage statistics use `analytics.yttweak.com` while changelogs use `api.yttweak.com`. Blocking `analytics.yttweak.com` via DNS or a blocker never affects any extension functionality.

## Data We Never Collect

Regardless of which statistics option you choose, the developer **never** collects:

- names, email addresses, phone numbers, or other personal contact information;
- YouTube or Google account information, login state, credentials, payment, or purchase history;
- browsing history, search history, YouTube watch history, video IDs, video titles, channel details, or page URLs;
- local or synchronized memory data (such as per-channel speed, subtitle state, or per-video subtitle language);
- free-text user content: blocked user handles and filter keywords (`comment.blockedUsers`, rule text inside `other.filters.items`), custom CSS code (`other.customCss.value`), or custom non-country logo labels (`other.logoCountryCode`);
- precise GPS location, contacts, photos, audio, camera, microphone data, or advertising identifiers.

## Optional Usage Statistics (Opt-In Only)

Only after you explicitly opt in on the install page or in **General → Usage Statistics**, the Extension sends minimal HTTPS usage statistics requests to `https://analytics.yttweak.com/v1/telemetry`:

- **Not participating (Default):** No usage statistics are sent.
- **Basic Info:**
  - a randomly generated statistics ID (not linked to your identity);
  - extension version, statistics mode, and trigger type (`consent`, `heartbeat`, or `config_change`);
  - broad browser family (`chrome`, `firefox`, `edge`, `safari`, `other`), broad OS family (`windows`, `macos`, `ipados`, etc.), and extension UI locale.
- **Basic Info & Feature Settings:**
  - includes all fields from Basic Info;
  - adds a filtered and sanitized snapshot of feature settings (excluding all `memory` data). Sensitive fields are removed or sanitized on-device before transmission: `comment.blockedUsers` is omitted; `other.filters.items` is reduced to enabled rule counts per category; `other.customCss.value` is reduced to a boolean indicating whether custom CSS is non-empty; `other.logoCountryCode` keeps only empty string or a 2-letter country code (any other text becomes `"custom"`); `other.shortcuts.items` sends only enabled shortcut action names.

This data is used solely to understand active user counts, browser/platform distribution, and feature adoption to guide maintenance and bug fixes. It is **never** used for advertising, profiling, creditworthiness, or cross-app tracking, and is never sold or shared with third parties.

## Network Requests, Standard Metadata, and Third-Party Services

- **Changelog service (`https://api.yttweak.com/v1/changelog`):** When you open General settings or view release notes, the Extension requests incremental or paginated release notes without credentials (`credentials: "omit"`). Query parameters include only version numbers, page limit, and UI language—never a random statistics identifier, settings, or YouTube page data. Standard server access metadata (IP address, User-Agent, and timestamp) on this endpoint is used strictly for abuse prevention, rate limiting, and operational troubleshooting under short-term log rotation, and is not used to build personal or analytics profiles.
- **Usage statistics request metadata (opt-in only):** Only when you explicitly enable usage statistics and send requests to `https://analytics.yttweak.com/v1/telemetry`, the gateway receives standard HTTPS metadata (IP address and User-Agent) strictly for rate limiting and aggregate country/region distribution; raw IP addresses are not permanently stored and are never linked to any personal identity or account.
- **YouTube and Google services:** The Extension runs on `*.youtube.com` and sends requests to YouTube needed for enabled features. When translation features are enabled, selected page text, comments, or subtitles are sent directly to Google Translate; the developer does not receive or retain that content.
- **GitHub:** If the changelog service fails, the extension automatically downloads the public changelog from `raw.githubusercontent.com` without credentials, a statistics ID, settings, or YouTube data. Links to source code, issues, documentation, and release notes also open GitHub in your browser.

Third-party services operate under their own privacy policies: [Google Privacy Policy](https://policies.google.com/privacy), [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), and [Apple Privacy Policy](https://www.apple.com/legal/privacy/).

## On-Device Processing and Local Storage

Core extension features (playback controls, UI customization, content filters, shortcuts, etc.) run locally in your browser. Settings, channel memory, changelog read state, and telemetry preferences are stored in browser-provided local or sync storage.

## How Permissions Are Used

- **YouTube website access (`*://*.youtube.com/*`):** Used solely to provide enabled features on YouTube pages. Statistics do not request any additional host permissions.
- **Storage (`storage`):** Saves settings, local memory, and statistics preferences.
- **Tabs (`tabs`):** Opens onboarding/help links, manages the standalone settings window, and reloads YouTube tabs when requested.
- **Firefox optional data collection permission (`technicalAndInteraction`):** On Firefox versions with built-in data collection consent, the Extension honors the `about:addons` permission toggle and stops all telemetry immediately if you disable it there.

## Data Retention, Deletion, and Your Choices

- **Opt out anytime:** Switch back to **No thanks, not right now** in **General → Usage Statistics** at any time to stop all usage statistics with zero impact on any feature.
- **DNS blocking:** You may block `analytics.yttweak.com` directly at the DNS or blocker level without affecting extension functionality.
- **Retention and deletion requests:** Statistical records are retained only as needed for aggregate product analytics and are not tied to personal accounts. If you have questions or privacy requests, contact the developer below.

## Children's Privacy

The Extension is not directed to children and does not knowingly collect personally identifiable information from children.

## Changes to This Policy

If the Extension's data practices change, the developer will update this policy and store privacy disclosures before new practices take effect and obtain user consent where required by law or store policies. The latest version is always published at [https://yttweak.com/privacy](https://yttweak.com/privacy) and in this repository with a revised effective date.

## Contact

If you have questions about this Privacy Policy or data deletion requests, email [yttweak@dark495.me](mailto:yttweak@dark495.me) or reach out via the [YouTube Tweak GitHub repository](https://github.com/xlch88/YouTubeTweak).
