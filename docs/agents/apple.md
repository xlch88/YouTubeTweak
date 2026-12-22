# YouTweak 的 Apple 构建与发布

工程在 `apple-app/YouTweakExtension.xcodeproj`，共享 Scheme 是 `YouTweak`。当前 iOS Target 仅面向 iPad，另一个平台是 macOS。宿主和 Safari 扩展分别使用 `com.yttweak.appleapp`、`com.yttweak.appleapp.Extension`，都采用自动签名。

## Windows 和 macOS 预检

在仓库根目录使用 Node.js 24。全新检出先执行 `npm ci --include=dev`，它会重新安装当前目录的依赖。已有开发环境可直接运行下面的命令。

```sh
npm run compile
npm test
npm run apple:prepare
```

最后一条命令生成两个 AppIcon 目录的 PNG，执行一次 `build:safari`，核对 MV2 清单、版本、品牌、弹窗、后台、内容脚本、图标和默认语言文件。输出在 `.output/safari-mv2`、`.output/*-safari.zip` 和 `.output/apple-cloud.xcconfig`。ZIP 只包含 Web 扩展资源，App Store Connect 需要 Xcode 归档。

版本来自 `package.json`。本地 `build/apple.ts` 沿用原构建号算法并通过 xcodebuild 参数传值，直接用 Xcode 打开工程时使用 `apple-app/Build.xcconfig` 的本地默认值。云端使用 `CI_BUILD_NUMBER` 和 `CI_COMMIT`。如需在 Windows 模拟云端，给单次进程传入正整数构建号和完整 Git 提交哈希。不要在日常检出中直接执行云端钩子。

## Xcode Cloud 正式构建

**准备 24 种更新说明 → 推送新标签 → GitHub Actions 打包并发布正式 Release → 核对四个附件 → 触发 Xcode Cloud 构建并自动送审 → 双端审核通过后分别自动发布。** 已有标签上新建 GitHub Release 不会再次推送标签。`npm run pushstore` 只负责浏览器商店。

Xcode Cloud 的 `Default` 工作流应关闭自动标签触发，保留以 `v` 开头的手动标签条件。GitHub 的 Apple 任务在正式 Release 发布后通过 App Store Connect API 启动匹配标签的构建。重试先按标签和 SHA 查找已有构建，避免重复启动。只读演练不会启动构建。标签已发布时不要移动标签，修复合入主分支后手动构建即可。

iOS 和 macOS 的分发准备均选 `App Store Connect`，无需先分发给测试员。宿主的 `Info.plist` 按当前加密声明设置了 `ITSAppUsesNonExemptEncryption=false`，变更加密实现或相关依赖时重新核对声明。

1. 检查 GitHub 授权、Apple 开发团队、工程路径、共享 Scheme 和两个 Bundle ID。
2. 确认云端下一个构建号高于对应平台已使用的构建号。自动和手动触发二选一。
3. 检查两个归档的构建日志、主应用和扩展版本、符号校验及 App Store Connect 处理结果。
4. 自动送审只接受与发布标签和提交哈希同时匹配的构建。手动从 main 构建时使用下文的人工送审流程。

## 日常自动送审

