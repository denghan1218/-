-- ============================================================
-- 枫翎 2027 研发任务管理器 · Supabase 建表脚本
-- 用法：Supabase 控制台 → SQL Editor → New query → 全选粘贴 → Run
-- 可重复执行（全部 if not exists / drop policy if exists）
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 1. 人员档案（与登录账号一对一） ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  username   text unique not null,
  name       text not null,
  dept       text default '',           -- 职能组：硬件 / 结构/工艺 / 系统/架构 ...
  title      text default '',           -- 岗位，展示用
  role       text not null default 'member' check (role in ('admin','member')),
  created_at timestamptz not null default now()
);

-- ---------- 2. 任务 ----------
create table if not exists public.tasks (
  id         bigint primary key,
  obj        text not null,             -- 对象：刺激器 / 电极 / 程控仪 ...
  grp        text not null,             -- 职能组
  month      int  not null check (month between 1 and 12),
  week       int  not null default 1 check (week between 1 and 5),
  task       text not null,
  deliv      text default '',
  dep        text default '',
  start_date date,
  status     text not null default '未开始' check (status in ('未开始','进行中','阻塞','已完成')),
  owner_grp  text default '',           -- 负责组（工程师按组认领）
  owner_name text default '',           -- 负责人（可选，管理员指派）
  done_date  date,
  note       text default '',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_month_idx  on public.tasks(month);
create index if not exists tasks_status_idx on public.tasks(status);
create index if not exists tasks_owner_idx  on public.tasks(owner_grp);

-- ---------- 3. 里程碑与 A 版验收 ----------
create table if not exists public.milestones (
  id       bigint primary key,
  kind     text not null,               -- 季度里程碑 / A 版验收项
  name     text not null,
  "when"   text default '',
  criteria text default '',
  deliv    text default '',
  note     text default '',
  status   text not null default '未开始'
             check (status in ('未开始','进行中','已完成','风险')),
  updated_at timestamptz not null default now()
);

-- ---------- 4. 配件与外购件 ----------
create table if not exists public.parts (
  id       bigint primary key,
  name     text not null,
  module   text default '',
  src      text default '',
  spec     text default '',
  t1       text default '',             -- 打样/下单
  t2       text default '',             -- 到货
  t3       text default '',             -- 验证
  t4       text default '',             -- A 版齐套
  note     text default '',
  status   text not null default '未启动'
             check (status in ('未启动','询价中','已下单','到货中','验证中','已齐套')),
  updated_at timestamptz not null default now()
);

-- ---------- 5. 风险 ----------
create table if not exists public.risks (
  id       bigint primary key,
  name     text not null,
  effect   text default '',
  level    text not null default '中' check (level in ('高','中','低')),
  action   text default '',
  owner    text default '',
  "when"   text default '',
  note     text default '',
  status   text not null default '监控中'
             check (status in ('监控中','已触发','已关闭')),
  updated_at timestamptz not null default now()
);

-- ---------- 6. 操作记录（谁在哪天改了什么） ----------
create table if not exists public.audit (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  uid     uuid references public.profiles(id),
  uname   text not null,
  action  text not null,                -- 改状态 / 领取任务 / 指派负责人 / 新增任务 ...
  target  text not null,                -- 例：T12 定手机端软件架构
  from_v  text default '',
  to_v    text default ''
);
create index if not exists audit_at_idx on public.audit(at desc);

-- ---------- 7. 权限判定函数 ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.my_dept() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select dept from public.profiles where id = auth.uid()), '')
$$;

-- ---------- 8. updated_at 自动维护 ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['tasks','milestones','parts','risks'] loop
    execute format('drop trigger if exists trg_touch_%1$s on public.%1$s', t);
    execute format('create trigger trg_touch_%1$s before update on public.%1$s
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- 9. RLS 策略 ----------
alter table public.profiles   enable row level security;
alter table public.tasks      enable row level security;
alter table public.milestones enable row level security;
alter table public.parts      enable row level security;
alter table public.risks      enable row level security;
alter table public.audit      enable row level security;

-- profiles：所有人可读，自己可改自己的姓名/岗位
drop policy if exists p_profiles_read   on public.profiles;
drop policy if exists p_profiles_self   on public.profiles;
create policy p_profiles_read on public.profiles for select to authenticated using (true);
create policy p_profiles_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- 只有管理员能改 role / dept（防止自己把自己升级成 admin）
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.dept is distinct from old.dept)
     and not public.is_admin() then
    raise exception '只有管理员可以修改角色或部门';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile on public.profiles;
create trigger trg_guard_profile before update on public.profiles
  for each row execute function public.guard_profile();

-- tasks：读全员；改 = 管理员 或 本组负责的任务；新增 = 管理员或本组；删除 = 仅管理员
drop policy if exists p_tasks_read   on public.tasks;
drop policy if exists p_tasks_insert on public.tasks;
drop policy if exists p_tasks_update on public.tasks;
drop policy if exists p_tasks_delete on public.tasks;
create policy p_tasks_read   on public.tasks for select to authenticated using (true);
create policy p_tasks_insert on public.tasks for insert to authenticated
  with check (public.is_admin() or owner_grp = public.my_dept());
create policy p_tasks_update on public.tasks for update to authenticated
  using  (public.is_admin() or owner_grp = public.my_dept())
  with check (public.is_admin() or owner_grp = public.my_dept());
create policy p_tasks_delete on public.tasks for delete to authenticated using (public.is_admin());

-- milestones / parts / risks：读全员，写仅管理员
do $$
declare t text;
begin
  foreach t in array array['milestones','parts','risks'] loop
    execute format('drop policy if exists p_%1$s_read on public.%1$s', t);
    execute format('drop policy if exists p_%1$s_write on public.%1$s', t);
    execute format('create policy p_%1$s_read  on public.%1$s for select to authenticated using (true)', t);
    execute format('create policy p_%1$s_write on public.%1$s for all to authenticated
                    using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- audit：登录即可写，登录即可读（如需仅管理员可见，把 read 的 using 改成 is_admin()）
drop policy if exists p_audit_read   on public.audit;
drop policy if exists p_audit_insert on public.audit;
create policy p_audit_read   on public.audit for select to authenticated using (true);
create policy p_audit_insert on public.audit for insert to authenticated with check (uid = auth.uid());

-- ---------- 10. 实时（可选，用于多人同时看板自动刷新） ----------
do $$
begin
  begin execute 'alter publication supabase_realtime add table public.tasks';      exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.milestones'; exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.parts';      exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.risks';      exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.audit';      exception when others then null; end;
end $$;
