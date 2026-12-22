# YouTube Tweak / YouTweak Privacy Policy

**Effective date: December 15, 2026**

[English](../../en/help/apple-privacy.md) | [简体中文](../../zh-cn/help/apple-privacy.md) | [日本語](../../ja/help/apple-privacy.md)

This Privacy Policy applies to the **YouTube Tweak** browser extension across all supported platforms (Chrome / Chromium, Firefox, Microsoft Edge) as well as the **YouTweak** app and its bundled Safari extension on iOS, iPadOS, and macOS (collectively, "the Extension").

## Privacy Summary

The Extension is free and open-source. It does not require an account, contains no ads or monetization, never performs cross-site or cross-app tracking, and never sells or rents user data.

- **Off by default.** The Extension sends usage statistics only if you opt in. If your browser syncs extension settings, it can carry your choice and random statistics ID over to another device.
- **Your choice.** In **General → Usage Statistics**, you can keep statistics off, share basic information, or also share filtered feature settings. You can preview each option before deciding. The Extension sends no usage statistics from private windows.
- **Dedicated domain separation:** Usage statistics use `analytics.yttweak.com` while changelogs use `raw.githubusercontent.com`. Blocking `analytics.yttweak.com` via DNS or a blocker never affects any extension functionality.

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

- **Usage statistics request metadata (opt-in only):** Only when you explicitly enable usage statistics and send requests to `https://analytics.yttweak.com/v1/telemetry`, the gateway receives standard HTTPS metadata (IP address and User-Agent) strictly for rate limiting and aggregate country/region distribution; raw IP addresses are not permanently stored and are never linked to any personal identity or account.
- **YouTube.** Features such as showing a commenter’s channel name or looking up video details may send a channel or video ID to YouTube. These requests go directly to YouTube.
- **Google Translate.** When you use online translation, the browser sends the relevant text directly to Google Translate. This can include titles, descriptions, summaries, comments, captions, or lyrics. Language detection may send text even when the extension ultimately skips the translation. The developer does not receive this text.
- **GitHub:** The extension downloads the public changelog from `raw.githubusercontent.com` without credentials, a statistics ID, settings, or YouTube data. Links to source code, issues, documentation, and release notes also open GitHub in your browser.

Third-party services operate under their own privacy policies: [Google Privacy Policy](https://policies.google.com/privacy), [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), and [Apple Privacy Policy](https://www.apple.com/legal/privacy/).

## On-Device Processing and Local Storage

Core extension features (playback controls, UI customization, content filters, shortcuts, etc.) run locally in your browser. Settings, channel memory, changelog read state, and telemetry preferences are stored in browser-provided local or sync storage.

## How Permissions Are Used

- **YouTube website access (`*://*.youtube.com/*`):** Used solely to provide enabled features on YouTube pages. Statistics do not request any additional host permissions.
- **Storage (`storage`):** Saves settings, local memory, and statistics preferences.
- **Tabs (`tabs`).** The browser may describe this permission as access to your browsing history. The Extension checks tab URLs locally to identify the active YouTube video, find an existing settings window, and reload YouTube tabs when you ask. It does not build a browsing history or include page URLs or video IDs in usage statistics.
- **Fonts (`fontSettings`, Chrome and Edge).** When you open the subtitle font picker, the browser lists installed fonts locally. The Extension does not upload the font list. If you opt to share feature settings, they may include the font you selected.
- **Firefox data categories (`websiteContent` and `browsingActivity`).** Firefox asks for consent to these categories at installation. They cover website content and information about pages you visit. For example, online translation sends text to Google Translate, and video lookups send video IDs to YouTube. Approving these categories does not enable usage statistics.
- **Firefox optional data collection permission (`technicalAndInteraction`):** On Firefox versions with built-in data collection consent, the Extension honors the `about:addons` permission toggle and stops all telemetry immediately if you disable it there.

## Data Retention, Deletion, and Your Choices

- **Stop sharing or delete the ID.** Choose **No thanks, not right now** to stop sending statistics without losing any features. This keeps the current ID, if one exists. **Delete ID and turn off statistics** also clears the ID from browser sync storage. Neither action sends a request to delete previous reports from the server.
- **DNS blocking:** You may block `analytics.yttweak.com` directly at the DNS or blocker level without affecting extension functionality.
- **Retention and deletion requests:** Statistical records are retained only as needed for aggregate product analytics and are not tied to personal accounts. If you have questions or privacy requests, contact the developer below.

## Children's Privacy

The Extension is not directed to children and does not knowingly collect personally identifiable information from children.

## Changes to This Policy

If the Extension's data practices change, the developer will update this policy and store privacy disclosures before new practices take effect and obtain user consent where required by law or store policies. The latest version is always published at [https://yttweak.com/privacy](https://yttweak.com/privacy) and in this repository with a revised effective date.

## Contact

If you have questions about this Privacy Policy or data deletion requests, email [yttweak@dark495.me](mailto:yttweak@dark495.me) or reach out via the [YouTube Tweak GitHub repository](https://github.com/xlch88/YouTubeTweak).
