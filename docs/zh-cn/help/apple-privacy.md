# YouTube Tweak / YouTweak 隐私政策

**生效日期：2026 年 12 月 15 日**

[English](../../en/help/apple-privacy.md) | [简体中文](../../zh-cn/help/apple-privacy.md) | [日本語](../../ja/help/apple-privacy.md)

本隐私政策适用于所有平台上的 **YouTube Tweak** 浏览器扩展（包括 Chrome / Chromium、Firefox、Microsoft Edge）以及 iOS、iPadOS 和 macOS 平台上的 **YouTweak** 应用及其随附的 Safari 扩展（以下统称“本扩展”）。

## 隐私摘要

本扩展免费且开源，不要求注册账户，不包含广告、商业化推广或跨网站/跨应用追踪，绝不出售或出租任何用户数据。

- **默认关闭。** 只有您主动同意后，扩展才会发送使用情况统计。如果浏览器启用了扩展设置同步，您的选择和随机统计 ID 可能同步到其他设备。
- **由您选择。** 在“通用 → 使用情况统计”中，您可以关闭统计、仅分享基础信息，或同时分享过滤后的功能配置。选择前可以预览各档数据。扩展不会从无痕或隐私窗口发送统计。
- **独立域名隔离：** 使用情况统计使用独立域名 `analytics.yttweak.com`，更新日志使用独立域名 `raw.githubusercontent.com`。即使您在 DNS 或拦截器中屏蔽 `analytics.yttweak.com`，也不会影响扩展的任何功能。

## 我们不收集的数据

无论您选择哪种统计模式，开发者都**绝不会**收集以下信息：

- 姓名、电子邮件地址、电话号码或其他个人联系信息；
- YouTube / Google 账户信息、登录状态、凭据、付款或购买记录；
- 观看历史、搜索历史、视频 ID、视频标题、频道信息或页面 URL；
- 本地与同步的记忆数据（例如按频道保存的播放速度、字幕状态或单视频字幕语言）；
- 自由文本自定义内容原文：评论/视频过滤关键词与屏蔽用户名（`comment.blockedUsers`、`other.filters.items` 的规则内容）、自定义 CSS 代码原文（`other.customCss.value`）、非两位国别码的自定义 Logo 文本（`other.logoCountryCode`）；
- 精确 GPS 位置、通讯录、照片、音频、摄像头、麦克风数据或广告标识符。

## 可选使用情况统计（仅在您主动开启后启用）

当您在安装引导页或“通用 → 使用情况统计”中**主动开启**统计时，扩展会通过 HTTPS 向 `https://analytics.yttweak.com/v1/telemetry` 发送最小化的使用情况统计请求：

- **暂不参与（默认）：** 不发送任何使用统计数据。
- **分享基础信息：**
  - 随机生成的统计 ID（不关联真实身份）；
  - 扩展版本号、统计模式、触发类型（首次同意 / 周期心跳 / 配置变化）；
  - 浏览器大类（如 `chrome`、`firefox`、`edge`、`safari`）、操作系统大类（如 `windows`、`macos`、`ipados`）与扩展界面语言。
- **分享更多功能配置：**
  - 包含“分享基础信息”的全部字段；
  - 额外附带一份经过筛选和脱敏的功能设置快照（不含 `memory` 记忆数据）。为保护隐私，敏感字段已在本地提前剔除或脱敏：`comment.blockedUsers` 完全删除、`other.filters.items` 仅发送各类型启用条数、`other.customCss.value` 仅发送是否非空布尔值、`other.logoCountryCode` 仅保留空值或标准 2 位字母国码（其余统一为 `"custom"`）、`other.shortcuts.items` 仅发送已启用快捷键的动作名称列表。

上述数据仅用于统计扩展的真实活跃规模、了解各浏览器平台占比及功能使用热度，以指导维护与缺陷修复，**绝不用于广告、用户画像、信用评估或跨站追踪，也不向第三方出售或共享**。

## 网络连接、常规请求元数据与第三方服务

