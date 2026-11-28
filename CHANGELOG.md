# Changelog

## 0.3.0 — alert delivery

- Alert delivery to Feishu / DingTalk / WeCom group bots and any generic webhook
  (`ops_channels`), levels selectable per channel, 10-minute dedupe, test send.
- Certificate expiry alerts at 14 / 7 / 3 days (once per threshold).

## 0.3.0 — 2026-11-29

新增六项能力（P0 + P1）：

- 备份与恢复：MySQL 逻辑备份、目录打包、保留策略、一键恢复（ops_backup）
- 健康分：0–100 评分 + 待办清单，首页展示（ops_health）
- 证书：站点证书剩余天数、certbot 预演/正式续期、14/7/3 天告警（ops_cert）
- 计划任务：crontab 可视化增删（ops_cron）
- 配置历史：`.bak` 版本、diff、回滚（ops_file_history）
- 一键发布：git → 构建 → 重启 → 健康检查 → 自动回滚（ops_deploy）

面板新增子页：备份 / 计划任务 / 一键发布；概览页新增健康分与证书卡片；配置页新增历史版本。

## 0.2.0 — 2026-11-28

- SSH 终端（PTY）、命令控制台、连接测试与公钥安装
- 服务监控（http/port/process/service/script）、AI 助手对话、模型可选
- 导航重构：多机概览 → 单机详情
