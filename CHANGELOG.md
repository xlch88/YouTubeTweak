# Changelog

[中文](/docs/zh-cn/CHANGELOG.md) | [English](/CHANGELOG.md) | [日本語](/docs/ja/CHANGELOG.md)

All release version update records are listed in this file.

If you have questions, bug reports, or feature suggestions, please go to the [GitHub Issues page](https://github.com/xlch88/YouTweak/issues) to submit them.

## [3.2.2] - 2026-12-26

### Updated

- **Extension name:** The Chrome, Edge and Firefox extensions now share the name YouTweak. The website has moved to youtweak.org.
- **Playback speed memory:** With speed memory enabled, YouTweak now saves speeds you choose using YouTube’s menu or keyboard shortcuts. This works on regular videos and Shorts, even if you hide YouTweak’s speed buttons. Holding down to speed up temporarily won’t overwrite your saved speed.
- **Browser permissions:** YouTweak now requests fewer permissions. It no longer requires the `tabs` permission used in earlier versions.

### Fixed

- **Player buttons:** Fixed an issue that disrupted animations for the speed and function buttons when nearby controls changed width.

## [3.2.1] - 2026-12-23

### Updated

- **Default settings:** Some features are now off by default on new installations. If you’re upgrading, your saved settings stay the same.
- **Settings window:** The extension version now appears in the upper-right corner, so it’s easy to find when reporting a problem.

### Added

- **Ad blocking:** You can now hide video rating surveys in your Home feed without turning on other ad filters.
- **Usage statistics:** Sharing usage statistics is optional and off by default. Under General, you can preview the data before deciding whether to share it. Usage statistics never include your browsing history, watch history, account information or the contents of comments.

### Fixed

- **Settings window:** Fixed an issue that could cause a dropdown menu to reopen as soon as you closed it.
- **Changelog:** Fixed an issue where opening the changelog from an update notification could show incomplete release notes.

## [3.2.0] - 2026-12-21

### Updated

- **Player:** Improved progress bar and button animations to reduce stuttering during playback.
- **Subtitles:** Bilingual subtitles now prefer the video’s own tracks. Improved synchronization between tracks with different timings and matching of repeated lyrics. Translated styled subtitles retain their original timing and layer order.
- **Ad blocking:** The display ad filter now also hides Playables and featured movie shelves on the home page.
- **Mini player:** Click the return button in the upper-right corner of the floating mini player to go back to the main player.
- **Rollback:** Restore the classic sidebar from before the December 20, 2026 rollout. When using the old video description or compact recommendations, you can also set a fixed gap below the player.

### Added

- **Bilingual subtitles:** Set language priorities separately for primary and secondary subtitles and choose between original and automatically translated tracks. Switch sources or swap rows in the player.
- **Subtitle styles:** Customize the font, size, color, background, outline and shadow for each track, or choose a preset.
- **YouTube Music:** Adjust playback speed and gain, read translated lyrics alongside the original, export lyrics, filter content and translate comments on YouTube Music.
- **Volume normalization:** Enabled by default. Automatically lowers the volume of loud videos and raises it for quiet ones, so you need fewer manual adjustments between videos or songs.
- **Pitch follows speed:** Turn this on to raise the pitch when speeding up playback and lower it when slowing down.
- **Widgets:** Two new experimental widgets let you follow the beat with a metronome or visualize the audio spectrum.
- **Content filters:** Block users or channels from comment or video menus and undo the action in place. Choose separately for each blocked user whether to show a notice when their comments are hidden.
- **Playlists:** Select multiple playlists without reopening the Save dialog for each one.

### Fixed

- **Playback speed:** Fixed delayed speed restoration when switching videos and cases where a manual speed choice in Shorts was overwritten.
- **Translation and comments:** Fixed failed comment translations that could not be retried, stale translated descriptions after switching videos and nicknames shown on the wrong comments.
- **Compatibility:** Improved compatibility with other extensions and fixed controls that stopped working when YouTube replaced the player.

## [3.1.0] - 2026-12-14

### Added

- **Shorts:** Use speed controls, screenshots, rotation, mirroring, volume boost and shortcuts on desktop Shorts with your existing player settings. Move captions to the bottom or inspect the current Short in Insights.
- **Content filters:** Hide comments by handle or keyword and videos by channel or title keyword. Toggle individual rules or click a hidden comment notice to reveal it.
- **Subtitle export:** Copy or download subtitles in Insights. Export original, translated or bilingual subtitles as SRT, VTT or TXT, or save styled ASS or raw JSON3 files.
- **Volume control:** Enable volume reduction and scroll over the volume boost button to lower the gain to 0.25×.

### Fixed

- **Dialogs:** Selecting text and releasing the mouse outside a dialog no longer closes it. Short forms now fit their contents.

## [3.0.0] - 2026-12-13

### Updated

- **New interface:** The sidebar groups settings by feature so they’re easier to find. You can preview changes, open settings in a separate window, and pick up where you left off.
- **Insights:** Added more detailed video, audio, subtitle, and audio track information. Language versions with identical content are grouped together.
- **Ad blocking:** Removed the video ad blocking option that no longer worked. You can still block image and text ads and creator product recommendations.
- **Settings sync:** Improved saving and syncing of long custom CSS and large blocklists. Reduced cases where simultaneous changes to multiple settings overwrote one another.

### Added

- **Rollback:** Restore the old video description, compact recommendations with small thumbnails, and the old title font independently. You can move just the view count, date, and description back below the video.
- **Experiment flags:** Search and compare experiment settings for the current page and a guest visit. Turn individual flags on or off and reload the page. If the page stops working properly, reset flags for the current site under General → Manage settings.
- **Raw data in Insights:** View, search, copy, and download player and watch page data for the current page or an anonymous visit. Previews are skipped above 500,000 characters, but you can still copy and download the full JSON.
- **Settings backup:** Download and import JSON files and review the number of settings that will change before importing.

### Fixed

- **Subtitles:** Fixed the settings window slowing down or freezing when dragging preferred subtitle languages to reorder them.
- **Watch page layout:** Fixed an issue where restoring the old layout made the player too tall, pushing the title and channel avatar below the visible area.
- **Channel information:** Fixed some channel usernames appearing as encoded characters in Insights.

## [2.1.0] - 2026-11-23

### Added

- **Keyboard shortcuts:** Added customizable keyboard shortcuts with free recording of single keys and key combinations covering playback speed, playback controls, volume and booster, video transforms and screenshots, subtitles and quality, and page tools. Supports custom parameters, one-click recommended presets, duplicate key and YouTube native shortcut overlap notices, automatic skipping in text inputs, and a bottom-center on-screen status indicator when triggered.

### Fixed

- **Memory storage:** Fixed an issue where duplicate channel records or malformed fragments in memory data caused reading and writing to fail; duplicate entries are now automatically merged, malformed fragments are skipped, and storage is repaired on subsequent writes. Error notices for failed memory reads, saves, imports, or exports now include specific error details.

## [2.0.4] - 2026-11-21

### Updated

- **Memory storage:** Improved read/write stability for playback speed, subtitle state, and per-video subtitle language memory to reduce conflicts across multiple tabs. Dragging the speed slider or adjusting speed with the scroll wheel now saves after releasing or pausing, restoring global speed no longer overwrites per-channel memory, and an error notice appears at the bottom-right corner of the page if saving fails.
- **Settings backup:** Displays an error message in the modal and disables copying if exporting memory fails. Validates settings, memory data, and cloud sync storage limits before importing, reporting errors directly without affecting existing settings.

### Fixed

- **Live chat:** Fixed an issue where YouTube live chat controls malfunctioned in certain scenarios.
- **In-page fullscreen:** Fixed an issue where pressing Esc did not exit in-page fullscreen.
- **Automatic video quality:** Fixed an issue where video quality still switched in some cases when automatic video quality switching was disabled.
- **Player function buttons:** Fixed an issue where turning off Rotate Video or Mirror Video did not automatically reset video orientation or mirroring.

## [2.0.3] - 2026-10-14

### Updated

- **Settings UI:** Further refined the card styling.
- **Mini player:** Drag the video to move it, or drag any of the four corners to resize it proportionally.

### Added

- **Subtitle language priorities:** Choose which languages to prioritize for subtitles.
- **Subtitle language memory:** Save the manually selected subtitle language separately for each video.
- **Comment blocking:** Add @usernames to the block list to automatically hide comments from those users.
- **Settings backup:** Settings import and export can now back up and restore both cloud-synced memory and local per-video subtitle language memory.

### Fixed

- **Subtitle state memory:** Fixed subtitle state changes made with the C key or player settings not being remembered. Global and per-channel memory can work independently, and automatic restoration no longer overrides manual actions.
- **Mini player:** Fixed controls staying visible while floating and subtitles being hidden at smaller player sizes, and restored automatic control visibility.
- **Player UI:** Fixed the progress bar below the video stopping updates and the floating video time remaining at `00:00` in certain situations.

## [2.0.2] - 2026-09-21

### Fixed

- **Subtitle translation:** Fixed an issue where translated subtitles with certain effects displayed abnormally.

## [2.0.0] - 2026-09-14

### Updated

- **Settings UI:** Improved setting groups, option order, and navigation icons, and unified card and control styles across pages.
- **Comment translation:** No longer shows unnecessary manual translation buttons for comments in the target language, comments whose translation matches the original, or comments containing only numbers and punctuation.
- **Update notifications:** Improved the appearance of the prompt to reload the page after an extension update and added multilingual support.

### Added

- **Settings reload prompt:** A prompt now appears after changing settings that require a page reload, allowing you to choose whether to reload the current page or all YouTube pages.
- **Player buttons:** Added collapse options for playback speed buttons and function buttons, with automatic collapsing when space is limited or an always-collapsed mode. Hover over them to expand.
- **Playback speed:** Added an option to start music videos at normal speed. Music videos load at 1x speed, and playback speed can still be adjusted manually.
- **In-page fullscreen:** Added an in-page fullscreen button to fill the browser page with the video. Press Esc to exit.
- **Network speed display:** Added a player network speed display, with options to choose its location, switch units, and view estimated cumulative traffic for the current video.
- **Insights:** Added a video information panel for viewing video and channel details, video quality, audio formats, subtitles, audio tracks, regional availability, and content restrictions, as well as querying thumbnails, titles, and descriptions in different languages in batches.

### Fixed

- **Comment nicknames:** Fixed nicknames not refreshing or not matching the author after changing the comment sort order or updating comment content.
- **Playback speed memory:** Fixed the previous video's speed restoration overriding the current video's playback speed when switching videos quickly.
- **Page compatibility:** Fixed failures when reading player information or processing network responses interrupting subsequent features, preventing errors in one feature from affecting others.
- **Bilingual subtitles:** Fixed bilingual subtitles being cut off during muted video previews when hovering over videos on the homepage.

## [1.2.2] - 2026-07-25

### Updated

- **Comment translation:** Improved processing efficiency when translating multiple items at once and updated the manual translation button icon.

### Added

- **Comment translation:** Added the "Show a Manual Translation Button for Comments That Do Not Need Automatic Translation" option, allowing you to hide the manual translation action for comments in the target language or languages set to "Always Never Translate."

### Fixed

- **Page translation:** Fixed translation display issues for watch page titles and playlist titles, and improved compatibility with DeArrow.
- **Translation settings:** Fixed "Always Never Translate Languages" not applying consistently to automatic translation of comments, page content, and subtitles.
- **Update notifications:** Fixed patch versions being misidentified as feature updates, causing incorrect `new` badge display and inaccurate changelog version ranges.
- **Video zoom:** Fixed dragging a zoomed video potentially triggering other player actions.

## [1.2.1] - 2026-07-21

### Updated

- **Ad blocking:** Removed the video ad blocking feature; using another extension instead is recommended.
- **Comment translation:** Changed the comment translation marker to a gray dashed underline.

### Added

- **Page translation:** Added translation for video list titles, watch page titles, and video descriptions, with support for translating video summaries provided by YouTube.
- **Appearance:** Added customization for the logo country/region label, allowing the label next to the YouTube logo to be replaced with specified text.
- **Update notifications:** Added an option to disable update notifications, which can hide the `new` badge on the extension icon and stop the unread changelog from opening automatically.

### Fixed

- **Subtitle translation:** Fixed character entities such as `&amp;` being displayed verbatim in subtitle translations.

## [1.2.0] - 2026-07-18

### Updated

- **Installation guide:** Improved post-installation instructions by displaying the corresponding extension icon hint for Chrome, Edge, and Firefox.
- **Settings UI:** Improved the layout of cards, scrollbars, playback speed buttons, and configuration management, and changed configuration reset to use an in-extension confirmation dialog.

### Added

- **Appearance:** Added the "Disguise Premium Logo" option, allowing the YouTube header logo to be displayed in the Premium style.

### Fixed

- **Changelog:** Fixed failed loads being marked as read and the changelog potentially opening automatically again after switching pages.
- **Feature documentation:** Fixed the feature documentation entry point failing to open in the English interface.
- **Scroll mini-player:** Fixed YouTube's ambient mode causing the video image to darken.
- **Subtitle translation:** Fixed an error that could occur when certain subtitle events lacked text fragments.

## [1.1.9] - 2026-07-03

### Added

- **Changelog:** Added the built-in changelog popup and unread prompt for new versions, allowing users to view changes for the current version inside the extension.
- **Settings UI:** Added quick entry points to feature documentation, allowing users to open the corresponding help document directly from each setting.
- **Player buttons:** Added player button display modes, with support for Auto, Hide, and Force enable options.

### Fixed

- **Custom CSS:** Fixed a possible error in the custom CSS editor in the popup window.

## [1.1.8] - 2026-07-03

### Updated

- **Settings UI:** Improved the prompt display for configuration import/export and update check results.
- **Player controls:** Improved how the player control bar is shown when using custom controls such as speed, rotation, and mirroring.

### Added

- **Speed control:** Added a speed slider, with support for continuous drag-based speed adjustment, mouse wheel speed adjustment, and custom wheel step sizes.
- **Video zoom:** Added video zoom with the mouse wheel. After zooming in, the video can be dragged to move the view.
- **Player function buttons:** Added a video screenshot button, with support for saving the current video frame as a PNG image.
- **Player buttons:** Added player button display modes, with support for automatic, hidden, and force-enabled states.
- **Custom CSS:** Added a custom CSS editor, with support for injecting custom styles into YouTube.
- **Configuration management:** Added options to export/import memory data, with support for migrating per-channel speed, subtitle, and other memories together with settings.

## [1.1.7] - 2026-06-12

### Updated

- **anti-ad:** Added blocking rules for YouTube shopping timely shelf elements.
- **player-nonStop:** Improved detection for the "Video paused. Continue watching?" dialog to avoid closing unrelated popups.
- **memory:** Batched repeated memory persistence writes within 500ms to reduce unnecessary storage updates.
- **mini-player:** Simplified mini-player size labels in the popup settings.
- **i18n:** Updated translations for the latest player and rollback settings.
- **dependencies:** Updated WXT/build tooling and removed legacy browser global shims.

### Added

- **mini-player:** Added a scroll mini-player with size, position, margin, and trigger-offset settings.
- **volumeBooster:** Added a real volume booster with an in-player control and configurable boost level.
- **comment-translate:** Added line-by-line translation display for multi-line comments.
- **player-ui:** Added an option to hide YouTube's mini-player button.
- **rollback:** Added an option to restore the old YouTube player layout.

### Fixed

- **mini-player:** Improved stacking and layout restoration when entering or leaving mini-player mode.
- **rollback:** Fixed non-16:9 videos being rendered inside a 16:9 outer shell when the old player layout is enabled.

## [1.1.5] - 2026-04-11

### Updated

- **anti-ad:** Added two new blocking rules.

### Added

- **player-nonStop:** Prevents automatic pausing after playing for a while (the "Video paused. Continue watching?" prompt).

### Fixed

- **comment-translate:** Fixed an issue where translated content was not updated after changing the sort order.

## [1.1.4] - 2025-12-03

### Fixed

- **XMLHttpRequest Hooker:** Fixed an issue where the XMLHttpRequest Hooker would not initialize properly.

## [1.1.3] - 2025-12-03

### Updated

- **Popup Window:** Adjusted the layout, added a "Translation" page, and moved the previous "Comments" features to other locations.

### Added

- **Popup Window:** Added a warning on the "General" page to remind users some features may affect normal page behavior.
- **bilingual-subtitles:** When enabled, automatically uses Google-translated captions and displays the translation above the original line.

### Fixed

- **comment-translate:** Fixed translation display glitches when switching comment sort order.

## [1.1.2] - 2025-11-26

### Added

- **comment-translate:** Added an option to never translate selected languages.

### Fixed

- **comment-translate:** Fixed an issue where the selected target language setting did not take effect.
- **comment-translate:** Removed the extra expand/collapse button that appeared when showing translated content.

## [1.1.1] - 2025-11-25

### Fixed

- **player-speedButton:** Fix an issue where some playback-speed buttons failed to appear.

## [1.1.0] - 2025-11-24

### Updated

- **player-speedButton:** Added more speed options.

### Added

- **player-time-tag:** Floating video time tag now supports custom font size, position, and offset.
- **video-progress-bar:** Added an option to customize the progress bar height.
- **i18n:** Added Arabic (ar-SA) translation.
- **i18n:** Added Bengali (bn-BD) translation.
- **i18n:** Added German (de-DE) translation.
- **i18n:** Added Spanish (es-ES) translation.
- **i18n:** Added Persian (fa-IR) translation.
- **i18n:** Added Hindi (hi-IN) translation.
- **i18n:** Added Indonesian (id-ID) translation.
- **i18n:** Added Italian (it-IT) translation.
- **i18n:** Added Korean (ko-KR) translation.
- **i18n:** Added Marathi (mr-IN) translation.
- **i18n:** Added Malay (ms-MY) translation.
- **i18n:** Added Punjabi (pa-PK) translation.
- **i18n:** Added Portuguese (pt-BR) translation.
- **i18n:** Added Russian (ru-RU) translation.
- **i18n:** Added Tamil (ta-IN) translation.
- **i18n:** Added Telugu (te-IN) translation.
- **i18n:** Added Thai (th-TH) translation.
- **i18n:** Added Turkish (tr-TR) translation.
- **i18n:** Added Ukrainian (uk-UA) translation.
- **i18n:** Added Vietnamese (vi-VN) translation.

## [1.0.9] - 2025-11-22

### Fixed

- **player-ui**: Fixed the floating time tag issue in live mode.
- **comment-translate**: Similar languages (e.g., en_US, en_UK) will not be translated repeatedly.

### Added

- **Update**: Click version number in popup to check for updates.
- **comment-translate**: Added target language selection option for comment translation feature.
- **comment-translate**: Added a button to manually trigger the translation.
- **player-function-buttons**: Added two new function buttons: Mirror Video and Rotate Video.

## [1.0.8] - 2025-11-14

### Updated

- Videos per row: Increased the maximum value of the `Videos per row` option from `10` to `15`.

### Added

- Video progress bar: Added an option to always display the progress bar below the video.
- Video timestamp: Added an option to display the video's `current time/total duration` in the bottom-left corner.

## [1.0.7] - 2025-11-12

### Added

- player-speedButton: Added more options `(2.25x, 2.5x)` and redesigned the related UI.
- shorts-blocker: When “Hide Shorts on homepage” is checked, it will also hide `Shorts videos in search results`.
- anti-ad: When “Block creator’s product recommendations” is checked, it will hide the `“Recommended Products” floating button` in the `player`.
- anti-ad: When “Block creator’s product recommendations” is checked, it will hide the `Event Tickets section` below the video description.

### Fixed

- comment-nickname: Fixed the issue where comment usernames displayed abnormal colors in `dark mode`.
- shorts-blocker: Fixed an issue where Shorts still appeared in the `recommended videos` on the watch page.
- Popup Window: Fixed an issue where the `popup window` width was abnormal in certain browsers.
