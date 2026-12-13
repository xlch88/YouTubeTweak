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

## 首次接入 Xcode Cloud

1. 在 Mac 用 Xcode 打开工程，先检查已有工作流和 GitHub 授权。确认 Apple 开发团队和两个 Bundle ID 都正确。已有可用工作流时可以从 App Store Connect 管理。
2. 首轮手动选择包含本次改动的提交。使用 Release、共享 Scheme 和两项 Archive，分别选择 iOS 和 macOS，Deployment Preparation 选择 TestFlight and App Store。先确认云端下一个构建号高于 App Store Connect 对应平台已使用的构建号。
3. 检查两个归档的构建日志、主应用和扩展版本、符号校验及 App Store Connect 处理结果。分别在 iPad 与 Mac 安装测试并启用 Safari 扩展。验证通过后再按需配置版本标签触发，避免普通提交反复构建。
4. 选择对应平台的构建版本，核对商店资料、截图和更新说明。提交审核及正式发布需要单独授权。

## 云端执行顺序

- [ci_post_clone.sh](../../apple-app/ci_scripts/ci_post_clone.sh) 优先使用 Node 24，必要时通过 Homebrew 准备。使用 npm 官方源和锁文件安装依赖，再运行预检。在一次性云端检出中用生成的配置替换本地构建路径，将本地工作区设置移出工程，让 Xcode 管理归档目录和签名。
- 扩展的 Copy Web Extension Dist 阶段识别 `YTTWEAK_CLOUD=YES`，直接复制预检完成的正式版资源。云端无需开发服务器、远程桌面、登录密码或个人钥匙串。无需另加重复的 pre-build 命令。
- [ci_post_xcodebuild.sh](../../apple-app/ci_scripts/ci_post_xcodebuild.sh) 仅在 Archive 成功后检查归档，核对扩展清单、两个 Info.plist 的版本以及两个可执行文件与 dSYM 的 UUID。失败时先处理日志中的第一个错误。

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