1. 执行 [release.md](release.md) 时，先依据本次变更准备 `build/store/apple-notes.json`，再打标签。可运行 `node build/store/apple-release.mjs --tag vX.Y.Z --check` 离线校验。工作流只读取标签内已有的译文，缺译、重复译文、版本不符会中止。直接在 GitHub 网页发布时也需提前将此文件合入 main。
2. 标签工作流创建正式 Release 后直接调用 [apple-release.yml](../../.github/workflows/apple-release.yml)。它也支持人工发布正式 Release 的 published 事件，校验稳定版标签、已发布状态和 main 提交历史。[送审脚本](../../build/store/apple-release.mjs) 在 Xcode Cloud 尚未同步标签时每隔 30 秒重试一次，最多重试 20 次。等待期间若已有同一标签和提交的构建，直接复用。发现多个同名有效标签时立即停止。随后轮询 Default 工作流及双端构建处理，等待预算为 90 分钟。构建失败、重建关系不明确或加密合规需要人工确认时停止。
3. 脚本创建或复用对应版本，绑定构建，检查继承的本地化，逐语言写入并核对 `whatsNew`，设置 `AFTER_APPROVAL`。不修改截图、描述、关键词、推广文本、销售地区或审核联系人。双端草稿都核对后依次提交，已送审或已发布的平台会跳过。两次提交互相独立，一端成功后另一端仍可能失败。
4. 标签发布用 `gh run list --workflow release.yml`，单独送审用 `gh run list --workflow apple-release.yml`，再用 `gh run view <运行编号> --log-failed` 定位失败。先到 App Store Connect 查看两端状态。对于处理延迟等可恢复问题，重新运行失败任务，或使用 `gh workflow run apple-release.yml --ref vX.Y.Z` 针对原正式标签重试。不要撤销已成功的审核。标签内说明有误时使用人工流程，重跑无法取得 main 的后续修改。

凭据分开管理。GitHub 的 `apple-release` 环境只允许 `v*` 标签，包含 `ASC_ISSUER_ID`、`ASC_KEY_ID`、`ASC_PRIVATE_KEY_BASE64`（PKCS#8 DER 的单行 Base64）。团队 App 管理密钥适用于团队全部 App，限制标签创建权限，轮换时同步更新环境。不要输出凭据。项目本地的 `.secret/apple-release.json` 和对应 `.p8` 用于只读查询，去掉 `--check` 即可查看双端计划。写操作只在受限标签工作流执行。

首次发布、新增语言或改图时，先准备双端草稿和素材，完成后再发布 GitHub Release。以下流程也可在自动化中断时用于人工处理。

### 自动送审日志与恢复

- 新正式标签可替换同平台仍在排队或审核的较低版本。先核对双端云构建、出口合规和待撤版本的本地化，再确认每份审核只含对应旧版本。撤回会重置排队时间。等待旧审核结束、版本回到 DEVELOPER_REJECTED 后复用该版本记录和截图，改版本号、关联新构建、更新说明并重新送审。已上线版本走正常升级。遇到多项目、无关草稿、撤回超时或部分写入时先人工核对。只读预检和演练不会撤审。

- 日志按标签、构建号、阶段和平台显示进度。构建详情 API 链接需要认证。浏览器地址含团队标识，请在本地项目中执行日志里的 `node build/store/apple-release.mjs --build-url <构建 UUID>`，使用本地 App 管理凭据获得网页链接。
- 同标签和提交有多条记录时，首条必须由 API 手动触发（MANUAL）或由旧流程的 Git 标签触发（GIT_REF_CHANGE）。只有前一次已失败、出错或取消，且下一次明确标为 `MANUAL_REBUILD`、构建号更高、创建时间不早于前一次完成时间，才接受最后一次。多个成功记录、并发构建或信息缺失时停止。失败后先在 Xcode Cloud 重建，再重跑送审任务。
- Apple API 读取遇到临时网络错误或 HTTP 408、429、500、502、503、504 时最多重试三次，分别至少等待 2、4、8 秒。遵守 Retry-After，单次要求超过 120 秒时停止，稍后重试。写请求不自动重发。
- 送审后如果版本仍为待提交状态，每 5 秒回读一次，最多追加 12 次。确认超时或写请求结果不明时，先去后台核对状态，避免重复提交。

## 云端执行顺序

