# 发布正式版本

收到「发布 X.Y.Z」或「发布 vX.Y.Z」时，先准备发布资料，完成第 2 节的人工审阅后再继续。缺少版本号先询问，不猜版本。若只要求准备、预检或演练，按指定范围执行，不推送发布标签。

## 1. 核对版本和范围

在仓库根目录使用 PowerShell 7.4+ 和 Node.js 24，先替换 X.Y.Z。以下命令在同一会话中按顺序执行。每个代码块失败后停止，修复并重新验证，不能跳到推送步骤。

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$version = 'X.Y.Z'
if ($version -notmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$') { throw 'Invalid version' }
$tag = "v$version"
git fetch origin main --tags
git status -sb
$previous = gh api repos/xlch88/YouTweak/releases/latest --jq .tag_name
if ($previous -notmatch '^v\d+\.\d+\.\d+$' -or [version]$version -le [version]$previous.Substring(1)) { throw 'Expected a newer release' }
if ((git tag --list $tag) -or (git ls-remote --tags origin "refs/tags/$tag")) { throw 'Tag already exists' }
$base = git rev-parse "$previous^{commit}"
git merge-base --is-ancestor $base HEAD
git log --oneline "$base..HEAD"
```

核对当前分支、远端 main 和未提交的改动。确保待发布功能已提交，排除无关改动、凭据、编辑器配置、个人启动脚本和生成目录。不要覆盖、移动或删除已有标签和 Release。商店宣传资料按需另行更新，见 [商店资料](webstore_update.md)。

## 2. 准备发布内容

仅当明确指定本次为大版本提醒时，在 `src/util/versionNotice.ts` 的 `MAJOR_UPDATE_VERSIONS` 集合中列入本次三段版本号（不带 `v`）。该版本即使禁用更新提示也会显示 `new`，点击图标后打开更新日志。未指定时不添加，不根据版本号变化自动推断。

1. 按 [功能说明](functions.md) 核对本版功能，按 [界面翻译](translate_i18n.md) 补齐 `src/assets/i18n/*.json`。缺少整条 key 时先按中文母版补上，再翻译。
2. 将 `package.json`、`package-lock.json` 顶层及其根包版本同步为指定版本，保留依赖锁定结果。此时不要创建标签。
3. 将 `$base` 和 `$version` 传给 [更新日志流程](changelog.md)，整理中文更新日志和 `changelog.json`。按 [文档翻译](translate.md) 同步英文、日文及多语言 JSON。已有本版条目时就地核对，避免重复追加。
4. 核对三份 CHANGELOG 最新章节和 `changelog.json` 首条记录的版本、日期和内容一致。

### 必须暂停，等待人工审阅更新日志

向发布负责人展示本版中文更新日志全文，附上英文、日文和 `changelog.json` 的文件链接。请负责人核对功能描述、默认行为、分类和遗漏项，明确确认当前稿无误后才能继续。即使已指定版本号或要求直接发版，也不能跳过。自动校验通过、收到修改稿或未收到回复均不代表确认。

如有修改，同步三语文档和 JSON，重新展示修订稿并等待确认。确认前不提交或推送发布资料，不创建或推送标签，不触发发布或送审。确认日志不改变用户另行指定的停止点。

### Apple 更新说明

1. 根据本次 changelog 和 Safari 构建实际支持的功能，编写简短的用户可读更新说明。省略浏览器商店专属改动、内部实现、链接和 YouTube 品牌。不要改写 GitHub Release 使用的原始 changelog。
2. 将更新说明翻译成 [Apple 副标题配置](../../build/store/apple-subtitles.json) 中的全部 24 种语言，覆盖 [apple-notes.json](../../build/store/apple-notes.json) 中的 `notes`，同时写入不带 v 的 `version`。简繁中文分别本地化，pa-IN 使用古木基文。逐条核对本次内容，禁止复制旧版、用英文填充其他语言或保留占位符。已准备好的当前版本只需核对。

## 3. 必做的本地预检

按功能、翻译、发布资料分组检查差异并创建本地候选提交。先验证，再推送。推荐在项目内独立的干净检出中验证该提交，避免未跟踪文件掩盖漏提交，也避免 `npm ci` 清理正在使用的开发依赖。在检出根目录沿用上面的版本变量。

先检查所有语言的 JSON、翻译标记、缺失字段和空译文，再检查版本、Apple 更新说明和 GitHub Release 正文。

```powershell
$verified = $null
node build/store/preflight.mjs
node build/store/apple-release.mjs --tag $tag --check
node build/store/release.ts $tag
```

检查 `.output/release.md` 只含一个本版标题，依次包含英文、中文、日文正文和[固定尾部](../../build/store/release-footer.md)。

按[云端打包步骤](../../.github/actions/package/action.yml)在本地安装锁定依赖、跑测试和类型检查，再实际构建四个浏览器目标。

```powershell
npm ci --include=dev --registry=https://registry.npmjs.org --replace-registry-host=always --no-audit --no-fund
npm test
npm run compile
npx --no-install tsx build/extension.ts chrome
npx --no-install tsx build/extension.ts edge
npx --no-install tsx build/extension.ts firefox
npx --no-install tsx build/extension.ts safari
$verified = git rev-parse HEAD
```

确认四个目标均生成本次产物。Safari 在本地验证扩展部分，原生 iOS 和 macOS 由 Xcode Cloud 构建。正式 CRX 签名留给 GitHub 受限环境。缺翻译、测试失败、类型错误或任一目标构建失败时，修复并更新候选提交，重新跑完整预检。

## 4. 推送候选提交，完成云端预检后再打标签

回到原仓库，确认当前版本的更新日志仍是人工确认过的稿件，核对本地 main 与通过预检的 SHA 一致。若日志有变更，返回第 2 节重新审阅并重新预检。不要另行执行 `gh release create`、`npm run pushstore` 或手动启动第二次云构建。

```powershell
if ((git branch --show-current) -ne 'main') { throw 'Expected main' }
$sha = git rev-parse HEAD
if (!$verified -or $sha -ne $verified) { throw 'Candidate changed, repeat preflight' }
git -c push.followTags=false push origin HEAD:refs/heads/main
git fetch origin main
if ((git rev-parse origin/main) -ne $sha) { throw 'Remote main changed' }
gh workflow run release-preflight.yml --ref main -f baseline=$previous
gh run list --workflow release-preflight.yml --commit $sha --limit 5
```

找到本次 `Preflight against $previous` 的运行编号，用 `gh run watch <编号> --exit-status` 等待完成并打开 Actions 摘要。不要把触发成功当作预检通过。[预检](../../.github/workflows/release-preflight.yml)只读，在 Ubuntu 上用 Node 24 复用正式打包步骤，检查版本、三语更新日志与 JSON、界面翻译、Apple 说明，运行英中两种语言环境的测试、类型检查和四个浏览器构建。无需签名密钥，不发布、不部署、不送审。

### 权限变更必须人工确认

[权限检查](../../build/store/permissions.mjs)从最新正式 Release 下载 Chrome CRX、Edge 和 Firefox ZIP、iOS 未签名 IPA 中的 Safari 扩展，核对附件摘要、版本及包结构，与本次生成的 Manifest 比较。缺包或校验失败时停止，先修复基准。检查必需及可选权限、主机范围、内容脚本匹配与排除规则、可公开访问的资源、外部连接和 CSP。脚本文件名变化不计入权限变化。

- 无差异时无需填写 `reviewed_diff`。有差异时首次预检会失败。向负责人展示每个浏览器的增删项、用途及影响，核对商店权限理由、数据使用声明和隐私政策。需要后台补填时先处理，自动检查无法验证商店后台。
- 负责人明确确认后才能复制摘要里的 Review digest，执行 `gh workflow run release-preflight.yml --ref main -f baseline=$previous -f reviewed_diff=<替换为摘要值>` 并等待新运行通过。禁止自动回填或仅重跑失败任务。摘要绑定提交、基准版本和差异，代码变化后重新预检。
- 排查历史变化时可用 `gh workflow run release-preflight.yml --ref main -f baseline=v3.1.0 -f replay=true` 对照当前 main。Replay 只用于查看报告，不能放行发版。下文的签名演练也不能代替预检。

### 正式标签

仅在获准发版后执行。再次核对远端 main、当前 SHA 和最新正式版对应的最后一次正式预检。标签工作流在签名前也会执行同一检查，缺失、失败或未完成都会中止。若用户要求停在打标签之前，到这里停止。

```powershell
git fetch origin main
if ((git rev-parse HEAD) -ne $sha -or (git rev-parse origin/main) -ne $sha) { throw 'Candidate changed, repeat preflight' }
node build/store/preflight.mjs --gate $sha
if ((git tag --list $tag) -or (git ls-remote --tags origin "refs/tags/$tag")) { throw 'Tag already exists' }
git tag $tag $sha
git -c push.followTags=false push origin "refs/tags/$tag"
gh run list --workflow release.yml --event push --commit $sha
```

## 5. 云端执行与验证

推送新标签后，先由 [GitHub Actions](../../.github/workflows/release.yml) 完成打包、签名和正式发布。只有 GitHub Release 成功发布且四个基础附件齐全后才启动官网部署和 Xcode Cloud 构建。推送 main 或 website 不部署官网。官网读取最新正式版标签下的文档、演示和更新日志，手动刷新也必须使用已发布版本。按标签和 SHA 找到本次运行，若暂未出现先查询触发状态，不要重复推送。

1. GitHub 在 Node 24 下按锁文件安装依赖，执行测试和类型检查，生成 Chrome、Edge、Firefox 扩展和 Firefox 源码包。源码归档完成后才将签名密钥临时写入运行器的临时目录，签名步骤结束即清理。
2. 校验包内版本、ZIP 校验和、敏感文件、PEM 私钥、CRX3 签名、本地签名公钥指纹和商店扩展 ID，通过后才发布正式 Latest Release。附件名为 youtweak-X.Y.Z-chrome.crx、youtweak-X.Y.Z-edge.zip、youtweak-X.Y.Z-firefox.zip、youtweak-X.Y.Z-sources.zip。
3. 工作流直接调用 [浏览器送审](../../.github/workflows/publish-stores.yml) 和 [Apple 送审](apple.md)。浏览器三家独立下载本次附件，核对 GitHub SHA-256 和大小。Chrome 查询线上及待审版本，Firefox 查询开发者可见版本。Edge 按同一提交和标签的成功任务去重，无法覆盖手动送审或接口已接受但任务超时的情形。
   Firefox 正式送审时，包验证通过后先同步 [AMO 各语言名称和摘要](webstore_update.md#firefox-amo)，再用 `package.json` 的 `license` 创建新版本。名称和摘要会立即生效，即使随后创建版本失败也会保留。只读检查和草稿上传均跳过线上文案写入。长描述和截图仍单独更新。
4. Apple 工作流按标签和提交 SHA 查找已有的 Xcode Cloud 构建，缺少时请求创建，再等待构建成功，检查双端构建有效及出口合规状态。若仍有旧版在排队或审核，仅按 [Apple 替换条件](apple.md#自动送审日志与恢复) 自动撤旧，重新排队。随后关联构建、填写更新说明、提交审核。审核通过后自动发布。
5. Xcode Cloud 归档时为应用副本签名并制作 DMG。Ubuntu 分别处理未签名 IPA 和 DMG 公证、上传。检查两个附件的 SHA-256 及 Apple 公证结果。任一附件失败只补对应平台，按 [Apple 下载附件与恢复](apple.md#apple-下载附件与恢复) 操作，不为补附件重复送审。
6. 用 `gh run watch <运行编号> --exit-status` 观察结果，核对 Release 附件及五个目标的实际状态。报告 Release URL、运行链接和失败项。审核完成前不能声称已经上架。

## 可选的云端只读演练

在 main 的版本号仍对应最新正式 Release、Apple 双端已绑定同一次 Xcode Cloud 构建时运行。先征得临时开放环境权限的明确授权。不要推送标签。

1. 从已核对的远端 main 提交创建唯一的 `ci/rehearsal-<编号>` 分支。仅在 crx-signing、chrome-release、edge-release、firefox-release、apple-release 五个环境添加这一个精确分支名，保留原有标签规则，记录新增规则 ID。
2. 执行 `gh workflow run rehearsal.yml --ref ci/rehearsal-<编号>`，核对运行的 SHA。检查打包、选择商店、三家商店和 Apple 共六个任务，跳过的任务不能算通过。
3. 无论成功、失败或取消，运行结束后按 ID 删除本次新增的规则，核对所有环境已恢复原状，删除本次临时分支。

演练与正式发布共用打包和签名步骤。新包只在运行器中验签和检查，商店任务下载同版本已发布附件核对摘要并只读查询。Apple 使用 `--replay` 回查已关联的构建。演练不验证新标签触发、实际上传、送审权限和审核结果。Edge 探测返回 404 仅说明没有收到明确的认证错误。

## 失败恢复

先查看 `gh run view <运行编号> --log-failed`，到相应商店确认状态。不要重建 Release 或撤回审核。已存在 Release 时只重试未成功的平台。Edge 提交超时尤其需要人工确认。历史 3.0.0 不重跑，旧标签使用当时的工作流。

```sh
# 已发布新版本的单店只读预检，stores 也支持逗号分隔
gh workflow run publish-stores.yml --ref vX.Y.Z -f stores=edge -f dry_run=true
# 已确认该版本尚未送审且授权重试
gh workflow run publish-stores.yml --ref vX.Y.Z -f stores=edge -f dry_run=false
```

手动运行默认只读。仅上传草稿需同时传 dry_run=false 和 draft=true。Apple 的重试见 [Apple 发布流程](apple.md)。

## 凭据

只使用限制到 v* 标签的 GitHub Environments。限制可创建标签及修改工作流的人员。不要把密钥写入日志、仓库、附件或 Gist。

| 环境 | Secrets |
| --- | --- |
| crx-signing | CHROME_PRIVATE_KEY_PEM |
| chrome-release | CHROME_PUBLISHER_ID、CHROME_SERVICE_ACCOUNT_JSON |
| edge-release | EDGE_PRODUCT_ID、EDGE_CLIENT_ID、EDGE_API_KEY |
| firefox-release | FIREFOX_JWT_ISSUER、FIREFOX_JWT_SECRET |
| apple-release | ASC_ISSUER_ID、ASC_KEY_ID、ASC_PRIVATE_KEY_BASE64 |

更换 CRX 签名密钥会影响本地签名身份，需同时核对 build/store/artifact.ts 中固定的签名公钥指纹。Google 服务账号密钥只用于商店接口认证。

## 商店审核通知（可选）

`.github/workflows/store-monitor.yml` 仅接受 `workflow_dispatch`。创建正式 Release 后，发布工作流立即触发一次检查。后续每 10 分钟的轮询由 Cloudflare Worker 触发。只跟踪最新正式版本，发布下一个正式版本后停止跟踪旧版。

定时检查成功后，独立的 `cleanup` 任务使用 `actions: write` 清理本工作流在 main 上更早的定时运行记录。保留本次运行和最近三次失败，删除更早的成功记录和超出保留数量的失败记录及其日志。手动触发（含发布流程触发）、取消、跳过、尚未完成的记录和其他工作流不受影响。Telegram 消息 ID 和通知状态保存在提交状态中，清理运行记录不会重置通知。

- Chrome 使用服务账号调用 fetchStatus，匹配 crxVersion 后区分 STAGED（通过待发布）和 PUBLISHED（公开上架）。
- Firefox 使用 JWT 查询 AMO 最近 50 个 listed 版本，仅在目标版本未禁用且 file.status 为 public 时通知通过。
- Edge 的 [发布 API](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/addons-api-reference) 返回的是操作状态，Succeeded 可能仍在审核。仅当美国商店详情中的扩展 ID 和公开版本均匹配时通知已上架。详情接口可能变化，无法据此判断审核中或拒审。
- iOS 和 macOS 按版本号和平台分别查 App Store Connect，待发布、正在分发或可供分发时通知审核通过。

Chrome 和 Edge 从对应标签和提交上首次成功的正式送审任务结束时计时，重跑不重置起点。Edge 在送审成功且商店仍为旧版时显示 Pending，仅表示等待新版上架。Apple 取各平台该版本最近一次提交审核的时间。Firefox 使用 AMO 的文件创建和审核时间。

正式监控首次确认 Chrome、Edge 或 Apple 通过或上架时，在该提交上记录 `store-approved/vX.Y.Z/平台`，用创建时间固定耗时。这个时间包含轮询延迟，首次启用时可能晚于实际通过时间。只读预览不创建记录。时间缺失或不足 10 分钟不显示，满 10 分钟按 `10m`、`3h1m`、`1d3h1m` 显示。

1. 创建仅允许 main 分支的 `store-monitor` 环境。设置 `TG_TOKEN`、公告频道 `TG_CHANNEL_ID`、逐平台通知频道 `TG_ALERT_CHAT_ID`、`CHROME_PUBLISHER_ID`、`CHROME_SERVICE_ACCOUNT_JSON`、`FIREFOX_JWT_ISSUER`、`FIREFOX_JWT_SECRET` 和 Apple 营销密钥对应的 `ASC_ISSUER_ID`、`ASC_KEY_ID`、`ASC_PRIVATE_KEY_BASE64`。脚本只查询商店，Chrome 和 Firefox 的凭据本身可能有发布权限。无需 Edge 或 CRX 签名密钥。
2. 设置仓库级 Actions 变量 `STORE_MONITOR_ENABLED=true` 开启。手动运行默认仅检查，勾选 notify 才正式发消息。定时运行自动发消息。首次运行也会通知最新版本已通过的平台。
3. 在版本提交的 GitHub 状态中，`store-channel/vX.Y.Z` 保存公告编号和 active 或 final，`store-notified/vX.Y.Z/平台` 保存通知编号。首次发送前写入 sending。若发送结果不明，后续运行停止重发该条，需核对频道记录并补齐回执。商店查询暂时失败时保留原公告，其他平台照常通知。

两个频道都要允许 Bot 发布，公告频道还要允许编辑。主频道按版本发布一条三语公告，后续用原消息编号更新状态和耗时。通知频道每个平台审核通过时各发一条，最多五条。全部上架且五条通知均确认后，停止该版本的商店查询。

编辑已有公告遇到网络错误或 HTTP 5xx 时，依次等待 2、5、10 秒再试。Telegram 明确返回 429 和有效的 `retry_after` 时，按指定秒数等待，这是新建公告和单独通知唯一允许自动重试的情况。每条消息最多重试 3 次，累计等待不超过 120 秒。超过限制时报告失败，新消息保留 `sending` 回执。排查时查看方法名、HTTP 状态和网络错误代码，避免输出含 Bot Token 的请求地址、原始异常或响应正文。

新版正式公告发出后，检查上一正式版的公告。已完成或已被替代的公告不改。对仍在跟踪的旧版，最后一次核对商店状态和历史通过记录。没有平台通过时，用指向新版 Release 的英文提示替换安装表格。已有平台通过时，保留通过平台的链接和状态，其他行改为 Cancelled，去掉链接和耗时。Cancelled 仅表示该版本停止跟踪，不会撤销商店审核或向通知频道发送取消消息。

编辑成功后，旧版的 `store-channel/vX.Y.Z` 标为 superseded，新版的 `store-previous/vX.Y.Z` 记录已处理的旧版标签。查询失败时保留原公告，下次运行重试。

本地执行 `node build/store/monitor.mjs` 只读检查，使用 `.secret/stores.json`、Chrome 服务账号文件、`.secret/apple.json` 和对应的 p8。加 `--test` 会读取 `.secret/telegram.json` 的 token、chatId，发送一条五端汇总测试消息，不写 GitHub 状态。不要提交密钥或在日志中输出 Bot URL。

### Cloudflare 定时触发

`build/store/cron/worker.mjs` 每小时第 8、18、28、38、48、58 分钟通过 GitHub `workflow_dispatch` 触发 main 的 `store-monitor.yml`，传入 `notify=true` 和 `cloudflare=true`。Worker 仅有定时入口，商店凭据和 Telegram Token 仍留在 GitHub。发布工作流和人工操作都不要勾选 cloudflare，以免运行记录被当作定时检查清理。

本地验证无需登录，不会发消息或部署。

```sh
wrangler deploy --config build/store/cron/wrangler.toml --dry-run
npx --no-install tsx --test test/storeMonitor.test.ts
```

正式切换时按顺序操作。

1. 在 [GitHub](https://github.com/settings/personal-access-tokens/new) 创建仅选中 xlch88/YouTweak 的 fine-grained PAT，授予 Actions 读写权限。这个权限覆盖仓库的所有工作流。设置到期提醒，续期时重新执行 secret put。不要使用本机 gh 登录令牌。
2. 本地执行 `wrangler login` 在浏览器授权 Cloudflare，无需另建 Cloudflare API Token。确认账号和 Worker 名称后，在 Wrangler 的交互提示中输入 GitHub 令牌。若首次创建 Worker 时提示创建占位脚本，确认名称后再继续。

```sh
wrangler whoami
wrangler secret put GITHUB_DISPATCH_TOKEN --config build/store/cron/wrangler.toml
```

3. 将移除 `on.schedule` 并支持 cloudflare 输入的工作流推送到 main，保持工作流启用。随后立即部署 Worker，避免两个定时器并行。切换期间可以用 `gh workflow run store-monitor.yml --ref main -f notify=true` 补跑。

```sh
wrangler deploy --config build/store/cron/wrangler.toml
```

4. 等待 [Cron Trigger 生效](https://developers.cloudflare.com/workers/configuration/cron-triggers/)（最多约 15 分钟），在下一计划时间查看 Actions 中名为 `Store review monitor (Cloudflare cron)` 的运行，确认 check 和 cleanup 成功。Worker 成功只代表 GitHub 已接受请求。
5. 回退时先将 Worker 的 `crons` 改成空数组并重新部署，再恢复 GitHub 定时配置及原有的 schedule 通知和清理条件。
