# 手动发布 npm 包

将本变更合入 `main` 后，在 Actions → **Publish npm package** → Run workflow 操作。
GitHub 的 **Use workflow from** 始终选择 `main`；源码分支由下面的 `branch` 输入指定。

先在仓库 Settings → Secrets and variables → Actions 中配置 `NPM_TOKEN`：
使用对目标包有发布权限、允许自动化发布的 npm granular access token，并根据 npm 的 2FA 策略配置发布权限。
凭据只传给最终发布步骤。workflow 不会创建 Git 提交、Git tag 或 GitHub Release。

| 输入 | beta | 正式版 |
| --- | --- | --- |
| `channel` | `beta` | `release` |
| `branch` | 任意已推送分支，例如 `feature/button` | 只能为 `main` |
| `package` | npm 包名，默认 `tuya-panel-kit` | 同左 |
| `version` | 留空自动计算，或填写 `X.Y.Z-beta.N` | 必填 `X.Y.Z`，必须大于 npm 已有最高正式版本 |

仓库采用 Lerna independent 版本模式，因此每次只发布所选包；如需发布多个包，分别运行。
会先构建所选包及工作区依赖，但不会修改依赖声明、不会同时发布依赖包。
如果依赖子包也有需要发布的改动，先发布依赖子包，再在源码中更新引用版本后发布上层包。

beta 自动查询所选包在公共 npm registry 的全部已发布版本，取最高正式版本作为前缀，
再取相同前缀的 beta 最大序号加一。例如正式版 `4.10.4`、已有 `4.10.4-beta.0` 和
`4.10.4-beta.2`，则生成 `4.10.4-beta.3`。首次为 `-beta.0`。
若准备预览下一个正式版本，可显式输入 `4.10.5-beta.0`。
追加在当前正式版本后的 beta 在 SemVer 顺序上小于该正式版本，安装时请指定 `@beta` 或完整版本。
版本查询失败或版本已存在时会终止，不会猜测版本继续发布。此 workflow 面向已经存在的 npm 包。

beta 使用 npm `beta` dist-tag，正式版使用 `latest`。所有发布运行共用并发组，避免本 workflow
并发计算出重复版本；GitHub 并发组不是可靠队列，连续提交多个运行时应等待前一次完成。
外部手工发布仍可能导致冲突，此时 npm 会拒绝重复版本，重新运行即可重新计算。

发布版本只写入 runner 的 package.json；仓库里的版本号保持原样。
Actions Summary 记录成功发布的版本、npm tag 和精确源码 commit，失败时查看对应步骤日志。

## 验证

以下脚本均为本仓库新增代码，无需全局安装：

```sh
# 从仓库根目录运行无依赖的发布规则测试
node --test .github/scripts/release.test.mjs
```

`.github/scripts/release.mjs` 由 workflow 使用 Node.js 22 执行，读取源码根目录参数和 workflow 环境变量，
查询 npm 并更新所选包的版本。
旧 yarn.lock 锁定了已退役镜像地址；workflow 只在 runner 中将 tarball 地址转换到 npmjs，
保留锁定版本和完整性字段，然后通过 Yarn 1.22.22 的 frozen-lockfile 模式安装。

手动运行 workflow 需要它已存在于默认分支，参见 [GitHub 官方说明](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)。