- [ci_post_clone.sh](../../apple-app/ci_scripts/ci_post_clone.sh) 优先使用 Node 24，必要时通过 Homebrew 准备。使用 npm 官方源和锁文件安装依赖，再运行预检。在一次性云端检出中用生成的配置替换本地构建路径，将本地工作区设置移出工程，让 Xcode 管理归档目录和签名。
- 扩展的 Copy Web Extension Dist 阶段识别 `YTTWEAK_CLOUD=YES`，直接复制预检完成的正式版资源。云端无需开发服务器、远程桌面、登录密码或个人钥匙串。无需另加重复的 pre-build 命令。
- [ci_pre_xcodebuild.sh](../../apple-app/ci_scripts/ci_pre_xcodebuild.sh) 只在 Default 或 DMG Recovery 的 macOS 版本标签构建中准备临时钥匙串。导入 Developer ID Application 和 Apple G2 公开中间证书，检查证书链和团队。准备限时 180 秒，失败后仍继续归档。
- Xcode Scheme 的 [Archive Post-action](../../apple-app/ci_scripts/archive-dmg.sh) 只处理应用副本，依次签名扩展、应用和 DMG，验证后把镜像、提交、构建号、标签和 SHA-256 放在归档的 `CustomArtifacts/` 下。限时 240 秒，失败时输出警告。不要将此步骤移到云端归档后脚本，此时 Apple 可能已保存归档。
- [ci_post_xcodebuild.sh](../../apple-app/ci_scripts/ci_post_xcodebuild.sh) 在 Archive 成功后严格核对原始扩展清单、两个 Info.plist 的版本和两个可执行文件与 dSYM 的 UUID。原始应用验证失败必须中止。附加 DMG 的检查只产生警告。

## Apple 下载附件与恢复

