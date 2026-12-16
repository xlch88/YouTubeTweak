# YouTube Tweak / YouTweak 隐私政策

**生效日期：2026 年 12 月 15 日**

[English](../../en/help/apple-privacy.md) | [简体中文](../../zh-cn/help/apple-privacy.md) | [日本語](../../ja/help/apple-privacy.md)

本隐私政策适用于所有平台上的 **YouTube Tweak** 浏览器扩展（包括 Chrome / Chromium、Firefox、Microsoft Edge）以及 iOS、iPadOS 和 macOS 平台上的 **YouTweak** 应用及其随附的 Safari 扩展（以下统称“本扩展”）。

## 隐私摘要

本扩展免费且开源，不要求注册账户，不包含广告、商业化推广或跨网站/跨应用追踪，绝不出售或出租任何用户数据。

## 我们不收集的数据

开发者**绝不会**收集以下信息。

- 姓名、电子邮件地址、电话号码或其他个人联系信息；
- YouTube / Google 账户信息、登录状态、凭据、付款或购买记录；
- 观看历史、搜索历史、视频 ID、视频标题、频道信息或页面 URL；
- 本地与同步的记忆数据（例如按频道保存的播放速度、字幕状态或单视频字幕语言）；
- 自由文本自定义内容原文：评论/视频过滤关键词与屏蔽用户名（`comment.blockedUsers`、`other.filters.items` 的规则内容）、自定义 CSS 代码原文（`other.customCss.value`）、非两位国别码的自定义 Logo 文本（`other.logoCountryCode`）；
- 精确 GPS 位置、通讯录、照片、音频、摄像头、麦克风数据或广告标识符。

## 网络连接、常规请求元数据与第三方服务

- **更新日志服务（`https://api.yttweak.com/v1/changelog`）：** 当您打开通用设置页或查看更新日志时，扩展会以无凭据方式（`credentials: "omit"`）请求增量或分页更新日志，查询参数仅包含版本号、条数限制和界面语言，**不包含**扩展配置或任何 YouTube 页面数据。该接口的常规服务器连接日志（IP 地址、User-Agent 与请求时间）仅用于防滥用限流、服务运维与故障排查，按短期滚动策略自动清理，不用于建立个人或统计档案。
- **YouTube 与 Google 服务：** 本扩展在 `*.youtube.com` 页面上运行，并可能向 YouTube 发送实现所选功能所需的请求。启用翻译功能时，需要翻译的页面文本、评论或字幕会直接发送至 Google 翻译服务，开发者不会接收或保留这些内容。
- **GitHub：** 更新日志服务请求失败时，扩展会自动从 `raw.githubusercontent.com` 获取公开的更新日志，请求不携带凭据、扩展设置或 YouTube 页面数据。当您点击源代码、问题反馈、文档或更新日志原文链接时，浏览器会打开 GitHub 页面。

第三方服务按其各自隐私政策处理连接信息：[Google 隐私权政策](https://policies.google.com/privacy)、[GitHub 隐私声明](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)、[Apple 隐私政策](https://www.apple.com/legal/privacy/)。

## 设备端处理与本地存储

扩展核心功能（播放器增强、界面定制、内容过滤、快捷键等）均在您的浏览器本地完成。扩展配置、频道记忆、版本已读状态保存在浏览器提供的本地或同步存储中。

## 权限用途

- **YouTube 网站访问权限（`*://*.youtube.com/*`）：** 仅在 YouTube 页面上提供您启用的界面与播放增强功能。
- **存储权限（`storage`）：** 保存设置、本地记忆。
- **标签页权限（`tabs`）：** 打开欢迎页、设置窗口、帮助链接，以及在需要时刷新 YouTube 标签页。

## 儿童隐私

本扩展不专门面向儿童，也不会有意收集儿童的个人身份信息。

## 本政策的变更

如果本扩展的数据处理方式发生变化，开发者会在新做法生效前更新本政策与各应用商店的隐私信息，并在适用法律或商店规则要求时重新征得用户同意。最新版本将公布在 [https://yttweak.com/privacy](https://yttweak.com/privacy) 与仓库文档页面，并标明生效日期。

## 联系方式

如果您对本隐私政策有任何疑问或删除请求，请发送电子邮件至 [yttweak@dark495.me](mailto:yttweak@dark495.me)，或通过 [YouTube Tweak GitHub 仓库](https://github.com/xlch88/YouTubeTweak) 联系开发者。
