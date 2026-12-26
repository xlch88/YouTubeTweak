<h1 align="center">
  <a href="https://youtweak.org/zh.html"><img src="images/banner.svg" width="100%" alt="YouTweak" /></a>
</h1>

<p align="center">
  <a href="../../README.md">English</a> · <strong>简体中文</strong> · <a href="../ja/README.md">日本語</a>
</p>

<p align="center">
  <strong>YouTube 和 YouTube Music 的开源扩展</strong><br />
  恢复旧版布局，按频道记住倍速，优先播放指定画质，对照双语字幕，过滤推荐和评论。
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/malfbchbmmlhkjjbepjodfkmnbngckoi"><img src="../en/images/install-chrome.svg" width="23%" alt="从 Chrome 应用商店安装 YouTweak" /></a>
  <a href="https://microsoftedge.microsoft.com/addons/detail/eebgfpfoggpnfolkknkdkbjkbejdoedg"><img src="../en/images/install-edge.svg" width="23%" alt="从 Microsoft Edge 加载项商店安装 YouTweak" /></a>
  <a href="https://addons.mozilla.org/firefox/addon/youtube-tweak/"><img src="../en/images/install-firefox.svg" width="23%" alt="从 Firefox 附加组件商店安装 YouTweak" /></a>
  <a href="https://apps.apple.com/us/app/youtweak/id6788401713"><img src="../en/images/install-safari.svg" width="23%" alt="从 App Store 安装 YouTweak，适用于 Mac 和 iPad 上的 Safari" /></a>
</p>

<p align="center">
  <strong><a href="https://youtweak.org/zh.html#demo">在线试玩</a></strong> ·
  <a href="FUNCTIONS.md">功能手册</a> ·
  <a href="CHANGELOG.md">更新</a> ·
  <a href="help/apple-privacy.md">隐私</a> ·
  <a href="https://github.com/xlch88/YouTweak/issues">反馈</a>
</p>

点击上方浏览器图标安装扩展，刷新 YouTube 页面，再从工具栏打开设置。**试玩时的调整只在演示页生效。**

<details>
<summary><strong>Safari 安装</strong>　Mac 和 iPad 版 YouTweak</summary>

Safari 版使用场记板图标，方便你在 App Store 中识别。

**YouTweak 仅在中国大陆以外地区的 App Store 上架。**

