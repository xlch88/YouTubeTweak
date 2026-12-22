# 更新 Edge、Firefox 和 Chrome 商店详情

## Microsoft Edge

在用户提供的 CDP 端口中打开英文版 Partner Center，选择 YouTubeTweak 的 Store listings，停在 26 种语言的列表页。只保留一个该商品的列表标签，不在单语言编辑页启动。先核对商品 CRX ID 为 `eebgfpfoggpnfolkknkdkbjkbejdoedg`。脚本限定了商品和英文页面路径。

如果已有 In review，禁止点击 Cancel submission。先获得用户授权，试存简中描述，再到 Extension overview 确认 In draft 与 In review 同时存在。若没有独立草稿或无法编辑，停止操作。仅使用 Save draft，不点 Publish。图片操作可能在保存前就已生效，须明确取得替换授权。

```powershell
$cdpPort = Read-Host '用户提供的 CDP 端口'
npm run store:update -- --platform=edge --port=$cdpPort
npm run store:update -- --platform=edge --port=$cdpPort --lang=zh-CN --text --apply
# 确认审核状态后回到 Store listings
npm run store:update -- --platform=edge --port=$cdpPort --apply --replace
npm run store:update -- --platform=edge --port=$cdpPort --verify
```

默认只核对语言清单和本地文件。加 `--text` 仅更新或检查描述。English 和 English (United States) 对应 `en` 和 `en-US`，共用英文素材。每种语言使用 5 张本地化截图和两张共用宣传图，保留图标、搜索词、视频 URL 与包内名称。不要跨语言复制截图。

脚本按语言依次保存、重新打开并核对描述与图片 ID。保留 `.output/web-store-info/edge-draft.json`，其中记录本地哈希和已确认的远端 ID，避免重复上传。发生错误后先查看当前语言是否部分更新，确认没有人工修改待保存，再回列表页用原命令继续。禁止多进程并发更新。全部完成后核对 Extension overview 的审核状态。

## Firefox AMO

