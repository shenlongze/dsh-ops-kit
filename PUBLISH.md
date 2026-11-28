# 发布清单（dsh-ops-kit 0.2.0）

本机已就绪：版本 0.2.0、MIT LICENSE、10 个文件 / 35.2 KB、本地 git 已提交。
下面四件事只有你能做（需要你的账号）。

## 1. npm（主渠道，最重要）

发布后任何人一条命令即可安装：

```bash
dsh plugin --profile desktop add dsh-ops-kit
```

步骤：

```bash
cd /Users/shenzhen/Documents/deepseek-harness/default-workspace/dsh-ops-kit
npm login                 # 输入用户名/密码/邮箱验证码（或 2FA OTP）
npm publish --access public
npm view dsh-ops-kit version   # 应显示 0.2.0
```

- 包名 `dsh-ops-kit` 在 npm 上**未被占用**（已查，404）
- 如果开了 2FA，publish 时会要 OTP
- 发布内容：`index.js`、`client.js`、`cordis.patch.yml`、`locale/*.json`、`docs/DETAIL.md`、`icon.svg`、`README.md`、`LICENSE`

## 2. GitHub（源码 + 品牌背书，目录收录基本都要求有仓库）

```bash
cd /Users/shenzhen/Documents/deepseek-harness/default-workspace/dsh-ops-kit
gh auth login                                    # 或 gh auth login --web
gh repo create shenlongze/dsh-ops-kit --public --source=. --push
gh release create v0.2.0 --title "0.2.0" --notes "首个公开版本：卡片首页、监控图表、配置浏览、应用管理、AI 诊断"
```

仓库地址写的是 `github.com/shenlongze/dsh-ops-kit`；如果你 GitHub 用户名不同，先改 `package.json` 的 `repository` / `homepage` / `bugs` 三个字段再发布。

## 3. 插件目录（发布后 1-3 天内在这些地方出现/可提交）

| 渠道 | 怎么进 | 谁做 |
|---|---|---|
| **dshmarket**（DSH 可视化市场） | 它抓 npm 上带 `dsh-plugin` 关键词的包，发布后自动进索引；也可在插件里手动「检查更新」 | 自动 |
| **awesome-dsh-plugin.com** | 向 `awesome-dsh-plugin/awesome-dsh-plugin` 提 PR，在列表里加一行 | 我可以起草 PR 内容 |
| **GitHub topic** | 仓库加上 topic `dsh-plugin`、`deepseek-harness` | 建仓时设 |
| **dsh-market / 官方插件市场索引** | 部分索引是人工维护，需要邮件或 issue 申请 | 我可以起草 |

## 4. 本机验证（发布前必做）

```bash
cd /Users/shenzhen/Documents/deepseek-harness/default-workspace/dsh-ops-kit
npm pack --dry-run          # 确认文件清单
node --check index.js && node --check client.js
```

安装后再用一次真实操作确认（面板能打开、诊断能出 AI 回答）。

## 建议顺序

1. `npm login` + `npm publish` —— 先让包可用
2. `gh repo create` —— 再让目录能收录
3. 我帮你写 awesome-dsh-plugin 的 PR 文案 + README 首图
4. 0.2.1 修一轮用户反馈

## 需要我做的部分

- [x] 版本号、LICENSE、package.json 元数据、打包预览
- [x] 本地 git 提交
- [ ] README 首图 / 截图（可以截面板四页）
- [ ] awesome-dsh-plugin 的 PR 文案
- [ ] 发布后 0.2.1 的迭代清单