在 [App Store](https://apps.apple.com/us/app/youtweak/id6788401713) 安装 **YouTweak**，打开应用，按提示在 Safari 中启用扩展并允许访问 YouTube。iPad 用户可以对照[图文指引](help/ios.md#safari-enable)操作。扩展只在网页上生效，不影响 YouTube App。App Store 版的更新可能晚于其他浏览器版本。

</details>

## 功能一览

**想把视频简介从右侧移回播放器下方？** 打开「其他 → [回退](https://youtweak.org/demo/?lang=zh-CN&tab=other&panel=other.rollback.title)」，开启「恢复旧版视频描述」。想在一屏内看到更多推荐视频，可以把右侧推荐列表换回小图。旧版标题字体和经典侧边栏也能恢复，四项开关互相独立。

看外语课程时，可以在「播放器」里开启双语字幕，在「翻译」里让评论译文逐行显示在原文下方。如果字幕支持翻译，还可以从「洞察」导出带时间轴的双语字幕，方便课后整理笔记。

想先试试？打开[调速控件](https://youtweak.org/demo/?lang=zh-CN&tab=player&panel=player.playbackSpeed.tips.controls)，开启「显示倍速按钮/倍速滑块」，再点「添加」选 1.25×，预览中的 1× 和 1.5× 之间就会多出一个按钮。也可以打开[每行数量](https://youtweak.org/demo/?lang=zh-CN&tab=other&panel=other.index.title)，开启「锁定首页推荐视频每行数量」，把滑块从 4 拖到 6，看看缩略图的大小和排列有什么变化。

展开下方分类查看设置步骤。点击截图会打开对应的演示面板，图中的选项需要自己设置。标有 **Demo** 的界面使用示例数据。

<details>
<summary><strong>布局回退与首页</strong>　把简介移回播放器下方，缩小推荐图，调整每行视频数</summary>

在「其他 → [回退](FUNCTIONS.md#other-rollback)」里，按需开启「恢复旧版视频描述」「恢复旧版推荐列表（小图）」「恢复旧版标题字体」和「恢复旧版侧边栏」。下图保留了新版标题字体，其余三项都已开启。

[![回退预览中，简介位于播放器下方，推荐列表使用小图，侧边栏恢复旧版，标题字体保持不变](images/rollback.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=other&panel=other.rollback.title)

开关旁的日期对应 YouTube 的改版时间。实际效果还取决于窗口大小和当前账号的页面布局。

在「其他 → 每行数量」开启「锁定首页推荐视频每行数量」，拖动滑块预览缩略图大小。[每行可选 1 到 15 个视频](FUNCTIONS.md#other-home-video-per-row)，下图设为每行 6 个。窗口较窄时，一行可能放不下指定数量的视频。

[![扩展内置的首页布局预览，滑块设为每行 6 个视频](images/home.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=other&panel=other.index.title)

</details>

<details>
<summary><strong>播放器与快捷键</strong>　按频道记住倍速，优先看 4K，翻评论时切到小窗</summary>

**想让教程用 1.5×、访谈用 2×，听歌时回到原速？**

1. 在「播放器 → 调速控件」开启「显示倍速按钮/倍速滑块」，保留 1.5× 和 2×，再开启「音乐视频加载时使用 1×」。
2. 在「播放器 → 播放选项」确认「记住播放器速度」和「[为每个频道分别记住播放速度](FUNCTIONS.md#player-speed-button-save)」都已开启。
3. 分别打开两个频道的视频，用扩展的倍速按钮选好速度。以后再看同一频道的视频，只要能识别频道，扩展就会恢复上次的速度。

[![调速控件的效果预览、常用倍速、音乐视频原速选项和倍速滑块](images/player.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=player&panel=player.playbackSpeed.tips.controls)

即使隐藏扩展的倍速按钮，用 YouTube 原生菜单或快捷键调速也会更新记录。被 YouTube 归类为音乐的视频会优先以 1× 开始，播放后仍能手动调速。

| 想做什么               | 可以这样设置                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 优先看 4K              | 在「播放器 → 播放选项」开启[自动切换画质](FUNCTIONS.md#player-quality-auto-switch)，首选画质设为「4K (2160p)」。没有 4K 时，扩展会选择低于 4K 的最高可用画质。                                         |
| 精细调速               | 从 0.25× 到 10× 的[倍速档位](FUNCTIONS.md#player-speed-button-show)中挑出常用倍速。启用滑块并保留至少两档，即可拖动滑块或滚动滚轮，在选定的最低和最高倍速之间微调。                                    |
| 看清教程里的小字       | 开启滚轮缩放后，在画面中央用滚轮[放大画面](FUNCTIONS.md#player-video-zoom-wheel)，最高 4 倍，拖动即可查看局部。需要做笔记时，用[截图按钮](FUNCTIONS.md#player-function-buttons-screenshot)截取当前帧。 |
| 边看视频边翻评论       | 滚过播放器后，视频缩成[悬浮小窗](FUNCTIONS.md#player-mini-player-scroll)。拖动小窗改变位置，拖动任一角调整大小，点击返回按钮回到主播放器。                                                             |
| 减少视频间的音量落差   | 开启[音量均衡](FUNCTIONS.md#player-volume-balance)。如果 YouTube 没有提供响度信息且本地没有缓存，扩展会额外加载完整音轨进行分析。                                                                      |
| 单独调整音量           | [音量增强](FUNCTIONS.md#player-volume-booster-gain)最高支持 5× 增益。允许[音量衰减](FUNCTIONS.md#player-volume-reduction)后，还能用滚轮把增益降到 0.25×。                                              |
| 让控制栏更顺手         | 添加[旋转、镜像和页内全屏](FUNCTIONS.md#player-function-buttons)等按钮，按需折叠，或隐藏不常用的[原生按钮](FUNCTIONS.md#player-button-display-native)。                                                |
| 隐藏控制栏后仍能看进度 | 在[画面显示](FUNCTIONS.md#player-ui)里单独开启底部进度条、角落时间、实时网速和流量估算。还可以让片尾推荐半透明，减少遮挡。                                                                             |

在「其他 → [快捷键](FUNCTIONS.md#other-shortcuts-custom)」里，可以给长按临时加速、快进指定秒数、逐帧查看、截图、复制带时间的视频链接等操作绑定单键或组合键。录制时会提示按键冲突，在搜索框或评论框里打字时会自动跳过。

设置面板里带有[效果预览](FUNCTIONS.md#settings-preview)的选项可以边调边看。想对照正在播放的视频，还可以[在独立窗口打开面板](FUNCTIONS.md#settings-window)。

</details>

<details>
<summary><strong>双语字幕与翻译</strong>　分别调整两行字幕的样式，翻译标题、简介和评论</summary>

**想同时看中英文字幕？** 在「播放器 → [字幕翻译](https://youtweak.org/demo/?lang=zh-CN&tab=player&panel=player.subtitles.priority.title)」的简单模式下开启字幕翻译，选择「双语翻译」，目标语言设为中文，再打开视频的英文字幕。

如果视频已有中文字幕，可以开启「优先使用视频自带的字幕」，缺少时再自动翻译。视频至少要有一条可用字幕，YouTube 自动生成的字幕也能用。

开启双语翻译后，在「播放器 → [字幕样式](FUNCTIONS.md#player-subtitle-style)」打开「字幕美化」。想让两行字幕大小不同，请切到「副字幕」，关闭「跟随主字幕样式」，再单独设置字号。带有特殊排版的字幕会保留原有样式。

[![字幕样式面板内置的双语预览、主副字幕切换和样式预设](images/translation.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=player&panel=player.subtitles.style.title)

- 在[高级模式](FUNCTIONS.md#player-subtitle-mode)下，可以给**主、副字幕分别设置语言优先级**，选用原文或自动翻译。启用播放器里的字幕面板按钮后，还能切换来源、交换上下位置。
- 扩展可以[按频道记住字幕开关](FUNCTIONS.md#player-subtitle-save-status)，也可以[按视频记住手动选择的字幕语言](FUNCTIONS.md#player-subtitle-save-language)。为一节课手动选过的字幕语言，不会改变其他视频的语言偏好。
- 视频列表标题、播放页标题、简介、摘要和评论可以[分别开启翻译](FUNCTIONS.md#translate)。在「翻译 → 评论」里，可以让**译文逐行显示在原文下方**，熟悉的语言可以[跳过自动翻译](FUNCTIONS.md#translate-settings-never-translate)。

</details>

<details>
<summary><strong>推荐、评论与 Shorts</strong>　按频道或关键词过滤内容，选择在哪里隐藏 Shorts</summary>

- 在「其他 → [内容过滤](FUNCTIONS.md#other-filter-rules)」里，按频道或标题关键词隐藏视频，按用户名或关键词隐藏评论。追剧时可以暂时过滤剧名，追完再停用这条规则。关键词匹配原文，点击隐藏提示可以临时展开评论。
- **从视频或评论菜单直接屏蔽频道或用户**，误操作时可以就地撤销。过滤只改变你看到的页面，不会删除评论或拉黑对方。
- 在账号名旁[显示频道昵称](FUNCTIONS.md#other-comment-nickname)，[自动展开长评论](FUNCTIONS.md#other-comment-auto-more)，读长文时少点几次「展开」。
- **Shorts** 在首页与搜索结果中的推荐、播放页推荐和侧边栏入口可以[分开隐藏](FUNCTIONS.md#other-shorts)。喜欢看短视频，也可以在[桌面版 Shorts](FUNCTIONS.md#other-shorts-controls) 里使用倍速、截图、旋转、镜像、音量增强和快捷键，把字幕移到底部。
- 保存视频时，可以在同一个窗口里[连续勾选多个播放列表](FUNCTIONS.md#other-multi-save)。

</details>

<details>
<summary><strong>YouTube Music</strong>　单独记住倍速和音量，对照双语歌词练歌</summary>

打开「播放器 → 播放选项」，向下滚动到 [YouTube Music](FUNCTIONS.md#player-music-controls)。这一组开关默认关闭。开启「显示倍速控件」后，就能在 [YouTube Music](https://music.youtube.com/) 的播放栏里调速。

[![播放选项中的 YouTube Music 分组，包含倍速、音调、音量和增益记忆](images/music.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=player&panel=player.playbackOptions&target=music-playback)

- **练歌**时，想放慢速度又保持原调，可以在设置里显示音调按钮，让播放栏里的[音调跟随倍速](FUNCTIONS.md#player-speed-pitch)保持关闭。打开跟随后，音调会随速度升降。
- **听歌**时，开启「在音量控件上滚动调节音量」即可用滚轮微调。倍速、音量和增益倍率可以分别记住，这些数值保存在当前浏览器的 YouTube Music 网站数据中。
- **看歌词**时，在「翻译 → 播放页」开启「翻译歌词」。曲目提供歌词时，可以对照原文阅读译文，也可以在「洞察」里复制或导出歌词。
- **找歌**时，可以翻译列表标题、过滤不想看的内容，也可以在评论区查看昵称和译文。

刷新或离开页面时，如果不想看到确认提示，也可以在这一组设置里关闭。

</details>

<details>
<summary><strong>视频洞察与字幕导出</strong>　对比画质、编码和音轨，导出带时间轴的双语字幕</summary>

**同一个视频的 4K 和 1080p，除了分辨率还有什么差别？** 打开普通视频或桌面版 Shorts，在扩展的「洞察」中查看「视频画质」。下图的示例视频中，2160p 使用 VP9 编码、每秒 60 帧，1080p 使用 H.264 编码、每秒 30 帧。

[![官网示例视频的画质列表，列出分辨率、编码、帧率、HDR 和码率](images/insights.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=insights&panel=videoFormats)

- 查看[视频编码、帧率、HDR 和码率](FUNCTIONS.md#insights-video-formats)，对照[音频格式](FUNCTIONS.md#insights-audio-formats)、采样率、声道和[不同语言的音轨](FUNCTIONS.md#insights-audio-tracks)。
- 查看[播放限制](FUNCTIONS.md#insights-restrictions)和[地区可用性](FUNCTIONS.md#insights-regions)，分批对比不同语言下的[封面、标题与简介](FUNCTIONS.md#insights-language-versions)。这些信息不会改变视频的访问权限。
- 排查问题时，可以[查找、复制或下载原始 JSON](FUNCTIONS.md#insights-raw)，对比当前页面和匿名访问的播放器、观看页数据。分享前请检查个人信息和临时链接。

**想把字幕导入剪辑软件？** 在「洞察 → [字幕](FUNCTIONS.md#insights-subtitles-export)」中，点击所需字幕右侧的下载图标。选择翻译方式和 SRT 或 VTT 格式，点击「下载」保留时间轴。「复制文本」只复制纯文本，不含时间戳。

[![从官网示例视频打开的导出字幕窗口，当前选择仅原文和 SRT](images/export.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=insights&panel=subtitles)

| 你要拿字幕做什么                 | 推荐格式                            |
| -------------------------------- | ----------------------------------- |
| 导入播放器或剪辑软件，保留时间轴 | **SRT / VTT**，可选原文、译文或双语 |
| 整理笔记、摘录对白或搜索全文     | **TXT**，可选原文、译文或双语       |
| 尽量保留颜色、位置和逐字效果     | **ASS**，单语字幕                   |
| 查看 YouTube 返回的原始字幕数据  | **JSON3**，单语字幕                 |

只有所选字幕支持翻译且有目标语言可选时，才会显示翻译选项。原文或仅译文可以使用全部五种格式，双语导出支持 SRT、VTT 和 TXT。

</details>

<details>
<summary><strong>外观、小组件与配置</strong>　自定义界面和频谱样式，备份设置、倍速与字幕记忆</summary>

在「其他 → [小组件](FUNCTIONS.md#other-widgets)」中，点击「音频可视化」可以挑选频谱样式、配色和显示方向，也能限制为只在音乐视频中启用。另一个实验性小组件是跟随播放打拍的节拍器。

[![音频可视化设置，包含频谱样式、配色、频谱方向和最大高度](images/spectrum.webp)](https://youtweak.org/demo/?lang=zh-CN&tab=other&panel=other.widgets.title&target=other.widgets.club)

- **长时间播放**时，扩展可以帮你处理 YouTube 弹出的[「视频已暂停，继续播放？」提示](FUNCTIONS.md#player-other-nonstop)。
- 在「其他 → [外观](FUNCTIONS.md#other-appearance)」里，可以更改 Logo 旁的地区标识，或仅将 Logo 换成 Premium 样式。还可以为 YouTube 和 YouTube Music 分别开关[自定义 CSS](FUNCTIONS.md#other-custom-css-inject)。
- **灰度测试开关**可以[对比当前页面与匿名访客的实验配置](FUNCTIONS.md#other-experiments-flags)。修改后如果页面异常，可在「通用 → 配置管理」重置当前站点的实验设置。
- **换浏览器或备份**时，在「通用 → 配置管理」[导出 JSON](FUNCTIONS.md#general-config-export)。要带走倍速和字幕记忆，请勾选「同时导出云端与本地记忆」。[导入前](FUNCTIONS.md#general-config-import)可以预览改动数量，确认导入的记忆会替换对应的旧记录。

</details>

## 隐私

- **设置与记忆**保存在浏览器提供的本地或同步存储中。单个视频的字幕语言记忆只保存在本地。
- 使用**在线翻译**时，浏览器会将待译的标题、简介、评论、字幕或歌词等文本直接发给 Google 翻译。部分文本要先发给翻译服务识别语言，才能判断是否跳过。如果不希望发送某类文本，请关闭对应的翻译功能。
- **使用情况统计默认关闭**。主动开启后，可以只分享随机统计 ID、扩展版本、浏览器、系统和界面语言等基础信息，也可以额外分享经过筛选的功能配置。统计不包含观看记录、视频 ID、账号、播放记忆、过滤词或自定义 CSS 原文。
- 在提供统计选项的版本中，打开「通用 → 使用情况统计」可**预览发送内容或随时退出**。隐私浏览时不发送统计。统计请求只发往 `analytics.youtweak.org`，单独屏蔽该域名不会影响扩展功能。

[查看完整隐私政策、权限用途与网络请求说明](help/apple-privacy.md)

## 反馈与参与

YouTube 会分批调整页面，同一功能在不同账号或浏览器上可能表现不同。遇到问题时，可以先[搜索已有 Issue](https://github.com/xlch88/YouTweak/issues)，再[报告问题或提出建议](https://github.com/xlch88/YouTweak/issues/new/choose)。请附上浏览器和扩展版本、相关设置和复现步骤，截图中请遮住个人信息。

- 在 [Telegram 讨论组](https://t.me/YouTubeTweak) 交流用法，或通过[发布频道](https://t.me/YTTweak)关注各商店更新进度。
- 在 [GitHub Releases](https://github.com/xlch88/YouTweak/releases/latest) 查看最新发布和安装包说明。历次改动见[中文更新日志](CHANGELOG.md)。
- 可以从[界面语言文件](../../src/assets/i18n)开始改进翻译，也欢迎向[项目仓库](https://github.com/xlch88/YouTweak)提交代码、文档或使用建议。

### 本地开发

使用 Node.js 24 和 npm，在仓库根目录运行以下命令。

```sh
npm i
npm run dev
```

在 Chrome 中加载已解压的扩展 `.output/chrome-mv3-dev`。Windows 上运行 `npm run dev:chrome` 会打开独立的 Chrome 配置，调试端口为 `9336`，缺少 YouTweak 时会自动加载。每次启动都会重载开发版扩展，等两个内容脚本注册完成后再打开测试视频。若当前 Chrome 不支持所需的调试命令，请在 `chrome://extensions` 选择「加载已解压的扩展程序」。开发时保持终端开启。

开发 Firefox 版时，运行 `npm run dev:firefox`。它会用独立配置启动 Firefox，临时加载扩展，并仅在本机 `127.0.0.1:9337` 开启 Firefox 原生 DevTools 远程调试协议（RDP，使用 TCP）。需要手动加载时，运行 `npm run dev:firefox -- --no-open`，然后在 `about:debugging` 选择 `.output/firefox-mv2-dev/manifest.json`。

要同时调试 Chrome 和 Firefox，在两个终端分别运行对应命令即可。Vite 默认从 `3000` 或 `YTT_DEV_PORT` 指定的端口开始，遇到占用会自动顺延。修改构建配置会自动重启 Vite，浏览器保持打开。

`dev`、`dev:firefox` 和 `dev:safari` 支持用 `--host` 和 `--port` 指定 Vite 监听地址和起始端口，例如 `npm run dev:firefox -- --host localhost --port 3100`。`dev:chrome` 的 `--port` 仍指定 Chrome 调试端口，该命令的 Vite 起始端口用 `YTT_DEV_PORT` 设置。

<details>
<summary><strong>构建并加载本地扩展</strong>　Chrome、Edge、Firefox 和 Safari</summary>

安装依赖后，只需运行对应浏览器的构建命令，无需启动开发服务。

- **Chrome**　运行 `npm run build`。在 `chrome://extensions` 开启开发者模式，选择「加载已解压的扩展程序」，选中 `.output/chrome-mv3`。
- **Edge**　运行 `npm run build:edge`。在 `edge://extensions` 开启开发人员模式，加载 `.output/edge-mv3`。
- **Firefox**　运行 `npm run build:firefox`。在 `about:debugging` 的「此 Firefox」中[临时加载](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/) `.output/firefox-mv2/manifest.json`。重启浏览器后需重新加载。
- **Mac 上的 Safari**　运行 `npm run build:safari`。在「Safari 浏览器 → 设置 → 开发者」中选择[添加临时扩展](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension)，选中 `.output/safari-mv2`。无需 Xcode，退出 Safari 或满 24 小时后需重新加载。iPad 不支持这种加载方式。

Chrome 本地加载无需签名。运行 `npm run build` 时，如果找不到签名私钥，构建会正常结束，保留 `.output/chrome-mv3` 目录。提供私钥后，构建还会生成签名的 CRX 文件。

</details>

### 贡献者与 Star 历史

感谢每位参与开发、反馈问题和[改进翻译](../TRANSLATORS.md)的朋友。

<a href="https://github.com/xlch88/YouTweak/graphs/contributors"><img src="https://contrib.rocks/image?repo=xlch88/YouTweak" alt="查看 YouTweak 的代码贡献者" /></a>

<a href="https://star-history.com/#xlch88/YouTweak&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=xlch88/YouTweak&amp;type=Date&amp;theme=dark" />
    <img width="100%" src="https://api.star-history.com/svg?repos=xlch88/YouTweak&amp;type=Date" alt="YouTweak 的 GitHub Star 历史" />
  </picture>
</a>

---

<p align="center">
  <a href="https://youtweak.org/zh.html">官方网站</a> · <a href="../../LICENSE">GPL-3.0-only</a> · <a href="../THIRD_PARTY_NOTICES">第三方声明</a><br />
  YouTweak 是独立开源项目，与 YouTube 或 Google 无隶属关系。
</p>
