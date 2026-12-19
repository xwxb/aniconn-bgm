Inspired by : https://www.aniconnections.com/, NYT Connections and Leconnections

## 设计原则

- **职责清晰、口径透明**：出题引擎只对 Bangumi 官方结构化数据与公共标签事实负责（正向归属看 `meta_tags` + Top 5 高频标签，跨组防歧义放宽校验至 Top 10），不做人工二次主观加工。
- **尊重社区原生语境**：Bangumi 社区的玩梗或反串标签属于二次元文化本身，不强行人工抹平；只要规则口径透明写明，同样是解题乐趣的一部分。
- **零侵入、完全自愿的轻量遥测**：不在后台静默收集玩家行为；仅当玩家在结算页主动点击「偏简单 / 刚刚好 / 偏难」时，才匿名聚合当期投票与通关统计。

## 社区功能与 Worker 配置说明

基于现有 Cloudflare Worker 与 `PUZZLE_KV` 实现，无需引入额外数据库：

- **可选难度遥测**（`telemetry:v1:{mode}:{date}`，保留 90 天）：
  - `POST /api/telemetry/vote`：提交或修改当期手感投票（同一设备去重）。
  - `GET /api/telemetry/summary?mode=character&date=YYYY-MM-DD`：查看单日社区难度占比与通关率。
  - `GET /api/telemetry/overview?days=14`：查看近 N 天各模式聚合数据，方便调优 `src/worker/engine/algorithms.ts` 中的 `DIFFICULTY_CONFIG`。
- **免登录连胜排行榜**（`leaderboard:v1:global`，保留 Top 100、展示 Top 50）：
  - `GET /api/leaderboard` / `POST /api/leaderboard/submit`
  - 需满足**最长连胜 ≥ 7 天且累计游玩 ≥ 7 天**才可上榜，内置昵称网址/7 位以上数字防广告校验与 15 秒频控。
- **网页版反馈渠道**（`feedback:v1:inbox`，保留最近 200 条）：
  - `POST /api/feedback`：前端提交反馈（自动附带当前日期、模式与版本号，60 秒频控）。
  - `GET /api/feedback`：管理端读取接口，需在 Cloudflare Worker Secrets 中配置 `ADMIN_TOKEN`，并通过 `Authorization: Bearer <ADMIN_TOKEN>`（或 `?token=`）鉴权后访问；未配置时默认返回 `403`。

## Roadmap / TODO

- [x] **难度系数校准与匿名遥测统计**：结算页可选难度投票 + `GET /api/telemetry/overview` 聚合面板，用于后续微调 `src/worker/engine/algorithms.ts` 中的全局难度系数（`DIFFICULTY_CONFIG`）。
- [x] **排行榜**：基于现有后端/KV 支持免登录填昵称连胜排行，并以**连续完成 7 天题目**作为上榜门槛，低成本防广告/防刷榜。
- [x] **网页版反馈渠道**：应用内弹窗收集题目纠错、Bug 与建议，写入 KV 收件箱并受 `ADMIN_TOKEN` 保护读取。
