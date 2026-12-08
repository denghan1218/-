# 交接：把「枫翎 2027 研发任务管理器」从 localStorage 迁到 Supabase

## 0. 一句话

现有页面是**纯静态单文件**，136 条任务和所有进度都存在浏览器 localStorage 里，换台电脑就是另一份数据。
目标是接一个 Supabase 免费项目，让全公司看**同一份数据**、谁改的都有记录。

## 1. 现状

| 项 | 说明 |
|---|---|
| 形态 | 单个 HTML 文件（约 148 KB），无构建、无依赖、ES2019 原生 JS |
| 线上 | https://denghan1218.github.io/-/ （GitHub Pages，仓库 `denghan1218/-`） |
| 数据 | `localStorage["snm-tm-2027-v1"]` 一份 JSON；导出/导入走文件 |
| 登录 | 前端自实现：账号 + 口令，口令是 `FNV-1a("fenlink::" + pw)` 8 位 hex，**不是真安全**，只用于区分操作人 |
| 角色 | `admin`（CEO / 研发总监，可全局改）、`member`（工程师，按职能组） |
| 页面 | 概览 / 本月 / 看板 / 甘特图 / 任务清单 / 验收 / 配件 / 风险 / 记录 |
| 文件 | `web/template.html`（外壳+CSS+占位符）、`web/app.js`（全部逻辑）、`web/data.json`（初始数据）、`build_web.py`（把两者注入模板，同时生成根目录 `index.html` 供 Pages 发布） |

`data.json` 顶层键：`tasks`(136)、`miles`(19)、`parts`(25)、`risks`(10)、`plan`(19)、`groups`(11)、`people`(15)、`users`(13)。
其中 `plan`（甘特图阶段色块）、`groups`（各职能组 12 个月重点）、`people`（花名册）是**静态参考资料**，建议继续留在前端 JSON 里，不要建表。

## 2. 已经做好的部分（直接用，别重写）

- `01-schema.sql`：建表 + 索引 + RLS 策略 + `updated_at` 触发器 + 实时发布，可重复执行。
- `02-seed.sql`：把 `data.json` 里的 136 任务 / 19 里程碑 / 25 配件 / 10 风险灌进去，`on conflict do nothing`。

执行顺序：Supabase 控制台 → SQL Editor → 先跑 `01-schema.sql`，再跑 `02-seed.sql`。

## 3. 需要你做的：前端接入

### 3.1 引入 SDK

单文件，不要引入构建工具，用 ESM CDN：

```html
<script type="module">
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
window.sb = createClient("https://<PROJECT>.supabase.co", "<ANON_KEY>");
window.dispatchEvent(new Event("sb-ready"));
</script>
```

在 `web/app.js` 顶部等待 `sb-ready` 后再渲染（当前 `init()` 是同步执行的，要改成 `await`）。

### 3.2 登录（替换掉本地口令校验）

| 现在 | 改成 |
|---|---|
| `loginHtml()` / `login()` / `hash()` / `pwOf()` | `sb.auth.signInWithPassword({email, password})` |
| `readSession()` / `writeSession()` / `SES` | `sb.auth.getSession()` + `onAuthStateChange` |
| `registerHtml()` / `register()` | `sb.auth.signUp({email, password})`，成功后往 `profiles` 插一行（username/name/dept/role='member'） |
| `openPwd()` 改密 | `sb.auth.updateUser({ password })` |
| 游客模式 | 保留：不登录时只读，`sb.auth.signInAnonymously()` 或干脆不请求写入 |

登录后加载 `profiles` 当前行，写进全局 `ME = {id, username, name, dept, role}`。角色判断沿用 `isAdmin() / isMember()`，但**真正的权限由 RLS 兜底**（前端只是隐藏按钮）。

### 3.3 数据读写（替换 hydrate / persist）

当前是"一次性读 localStorage 到内存 + 每次改动整体写回"。改成：

- 进入页面：并行 `select *` 五张表（tasks / milestones / parts / risks / audit 最近 200 条），组装成现在 `S.tasks`、`S.miles`、`S.parts`、`S.risks`、`S.audit` 的形状，字段名一一对应即可（表字段和 JSON 字段同名，`start_date ↔ t.start`、`done_date ↔ t.done` 需转一下）。
- 改动任务：只 `update` 那一行，字段级增量，不要整表覆盖：

