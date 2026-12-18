Inspired by : https://www.aniconnections.com/, NYT Connections and Leconnections

## 设计原则

- **职责清晰、口径透明**：出题引擎只对 Bangumi 官方结构化数据与公共标签事实负责（正向归属看 `meta_tags` + Top 5 高频标签，跨组防歧义放宽校验至 Top 10），不做人工二次主观加工。
- **尊重社区原生语境**：Bangumi 社区的玩梗或反串标签属于二次元文化本身，不强行人工抹平；只要规则口径透明写明，同样是解题乐趣的一部分。

## Roadmap / TODO

- [ ] **难度系数校准与匿名遥测统计**：统计各模式通关率与失误分布，用于后续微调 `src/worker/engine/algorithms.ts` 中的全局难度系数（`DIFFICULTY_CONFIG`）。
- [ ] **排行榜**：基于现有后端/KV 支持每日通关表现、连胜记录等排行展示（与遥测数据一起规划）；采用免登录填昵称的轻量方案，并以**连续完成 7 天题目**作为上榜门槛，低成本防广告/防刷榜。
