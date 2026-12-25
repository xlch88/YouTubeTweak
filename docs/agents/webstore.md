# 更新应用商店文案和截图

在项目根目录执行。默认更新商店详细描述、截图文案并生成本地素材。只要求更新文本时，完成第一节即可，无需浏览器。除非用户明确要求，不提交、不上传、不发布。

**生成截图前，必须由用户明确提供本次使用的 Chrome CDP 端口。** 如果当前任务中还没给出，主动询问「请提供已经开启远程调试的 Chrome 端口，以及希望在洞察页展示的视频链接或 ID。」等待期间可以先整理文案。不要把脚本默认值、历史端口或其他文档中的示例当作授权，也不要自动扫描或切换端口。

## 1. 每次重新核对并撰写文案

1. 先运行 `git status --short`，保留已有改动。阅读 [中文功能说明](../zh-cn/FUNCTIONS.md)、[英文功能说明](../../FUNCTIONS.md) 和[本版更新日志](../zh-cn/CHANGELOG.md)。日文可参考[日文功能说明](../ja/FUNCTIONS.md)。对照当前设置页核实名称、限制和已移除的功能。文档有冲突时查对应实现，不沿用旧商店文案里的承诺。
2. 先写简体中文母稿，再按用户指定的语言范围本地化。直接写入 `.output/web-store-info/descriptions/<locale>.txt`。完整更新时逐一核对 `src/assets/i18n/*.json` 的语言，用 `src/assets/i18n/<locale>.json` 中的界面用词。文件名沿用项目语言代码，例如 `zh-CN.txt`、`en-US.txt`。每种语言独立写成 UTF-8 纯文本。
3. 第一行突出**免费、开源**，不写具体许可证名称，避免源码与商店已发布版本不同步。选两三个用户能直接感受到的用途，随后提供源码链接 https://github.com/xlch88/YouTweak 。正文按使用场景分组，每组用短标题和几条具体操作或效果。界面改版用一句话带过，省略版本流水账、内部配置键、代码路径和重复宣传语。
4. 从功能说明中挑选仍可用的卖点，例如按频道记忆倍速、锁定画质、双语字幕、翻译标题和评论、调整首页布局、迷你播放器、洞察与快捷键。保留影响使用的条件。例如画质不可用时会向下回退，图文广告屏蔽不等于自动跳过视频广告。不要把计划功能写成已上线功能。
5. 逐语言检查长度、事实、换行和链接。跨平台共用的详细描述按 **250～4,000 字符**控制，超长时先删重复内容并自然改写，不在句中截断。短描述、Apple 副标题和宣传文本是独立字段，不要拼入详细描述文件。
6. 在 [截图配置](../../build/store/screenshots.json) 中维护文案。`pages` 每项为 `[一级菜单, 二级页面, 就绪选择器]`，顺序决定图片编号。`locales.<语言代码>.copy` 按同一顺序填写 `[标题, 副标题, 可选的高亮前缀]`，`appleIntro` 单独替换 Apple 首图。首图突出免费开源，高亮内容必须是标题开头的原文。其余每张只讲一个与实际画面对应的功能。长文案优先缩短，不缩小整套 UI。

**详细描述由执行本文档的 Agent 每次根据功能说明撰写，只放在 .output 内，不入库。** [生成脚本](../../build/store/generate.mjs) 只生成图片和 Firefox 图注，不读取或覆盖描述。

Mac 和 iPad 的商店描述单独写入 `.output/web-store-info/apple/descriptions/<locale>.txt`，使用 YouTweak 品牌。核对真实支持的功能，避免出现 YouTube 字样及含该名称的仓库链接。不要把桌面版特有的快捷键、独立窗口等能力直接套用到 iPad。

## 2. 准备浏览器与构建

- 复用用户已启动的 Chrome。脚本连接本机 `/json/version`，先尝试 IPv6 回环地址，再尝试 IPv4。不要另起浏览器、开发服务器或安装浏览器自动化工具。
- 确认同一浏览器已有加载完成的公开 YouTube 视频页，地址为 `https://www.youtube.com/watch?v=<视频ID>`。选择适合公开展示且有权使用的素材。洞察图会展示真实标题、频道、封面和视频参数。未指定视频时，脚本默认查找 `DHirTqvmpM4`，不会自行打开视频。
- 检查目标构建的 `popup.html` 和配套资源是否为当前版本。桌面版使用 `.output/chrome-mv3`，Firefox 使用 `.output/firefox-mv2`，两个 Apple 平台都使用 `.output/safari-mv2`。缺失或过期时，在项目根目录按需执行下面的一次性构建。

```powershell
npx --no-install tsx build/extension.ts chrome
npx --no-install tsx build/extension.ts firefox
npx --no-install tsx build/extension.ts safari
```

- 截图使用独立预览标签页和示例设置。保持 Chrome 可正常绘制，执行期间不要切换来源视频或关闭预览页。脚本完成后会关闭自己创建的标签页。

## 3. 生成素材

以下为 PowerShell 示例。按提示输入用户明确提供的端口和已打开的视频 ID，生成命令按需选一个。每次都显式传入 `--port`。

