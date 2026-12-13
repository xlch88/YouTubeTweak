# 发布正式版本

一次发布只推送一个新的稳定版标签。推送后 [release.yml](../../.github/workflows/release.yml) 自动构建并公开 GitHub Release，随后调用浏览器和 Apple 工作流，提交 Chrome、Edge、Firefox、iOS 和 macOS。Apple 审核通过后自动发布。执行前确认用户授权发布和送审。只做预检时不要推送标签。

## 发布前

- 核对 package.json、changelog.json 和 CHANGELOG.md、docs/zh-cn/CHANGELOG.md、docs/ja/CHANGELOG.md 的最新版本。必须一致，格式为 X.Y.Z。不要猜版本或擅改 changelog。
- 用 `gh release view --json tagName` 检查最新正式版。目标版本必须更高。用 `git ls-remote --tags origin refs/tags/vX.Y.Z` 和 `git tag --list vX.Y.Z` 确认远端和本地均无此标签。查询失败、版本不符或已经发布时停止。不要覆盖、移动或删除已有标签和 Release。
- 核对本次打包范围，不提交本地凭据、编辑器配置和生成目录。浏览器商店宣传资料按需另行更新，见 [商店资料](webstore_update.md)。

## 打标签前准备 Apple 更新说明

1. 根据本次 changelog 和 Safari 构建实际支持的功能，编写简短的用户可读更新说明。省略浏览器商店专属改动、内部实现、链接和 YouTube 品牌。不要改写 GitHub Release 使用的原始 changelog。
2. 将更新说明翻译成 [Apple 副标题配置](../../build/store/apple-subtitles.json) 中的全部 24 种语言，覆盖 [apple-notes.json](../../build/store/apple-notes.json) 中的 `notes`，同时写入不带 v 的 `version`。简繁中文分别本地化，pa-IN 使用古木基文。逐条核对本次内容，禁止复制旧版、用英文填充其他语言或保留占位符。已准备好的当前版本只需核对。
3. 运行 `node build/store/apple-release.mjs --tag vX.Y.Z --check`（替换实际版本）。校验失败先修复。确认 package.json、更新说明和发布源码已在远端 main 的目标提交中，再创建标签。若需要提交，仅提交本次说明，勿夹带其他改动。没有推送权限时停止。已有标签内容不符时停止，不移动标签。

## 可选的云端只读演练

在 main 的版本号仍对应最新正式 Release、Apple 双端已绑定同一次 Xcode Cloud 构建时运行。先征得临时开放环境权限的明确授权。不要推送标签。

1. 从已核对的远端 main 提交创建唯一的 `ci/rehearsal-<编号>` 分支。仅在 crx-signing、chrome-release、edge-release、firefox-release、apple-release 五个环境添加这一个精确分支名，保留原有标签规则，记录新增规则 ID。
2. 执行 `gh workflow run rehearsal.yml --ref ci/rehearsal-<编号>`，核对运行的 SHA。检查打包、选择商店、三家商店和 Apple 共六个任务，跳过的任务不能算通过。
3. 无论成功、失败或取消，运行结束后按 ID 删除本次新增的规则，核对所有环境已恢复原状，删除本次临时分支。

演练与正式发布共用打包和签名步骤。新包只在运行器中验签和检查，商店任务下载同版本已发布附件核对摘要并只读查询。Apple 使用 `--replay` 回查已关联的构建。演练不验证新标签触发、实际上传、送审权限和审核结果。Edge 探测返回 404 仅说明没有收到明确的认证错误。

## 发布

在仓库根目录运行。将示例版本替换为实际版本，逐条检查退出码，遇到错误立即停止。确认准备好的版本提交已经合入远端 main，并核对即将发布的版本、提交哈希和文件名。不要另行运行 gh release create 或 npm run pushstore。

```powershell
$tag = 'vX.Y.Z'
node build/store/release.ts $tag
git fetch origin main
git log -1 --oneline origin/main
git tag $tag origin/main
git push origin "refs/tags/$tag"
gh run list --workflow release.yml --event push
```

检查 .output/release.md。脚本保留英文最新章节的版本标题，依次追加中文、日文正文和 [固定尾部](../../build/store/release-footer.md)，使用水平线分隔。只允许出现一次版本标题。

## 云端执行与验证

1. GitHub 在 Node 24 下按锁文件安装依赖，执行测试和类型检查，生成 Chrome、Edge、Firefox 扩展和 Firefox 源码包。源码归档完成后才将签名密钥临时写入运行器的临时目录，签名步骤结束即清理。
2. 校验包内版本、ZIP 校验和、敏感文件、PEM 私钥、CRX3 签名、本地签名公钥指纹和商店扩展 ID，通过后才发布正式 Latest Release。附件名为 youtube-tweak-X.Y.Z-chrome.crx、youtube-tweak-X.Y.Z-edge.zip、youtube-tweak-X.Y.Z-firefox.zip、youtube-tweak-X.Y.Z-sources.zip。
3. 工作流直接调用 [浏览器送审](../../.github/workflows/publish-stores.yml) 和 [Apple 送审](apple.md)。浏览器三家独立下载本次附件，核对 GitHub SHA-256 和大小。Chrome 查询线上及待审版本，Firefox 查询开发者可见版本。Edge 按同一提交和标签的成功任务去重，无法覆盖手动送审或接口已接受但任务超时的情形。
4. 用 `gh run watch <运行编号> --exit-status` 观察结果，核对 Release 附件及五个目标的实际状态。报告 Release URL、运行链接和失败项。审核完成前不能声称已经上架。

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
