Inspired by : https://www.aniconnections.com/, NYT Connections and Leconnections

## Roadmap / TODO

- [ ] **难度系数校准与匿名遥测统计**：统计各模式通关率与失误分布，用于后续微调 `src/worker/engine/algorithms.ts` 中的全局难度系数（`DIFFICULTY_CONFIG`）。
- [ ] **排行榜**：基于现有后端/KV 支持每日通关表现、连胜记录等排行展示（与遥测数据一起规划）；采用免登录填昵称的轻量方案，并以**连续完成 7 天题目**作为上榜门槛，低成本防广告/防刷榜。
