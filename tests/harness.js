/* 自动化验收脚本：注入到成品 HTML 之后运行，结果写入 #test-out */
const R = [];
window.addEventListener("error", e => R.push("FAIL · JS 错误 :: " + e.message + " @" + e.lineno));
const ok = (n, c, extra) => R.push((c ? "PASS" : "FAIL") + " · " + n + (extra ? " :: " + extra : ""));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = s => document.querySelector(s);
const qa = s => Array.from(document.querySelectorAll(s));
const submit = () => q("#login-form").dispatchEvent(new Event("submit", {cancelable:true, bubbles:true}));

(async () => {
  try {
    /* A 登录门 */
    ok("未登录时显示登录页", !!q("#login-root .login-card"));
    ok("未登录时不渲染业务内容", q("#view").innerHTML.trim() === "");

    q("#lg-u").value = "sarah"; q("#lg-p").value = "wrong"; submit(); await sleep(60);
    ok("错误口令被拒绝", (q("#lg-err").textContent || "").includes("不正确"));

    q("#lg-u").value = "sarah"; q("#lg-p").value = "123456"; submit(); await sleep(120);
    ok("CEO Sarah 登录成功", !!q("#me .minfo b") && q("#me .minfo b").textContent === "Sarah");
    ok("登录层已隐藏", q("#login-root").hidden === true);
    ok("身份为管理员", isAdmin());
    ok("概览 KPI 共 7 项", qa(".kpis .kpi").length === 7, "n=" + qa(".kpis .kpi").length);

    /* B 延误 */
    S.refDate = "2027-09-15"; S.view = "dash"; render(); await sleep(60);
    const late = delayedTasks();
    ok("延误任务被识别", late.length > 0, "count=" + late.length);
    ok("概览出现延误提示条", !!q(".late-band"));
    ok("概览有「延误」指标", qa(".kpi").some(k => k.textContent.includes("延误")));
    ok("延误项按拖期排序", delayedTasks()[0].month <= delayedTasks()[late.length-1].month);

    /* C 本月（跟随时间 + 按周） */
    S.view = "month"; render(); await sleep(60);
    ok("本月跟随参考时间", q(".mh-title").textContent.includes("2027 年 9 月"));
    ok("本月按周拆分", qa(".week").length >= 4, "weeks=" + qa(".week").length);
    ok("当前周高亮唯一", qa(".week.is-now").length === 1);
    S.refDate = "2026-12-01"; render(); await sleep(60);
    ok("计划未开始时有提示", q(".mh-title").textContent.includes("尚未开始"));
    S.refDate = "2028-02-10"; render(); await sleep(60);
    ok("计划结束后有提示", q(".mh-title").textContent.includes("收尾"));

    /* D 看板 / 表格 / 甘特 延误呈现 */
    S.refDate = "2027-09-15"; S.view = "board"; S.month = 9; render(); await sleep(60);
    ok("看板卡片标注延误", qa(".card.late").length > 0);
    ok("看板月份标出延误", qa(".mchip.has-late").length > 0);

    S.view = "table"; render(); await sleep(40); renderRows(); await sleep(30);
    ok("清单出现延误行", qa("tr.row-late").length > 0);
    ok("管理员可改全部任务", qa("[data-task-status]").length === filteredTasks().length, qa("[data-task-status]").length + "/" + filteredTasks().length);

    /* J 管理员改开始时间 / 分配负责人 / 新增任务 */
    const tgt = S.tasks.find(t => t.month === 3);
    const beforeMonth = tgt.month, beforeWeek = tgt.week;
    S.view = "table"; render(); renderRows(); await sleep(30);
    openTask(tgt.id); await sleep(60);
    ok("管理员看到开始时间输入", !!q("#m-start"));
    ok("管理员看到负责组下拉", !!q("#m-ogrp") && !!q("#m-oname"));
    ok("负责组下拉含 11 个组", qa("#m-ogrp option").length === 12);
    q("#m-start").value = "2027-05-17";
    q("#m-save").click(); await sleep(80);
    ok("改开始时间后月份重算", tgt.month === 5 && tgt.week === weekOfMonth(new Date("2027-05-17T00:00:00")), `m=${tgt.month} w=${tgt.week}`);
    ok("改开始写入记录", S.audit.some(a => a.act === "改开始时间"));

    openTask(tgt.id); await sleep(60);
    q("#m-ogrp").value = "硬件";
    q("#m-ogrp").dispatchEvent(new Event("change"));
    await sleep(30);
    q("#m-oname").value = "王工";
    q("#m-save").click(); await sleep(80);
    ok("管理员可分配到组 + 人", tgt.ownerGrp === "硬件" && tgt.ownerName === "王工", ownerText(tgt));

    const n0 = S.tasks.length;
    q("[data-new-task]").click(); await sleep(60);
    q("#nt-task").value = "临时任务：ECAP 阈值复测";
    q("#nt-start").value = "2027-06-07";
    q("#nt-ogrp").value = "闭环算法";
    q("#nt-ogrp").dispatchEvent(new Event("change"));
    await sleep(20);
    q("#nt-oname").value = "孙工";
    q("#nt-save").click(); await sleep(90);
    ok("管理员新增任务成功", S.tasks.length === n0 + 1);
    const created = S.tasks[S.tasks.length - 1];
    ok("新增任务可指派到组 + 人", created.ownerGrp === "闭环算法" && created.ownerName === "孙工", ownerText(created));
    ok("新增任务按月周落位", created.month === 6 && created.week === weekOfMonth(new Date("2027-06-07T00:00:00")), `m=${created.month} w=${created.week}`);
    ok("新增任务写入记录", S.audit.some(a => a.act === "新增任务"));

    /* K 工程师新增任务只能给自己 */
    q("[data-logout]").click(); await sleep(60);
    q("#lg-u").value = "hw"; q("#lg-p").value = "123456"; submit(); await sleep(120);
    ok("工程师登录", ME && ME.name === "硬件组");
    S.view = "table"; render(); renderRows(); await sleep(40);
    const ownTask = S.tasks.find(t => t.ownerGrp === ME.group);
    openTask(ownTask.id); await sleep(60);
    ok("工程师看不到开始时间输入", !q("#m-start"));
    ok("工程师看不到负责组/负责人", !q("#m-ogrp") && !q("#m-oname"));
    q("[data-close]").click(); await sleep(40);
    const m0 = S.tasks.length;
    q("[data-new-task]").click(); await sleep(60);
    q("#nt-task").value = "自查：电极阻抗复测";
    q("#nt-start").value = "2027-06-14";
    q("#nt-save").click(); await sleep(90);
    const myTask = S.tasks[S.tasks.length - 1];
    ok("工程师新增任务成功", S.tasks.length === m0 + 1);
    ok("工程师新增只能给本组", myTask.ownerGrp === "硬件", myTask.ownerGrp);

    S.view = "gantt"; render(); await sleep(60);
    ok("甘特标出延误对象", qa(".late-dot").length > 0);

    /* E 管理员改动 → 操作记录 */
    S.view = "table"; render(); renderRows(); await sleep(40);
    const sel = q("[data-task-status]");
    const tid = Number(sel.dataset.taskStatus);
    sel.value = "进行中"; sel.dispatchEvent(new Event("change", {bubbles:true})); await sleep(60);
    ok("改状态写入操作记录", S.audit[0].act === "改状态" && String(S.audit[0].target) === String(tid));
    S.view = "log"; render(); await sleep(50);
    ok("记录页有内容", qa(".log-row").length > 0);

    /* F 退出 → 工程师 */
    q("[data-logout]").click(); await sleep(80);
    ok("退出后回到登录页", !!q("#login-root .login-card"));
    q("#lg-u").value = "hw"; q("#lg-p").value = "123456"; submit(); await sleep(120);
    ok("工程师登录成功", ME.role === "member" && ME.name === "硬件组");

    /* G 领取任务 */
    S.refDate = "2027-01-10"; S.view = "month"; render(); await sleep(60);
    const cb = q("[data-claim]");
    ok("有可领取的任务", !!cb);
    const cid = Number(cb.dataset.claim);
    cb.click(); await sleep(80);
    const ct = S.tasks.find(t => t.id === cid);
    ok("领取后负责组为本组", ct.ownerGrp === "硬件", ct.ownerGrp);
    ok("领取后状态变进行中", ct.status === "进行中");
    ok("领取写入操作记录", S.audit[0].act === "领取任务");

    /* H 权限边界 */
    S.view = "table"; render(); renderRows(); await sleep(40);
    const mine = filteredTasks().filter(t => canEditTask(t)).length;
    ok("工程师只能编辑自己的任务", qa("[data-task-status]").length === mine && mine > 0, "editable=" + mine);
    ok("他人任务显示为只读", qa("table.tbl .pill").length > 0);
    S.view = "accept"; render(); await sleep(40);
    ok("工程师不能改验收", qa("[data-mile-status]").length === 0);
    S.view = "parts"; render(); await sleep(40);
    ok("工程师不能改配件", qa("[data-part-status]").length === 0);
    S.view = "risk"; render(); await sleep(40);
    ok("工程师不能改风险", qa("[data-risk-status]").length === 0);

    /* I 游客 */
    q("[data-logout]").click(); await sleep(60);
    q("#lg-guest").click(); await sleep(110);
    ok("游客可进入", ME.role === "guest");
    S.view = "table"; render(); renderRows(); await sleep(40);
    ok("游客只读（无状态下拉）", qa("[data-task-status]").length === 0);
    ok("游客无领取按钮", qa("[data-claim]").length === 0);
    S.view = "month"; render(); await sleep(40);
    ok("游客本月视图可看", qa(".week").length >= 4);
    ok("任务带周次字段", S.tasks[0].week >= 1 && S.tasks[0].week <= 5, "w=" + S.tasks[0].week);
  } catch (err) {
    R.push("FAIL · 运行异常 :: " + err.message);
  }
  await runK();
  const out = document.createElement("pre");
  out.id = "test-out";
  out.textContent = "TESTRESULT\n" + R.join("\n") + "\nEND";
  document.body.appendChild(out);
  document.title = "TESTS " + (R.some(x => x.startsWith("FAIL")) ? "FAIL" : "PASS");
  window.__MAIN_DONE = true;
})();

