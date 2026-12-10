# 调研、借还留痕与运营扩展验收记录

验收日期：2026-12-07

## 自动检查

- 前端 TypeScript 类型检查和 Vite 生产构建通过。
- 前端测试：7 个测试文件、58 项测试全部通过。
- Alembic 可从空数据库升级至 `20261207_08 (head)`，`alembic check` 无待生成迁移。
- Python 源码、测试与迁移脚本通过编译检查。

## 真实 HTTP 验收

使用隔离 SQLite 数据库启动 FastAPI 和 Vite，不接触开发数据库。

- `GET /api/health` 返回 `ok`。
- 用户注册、登录、提交问卷、读取本人问卷均成功。
- 管理员研究看板返回注册用户数、有效问卷数、借还漏斗和事件总数。
- 完整借还流程实际执行成功：申请、物主同意、双方交接确认、双方归还确认，最终状态为 `completed`。
- 完成记录包含 8 个顺序事件：
  `requested → approved → handover_confirmed → handover_confirmed → borrowed → return_confirmed → return_confirmed → completed`。

## 页面验收

- `/research`：匿名状态展示登录引导；登录后显示完整问卷和低成本运营方案。
- `/admin/research`：管理员可看到借还漏斗、问卷聚合、常见物品和主要顾虑。
- `/my-borrows`：保留既有双方确认操作，并新增可展开的完整流程记录。

验收数据位于本地临时目录，未放入交付压缩包。