```powershell
$cdpPort = Read-Host 'CDP 端口'
$videoId = Read-Host 'YouTube 视频 ID'

# 先生成单一语言检查排版
npm run store:images -- --port=$cdpPort --video=$videoId --lang=zh-CN

# 全部平台和已配置的全部语言
npm run store:images -- --port=$cdpPort --video=$videoId --platform=all

# 只生成 Mac 和 iPad
npm run store:images -- --port=$cdpPort --video=$videoId --platform=apple
```

- `--platform` 支持 `desktop`（默认，Chrome 和 Edge 共用）、`firefox`、`macos`、`ipados`、`apple`（两个 Apple 平台）和 `all`。
- `--video` 接收视频 ID，不接收完整链接。用户提供链接时提取 `v` 参数。
- `--page=3` 仅重新生成第 3 张截图，保留原编号，跳过共用宣传图。可与语言和平台参数组合使用。Firefox 图注始终输出完整数组。
- `--lang` 使用完整语言代码，例如 `--lang=ja-JP`。省略时生成 `screenshots.json` 中的所有语言，目前覆盖 `src/assets/i18n` 的 25 种语言。Firefox 共用英文截图，语言参数只筛选图注。
- [宣传图模板](../../build/store/template.html) 控制背景、字体和窗口布局。修改设置页后检查 `pages` 的路由及就绪选择器。脚本并行加载同一语言的页面，等待组件、字体及图片就绪后统一截图并切分。遇到超时先检查缺失的元素或资源，不加固定等待。
- 各图共用标题、窗口和投影样式。保留渐变曲线与半透明立体装饰，依次使用粉紫星环、蓝色快进箭头、暖色对话气泡、薄荷绿卡片、紫色波形。预览长文案和从右向左书写的语言时，检查装饰是否挡字。

## 4. 检查交付结果

生成目录为 `.output/web-store-info/`，同名文件会被覆盖。生成桌面图时也会更新共用宣传图，不会清理其他语言的旧文件。只核对本次实际生成的语言，改图应维护模板和截图文案，不要提交生成目录。

| 相对路径                                                       | 内容                                                                             |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `descriptions/<locale>.txt`、`apple/descriptions/<locale>.txt` | 按第一节编写，重跑截图不会覆盖                                                   |
| `firefox/1.png` 至 `5.png`、`firefox/<locale>.json`            | 共用一套英文界面截图，不加营销标题。每个语言的 JSON 数组按 1～5 顺序对应图片说明 |
| `apple/macos/<locale>/`                                        | 5 张 2560 × 1600 PNG                                                             |
| `apple/ipados/<locale>/`                                       | 5 张 2752 × 2064 横屏 PNG                                                        |
| `img/screenshot/<locale>/1.png` 至 `5.png`                     | 每种语言 5 张，1280 × 800                                                        |
| `img/promo/logo.png`                                           | 小型宣传图块，440 × 280，不能用作方形扩展图标                                    |
| `img/promo/banner.png`                                         | 最大型宣传图块，1400 × 560                                                       |

逐张查看成图。检查标题和副标题是否完整、语言是否正确、新窗口按钮是否可见（iPad 隐藏）、控件和表格是否被截断、洞察是否有真实封面和参数。排除占位符、加载状态、错误提示和个人信息。确认 PNG 尺寸正确且无 Alpha 通道。临时对比图和分析报告放在项目的 `.tmp/`，验收后清理本次创建的临时文件。

### 各商店适配

| 商店                                                                                                                 | 截图与宣传图                                                                                   | 详细描述                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Chrome](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)                                           | 1～5 张，可按语言上传。两种宣传图可选，跨语言共用                                              | [最多 16,000 字符](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/chrome-extensions/references/webstore/chromewebstore-template.md) |
| [Edge](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/publish-extension)               | 最多 6 张，两种宣传图均可选，可按语言上传                                                      | 250～10,000 字符                                                                                                                                          |
| [Firefox](https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/)                          | 推荐 1280 × 800，所有语言共用一套截图，可本地化图片说明。没有上述宣传图块                      | 摘要最多 250 字符，官方未列出实际长描述上限                                                                                                               |
| [App Store](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) | 每种要求的设备规格 1～10 张。Mac 可用 2560 × 1600，iPad 可用横屏 2752 × 2064。没有上述宣传图块 | [最多 4,000 字符，宣传文本最多 170 字符](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)      |

所有截图都由 Chrome CDP 渲染相应平台的构建。Apple 输出是 Safari 扩展界面预览，未经真机验证。发布前对照 Mac 和 iPad 实际效果，检查 YouTweak 品牌和示例图，避免露出 YouTube 字样或标志。交付时说明更新了哪些语言、生成了多少张图、输出路径及尚未完成的适配。

用户要求更新 Chrome 或 Firefox 商店时，按 [webstore_update.md](webstore_update.md) 操作。Firefox 使用 AMO API。不要将截图用浏览器的调试端口直接当作 Chrome 商店后台端口。