/* ============ K 注册 / 改密 / 弹窗取消 / 编辑 ============ */
async function runK(){
  try{
    /* 退出回到登录页 */
    clearSession(); showLogin(); await sleep(80);
    ok("退出后显示登录页", !!q("#login-form"));
    ok("登录页有注册入口", !!q("#lg-to-reg"));

    /* 注册 */
    q("#lg-to-reg").click(); await sleep(60);
    ok("注册表单有姓名/部门/账号", !!q("#rg-name") && !!q("#rg-dept") && !!q("#rg-u"));
    ok("部门下拉覆盖 11 个组", qa("#rg-dept option").length === 11, String(qa("#rg-dept option").length));
    q("#rg-name").value = "王小明";
    q("#rg-dept").value = "闭环算法";
    q("#rg-u").value = "wangxm";
    q("#reg-form").dispatchEvent(new Event("submit"));
    await sleep(120);
    ok("注册后自动登录", !!ME && ME.u === "wangxm", ME && ME.u);
    ok("新账号角色为工程师", ME.role === "member");
    ok("新账号部门正确", ME.group === "闭环算法", ME.group);
    const acc = S.users.find(u=>u.u==="wangxm");
    ok("新账号初始口令为 123456", acc && acc.pw === hash("123456"));

    /* 改密 */
    q("[data-pwd]").click(); await sleep(60);
    ok("有改密入口", !!q("#pw-old"));
    q("#pw-old").value = "123456"; q("#pw-new").value = "abc888"; q("#pw-new2").value = "abc888";
    q("#pw-save").click(); await sleep(80);
    ok("改密生效", pwOf(acc) === hash("abc888"));
    clearSession(); showLogin(); await sleep(80);
    q("#lg-u").value = "wangxm"; q("#lg-p").value = "abc888";
    q("#login-form").dispatchEvent(new Event("submit")); await sleep(120);
    ok("新密码可登录", !!ME && ME.u === "wangxm", ME && ME.u);

    /* 弹窗内点击不应关闭（曾经的 bug：点一下就关） */
    openTask(S.tasks[1].id); await sleep(60);
    const before = !!q(".dialog");
    q(".kvs").click(); await sleep(20);
    q(".dialog h2").click(); await sleep(20);
    ok("点弹窗内部不关闭", before && !!q(".dialog"));

    /* 弹窗取消（曾经的 bug） */
    openTask(S.tasks[0].id); await sleep(60);
    const cancel = q(".dialog [data-close]");
    ok("弹窗有取消按钮", !!cancel);
    cancel.click(); await sleep(60);
    ok("点取消能关闭弹窗", !q("#modal-root .overlay"));

    /* 管理员编辑任务内容 */
    clearSession(); showLogin(); await sleep(80);
    q("#lg-u").value = "sarah"; q("#lg-p").value = "123456";
    q("#login-form").dispatchEvent(new Event("submit")); await sleep(120);
    const t = S.tasks[0];
    openTask(t.id); await sleep(60);
    ok("管理员可编辑任务内容", !!q("#m-task") && !!q("#m-deliv") && !!q("#m-dep"));
    q("#m-note").click(); await sleep(20);
    ok("点输入框不会关闭弹窗", !!q("#m-task"));
    q("#m-task").value = "改写后的任务标题";
    q("#m-deliv").value = "改写后的交付物";
    q("#m-save").click(); await sleep(80);
    ok("任务内容已保存", t.task === "改写后的任务标题" && t.deliv === "改写后的交付物", t.task);
    ok("编辑写入操作记录", S.audit.some(r=>r.act==="改任务内容"), "");
  }catch(e){ R.push("FAIL · K 组运行异常 :: " + (e && e.message)); }
}
