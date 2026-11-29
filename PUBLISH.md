# 发布清单（dsh-ops-kit 0.3.0）— 已完成

**状态：已发布上线。** `https://www.npmjs.com/package/dsh-ops-kit` → `latest = 0.3.0`

| 项 | 值 |
|---|---|
| 版本 | 0.3.0（首次发布，`latest`） |
| tarball shasum | `d643eaa1297debd1d5ed364e5a94e949d2cf1dd2`（与本地 `npm pack` 一致） |
| 文件数 / 体积 | 11 个文件 / 319,006 B 解包（82.2 kB 包） |
| 依赖 | 无（`dependencies: {}`） |
| 发布时间 | 2026-11-29 09:21 UTC |
| 安装命令 | `dsh plugin add dsh-ops-kit` |

## 这次踩到的两个坑（再发新版会再遇到）

### 1. 新账号首发的 2FA 门槛

`npm publish` 必须满足其一：**账号开启 2FA**，或**用勾了 Bypass 2FA 的 granular token**。
只勾 "Read and write" 不够 —— `bypass_2fa` 是独立字段，可用
`GET /-/npm/v1/tokens` 直接核对：`"bypass_2fa": true` 才能发。

### 2. 首发会先进 staged 审核队列

发布成功（`+ dsh-ops-kit@0.3.0`）后**不会立刻可安装**。registry 上先出现一个占位版：

```
latest = 0.0.0-stage   "Temporary package placeholder for staged publishing"
GET /dsh-ops-kit/0.3.0  → 404 "version not found"
```

本次从提交到 `latest = 0.3.0` 大约 **5 分钟**。期间 `npm stage list` 是**空**的 ——
没有需要人工点「Approve」的东西，等就行，不要去后台找批准按钮。
超过 30 分钟仍未上线，才需要看 npmjs.com 的 *Staged Packages* 或邮件。

## Token 卫生（待办）

- [ ] **撤销泄露的 token**：`dsh_token`（`npm_fNZ3…5WxT`）和 `dsh-token`（`npm_6v5X…LQoQ`，
      bypass 2FA）都已出现在会话记录里，发完应 revoke：<https://www.npmjs.com/settings/shenlongze/tokens>
- [ ] bypass-2FA token 用于**直接发布**的通道 **2027-01 起关闭**，届时必须切 Trusted Publishing

## GitHub（已完成）

- 源码：<https://github.com/shenlongze/dsh-ops-kit>，`main` + tag `v0.3.0`（commit `883ad39`）
- 描述 / 网站 / topics 已设：`deepseek-harness`、`dsh-plugin`（市场收录靠后两个关键词）
- 踩过的坑：建仓时别勾 README / .gitignore / license；topics 输完按**回车**，别按减号
  （会把 `deepseek-harness-` 存成一个独立标签）

## 后续：切 Trusted Publishing（不再需要任何 token）

首次发布必须人工完成 —— npm **不支持为还不存在的包预配 Trusted Publisher**，
所以顺序只能是「先发出来，再配 OIDC」。仓库那步已经做完，剩：

1. `https://www.npmjs.com/package/dsh-ops-kit/settings` → **Trusted Publisher** → GitHub Actions（填 `shenlongze/dsh-ops-kit` + workflow 名）
2. workflow 用 `id-token: write` + `npm publish`，**不存 `NPM_TOKEN`**

> 本机 npm 10.8.3 没有 `npm trust`（需 11.19+），所以第 2 步走网页。

## 已完成的验证

- [x] `npm pack --dry-run` 文件清单
- [x] `node --check index.js && node --check client.js`
- [x] registry 元数据：`dsh.bundle.patch`、`dsh.client`、`keywords` 含 `dsh-plugin`（市场靠这个抓）
- [x] **desktop profile**：`dsh-ops-kit@0.3.0` 实体安装（非 `link:`），工具热更新，3 台主机清单完整
- [x] **web profile**：`dsh plugin --profile web add` 安装 + 自动登记进 `dsh.profile.bundles`，
      `--dump-config` 中确认 `- id: dsh-ops-kit` 插件行存在
- [x] **GitHub**：`main` + `v0.3.0` 推送成功，仓库描述 / 网站 / topics 已配置
- [ ] 真实运维操作复验（SSH 连通、面板、AI 诊断）—— 只测过 SSH 连通（221ms，密钥认证）
- [ ] README 首图 / 截图
- [ ] awesome-dsh-plugin 的 PR 文案

## 备注：ssh2 依赖

`index.js` 用 `createRequire` 在运行时从 profile 找 `ssh2`，找不到就降级并给出明确报错。
所以**免密/密钥登录开箱可用**，密码登录要求目标 profile 里已有 `ssh2`。
全新 profile 上装完后若要用密码登录，记得补 `ssh2`。