先按 [webstore.md](webstore.md) 准备素材。[Firefox 脚本](../../build/store/firefox.mjs) 通过 [AMO API](https://mozilla.github.io/addons-server/topics/api/addons.html) 直接修改线上商品，没有 Chrome 式的草稿步骤。确认已获线上修改和替换旧图授权后再执行写入。可更新名称、摘要、长描述和截图（含顺序和图注），保留图标、版本和版本许可证。

使用 Node 24，共用发布脚本的 `.secret/stores.json` 中的 `firefox.jwtIssuer` 和 `firefox.jwtSecret`，也可设置 `STORE_CONFIG_PATH` 或 `FIREFOX_JWT_ISSUER`、`FIREFOX_JWT_SECRET`。不要输出密钥。无需浏览器或 CDP，不传 `--port`、`--lang`、`--global`。

```powershell
# 只读预检，核对作者、扩展、语言和本地素材
npm run store:update -- --platform=firefox
# 仅更新名称、摘要和长描述
npm run store:update -- --platform=firefox --text --apply
# 仅替换截图及图注
npm run store:update -- --platform=firefox --images --apply --replace
# 或一次更新全部
npm run store:update -- --platform=firefox --apply --replace
# 回读检查，可加 --text 或 --images 单独检查
npm run store:update -- --platform=firefox --verify
```

名称和摘要取自 `src/assets/i18n/<locale>.json` 的 `manifest.name` 和 `manifest.description`，分别最多 50 和 250 个字符。俄语名称超长，专用短标题在 [firefox-listing.ts](../../build/store/firefox-listing.ts) 中维护。长描述取自 `.output/web-store-info/descriptions`，共用的 1～5.png 和各语言 JSON 图注取自 `.output/web-store-info/firefox`。当前同步 de、en-US、es-ES、fa、fr、it、ja、ko、pt-BR、ru、tr、uk、vi、zh-CN、zh-TW，其余语言跳过。AMO 会包装外链并移除部分不可见字符，回读时会核对链接目标。

写入前检查 `.output/web-store-info/firefox-backups` 有足够空间保存原始资料。脚本依次上传并校验像素、顺序和图注，全部通过才删除原图。期间新旧截图可能同时可见。保留同目录下的 `firefox-draft.json` 本地进度记录，不要并发运行。失败后先只读预检，记录和线上一致才可用原命令继续。出现 pending 或 ID 不符时，先核对线上截图及备份，禁止删除记录盲目重试。

## Chrome 应用商店

已提交审核或只读时停止，不撤回审核。

本文记录 Chrome 应用商店开发者信息中心的中文界面操作。素材生成见 [webstore.md](webstore.md)。生成素材、修改线上草稿、提请审核和发布是独立操作。按用户授权范围执行，更新草稿时不要点击「提请审核」或「发布」。

## 使用自动化脚本

在项目根目录运行 [update.mjs](../../build/store/update.mjs)。先确认已登录、界面为简体中文、只开了一个目标商品详情页、没有手工编辑尚未保存的字段。脚本会切换语言，运行时不要同时编辑页面或再开一个更新进程。浏览器如提示连接调试，请由用户确认。

```powershell
$cdpPort = Read-Host '用户提供的 Chrome CDP 端口'

# 默认预检。检查页面、语言映射、描述和图片，不写入商店
npm run store:update -- --port=$cdpPort --global

# 单一后台语言，只允许填充空图片组或继续已有进度
npm run store:update -- --port=$cdpPort --lang=ja --apply

# 已获授权替换旧图时，更新全部语言及全球通用资源
npm run store:update -- --port=$cdpPort --apply --replace --global

# 单独回读草稿，核对文案、缩略图顺序和本地进度
npm run store:update -- --port=$cdpPort --verify --global
```

- `--port` 必填。只使用本机该端口。不启动浏览器，不接收密码、Cookie 或商店令牌。
- `--lang` 使用**后台代码**，例如 `ja`、`zh-CN`、`en-US`。省略时处理下拉列表中的所有语言。未知代码或无法唯一匹配的语言会中止。
- `--global` 包含全球截图和两张宣传图块，省略时只处理本地化资源。商店图标始终不改。
- `--apply` 允许写入说明、上传图片并保存草稿。`--replace` 只能和 `--apply` 一起用，允许清空待替换的旧图组。没有替换授权时不得加该参数。已有进度与在线图片一致且本地图片未改变时跳过图片上传。
- `--verify` 不写入后台，不能和 `--apply` 混用。按语言切换读回说明，核对图片数量、顺序和本地文件摘要。需要已有的上传记录。预检只读取当前页和语言列表，不替代逐语言回读。

## 异常和续传

脚本将本地文件内容、后台缩略图地址列表的 SHA-256 摘要和完成张数记录在 `.output/web-store-info/chrome-draft.json`。该文件不入库，保留到验收完成。不要把它当成旧图片备份。后台缩略图可能经过压缩，校验依据为已确认上传的缩略图地址和顺序，并非从商店取回原图进行逐字节比较。

1. 出现错误立即停止。根据最后输出的语言、组和编号查看页面，检查上传是否仍在处理、是否需要重新登录、是否出现错误提示或意外弹窗。不要在状态未知时自动重试。
2. 若后台和记录一致，消除故障后重跑同一命令，跳过已确认的部分。全量重跑时保留相同的 `--global` 范围。
3. 如果后台已经接收图片但本地尚未记录，或有人手工换过图片，脚本会因状态不一致而停下。先核对对应图片和语言。确需重新替换时，经明确授权后仅移除进度文件中受影响的条目，再限定语言重新执行。语言条目以后台代码命名，`global-2`、`global-3`、`global-4` 分别对应全球截图、小型和最大型宣传图块。不要直接删除整份记录或伪造完成状态。

## 连接并核对商品

1. 使用用户为本次操作提供的 Chrome CDP 端口和已登录的商品详情页。不要启动第二个浏览器。先检查该端口的 `/json/version`。如果返回 404 或空响应，Windows Chrome 内置远程调试可从当前浏览器用户数据目录下的 `DevToolsActivePort` 读取端口和 WebSocket 路径。第一行必须等于授权端口，第二行拼到 `ws://127.0.0.1:<端口>` 后。不要保存或输出会话地址。
2. 复用一个浏览器级 WebSocket，调用 `Target.getTargets` 找到商品详情页，以 `Target.attachToTarget` 和 `flatten: true` 连接。不要重复连接触发授权。只操作用户指定的商品，核对后台显示的名称和 ID，YouTube Tweak 的 ID 为 `malfbchbmmlhkjjbepjodfkmnbngckoi`，页面路径以 `/malfbchbmmlhkjjbepjodfkmnbngckoi/edit/listing` 结尾。
3. 先检查页面上的已有草稿和资源。图片移除会单独向商店发送请求，后台提示无法撤销。确保用户已授权替换旧图，且对应的新图已全部准备好。不要依赖离开页面或不保存草稿来恢复图片。

## 准备语言和素材

从 `.output/web-store-info/` 读取文件。先展开「当前的编辑语言」获取实际列表，按代码匹配，不按排列顺序猜测。优先精确匹配，只有主语言唯一时才使用主语言匹配。此次后台有 26 个入口，项目有 25 套文案和图片。

| 后台代码                                   | 项目语言                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| zh-CN、zh-TW、pt-BR                        | 保留完整代码                                                                |
| en、en-US                                  | 均用 en-US                                                                  |
| ar、fa、de、ru、fr、ko、mr、ms、bn、pa     | ar-SA、fa-IR、de-DE、ru-RU、fr-FR、ko-KR、mr-IN、ms-MY、bn-BD、pa-PK        |
| ja、te、ta、th、tr、uk、es、it、hi、id、vi | ja-JP、te-IN、ta-IN、th-TH、tr-TR、uk-UA、es-ES、it-IT、hi-IN、id-ID、vi-VN |

- 「说明」使用 `descriptions/<项目语言>.txt`。软件包中的标题和摘要来自扩展包，不能在说明框修改。保留原有类别、网址、宣传视频、支持信息和其他无关字段。
- 「以当地语言显示的屏幕截图」按顺序使用 `img/screenshot/<项目语言>/1.png` 到 `5.png`。检查尺寸为 1280 × 800、PNG 无 Alpha 通道。不要上传拼图、Apple 版或 Firefox 版。
- 「全球通用的屏幕截图」只更新一次，本次使用 en-US 的 5 张图。小型宣传图块用 `img/promo/logo.png`（440 × 280），最大型宣传图块用 `img/promo/banner.png`（1400 × 560）。保留独立的 128 × 128 商店图标。

## 操作商品详情页

1. 用页面中的语言选择器展开选项。在可见的 `[role=option]` 中精确匹配分隔符「–」后的语言代码，忽略默认标记。不能用包含匹配，否则 `en` 也会命中 `en-US`。等待选择器和「产品详情」下方的语言同时切换，检查页面仍为同一商品再继续。
2. 按资源区域核对 `input[type=file]` 和缩略图。此次页面依次为商店图标、本地化截图、全球截图、小型宣传图块、顶部宣传图块。不要只依赖下标或生成的 CSS 类名。页面结构改变时先重新检查。用各区域自己的 `img` 统计数量，忽略 `getAttribute("src")` 为空的占位图，直接读取其 `.src` 会得到当前页面地址。
3. 本地资源为空时直接上传。需要替换时，在目标区域点击「移除图片」，只确认标题为「移除图片」的可见对话框中的「移除」。等待该区域缩略图实际减少，再处理下一张。注意不同语言可能没有旧图，不要误删下方的全球资源。
4. 用 `Runtime.evaluate` 获取目标文件控件的 `objectId`，通过 `DOM.setFileInputFiles` 传入单个文件的绝对路径。每次重新定位控件。按编号串行上传，等「正在处理」结束、服务端缩略图出现、数量正确、已有顺序未变，再传下一张。不要并发上传或用固定延时推断成功。
5. 将对应语言的纯文本写入「说明」的 `textarea`，触发冒泡的 `input` 和 `change` 事件并失焦。核对实际文本、字符计数及 5 张图片，点击可见且可用的「保存草稿」。等待本次「已成功保存内容」反馈，复核后记录已完成的语言，再切换下一项。
6. 超时或报错时暂停队列，读取页面提示、当前语言、已完成的图片和草稿状态。未确认结果前不要重复上传、清空整个列表或跳到下一种语言。只从确认缺失的位置续传。

## 验收

确认最后一次保存成功，刷新商品详情页，使用同样的语言范围执行 `--verify`。检查输出中每个入口都有 `OK`，确认全球资源与商店图标、默认语言及发布状态。向用户说明写入范围、失败项、是否仅保存草稿。结束时断开自己的 CDP 连接，保留用户的后台标签页。

更改脚本后运行 `npm test` 和 `npm run compile`。其中 [storeUpdate.test.ts](../../test/storeUpdate.test.ts) 用模拟 CDP 和临时素材测试停机与续传，不会连接真实后台。商店页面改版时应先重新核对中文标签、上传控件、错误提示和保存成功提示，再运行预检。不要为了跳过报错放宽商品、语言或确认框校验。