```js
await sb.from('tasks').update({
  status, owner_grp, owner_name, done_date, note,
  updated_by: ME.id
}).eq('id', t.id);
```

- 新增任务：`insert`，`id` 用 `Date.now()` 或改成 `bigserial`（当前 schema 是 `bigint primary key`，也支持客户端给 id）。
- 里程碑 / 配件 / 风险：同样单行 update。
- **操作记录别丢**：现在每次改动调用 `note(action, target, from, to)` 写本地数组，改成往 `audit` 表 insert（`uid`、`uname` 由前端从 `ME` 取）。这是"谁提交的"的落点，必须保留。

### 3.4 实时（可选但很值）

`sb.channel('changes').on('postgres_changes', {event:'*', schema:'public', table:'tasks'}, reload).subscribe()`，
四个表都订阅，收到变更就重新拉一次当前视图。二十来行的改动，体验差距很大。

### 3.5 保留的能力

- **导出 / 导入 JSON**：保留，作为备份和迁移手段（把五张表 dump 成一个文件）。
- **重置**：改成"清空业务数据"的 admin-only RPC，或干脆去掉（真删库风险大）。
- **单文件发布**：`build_web.py` 不用动，仍然把 `web/data.json` 和 `web/app.js` 注入 `web/template.html`，产出根目录 `index.html`。

## 4. 账号初始化

1. 控制台 **Authentication → Providers → Email**：关掉 **Confirm email**（不关的话 signUp 后要收验证邮件，脚本建号会卡住）。
2. 用 `signUp` 建 13 个账号（现在 `data.json.users` 里有名单：sarah=CEO、alex=研发总监、其余 11 个职能组），初始密码统一 `123456`，建完让本人登录后自己改。
3. 每个账号对应插一行 `profiles`：
   - `sarah` → `role='admin', title='CEO'`
   - `alex`  → `role='admin', title='研发总监'`
   - 其余 11 个 → `role='member', dept=<职能组名>`，**dept 必须精确等于 `tasks.owner_grp` 里的值**（如 `硬件`、`结构/工艺`、`系统/架构`、`闭环算法`…），否则 RLS 认不出"本组的任务"。

## 5. 验收清单

- [ ] 两个浏览器（或一个正常窗口 + 一个无痕）分别用不同账号登录，A 改一条任务状态，B 刷新后看到同样的改动
- [ ] B 用工程师账号，改**别的组**的任务：界面上按钮应禁用；即使绕过前端直接调接口，数据库也应拒绝（RLS）
- [ ] 记录页能看到 A 的操作：谁、什么时候、把什么从什么改成了什么
- [ ] 手机浏览器打开同一地址，排版正常、能登录、能看到同一份数据
- [ ] 未登录（游客）可以浏览全部页面，但改不了任何东西
- [ ] 断网时给出可读的提示，不是白屏
- [ ] `anon key` 只出现在前端；仓库里搜不到 `service_role`

## 6. 坑

- **anon key 可以公开，service_role 绝对不能进前端**。前者受 RLS 约束，后者是万能钥匙。
- RLS 里 `owner_grp = public.my_dept()` 依赖 `profiles.dept` 与 `tasks.owner_grp` 字面一致（含 `/`），别做归一化。
- `profiles` 的插入建议用数据库触发器 `on auth.users insert`，比让前端插更可靠（signUp 后 session 可能为空）。
- 免费版项目闲置会暂停（一周左右无请求），有真实使用就不会。
- 时区：`timestamptz` 存 UTC，前端展示按 `Asia/Shanghai` 格式化。
- 现有"延误"判断是纯前端算的（`plannedEnd < today && status != '已完成'`），迁移后保持不变，不需要进数据库。

## 7. 参考：当前任务对象字段

```json
{"id":1,"obj":"刺激器","grp":"系统/架构","month":1,"week":1,
 "task":"定双通道刺激 + 双通道 ECAP 采集架构","deliv":"系统架构书",
 "dep":"闭环算法组","start":"2027-01-01",
 "status":"未开始","ownerGrp":"","ownerName":"","done":"","note":""}
```

`ownerGrp`/`ownerName`/`done`/`note`/`status` 是运行时字段，其余来自 `data.json`。