`APPLE_DISTRIBUTION_ENABLED=true` 启用 [Apple Release downloads](../../.github/workflows/apple-distribution.yml)。标签流水线发布正式 Release 且 Apple 送审任务结束后，用两个独立的 Ubuntu 任务处理附件。即使送审接口失败也可复用成功的归档。iOS 从商店导出包生成未签名 IPA。macOS 校验 Archive 来源和镜像摘要，使用 [Notary API](https://developer.apple.com/documentation/notaryapi/submitting-software-for-notarization-over-the-web) 异步公证。上传到 Apple 后发布附件，审核监控继续查询最终结果，不额外装订票据。

- Xcode Cloud 的 `Default` 和 `DMG Recovery` 均需将 `DEVELOPER_ID_P12_BASE64` 和 `DEVELOPER_ID_P12_PASSWORD` 设为 Secret。只在可信提交上运行，不为拉取请求或任意分支开启。换证时同步两处，若签发机构改变还需更新中间证书。安装 npm 依赖前脚本会清除签名变量。
- GitHub 的 `apple-distribution` 环境仅允许版本标签，使用 `ASC_ISSUER_ID`、`ASC_KEY_ID` 和 `ASC_PRIVATE_KEY_BASE64` 访问 Apple 构建及公证接口，无需 P12。附件失败会使对应任务标红，不撤审、不自动重跑送审。
- Apple 下载和同一公证的文件上传最多各尝试四次。GitHub 上传最多三次，每次先回读附件，同名同摘要则跳过。遇到不完整附件或摘要冲突先人工核对，不自动覆盖或删除。

### 只补失败平台

选用原正式标签和下面对应的一条命令，不重跑整个发布任务。适用于包含新工作流的标签。单独从网页发布或单独重跑送审后也可用此入口补附件。

```powershell
gh workflow run apple-distribution.yml --ref vX.Y.Z -f platform=iOS
gh workflow run apple-distribution.yml --ref vX.Y.Z -f platform=macOS
```

### 缺少 DMG 或归档已过期

查看 Xcode Cloud 准备和归档日志，修正证书或网络问题。在 Xcode Cloud 手动运行 **DMG Recovery**，选择原标签。该工作流仅归档 macOS，分发准备为无，没有后续操作。不要重建已成功的 Default。恢复成功后将 Apple 构建 UUID 传给附件工作流。后续重试继续传入同一 UUID，避免重新签名导致摘要变化。脚本核对产品、恢复工作流 ID、标签、提交、构建号和摘要。若原标签内脚本有误，重建不会取得 main 后续修复。

```powershell
gh workflow run apple-distribution.yml --ref vX.Y.Z -f platform=macOS -f recovery_run=<恢复构建UUID>
```

### 公证结果不明

查看标签提交的 `store-notary/vX.Y.Z` 状态。创建前记录 pending 与摘要，取得编号后更新 pending，上传确认后记录 success、编号和摘要。success 仅表示上传确认，最终通过以 Apple 的 Accepted 为准。

普通重试优先查询原编号，复用已确认的上传，Apple 已接受时补写回执。创建或上传结果不明则停止。先核对 Apple 的公证历史及日志，只有确认上次未完成且需要重新提交时，才在对应的 macOS 命令追加 `-f retry_digest=<完整SHA256>`。仅新手动运行的首次尝试接受此确认，不能绕过摘要冲突或 Apple 明确拒绝。Apple 拒绝时先查公证日志并修复原因。

## 通过 API 更新商店素材

在 [App Store Connect](https://appstoreconnect.apple.com/apps/6788401713/distribution) 分别创建与 package.json 同版本的 iOS 和 macOS 草稿。先核对英语（美国）的支持网址和营销网址，新建本地化会沿用这两个字段。使用营销角色团队密钥，凭据只放在 Git 忽略的 `.secret/apple.json`（字段为 `issuer`、`keyId`）和 `.secret/AuthKey_<keyId>.p8`。私钥只能下载一次，请妥善备份。脚本固定操作 YouTweak（6788401713），无需浏览器。

按 [商店素材生成流程](webstore.md) 准备当前版本的 Safari 构建、文案和截图。生成截图时使用用户提供的 CDP 端口和已打开的视频，运行 `npm run store:images -- --port=$cdpPort --video=$videoId --platform=apple`。检查两套截图中的品牌、文字裁切和界面语言。生成目录不入库，换机器后需要重新准备。

在 `.output/web-store-info/apple/` 下准备 `descriptions/en-US.txt` 和对应平台目录 `ipados/en-US/`、`macos/en-US/` 中的 1.png 至 5.png。iPad 横屏 2752 × 2064，Mac 2560 × 1600，均为不带透明通道的 PNG。可选的 notes-en-US.json 包含字符串字段 `whatsNew` 和 `promotionalText`。每次发布重新编写，省略 --notes 时不改这两个字段。

```sh
node build/store/apple.mjs --platform ipados --locale en-US --notes .output/web-store-info/apple/notes-en-US.json
node build/store/apple.mjs --platform macos --locale en-US --notes .output/web-store-info/apple/notes-en-US.json
```

默认只读。检查图片、版本和语言后，在对应命令末尾添加 `--apply`。以上命令每次只处理一个平台的一种语言。notes 文件还支持 `keywords`（最多 100 字节）。新建本地化时加 `--create`，同时提供完整的更新说明和关键词。旁遮普语用 `pa-IN` 文案和 `pa-PK` 截图，跳过 Apple 暂不支持的 `fa-IR`。

双端草稿的截图都就绪后，运行 `node build/store/apple.mjs --extras` 检查语言数量和页首图标识。加 `--apply` 同步 `build/store/apple-subtitles.json` 中的副标题和 `build/store/apple-creative.svg` 生成的品牌页首。搜索结果沿用已有截图。替换已有创意素材时，核对旧图后追加 `--replace-creative <旧图的 referenceName>`，遇到其他素材时脚本停止。

脚本在 backups 中备份文字和截图引用，复用相同内容的图片，校验新图及文案后移除该规格的旧截图引用，保留素材库原图。失败时可能已写入部分内容，先核对状态再重跑。脚本不提交审核。

## 批量更新与人工送审

只改发布说明时也要先确认本地描述和截图是预期版本，脚本会同时同步这些素材。以下 PowerShell 示例按截图配置遍历语言，先只读检查。核对无误后将 `$write` 改为 `$true` 重新运行。只在需要创建缺失语言时使用 `--create`。

```powershell
$write = $false
$locales = (Get-Content -Raw -Encoding utf8 build/store/screenshots.json | ConvertFrom-Json).locales.PSObject.Properties.Name
foreach ($locale in $locales) {
    if ($locale -eq 'fa-IR') { continue }
    if ($locale -eq 'pa-PK') { $locale = 'pa-IN' }
    foreach ($platform in 'ipados', 'macos') {
        $flags = @('--platform', $platform, '--locale', $locale, '--notes', ".output/web-store-info/apple/notes-$locale.json", '--create')
        if ($write) { $flags += '--apply' }
        node build/store/apple.mjs @flags
        if ($LASTEXITCODE -ne 0) { throw "Apple $platform $locale" }
    }
}
```

1. 完成上述同步后，按上一节单独运行 `--extras` 预检和写入。两端都要保持可编辑，先送审一端会阻止这一步。
2. 在「标题和搜索结果」检查页首的 YouTweak 字标及安全区域。「搜索结果」应显示尚未添加素材，按 [Apple 展示规则](https://developer.apple.com/app-store/asset-best-practices/) 让商店使用已有截图。在「App 预览和截屏」核对每种语言的五张图。切换简繁中文不需要更改销售地区。
3. 逐个平台确认版本、构建号、加密声明、审核联系信息、更新说明和发布方式。沿用本次策略时选择「自动发布此版本」，保留现有评分。若构建仍在处理或缺少合规信息，先解决再送审。
4. 点击「添加以供审核」，检查新增本地化提示，在「草稿提交」内再次核对平台和构建号，再点击「提交以供审核」。确认进入「正在等待审核」后切换另一平台，必要时刷新页面重新打开草稿。「可供审核」仍需提交。
5. 分别运行上面的两条英语命令（不加 `--apply`），核对输出的版本、审核状态和发布方式。刚送审时应为 `WAITING_FOR_REVIEW` 和 `AFTER_APPROVAL`。审核通过后再检查两端是否可分发。

审核期间若截图被锁定，默认留到下一版。确需本版替换时，先取得撤回授权，确认受影响的平台回到可编辑状态后再同步并重新送审。`DEVELOPER_REJECTED` 表示开发者撤回，重新送审会重新排队。自动化使用 App 管理密钥调用 [送审 API](https://developer.apple.com/documentation/appstoreconnectapi/review-submissions)，营销密钥只用于商店资料，网页送审需要[相应权限](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app)。

### 3.0.0 发布记录

双端使用构建 3003，分别提交审核，设置为通过后自动发布。25 种项目语言中有 24 种可用于本次商店本地化，共 48 个页面、240 张截图。波斯语仅保留本地素材。旁遮普语文案用古木基文，扩展截图用沙木基文，后续更新时复核。构建号和语言数量仅作本次记录。

## 故障排查

| 现象                   | 检查项                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| 没有执行钩子           | 确认工作流选择正确工程和提交，`git ls-files -s apple-app/ci_scripts` 应显示两个 100755 文件，使用 LF 换行 |
| npm 安装失败           | 检查 Node 24、锁文件、npm 官方源连接以及 sharp 的 macOS 可选依赖，保留 devDependencies                    |
| 找不到 manifest 或图标 | 先检查 post-clone 日志的 apple:prepare，确认源码中有 logo_apple.svg、public.pem 和 AppIcon 清单           |
| 版本错误或构建号重复   | 核对生成的配置、CI_BUILD_NUMBER 和工作流下一构建号，确保主程序和扩展没有单独覆盖版本                      |
| 缺少 dSYM              | 核对 Release 的 dwarf-with-dsym、归档路径及本地目录覆盖是否已移除。不要复制其他构建的调试符号             |
| 签名失败               | 在开发者后台确认团队权限、协议、标识符与能力，检查两项自动签名。不要把本地证书或密码提交到 Git            |

本地开发仍可运行 `npm run dev:ios`、`npm run dev:mac`，本地归档仍用 `npm run build:ios` 和 `npm run build:mac`。这几条命令仅供 macOS 使用。

参考 Apple 的[自定义构建脚本](https://developer.apple.com/documentation/xcode/writing-custom-build-scripts)、[环境变量](https://developer.apple.com/documentation/xcode/environment-variable-reference)和[工作流操作](https://developer.apple.com/documentation/xcode/configuring-your-xcode-cloud-workflow-s-actions)。