- **使用情况统计服务的请求元数据（仅在主动开启后）：** 当您主动开启使用情况统计并向 `https://analytics.yttweak.com/v1/telemetry` 发送请求时，网关会像常规 HTTPS 服务一样接收标准连接元数据（IP 地址与 User-Agent），仅用于防滥用限流与粗略国家/地区分布汇总，不永久保存原始 IP，也不会与任何个人身份或账户关联。
- **YouTube。** 显示评论者的频道名称、查询视频详情等功能可能会将频道 ID 或视频 ID 直接发送给 YouTube。
- **Google 翻译。** 使用在线翻译时，浏览器会把相关文本直接发送给 Google 翻译，可能包括标题、简介、摘要、评论、字幕或歌词。即使扩展最终跳过翻译，识别语言时也可能已经发送了文本。开发者不会收到这些文本。
- **GitHub：** 扩展从 `raw.githubusercontent.com` 获取公开的更新日志，请求不携带凭据、统计标识符、扩展设置或 YouTube 页面数据。当您点击源代码、问题反馈、文档或更新日志原文链接时，浏览器会打开 GitHub 页面。

第三方服务按其各自隐私政策处理连接信息：[Google 隐私权政策](https://policies.google.com/privacy)、[GitHub 隐私声明](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)、[Apple 隐私政策](https://www.apple.com/legal/privacy/)。

## 设备端处理与本地存储

扩展核心功能（播放器增强、界面定制、内容过滤、快捷键等）均在您的浏览器本地完成。扩展配置、频道记忆、版本已读状态与统计偏好保存在浏览器提供的本地或同步存储中。

## 权限用途

- **YouTube 网站访问权限（`*://*.youtube.com/*`）：** 仅在 YouTube 页面上提供您启用的界面与播放增强功能。统计功能不额外申请任何新的主机权限。
- **存储权限（`storage`）：** 保存设置、本地记忆与统计偏好状态。
- **标签页（`tabs`）。** 浏览器可能将此权限显示为“读取浏览记录”。扩展在本机检查标签页网址，用于识别当前的 YouTube 视频、查找已打开的设置窗口，以及按您的要求刷新 YouTube 标签页。扩展不会建立浏览记录，使用情况统计中也不包含页面网址或视频 ID。
- **字体（Chrome 和 Edge 的 `fontSettings`）。** 打开字幕字体选择器时，浏览器会在本机列出已安装的字体。扩展不会上传字体列表。如果您选择分享功能配置，其中可能包含您选用的字体名称。
- **Firefox 数据类别（`websiteContent` 和 `browsingActivity`）。** Firefox 会在安装时请求您同意这两类数据传输，分别涉及网站内容和所访问页面的相关信息。例如，上述功能会向 Google 翻译发送文本，或向 YouTube 发送频道或视频 ID。同意这两类传输不会开启使用情况统计。
- **Firefox 可选数据收集权限（`technicalAndInteraction`）：** 在支持内置数据收集控制的 Firefox 版本中，扩展遵循 `about:addons` 中的系统级权限开关；若您在 Firefox 扩展管理页关闭该权限，扩展将立即停止所有统计上报。

## 数据保留、删除与您的控制权

- **停止分享或删除 ID。** 选择“谢谢，我暂时不参与”即可停止发送统计，所有功能仍可使用，已有统计 ID 会保留。选择“删除 ID 并关闭统计”还会清除浏览器同步存储中的统计 ID。这两项操作都不会向服务器发送删除历史报告的请求。
- **DNS 级屏蔽：** 您可以直接在广告拦截器或 DNS 中屏蔽 `analytics.yttweak.com`。
- **数据保留：** 服务端汇总统计数据仅按运行与产品分析所需期限保留，不保存可识别到真实自然人的账户档案。如有任何隐私疑问或删除咨询，可通过下方联系方式联系开发者。

## 儿童隐私

本扩展不专门面向儿童，也不会有意收集儿童的个人身份信息。

## 本政策的变更

如果本扩展的数据处理方式发生变化，开发者会在新做法生效前更新本政策与各应用商店的隐私信息，并在适用法律或商店规则要求时重新征得用户同意。最新版本将公布在 [https://yttweak.com/privacy](https://yttweak.com/privacy) 与仓库文档页面，并标明生效日期。

## 联系方式

如果您对本隐私政策有任何疑问或删除请求，请发送电子邮件至 [yttweak@dark495.me](mailto:yttweak@dark495.me)，或通过 [YouTube Tweak GitHub 仓库](https://github.com/xlch88/YouTubeTweak) 联系开发者。
