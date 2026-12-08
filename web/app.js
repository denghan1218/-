/* =========================================================
   枫翎医疗 · 2027 研发任务管理器  —  应用脚本
   单文件离线应用：数据在 DATA（构建时注入），进度存本机浏览器
   ========================================================= */

const YEAR    = 2027;
const STATUS  = ["未开始","进行中","阻塞","已完成"];
const STORE   = "snm-tm-2027-v1";
const SES     = "snm-tm-2027-session";
const VIEWS   = ["dash","month","board","gantt","table","accept","parts","risk","log"];
const USERS   = DATA.users || [];

/* ---------- 小工具 ---------- */
const $  = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>Array.from(r.querySelectorAll(s));
const esc = v => String(v==null?"":v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad2 = n => String(n).padStart(2,"0");
const localDate = (d=new Date()) => `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
const today = () => localDate();
const nowStr = () => { const d=new Date(); return `${localDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
/* 说明：这是「界面门禁」用的轻量校验，不是加密。账号口令仅用于区分操作人。 */
const hash = s => {
  let h = 0x811c9dc5;
  const str = "fenlink::" + s;
  for (let i=0;i<str.length;i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8,"0");
};
const monthIndexOf = iso => { if(!iso) return 0; const d=new Date(iso+"T00:00:00"); return (d.getFullYear()-YEAR)*12 + d.getMonth()+1; };

const cls = v => ({"未开始":"idle","进行中":"doing","阻塞":"block","已完成":"done",
  "未启动":"idle","询价中":"doing","已下单":"doing","到货中":"doing","验证中":"doing",
  "已齐套":"done","风险":"block","监控中":"watch","已触发":"block","已关闭":"done"}[v] || "idle");
const dotCls = v => ({"未开始":"d-idle","进行中":"d-doing","阻塞":"d-block","已完成":"d-done"}[v] || "d-idle");
const pill = v => `<span class="pill p-${cls(v)}">${esc(v)}</span>`;
const roleName = r => r==="admin" ? "管理员" : r==="member" ? "工程师" : "游客";

/* ---------- 身份 ---------- */
function pwOf(acc){
  let u, base = "";
  if (typeof acc === "string"){
    u = acc;
    const a = allUsers().find(x => x.u === u);
    base = a ? a.pw : "";
  } else if (acc){
    u = acc.u; base = acc.pw || "";
  }
  return (S.pw && S.pw[u]) || base;
}

let ME = readSession();

function readSession(){
  try{
    const s = JSON.parse(localStorage.getItem(SES) || "null");
    if (s && s.u && (s.role==="admin" || s.role==="member" || s.role==="guest")) return s;
  }catch(e){}
  return null;
}
function writeSession(s){ try{ localStorage.setItem(SES, JSON.stringify(s)); }catch(e){} ME = s; }
function clearSession(){ try{ localStorage.removeItem(SES); }catch(e){} ME = null; }

const isAdmin  = () => !!ME && ME.role==="admin";
const isMember = () => !!ME && ME.role==="member";
const isGuest  = () => !ME || ME.role==="guest";
const ownerText   = t => t.ownerGrp ? (t.ownerName ? `${t.ownerGrp} · ${t.ownerName}` : t.ownerGrp) : "";
const canEditTask = t => isAdmin() || (isMember() && !!t.ownerGrp && t.ownerGrp === ME.group);
const canClaim    = t => isMember() && !t.ownerGrp && t.status!=="已完成";
const canManage   = () => isAdmin();          /* 里程碑 / 配件 / 风险 = 全局项 */

/* ---------- 状态 ---------- */
let S = hydrate();

function hydrate(){
  const dataUsers = JSON.parse(JSON.stringify(DATA.users || []));
  const tasks = DATA.tasks.map(t => ({...t, status:"未开始", ownerGrp:"", ownerName:"", done:"", note:"", week:t.week||1, start:t.start||"", by:"", at:""}));
  const miles = DATA.miles.map(m => ({...m, status:"未开始"}));
  const parts = DATA.parts.map(p => ({...p, status:"未启动"}));
  const risks = DATA.risks.map(r => ({...r, status:"监控中"}));
  let month = 0, view = "dash", refDate = "", audit = [], pw = {}, rawUsers = dataUsers;
  const filters = {q:"", obj:"", grp:"", st:"", mon:""};
  try{
    const raw = JSON.parse(localStorage.getItem(STORE) || "null");
    if (raw){
      const mt = new Map(tasks.map(x=>[x.id,x]));
      (raw.tasks||[]).forEach(r => { const t = mt.get(r.id); if(t){
        t.status=r.status||t.status; t.done=r.done||"";
        if (r.ownerGrp !== undefined){ t.ownerGrp=r.ownerGrp||""; t.ownerName=r.ownerName||""; }
        else if (r.owner){ if (String(r.owner).endsWith("组")) t.ownerGrp=r.owner; else t.ownerName=r.owner; }
        t.note=r.note||""; t.week=r.week||t.week; t.start=r.start||t.start; t.by=r.by||""; t.at=r.at||"";
      }});
      if (raw.pw && typeof raw.pw === "object") pw = raw.pw;
      if (Array.isArray(raw.users)) rawUsers = raw.users.concat(dataUsers.filter(u=>!raw.users.some(x=>x.u===u.u)));
      const mm = new Map(miles.map(x=>[x.id,x]));
      (raw.miles||[]).forEach(r => { const m = mm.get(r.id); if(m) m.status=r.status||m.status; });
      const mp = new Map(parts.map(x=>[x.id,x]));
      (raw.parts||[]).forEach(r => { const p = mp.get(r.id); if(p) p.status=r.status||p.status; });
      const mr = new Map(risks.map(x=>[x.id,x]));
      (raw.risks||[]).forEach(r => { const x = mr.get(r.id); if(x) x.status=r.status||x.status; });
      if (raw.month) month = raw.month;
      if (raw.refDate) refDate = raw.refDate;
      if (Array.isArray(raw.audit)) audit = raw.audit;
    }
  }catch(e){}
  return {tasks, miles, parts, risks, month, view, refDate, audit, filters, pw, users: rawUsers};
}

function persist(){
  try{
    localStorage.setItem(STORE, JSON.stringify({
      month:S.month, refDate:S.refDate,
      tasks:S.tasks.map(t=>({id:t.id,status:t.status,ownerGrp:t.ownerGrp,ownerName:t.ownerName,done:t.done,note:t.note,week:t.week,start:t.start,month:t.month,by:t.by,at:t.at})),
      pw:S.pw,
      users:S.users,
      miles:S.miles.map(m=>({id:m.id,status:m.status})),
      parts:S.parts.map(p=>({id:p.id,status:p.status})),
      risks:S.risks.map(r=>({id:r.id,status:r.status})),
      audit:S.audit.slice(0,300)
    }));
  }catch(e){ toast("本地保存失败（浏览器限制）"); }
}

/* 写一条操作记录 + 在任务上留痕 */
function note(act, target, from, to){
  const who = ME ? ME.name : "未登录";
  S.audit.unshift({at:nowStr(), by:who, role:ME?ME.role:"guest", act, target:String(target||""), from:String(from==null?"":from), to:String(to==null?"":to)});
  if (S.audit.length > 300) S.audit.length = 300;
}
function stamp(t){ t.by = ME ? ME.name : t.by; t.at = nowStr(); }
function lastLogOf(t){
  return S.audit.find(a => a.target === String(t.id) || a.target === t.name);
}

/* ---------- 统计 ---------- */
const countStatus = () => STATUS.map(st => S.tasks.filter(t=>t.status===st).length);
function byObj(){
  const m = new Map();
  S.tasks.forEach(t => { const o = m.get(t.obj) || {name:t.obj,total:0,done:0}; o.total++; if(t.status==="已完成") o.done++; m.set(t.obj,o); });
  return [...m.values()].sort((a,b)=>b.total-a.total);
}
const byMonth = () => Array.from({length:12},(_,i)=>({
  m:i+1,
  plan:S.tasks.filter(t=>t.month===i+1).length,
  done:S.tasks.filter(t=>t.month===i+1 && t.status==="已完成").length
}));
const acceptance = () => S.miles.filter(m=>m.kind==="A 版验收项");
const milestones = () => S.miles.filter(m=>m.kind==="季度里程碑");

/* ---------- 时间 / 延误 ---------- */
function refDay(){ return S.refDate ? new Date(S.refDate+"T00:00:00") : new Date(); }
function planIdx(){                    /* 1..12 = 计划进行中；0 = 还没开始；13 = 已结束 */
  const d = refDay(), y = d.getFullYear();
  if (y < YEAR) return 0;
  if (y > YEAR) return 13;
  return d.getMonth()+1;
}
function focusMonth(){ return Math.min(12, Math.max(1, planIdx() || 1)); }
function weekOfMonth(d){
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;                 /* 周一为一周起点 */
  return Math.min(5, Math.floor((d.getDate() + offset - 1) / 7) + 1);
}
function planWeek(){ return weekOfMonth(refDay()); }
const fmtDate = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
function startOf(t){
  if (t.start) return new Date(t.start + "T00:00:00");
  return new Date(YEAR, (t.month || 1) - 1, Math.min(28, 1 + ((t.week || 1) - 1) * 7));
}
function applyStart(t, iso){
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return false;
  t.start = iso; t.month = d.getMonth() + 1; t.week = weekOfMonth(d);
  return true;
}
function nextId(){ return S.tasks.reduce((m, t) => Math.max(m, Number(t.id) || 0), 0) + 1; }
function people(){ return (DATA.people||[]).map(p=>p.n); }
function isDelayed(t){
  const pi = planIdx();
  if (t.status === "已完成" || pi === 0) return false;
  if (pi > t.month) return true;                            /* 计划整月已过 */
  return pi === t.month && planWeek() > (t.week || 1);      /* 计划周已过 */
}
function delayMonths(t){ return Math.min(planIdx(),13) - t.month; }
function delayWeeks(t){
  if (!isDelayed(t) || planIdx() !== t.month) return 0;
  return Math.max(0, planWeek() - (t.week || 1));
}
function delayText(t){
  const m = delayMonths(t);
  if (m > 0) return m + " 个月";
  const w = delayWeeks(t);
  return w > 0 ? w + " 周" : "0";
}
function lateMonths(t){
  if (t.status !== "已完成" || !t.done) return 0;
  return Math.max(0, monthIndexOf(t.done) - t.month);
}
function delayedTasks(){ return S.tasks.filter(isDelayed).sort((a,b)=> (delayMonths(b)*4+delayWeeks(b))-(delayMonths(a)*4+delayWeeks(a)) || a.month-b.month); }
function lateDoneTasks(){ return S.tasks.filter(t=> lateMonths(t) > 0).slice(0, 20); }
function delayBadge(t){
  if (t.status === "已完成"){
    const l0 = lateMonths(t);
    return l0 > 0 ? `<span class="badge-late soft">完成晚 ${l0} 个月</span>` : "";
  }
  const n = delayMonths(t), w = delayWeeks(t), l = lateMonths(t);
  if (n > 0) return `<span class="badge-late">延误 ${n} 个月</span>`;
  if (w > 0) return `<span class="badge-late">超期 ${w} 周</span>`;
  if (l > 0) return `<span class="badge-late soft">完成晚 ${l} 个月</span>`;
  return "";
}

/* ---------- 渲染外壳 ---------- */
function render(){
  if (!ME){ showLogin(); return; }
  hideLogin();
  paintMe();
  $$(".tab").forEach(b => {
    b.classList.toggle("active", b.dataset.view === S.view);
    if (S.view === b.dataset.view) b.setAttribute("aria-current","page"); else b.removeAttribute("aria-current");
  });
  const el = $("#view");
  const fn = {dash:viewDash, month:viewMonth, board:viewBoard, gantt:viewGantt,
              table:viewTable, accept:viewAccept, parts:viewParts, risk:viewRisk, log:viewLog}[S.view] || viewDash;
  el.innerHTML = fn();
  if (S.view==="board") wireBoard();
  if (S.view==="table"){ renderRows(); wireFilters(); }
  if (S.view==="month") wireMonth();
  $$("#view .panel").forEach((p,i)=> p.style.animationDelay = (i*35)+"ms");
  window.scrollTo({top:0, behavior:"instant"});
}

function paintMe(){
  const el = $("#me");
  if (!el) return;
  const ini = (ME.name||"游").slice(0,1);
  el.innerHTML = `
    <span class="ava ${ME.role}">${esc(ini)}</span>
    <span class="minfo"><b>${esc(ME.name)}</b><span>${roleName(ME.role)}${ME.group?` · ${esc(ME.group)}`:""}</span></span>
    ${ME.role==="guest" ? "" : `<button class="btn ghost sm" data-pwd>改密</button>`}
    <button class="btn ghost sm" data-logout>退出</button>`;
}

/* ---------- 登录 ---------- */
function mergeUsers(list){
  const base = JSON.parse(JSON.stringify(DATA.users || []));
  const extra = (list||[]).filter(u=>!base.some(b=>b.u===u.u));
  return base.concat(extra);
}
function allUsers(){ return mergeUsers((S && S.users) || []); }

function loginHtml(){
  const list = allUsers().map(u=>`<li><code>${esc(u.u)}</code><span>${esc(u.name)}</span><em>${u.role==="admin"?esc(u.title||"管理员"):esc(u.group||"工程师")}${u.custom?" · 自建":""}</em></li>`).join("");
  return `<div class="login-screen">
    <div class="login-card">
      <div class="login-brand"><span class="brand-rule"></span>
        <div class="brand-txt"><b>枫翎医疗<em>Fenlink</em></b><span>2027 研发任务管理器 · 闭环双侧 A 版</span></div>
      </div>
      <h1>登录</h1>
      <p class="login-sub">用管理员分配的账号登录，系统会记录每一步是谁改的。<br>只看不改，可以直接用游客身份进入。</p>
      <form id="login-form" autocomplete="off">
        <label>账号<input id="lg-u" placeholder="例如 sarah / alex / hw" spellcheck="false" autocomplete="username"></label>
        <label>口令<input id="lg-p" type="password" placeholder="初始口令 123456" autocomplete="current-password"></label>
        <div class="login-err" id="lg-err"></div>
        <button class="btn login-submit" type="submit">登录</button>
      </form>
      <button class="btn ghost login-guest" type="button" id="lg-guest">以游客身份浏览（只读）</button>
      <div class="login-reg">还没有账号？<button type="button" class="linkbtn" id="lg-to-reg">注册新账号</button></div>
      <details class="login-acc">
        <summary>查看可用账号</summary>
        <ul>${list}</ul>
        <div class="login-tip">初始口令均为 <code>123456</code>；CEO（sarah）与研发总监（alex）为管理员，可全局修改；工程师登录后可领取任务、只改自己负责的任务。</div>
      </details>
      <div class="login-foot">本地轻量登录：仅用于区分操作人、生成操作记录；数据仍保存在本机浏览器，不作为账号安全机制。</div>
    </div>
  </div>`;
}

function registerHtml(){
  return `<div class="login-screen">
    <div class="login-card">
      <div class="login-brand"><span class="brand-rule"></span>
        <div class="brand-txt"><b>枫翎医疗<em>Fenlink</em></b><span>2027 研发任务管理器 · 闭环双侧 A 版</span></div>
      </div>
      <h1>注册账号</h1>
      <p class="login-sub">填自己的名字和部门即可开通，初始密码 <code>123456</code>，登录后可自行修改。</p>
      <form id="reg-form" class="form" autocomplete="off">
        <label>姓名<input id="rg-name" maxlength="12" placeholder="例如 王小明"></label>
        <label>部门<select id="rg-dept">${DATA.groups.map(g=>`<option>${esc(g.name)}</option>`).join("")}</select></label>
        <label>登录账号<input id="rg-u" maxlength="20" placeholder="拼音或英文，如 wangxm" spellcheck="false"></label>
        <label>岗位（选填）<input id="rg-title" maxlength="12" placeholder="例如 硬件工程师"></label>
        <div class="login-err" id="rg-err"></div>
        <button class="btn login-submit" type="submit">创建账号</button>
      </form>
      <div class="login-reg">已有账号？<button type="button" class="linkbtn" id="rg-back">返回登录</button></div>
      <div class="login-foot">账号保存在本机浏览器，用于区分操作人与生成操作记录；初始密码 123456，请登录后在右上角「改密」修改。</div>
    </div>
  </div>`;
}

function showRegister(){
  const root = $("#login-root");
  root.innerHTML = registerHtml();
  root.hidden = false;
  $("#rg-back").addEventListener("click", showLogin);
  $("#reg-form").addEventListener("submit", e=>{
    e.preventDefault();
    const name = $("#rg-name").value.trim();
    const dept = $("#rg-dept").value;
    const u = $("#rg-u").value.trim().toLowerCase();
    const title = $("#rg-title").value.trim();
    const err = $("#rg-err");
    if (name.length < 1){ err.textContent = "请填写姓名。"; $("#rg-name").focus(); return; }
    if (!/^[a-z0-9_]{3,20}$/.test(u)){ err.textContent = "登录账号用 3–20 位字母/数字/下划线。"; $("#rg-u").focus(); return; }
    if (allUsers().some(x=>x.u.toLowerCase()===u)){ err.textContent = "这个账号已被占用，换一个。"; $("#rg-u").focus(); return; }
    const acc = {u, name, role:"member", group:dept, title: title || "工程师", pw: hash("123456"), custom:true};
    S.users.push(acc);
    note("注册账号", u, "", `${name} · ${dept}`);
    persist();
    writeSession({u:acc.u, name:acc.name, role:acc.role, group:acc.group||"", title:acc.title||"", at:nowStr()});
    persist();
    toast(`欢迎 ${name}，初始密码 123456，可在右上角「改密」修改`);
    boot();
  });
  const n = $("#rg-name"); if (n) setTimeout(()=>n.focus(), 30);
}

function showLogin(){
  document.body.classList.add("locked");
  $("#me").innerHTML = "";
  $("#view").innerHTML = "";
  const root = $("#login-root");
  root.innerHTML = loginHtml();
  root.hidden = false;
  wireLogin();
  const u = $("#lg-u"); if (u) setTimeout(()=>u.focus(), 30);
}
function hideLogin(){
  document.body.classList.remove("locked");
  const root = $("#login-root");
  root.hidden = true;
  root.innerHTML = "";
}
function wireLogin(){
  $("#login-form").addEventListener("submit", e=>{
    e.preventDefault();
    const u = $("#lg-u").value.trim().toLowerCase();
    const p = $("#lg-p").value;
    const err = $("#lg-err");
    const acc = allUsers().find(x=> x.u.toLowerCase()===u);
    if (!acc){ err.textContent = "账号不存在，请确认后重试。"; return; }
    if (hash(p) !== pwOf(acc)){ err.textContent = "口令不正确。"; return; }
    err.textContent = "";
    writeSession({u:acc.u, name:acc.name, role:acc.role, group:acc.group||"", title:acc.title||"", at:nowStr()});
    note("登录", acc.u, "", roleName(acc.role));
    persist();
    toast(`欢迎，${acc.name}`);
    boot();
  });
  $("#lg-to-reg").addEventListener("click", showRegister);
  $("#lg-guest").addEventListener("click", ()=>{
    writeSession({u:"guest", name:"游客", role:"guest", group:"", title:"", at:nowStr()});
    note("游客进入", "guest", "", "只读");
    persist();
    boot();
  });
}

function boot(){
  hideLogin();
  if (!S.month) S.month = focusMonth();          /* 默认停在当前月 */
  const h = location.hash.replace("#","");
  if (VIEWS.includes(h)) S.view = h;
  render();
}

/* ---------- 概览 ---------- */
function viewDash(){
  const total = S.tasks.length;
  const c = countStatus();
  const done = c[3];
  const rate = total ? Math.round(done/total*1000)/10 : 0;
  const acc = acceptance(), accDone = acc.filter(m=>m.status==="已完成").length;
  const fm = focusMonth();
  const monthTasks = S.tasks.filter(t=>t.month===fm);
  const mDone = monthTasks.filter(t=>t.status==="已完成").length;
  const late = delayedTasks();

  const kpi = (label,val,sub,k="") => `<div class="kpi ${k}"><div class="label">${label}</div><div class="num">${val}</div><div class="sub">${sub}</div></div>`;
  const hint = (c[1]+c[2]+c[3]===0 && !isGuest()) ? `<div class="hint"><b>还没有进度记录。</b>去 <a data-goto="board">看板</a> 把卡片拖到「进行中 / 已完成」，或者到 <a data-goto="month">本月</a> 领取任务——结束时会自动记下是谁改的。</div>` : "";
  const guestHint = isGuest() ? `<div class="hint hint-guest"><b>游客模式（只读）。</b>你可以查看全部内容；如需修改状态或领取任务，请<button class="linkish" data-login>登录</button>。</div>` : "";
  const lateBand = late.length ? `<div class="late-band">
      <div class="late-band-h"><b>延误 ${late.length} 项</b><span>计划时间已过、仍未完成；最久的拖了 ${delayText(late[0])}</span></div>
      <div class="late-band-list">${late.slice(0,5).map(t=>`<button class="late-chip" data-act="open-task" data-id="${t.id}">
        <span class="lb">${delayText(t)}</span><span class="lt">${esc(t.task)}</span><span class="lm">${esc(t.obj)}</span></button>`).join("")}
        ${late.length>5?`<button class="late-more" data-goto="month">还有 ${late.length-5} 项 →</button>`:""}</div>
    </div>` : "";

  return `
  ${guestHint}${hint}${lateBand}
  <div class="kpis">
    ${kpi("任务总数", total, total+" 项 · 12 个月")}
    ${kpi("已完成", done, `进行中 ${c[1]} · 阻塞 ${c[2]}`, "green")}
    ${kpi("完成率", rate + "%", "按任务数统计", "green")}
    ${kpi("本月任务", monthTasks.length, `${fm} 月 · 已完成 ${mDone}`)}
    ${kpi("延误", late.length, late.length? "需重点跟进" : "暂无延误", late.length? "red":"")}
    ${kpi("A 版验收", accDone + " / " + acc.length, "验收项完成情况", "blue")}
    ${kpi("风险项", S.risks.length, "高 3 · 中 6 · 低 1", "red")}
  </div>
  <div class="dash-grid">
    ${donutPanel(c,total,rate)}
    ${objPanel()}
  </div>
  ${monthPanel(fm)}
  <div class="dash-grid2">
    ${milestonePanel(acc, accDone)}
    ${focusPanel(monthTasks, mDone, fm)}
  </div>`;
}

function donutPanel(c,total,rate){
  const R=56, C=2*Math.PI*R, colors=["#C9C9C9","#F37021","#A32B1C","#343434"];
  let acc=0;
  const segs = STATUS.map((st,i)=>{
    const f = total ? c[i]/total : 0;
    const d = `${(f*C).toFixed(3)} ${C.toFixed(3)}`;
    const off = -(acc*C);
    acc += f;
    return `<circle cx="76" cy="76" r="${R}" fill="none" stroke="${colors[i]}" stroke-width="20"
      stroke-dasharray="${d}" stroke-dashoffset="${off.toFixed(3)}" transform="rotate(-90 76 76)"/>`;
  }).join("");
  const legend = STATUS.map((st,i)=>`
    <div class="row"><span class="dot" style="background:${colors[i]}"></span>
      <span class="nm">${st}</span><span class="n">${c[i]} · ${total?Math.round(c[i]/total*100):0}%</span></div>`).join("");
  return `<div class="panel">
    <div class="sec"><h3><i></i>任务状态分布</h3><span>共 ${total} 项</span></div>
    <div class="donut-wrap">
      <div class="donut">
        <svg viewBox="0 0 152 152" width="152" height="152">${segs}</svg>
        <div class="center"><b>${rate}%</b><span>完成率</span></div>
      </div>
      <div class="legend">${legend}</div>
    </div>
  </div>`;
}

function objPanel(){
  const rows = byObj().map(o=>{
    const p = o.total ? Math.round(o.done/o.total*100) : 0;
    return `<div class="obj-row">
      <div class="nm" title="${esc(o.name)}">${esc(o.name)}</div>
      <div class="track"><i style="width:${p}%"></i></div>
      <div class="v">${o.done}/${o.total}</div>
    </div>`;
  }).join("");
  return `<div class="panel">
    <div class="sec"><h3><i></i>对象进度</h3><span>已完成 / 任务数</span></div>
    ${rows}
  </div>`;
}

function monthPanel(cur){
  const data = byMonth();
  const max = Math.max(1, ...data.map(d=>d.plan));
  const cols = data.map(d=>{
    const h = Math.max(Math.round(d.plan/max*150), 3);
    const dh = d.plan ? Math.round(d.done/d.plan*100) : 0;
    return `<div class="mcol ${d.m===cur?"cur":""}" title="${d.m} 月：计划 ${d.plan} · 已完成 ${d.done}">
      <div class="mbars"><div class="bwrap"><b>${d.plan}</b>
        <div class="mbar" style="height:${h}px"><i style="height:${dh}%"></i></div>
      </div></div><span>${d.m}</span></div>`;
  }).join("");
  return `<div class="panel">
    <div class="sec"><h3><i></i>月度节奏</h3><span>每月计划任务 / 已完成 · 当前 ${cur} 月</span></div>
    <div class="mchart">${cols}</div>
    <div class="mlegend"><span><i style="background:#E9E9E9"></i>计划任务（柱高）</span><span><i style="background:#343434"></i>已完成（填充）</span></div>
  </div>`;
}

function milestonePanel(acc, accDone){
  const cards = milestones().map(m=>`
    <div class="mil-card ${m.status==="风险"?"is-risk":""}">
      <div class="t">${esc(m.name)}</div>
      <div class="m">${pill(m.status)}<span>${esc(m.when)}</span></div>
      <div class="d">${esc(m.deliv)}</div>
    </div>`).join("");
  const p = acc.length ? Math.round(accDone/acc.length*100) : 0;
  return `<div class="panel">
    <div class="sec"><h3><i></i>季度里程碑</h3><span>4 个节点</span></div>
    <div class="mil">${cards}</div>
    <div class="accept-bar">
      <div class="top"><span>A 版验收项</span><b>${accDone} / ${acc.length} · ${p}%</b></div>
      <div class="track"><i style="width:${p}%"></i></div>
    </div>
  </div>`;
}

function focusPanel(monthTasks, mDone, fm){
  const list = monthTasks.filter(t=>t.status!=="已完成").slice(0,7);
  const items = list.map(t=>`
    <div class="it" data-act="open-task" data-id="${t.id}">
      <span class="dot ${dotCls(t.status)}"></span>
      <div><div class="tx">${esc(t.task)} ${delayBadge(t)}</div><div class="mt">${esc(t.obj)} · ${esc(t.grp)}${t.ownerGrp?` · ${esc(ownerText(t))}`:""}</div></div>
    </div>`).join("") || `<div class="empty">本月任务已全部完成</div>`;
  const more = monthTasks.filter(t=>t.status!=="已完成").length - list.length;
  return `<div class="panel">
    <div class="sec"><h3><i></i>${fm} 月重点</h3><span>${mDone} / ${monthTasks.length} 已完成${more>0?` · 另 ${more} 项`:" · 点击可编辑"}</span></div>
    <div class="focus">${items}</div>
    <button class="btn ghost sm focus-more" data-goto="month">按周查看本月任务 →</button>
  </div>`;
}

/* ---------- 本月（跟随实际时间，按周拆） ---------- */
function wireMonth(){
  const inp = $("#ref-date");
  if (inp) inp.addEventListener("change", e=>{
    S.refDate = e.target.value;
    persist(); render();
  });
  const clr = $("#ref-clear");
  if (clr) clr.addEventListener("click", ()=>{ S.refDate = ""; persist(); render(); });
}

function weekRange(y, m, w){
  const days = new Date(y, m, 0).getDate();
  const a = (w-1)*7 + 1, b = Math.min(days, w*7);
  return `${m}/${a} – ${m}/${b}`;
}

function viewMonth(){
  const pi = planIdx();
  const fm = focusMonth();
  const d = refDay();
  const y = d.getFullYear(), mo = d.getMonth()+1, day = d.getDate();
  const before = pi < 1, after = pi > 12;
  const weekNow = Math.min(5, Math.ceil(day/7));
  const list = S.tasks.filter(t=>t.month===fm);
  const done = list.filter(t=>t.status==="已完成").length;
  const doing = list.filter(t=>t.status==="进行中").length;
  const late = delayedTasks();
  const p = list.length ? Math.round(done/list.length*100) : 0;

  const title = before
    ? `<b>${YEAR} 年 1 月</b><span>今天 ${mo}/${day}，计划尚未开始，先看第 1 个月</span>`
    : after
      ? `<b>${YEAR} 年 12 月</b><span>计划已收尾，回顾最后一个月</span>`
      : `<b>${YEAR} 年 ${mo} 月</b><span>今天 ${mo}/${day} · 第 ${weekNow} 周</span>`;

  const weeks = [1,2,3,4,5].filter(w => w<=4 || list.some(t=>t.week===w));
  const weeksHtml = weeks.map(w=>{
    const arr = list.filter(t=>t.week===w);
    const wd = arr.filter(t=>t.status==="已完成").length;
    const rows = arr.map(t=>`
      <article class="wrow ${isDelayed(t)?"late":""}" data-act="open-task" data-id="${t.id}">
        <span class="pill p-${cls(t.status)}">${esc(t.status)}</span>
        <div class="wtask"><div class="t">${esc(t.task)}</div>
          <div class="m">${esc(t.obj)} · ${esc(t.grp)}${t.ownerGrp?` · 负责 ${esc(ownerText(t))}`:" · 待分配"}</div></div>
        <div class="wside">${delayBadge(t)}${canClaim(t)?`<button class="btn tiny" data-claim="${t.id}">领取</button>`:""}
          ${t.done?`<span class="wdone">${esc(t.done)}</span>`:""}</div>
      </article>`).join("") || `<div class="empty small">本周没有排任务</div>`;
    return `<section class="week ${w===weekNow && !before && !after ? "is-now":""}">
      <header class="week-head">
        <span class="wn">第 ${w} 周</span><span class="wd">${weekRange(YEAR, fm, w)}</span>
        <span class="wc">${arr.length} 项</span>
        <span class="wp"><i style="width:${arr.length?Math.round(wd/arr.length*100):0}%"></i></span>
      </header>
      <div class="week-body">${rows}</div>
    </section>`;
  }).join("");

  const lateBar = late.length ? `<div class="late-band">
      <div class="late-band-h"><b>有 ${late.length} 项已延误</b><span>计划月已过、仍挂在「未开始 / 进行中 / 阻塞」，请优先处理</span></div>
      <div class="late-band-list">${late.slice(0,6).map(t=>`<button class="late-chip" data-act="open-task" data-id="${t.id}">
        <span class="lb">${delayText(t)}</span><span class="lt">${esc(t.task)}</span><span class="lm">${t.month} 月计划</span></button>`).join("")}</div>
    </div>` : "";

  return `
  <div class="panel month-head">
    <div class="mh-top">
      <div class="mh-title">${title}</div>
      <div class="mh-tools">
        <label class="ref">查看日期<input type="date" id="ref-date" value="${esc(S.refDate || localDate(d))}"></label>
        ${S.refDate?`<button class="btn ghost sm" id="ref-clear">回到今天</button>`:""}
      </div>
    </div>
    <div class="mh-stats">
      <span>本月 <b>${list.length}</b> 项</span><span>已完成 <b>${done}</b></span><span>进行中 <b>${doing}</b></span>
      <span class="${late.length?"red":""}">延误 <b>${late.length}</b></span>
      <span class="mh-prog"><i style="width:${p}%"></i></span><span class="mh-pct">${p}%</span>
    </div>
  </div>
  ${lateBar}
  <div class="weeks">${weeksHtml}</div>`;
}

/* ---------- 看板 ---------- */
function viewBoard(){
  const mon = S.month;
  const list = S.tasks.filter(t=>t.month===mon);
  const done = list.filter(t=>t.status==="已完成").length;
  const p = list.length ? Math.round(done/list.length*100) : 0;
  const chips = Array.from({length:12},(_,i)=>i+1).map(m=>{
    const n = S.tasks.filter(t=>t.month===m).length;
    const late = S.tasks.filter(t=>t.month===m && isDelayed(t)).length;
    return `<button class="mchip ${m===mon?"on":""} ${late?"has-late":""}" data-month="${m}">${m}月<span>${n}</span>${late?`<i class="laten"></i>`:""}</button>`;
  }).join("");
  const cols = STATUS.map((st)=>{
    const arr = list.filter(t=>t.status===st);
    return `<section class="col">
      <header class="col-head"><span class="dot ${dotCls(st)}"></span><b>${st}</b><em>${arr.length}</em></header>
      <div class="col-body" data-status="${st}" data-drop="${canEditTask({owner:"__"})||isGuest()?"0":"1"}">
        ${arr.map(cardHtml).join("") || `<div class="empty">暂无任务</div>`}
      </div>
    </section>`;
  }).join("");
  return `
  <div class="panel board-top-panel">
    <div class="board-top">
      <div class="date"><b>${YEAR} 年 ${mon} 月</b> ｜ 计划 ${list.length} 项 · 已完成 ${done}</div>
      <div class="prog"><div class="track"><i style="width:${p}%"></i></div></div>
      <div class="date">${p}%</div>
      ${isGuest()?"":`<button class="btn tiny new-task" data-new-task>＋ 新增任务</button>`}
    </div>
    <div class="mchips">${chips}</div>
    <div class="note-line">${isGuest()? "游客模式：只能浏览，不能拖动卡片。" : canManage()? "拖拽卡片到另一列即可改状态；手机端点开卡片修改。" : "拖拽自己的卡片可改状态；别人的任务只能看。"} 月份切换只影响看板，数据全局共用。</div>
  </div>
  <div class="kanban">${cols}</div>`;
}

function cardHtml(t){
  const foot = [];
  if (t.ownerGrp) foot.push(`<span class="who">${esc(ownerText(t))}</span>`);
  if (t.done) foot.push(`<span>${esc(t.done)}</span>`);
  if (t.note) foot.push(`<span>备注</span>`);
  const late = isDelayed(t) ? " late" : "";
  return `<article class="card${late}" data-id="${t.id}" data-act="open-task">
    <div class="card-task">${esc(t.task)}</div>
    <div class="card-meta"><span class="tag">${esc(t.obj)}</span><span class="mt">${esc(t.grp)}</span>${delayBadge(t)}</div>
    ${foot.length?`<div class="card-foot">${foot.join("")}</div>`:""}
    ${canClaim(t)?`<div class="card-claim"><button class="btn tiny" data-claim="${t.id}">领取这个任务</button></div>`:""}
  </article>`;
}

function wireBoard(){
  $$(".card").forEach(el=>{
    const t = S.tasks.find(x=>x.id===Number(el.dataset.id));
    if (!t || !canEditTask(t)){ el.setAttribute("draggable","false"); el.classList.add("locked-card"); return; }
    el.setAttribute("draggable","true");
    el.addEventListener("dragstart", e=>{
      e.dataTransfer.setData("text/plain", String(el.dataset.id));
      e.dataTransfer.effectAllowed = "move";
      el.classList.add("dragging");
    });
    el.addEventListener("dragend", ()=> el.classList.remove("dragging"));
  });
  $$(".col-body").forEach(box=>{
    box.addEventListener("dragover", e=>{ e.preventDefault(); e.dataTransfer.dropEffect="move"; box.classList.add("over"); });
    box.addEventListener("dragleave", e=>{ if (!box.contains(e.relatedTarget)) box.classList.remove("over"); });
    box.addEventListener("drop", e=>{
      e.preventDefault(); box.classList.remove("over");
      const id = Number(e.dataTransfer.getData("text/plain"));
      const t = S.tasks.find(x=>x.id===id);
      if (!t) return;
      if (!canEditTask(t)){ toast("这是别人负责的任务，只有管理员能改"); return; }
      const st = box.dataset.status;
      if (t.status===st) return;
      const from = t.status;
      t.status = st;
      if (st==="已完成" && !t.done) t.done = today();
      stamp(t); note("改状态", t.id, from, st);
      persist(); render(); toast(`已移到「${st}」`);
    });
  });
}

/* ---------- 甘特图 ---------- */
function viewGantt(){
  const rows=[]; let i=0;
  const lateByObj = new Map();
  S.tasks.filter(isDelayed).forEach(t => lateByObj.set(t.obj, (lateByObj.get(t.obj)||0)+1));
  while (i < DATA.plan.length){
    let j=i;
    while (j+1 < DATA.plan.length && DATA.plan[j+1].obj === DATA.plan[i].obj) j++;
    const span = j-i+1;
    const lateN = lateByObj.get(DATA.plan[i].obj) || 0;
    for (let k=i;k<=j;k++){
      const p = DATA.plan[k];
      const cells = p.phases.map((v,idx)=>{
        const mon = idx+1;
        const key = ["设计","开发","验证","冻结"].find(x=>v.includes(x)) || "";
        const ph = key==="设计"?"ph-d":key==="开发"?"ph-k":key==="验证"?"ph-v":key==="冻结"?"ph-f":"";
        const star = v.includes("★") ? " star" : "";
        const cur = mon===focusMonth() ? " cur" : "";
        return `<td class="gcell ${ph}${star}${cur}">${esc(v)}</td>`;
      }).join("");
      rows.push(`<tr>${k===i?`<td class="objcell" rowspan="${span}">${esc(p.obj)}${lateN?`<i class="late-dot" title="${lateN} 项延误">${lateN}</i>`:""}</td>`:""}
        <td class="pkg">${esc(p.pkg)}</td><td class="grpc">${esc(p.grp)}</td>${cells}</tr>`);
    }
    i = j+1;
  }
  const chips = Array.from({length:12},(_,i2)=>i2+1).map(m=>
    `<button class="mchip ${m===focusMonth()?"on":""}" data-month="${m}">${m}月</button>`).join("");
  return `<div class="panel">
    <div class="sec"><h3><i></i>${YEAR} 年度甘特图</h3><span>19 个工作包 × 12 个月 · 当前月高亮</span></div>
    <div class="mchips">${chips}</div>
    <div class="legend-inline">
      <span><i style="background:#F7F7F7;box-shadow:inset 0 0 0 1px #E6E6E6"></i>设计</span>
      <span><i style="background:#EDEDED"></i>开发</span>
      <span><i style="background:#FDE8DB"></i>验证</span>
      <span><i style="background:#343434"></i>冻结</span>
      <span><i style="background:#fff;box-shadow:inset 0 0 0 1px #F37021"></i>★ 关键里程碑</span>
      <span><i class="late-dot">3</i>该对象有延误任务</span>
    </div>
    <div class="gantt-wrap">
      <table class="gantt">
        <thead><tr><th class="l objcell">对象</th><th class="l">工作包</th><th class="l">职能组</th>
          ${Array.from({length:12},(_,m)=>`<th class="${m+1===focusMonth()?"cur":""}">${m+1}月</th>`).join("")}</tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>
    </div>
  </div>`;
}

/* ---------- 任务清单 ---------- */
const objs = [...new Set(DATA.tasks.map(t=>t.obj))];
const grps = [...new Set(DATA.tasks.map(t=>t.grp))];
const opt = (arr, cur) => arr.map(v=>`<option value="${esc(v)}" ${v===cur?"selected":""}>${esc(v)}</option>`).join("");

function viewTable(){
  const f = S.filters;
  return `<div class="panel">
    <div class="sec"><h3><i></i>任务清单</h3><span class="sec-tools"><span id="tcount"></span>${isGuest()?"":"<button class=\"btn tiny\" data-new-task>＋ 新增任务</button>"}</span></div>
    <div class="filters">
      <input id="f-q" placeholder="搜索任务 / 交付物 / 负责人 / 备注…" value="${esc(f.q)}">
      <select id="f-obj"><option value="">全部对象</option>${opt(objs,f.obj)}</select>
      <select id="f-grp"><option value="">全部职能组</option>${opt(grps,f.grp)}</select>
      <select id="f-st"><option value="">全部状态</option>${opt(STATUS,f.st)}</select>
      <select id="f-mon"><option value="">全部月份</option>${Array.from({length:12},(_,i)=>i+1).map(m=>`<option value="${m}" ${String(m)===f.mon?"selected":""}>${m}月</option>`).join("")}</select>
    </div>
    <div class="tbl-wrap">
      <table class="tbl">
        <thead><tr><th>#</th><th>对象</th><th>职能组</th><th>计划</th><th>开始</th><th>任务内容</th><th>交付物</th><th>状态</th><th>负责人</th><th>完成日期</th></tr></thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
  </div>`;
}

function filteredTasks(){
  const f = S.filters;
  return S.tasks.filter(t=>{
    if (f.obj && t.obj!==f.obj) return false;
    if (f.grp && t.grp!==f.grp) return false;
    if (f.st && t.status!==f.st) return false;
    if (f.mon && String(t.month)!==String(f.mon)) return false;
    if (f.q){
      const hay = [t.task,t.deliv,t.obj,t.grp,t.note,t.ownerGrp,t.ownerName].join(" ").toLowerCase();
      if (!hay.includes(f.q.toLowerCase())) return false;
    }
    return true;
  });
}

function renderRows(){
  const rows = filteredTasks();
  $("#rows").innerHTML = rows.map(t=>{
    const canEdit = canEditTask(t);
    const statusCell = canEdit
      ? `<select class="inline" data-task-status="${t.id}">${STATUS.map(s=>`<option ${s===t.status?"selected":""}>${s}</option>`).join("")}</select>`
      : pill(t.status);
    const ownerCell = t.ownerGrp
      ? esc(ownerText(t))
      : (canClaim(t) ? `<button class="btn tiny" data-claim="${t.id}">领取</button>` : `<span class="mut">—</span>`);
    return `<tr data-act="open-task" data-id="${t.id}" class="${isDelayed(t)?"row-late":""}">
      <td class="num">${t.id}</td>
      <td>${esc(t.obj)}</td>
      <td class="mut">${esc(t.grp)}</td>
      <td class="ctr">${t.month}月 <span class="wk">W${t.week}</span></td>
      <td class="mut start-cell">${esc(t.start||fmtDate(startOf(t)))}</td>
      <td class="task">${esc(t.task)} ${delayBadge(t)}</td>
      <td class="mut">${esc(t.deliv||"—")}</td>
      <td>${statusCell}</td>
      <td>${ownerCell}</td>
      <td class="mut">${esc(t.done||"—")}</td>
    </tr>`;
  }).join("") || `<tr><td colspan="9"><div class="empty-state">没有符合条件的任务</div></td></tr>`;
  $("#tcount").textContent = `筛选结果 ${rows.length} / ${S.tasks.length} 项`;
}

function wireFilters(){
  $("#f-q").addEventListener("input", e=>{ S.filters.q = e.target.value.trim(); renderRows(); });
  ["obj","grp","st","mon"].forEach(k=>{
    $("#f-"+k).addEventListener("change", e=>{ S.filters[k] = e.target.value; renderRows(); });
  });
}

/* ---------- 验收 ---------- */
function viewAccept(){
  const acc = acceptance();
  const done = acc.filter(m=>m.status==="已完成").length;
  const p = acc.length ? Math.round(done/acc.length*100) : 0;
  const ms = milestones();
  const opts = ["未开始","进行中","已完成","风险"];
  const cell = m => canManage()
    ? `<select class="inline" data-mile-status="${m.id}">${opts.map(s=>`<option ${s===m.status?"selected":""}>${s}</option>`).join("")}</select>`
    : pill(m.status);
  const rows = list => list.map(m=>`<tr>
      <td class="num">${m.id}</td>
      <td class="task">${esc(m.name)}</td>
      <td class="ctr">${esc(m.when)}</td>
      <td class="mut">${esc(m.criteria)}</td>
      <td class="mut">${esc(m.deliv)}</td>
      <td>${cell(m)}</td>
    </tr>`).join("");
  return `<div class="panel" style="margin-bottom:14px">
    <div class="sec"><h3><i></i>A 版验收进度</h3><span>${done} / ${acc.length} 项已完成</span></div>
    <div class="track"><i style="width:${p}%"></i></div>
    <div class="note-line" style="margin-top:8px">完成率 ${p}% · 验收项以交付物通过评审为准${canManage()?"":" · 仅管理员可改状态"}</div>
  </div>
  <div class="panel" style="margin-bottom:14px">
    <div class="sec"><h3><i></i>季度里程碑</h3><span>4 个节点</span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>事项</th><th>时点</th><th>判定标准</th><th>交付物</th><th>状态</th></tr></thead><tbody>${rows(ms)}</tbody></table></div>
  </div>
  <div class="panel">
    <div class="sec"><h3><i></i>A 版验收项</h3><span>15 项 · 全年验收</span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>验收项</th><th>时点</th><th>判定标准</th><th>交付物</th><th>状态</th></tr></thead><tbody>${rows(acc)}</tbody></table></div>
  </div>`;
}

/* ---------- 配件 ---------- */
function viewParts(){
  const opts = ["未启动","询价中","已下单","到货中","验证中","已齐套","风险"];
  const rows = S.parts.map(p=>`<tr>
    <td class="num">${p.id}</td>
    <td><b style="font-weight:600">${esc(p.name)}</b><div class="note-line">${esc(p.spec)}</div></td>
    <td class="mut">${esc(p.module)}</td>
    <td class="ctr">${esc(p.src)}</td>
    <td class="ctr">${esc(p.t1)}</td><td class="ctr">${esc(p.t2)}</td><td class="ctr">${esc(p.t3)}</td><td class="ctr">${esc(p.t4)}</td>
    <td class="mut">${esc(p.note||"—")}</td>
    <td>${canManage()?`<select class="inline" data-part-status="${p.id}">${opts.map(s=>`<option ${s===p.status?"selected":""}>${s}</option>`).join("")}</select>`:pill(p.status)}</td>
  </tr>`).join("");
  return `<div class="panel">
    <div class="sec"><h3><i></i>配件与外购件 · 25 项</h3><span>打样 → 到货 → 验证 → A 版齐套</span></div>
    <div class="note-line" style="margin-bottom:10px">长周期件（电池、馈通、连接器）2 月须先下单；齐套节点统一在 7 月。${canManage()?"":"（仅管理员可改状态）"}</div>
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>#</th><th>配件 / 外购件</th><th>模块</th><th>来源</th><th>打样</th><th>到货</th><th>验证</th><th>齐套</th><th>备注</th><th>状态</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
  </div>`;
}

/* ---------- 风险 ---------- */
function viewRisk(){
  const opts = ["监控中","已触发","已关闭"];
  const cards = S.risks.map(r=>`<div class="risk-card">
    <div class="top"><b>${esc(r.name)}</b><span class="lv lv-${esc(r.level)}">${esc(r.level)}</span></div>
    <p>${esc(r.action)}</p>
    <div class="meta">后果：${esc(r.effect)}</div>
    <div class="foot">
      <span>${esc(r.owner)}</span><span>·</span><span>${esc(r.when)}</span>
      <span style="margin-left:auto">${canManage()
        ? `<select class="inline" data-risk-status="${r.id}">${opts.map(s=>`<option ${s===r.status?"selected":""}>${s}</option>`).join("")}</select>`
        : pill(r.status)}</span>
    </div>
  </div>`).join("");
  return `<div class="panel">
    <div class="sec"><h3><i></i>主要风险与对策</h3><span>${S.risks.length} 条 · 高 3 / 中 6 / 低 1</span></div>
    <div class="grid3">${cards}</div>
  </div>`;
}

/* ---------- 操作记录 ---------- */
function viewLog(){
  const head = `<div class="log-row log-head"><span class="when">时间</span><span class="who">操作人</span><span class="act">动作</span><span class="tgt">对象</span><span class="chg">变化</span></div>`;
  const rows = S.audit.slice(0,200).map(a=>`<div class="log-row">
      <span class="when">${esc(a.at)}</span>
      <span class="who ${a.role}">${esc(a.by)}</span>
      <span class="act">${esc(a.act)}</span>
      <span class="tgt">${esc(a.target)}</span>
      <span class="chg">${a.from||a.to?`${esc(a.from)}${a.from&&a.to?" → ":""}${esc(a.to)}`:""}</span>
    </div>`).join("");
  return `<div class="panel">
    <div class="sec"><h3><i></i>操作记录</h3><span>最近 ${S.audit.length} 条 · 谁在什么时候改了什么</span></div>
    ${S.audit.length ? `<div class="log">${head}${rows}</div>` : `<div class="empty-state">还没有操作记录。登录后每一次改动都会记在这里。</div>`}
  </div>`;
}

/* ---------- 任务详情 ---------- */
function groupOptions(sel){
  return DATA.groups.map(g=>`<option ${g.name===sel?"selected":""}>${esc(g.name)}</option>`).join("");
}
function personOptions(grp, sel){
  const list = (DATA.people||[]).filter(p=>!grp || p.g===grp);
  return `<option value="" ${!sel?"selected":""}>不指定（整组负责）</option>` +
    list.map(p=>`<option ${p.n===sel?"selected":""}>${esc(p.n)}</option>`).join("");
}

function openNewTask(){
  if (isGuest()){ toast("游客不能新增任务"); return; }
  const adm = isAdmin();
  const defStart = fmtDate(new Date(YEAR, focusMonth()-1, 1));
  const firstGrp = adm ? "" : (ME.group || "");
  openModal(`
    <div class="modal-head"><span class="tag">新增任务</span><span class="mt">${adm ? "管理员可指派到任意组" : "工程师只能建给自己所在的组"}</span></div>
    <form class="form" id="nt-form" autocomplete="off">
      <label>任务内容<input id="nt-task" maxlength="60" placeholder="例如：完成电极阻抗复测"></label>
      <div class="row2">
        <label>对象<select id="nt-obj">${objs.map(o=>`<option>${esc(o)}</option>`).join("")}</select></label>
        <label>职能组<select id="nt-grp">${grps.map(g=>`<option>${esc(g)}</option>`).join("")}</select></label>
      </div>
      <div class="row2">
        <label>开始时间<input id="nt-start" type="date" value="${defStart}"></label>
        <label>负责组<select id="nt-ogrp" ${adm?"":"disabled"}>${`<option value="" ${!firstGrp?"selected":""}>未分配</option>` + groupOptions(firstGrp)}</select></label>
      </div>
      <div class="row2">
        <label>负责人（可选）<select id="nt-oname" ${adm?"":"disabled"}>${personOptions(firstGrp,"")}</select></label>
        <label>交付物<input id="nt-deliv" maxlength="30" placeholder="可留空"></label>
      </div>
      <label>备注<textarea id="nt-note" rows="2" placeholder="可留空"></textarea></label>
    </form>
    <div class="modal-actions">
      <button class="btn ghost" data-close>取消</button>
      <button class="btn" id="nt-save">创建任务</button>
    </div>`);
  $("#nt-ogrp").addEventListener("change", e=>{
    $("#nt-oname").innerHTML = personOptions(e.target.value, "");
  });
  $("#nt-save").addEventListener("click", ()=>{
    const task = $("#nt-task").value.trim();
    if (!task){ toast("任务内容不能为空"); $("#nt-task").focus(); return; }
    const start = $("#nt-start").value || defStart;
    const grpOwn = adm ? $("#nt-ogrp").value : (ME.group || "");
    const nameOwn = adm ? $("#nt-oname").value : "";
    const t = {
      id: nextId(), obj: $("#nt-obj").value, grp: $("#nt-grp").value,
      month: 1, week: 1, start: "", task,
      deliv: $("#nt-deliv").value.trim(), dep: "",
      status: grpOwn ? "进行中" : "未开始", ownerGrp: grpOwn, ownerName: nameOwn, done: "",
      note: $("#nt-note").value.trim(), by: "", at: ""
    };
    if (!applyStart(t, start)){ toast("开始时间无效"); return; }
    stamp(t);
    S.tasks.push(t);
    note("新增任务", t.id, "—", `${t.task}${grpOwn ? " @ " + ownerText(t) : ""}`);
    persist(); closeModal(); render();
    toast(`已新增任务 #${t.id}${grpOwn ? "，负责 " + ownerText(t) : ""}`);
  });
}

function openTask(id){
  const t = S.tasks.find(x=>x.id===id);
  if (!t) return;
  const editable = canEditTask(t);
  const claimable = canClaim(t);
  const last = lastLogOf(t);
  const meta = `
    <div class="modal-head"><span class="tag">${esc(t.obj)}</span><span class="mt">${esc(t.grp)} · ${esc(t.start||fmtDate(startOf(t)))} 开始 · ${t.month} 月第 ${t.week} 周</span></div>
    <h2>${esc(t.task)}</h2>
    <div class="kvs">
      <div><b>交付物</b><span>${esc(t.deliv||"—")}</span></div>
      <div><b>依赖 / 配合</b><span>${esc(t.dep||"—")}</span></div>
      <div><b>负责人</b><span>${ownerText(t)||"未分配"}${delayBadge(t)}</span></div>
      ${last?`<div><b>最后更新</b><span>${esc(last.by)} · ${esc(last.at)} · ${esc(last.act)}</span></div>`:""}
    </div>`;

  if (editable && isAdmin()){
    openModal(`${meta}
      <div class="form">
        <label>任务内容<input id="m-task" maxlength="60" value="${esc(t.task)}"></label>
        <div class="row2">
          <label>对象<select id="m-obj">${objs.map(o=>`<option ${o===t.obj?"selected":""}>${esc(o)}</option>`).join("")}</select></label>
          <label>职能组<select id="m-grp">${grps.map(g=>`<option ${g===t.grp?"selected":""}>${esc(g)}</option>`).join("")}</select></label>
        </div>
        <div class="row2">
          <label>交付物<input id="m-deliv" maxlength="30" value="${esc(t.deliv)}"></label>
          <label>依赖 / 配合<input id="m-dep" maxlength="20" value="${esc(t.dep)}"></label>
        </div>
        <label>状态<select id="m-status">${STATUS.map(s=>`<option ${s===t.status?"selected":""}>${s}</option>`).join("")}</select></label>
        <div class="row2">
          <label>开始时间<input id="m-start" type="date" value="${esc(t.start||fmtDate(startOf(t)))}"><span class="fhint">改这里会自动重算所属月份与第几周</span></label>
          <label>负责组<select id="m-ogrp"><option value="" ${!t.ownerGrp?"selected":""}>未分配</option>${groupOptions(t.ownerGrp)}</select></label>
        </div>
        <div class="row2">
          <label>负责人（可选）<select id="m-oname">${personOptions(t.ownerGrp, t.ownerName)}</select></label>
          <label>完成日期<input id="m-done" type="date" value="${esc(t.done)}"></label>
        </div>
        <label>备注<textarea id="m-note" rows="3" placeholder="进展、卡点、下一步…">${esc(t.note)}</textarea></label>
      </div>
      <div class="modal-actions">
        <button class="btn ghost" data-close>取消</button>
        <button class="btn" id="m-save">保存</button>
      </div>`);
    $("#m-ogrp").addEventListener("change", e=>{
      $("#m-oname").innerHTML = personOptions(e.target.value, "");
    });
    $("#m-save").addEventListener("click", ()=>{
      const from = t.status, fromOwner = ownerText(t), fromStart = t.start || fmtDate(startOf(t));
      const fromTask = [t.task, t.obj, t.grp, t.deliv, t.dep].join("|");
      t.status = $("#m-status").value;
      t.task = $("#m-task").value.trim() || t.task;
      t.obj = $("#m-obj").value; t.grp = $("#m-grp").value;
      t.deliv = $("#m-deliv").value.trim(); t.dep = $("#m-dep").value.trim();
      t.done = $("#m-done").value;
      if ($("#m-start").value && applyStart(t, $("#m-start").value) === false) toast("开始时间无效");
      t.ownerGrp = $("#m-ogrp").value;
      t.ownerName = t.ownerGrp ? $("#m-oname").value : "";
      t.note = $("#m-note").value.trim();
      if (fromTask !== [t.task, t.obj, t.grp, t.deliv, t.dep].join("|")) note("改任务内容", t.id, "", "已编辑");
      if (fromStart !== t.start && t.start) note("改开始时间", t.id, fromStart, t.start);
      stamp(t);
      if (from !== t.status) note("改状态", t.id, from, t.status);
      if (fromOwner !== ownerText(t)) note("改负责人", t.id, fromOwner||"未分配", ownerText(t)||"未分配");
      note("更新详情", t.id, "", t.note ? "含备注" : "");
      persist(); closeModal(); render(); toast("已保存");
    });
    return;
  }

  if (editable){
    openModal(`${meta}
      <div class="form">
        <label>状态<select id="m-status">${STATUS.map(s=>`<option ${s===t.status?"selected":""}>${s}</option>`).join("")}</select></label>
        <div class="row2">
          <label>所属计划<span class="ro">${t.month} 月 · 第 ${t.week} 周</span><span class="fhint">时间与分配由管理员排定；如需调整，找 Sarah 或 Alex</span></label>
          <label>完成日期<input id="m-done" type="date" value="${esc(t.done)}"></label>
        </div>
        <label>备注<textarea id="m-note" rows="3" placeholder="进展、卡点、下一步…">${esc(t.note)}</textarea></label>
      </div>
      <div class="modal-actions">
        <button class="btn ghost" data-close>取消</button>
        <button class="btn" id="m-save">保存</button>
      </div>`);
    $("#m-save").addEventListener("click", ()=>{
      const from = t.status;
      t.status = $("#m-status").value;
      t.done = $("#m-done").value;
      if (t.status==="已完成" && !t.done) t.done = today();
      t.note = $("#m-note").value.trim();
      stamp(t);
      if (from !== t.status) note("改状态", t.id, from, t.status);
      note("更新详情", t.id, "", t.note ? "含备注" : "");
      persist(); closeModal(); render(); toast("已保存");
    });
    return;
  }

  if (claimable){
    openModal(`${meta}
      <div class="hint" style="margin:14px 0 0">这个任务还没分配给任何组。领取后会挂到「${esc(ME.group||ME.name)}」，状态自动变为「进行中」，之后你就可以更新它。</div>
      <div class="modal-actions">
        <button class="btn ghost" data-close>取消</button>
        <button class="btn" id="m-claim">领取任务</button>
      </div>`);
    $("#m-claim").addEventListener("click", ()=> claim(t.id));
    return;
  }

  openModal(`${meta}
    <div class="note-line" style="margin-top:14px">${isGuest()? "游客只能查看。登录后可领取未分配的任务。" : "只有管理员或负责组可以修改。"}${t.note?`<div style="margin-top:8px">备注：${esc(t.note)}</div>`:""}</div>
    <div class="modal-actions"><button class="btn ghost" data-close>关闭</button></div>`);
}

function claim(id){
  const t = S.tasks.find(x=>x.id===id);
  if (!t) return;
  if (!canClaim(t)){ toast(isGuest()? "游客不能领取任务" : "这个任务已经分配或已完成"); return; }
  t.ownerGrp = ME.group || ME.name;
  t.ownerName = "";
  if (t.status !== "已完成") t.status = "进行中";
  stamp(t);
  note("领取任务", t.id, "未分配", ownerText(t));
  persist(); closeModal(); render(); toast(`已领取：${t.task.slice(0,12)}…`);
}

function openPwd(){
  if (isGuest()){ toast("游客没有账号密码"); return; }
  openModal(`
    <div class="modal-head"><span class="tag">账号</span><span class="mt">${esc(ME.name)} · ${esc(ME.title||"")}</span></div>
    <h2>修改密码</h2>
    <div class="form">
      <label>当前密码<input id="pw-old" type="password" autocomplete="current-password"></label>
      <label>新密码（至少 4 位）<input id="pw-new" type="password" autocomplete="new-password"></label>
      <label>再输一次<input id="pw-new2" type="password" autocomplete="new-password"></label>
      <div class="hint" style="margin-top:4px">密码只保存在本机浏览器，换设备需重新设置；忘记后可让管理员在浏览器里重置数据。</div>
    </div>
    <div class="modal-actions">
      <button class="btn ghost" data-close>取消</button>
      <button class="btn" id="pw-save">保存新密码</button>
    </div>`);
  $("#pw-save").addEventListener("click", ()=>{
    const old = $("#pw-old").value, a = $("#pw-new").value, b = $("#pw-new2").value;
    if (hash(old) !== pwOf(ME.u)){ toast("当前密码不正确"); return; }
    if (a.length < 4){ toast("新密码至少 4 位"); return; }
    if (a !== b){ toast("两次输入不一致"); return; }
    S.pw[ME.u] = hash(a);
    note("修改密码", ME.u, "", "");
    persist(); closeModal(); toast("密码已更新");
  });
}


function openModal(html){
  $("#modal-root").innerHTML = `<div class="overlay" data-close><div class="dialog">${html}</div></div>`;
  $(".dialog").addEventListener("click", e=>{
    e.stopPropagation();
    const btn = e.target.closest("[data-close]");
    /* 注意：overlay 也带 data-close，且是 .dialog 的祖先，所以必须确认按钮在弹窗内部 */
    if (btn && btn.closest(".dialog")) closeModal();
  });
  document.body.classList.add("lock");
}
function closeModal(){
  $("#modal-root").innerHTML = "";
  if (ME) document.body.classList.remove("lock");
}

/* ---------- toast ---------- */
let toastTimer;
function toast(msg){
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg; el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> el.classList.remove("on"), 1800);
}

/* ---------- 事件 ---------- */
document.addEventListener("click", e=>{
  const go = e.target.closest("[data-goto]");
  if (go){ S.view = go.dataset.goto; location.hash = S.view; render(); return; }
  const tab = e.target.closest(".tab");
  if (tab){ S.view = tab.dataset.view; location.hash = S.view; render(); return; }
  const chip = e.target.closest(".mchip");
  if (chip){ S.month = Number(chip.dataset.month); persist(); if (S.view!=="gantt") S.view="board"; render(); return; }
  if (e.target.closest("[data-logout]")){
    const nm = ME && ME.name;
    if (ME) note("退出登录", nm, "", "");
    persist(); clearSession(); toast("已退出"); render(); return;
  }
  if (e.target.closest("[data-login]")){ clearSession(); render(); return; }
  const cl = e.target.closest("[data-claim]");
  if (cl){ e.stopPropagation(); claim(Number(cl.dataset.claim)); return; }
  if (e.target.closest("[data-pwd]")){ openPwd(); return; }
  if (e.target.closest("[data-new-task]")){ openNewTask(); return; }
  if (e.target.closest("[data-close]")){ closeModal(); return; }
  const item = e.target.closest("[data-act='open-task']");
  if (item && !e.target.closest("select,input,textarea,button")){
    openTask(Number(item.dataset.id)); return;
  }
});

document.addEventListener("change", e=>{
  const ts = e.target.dataset.taskStatus;
  if (ts){
    const t = S.tasks.find(x=>x.id===Number(ts));
    if (!t) return;
    if (!canEditTask(t)){ toast("只有管理员或该任务负责人可以改"); render(); return; }
    const from = t.status;
    t.status = e.target.value;
    if (t.status==="已完成" && !t.done) t.done = today();
    stamp(t); note("改状态", t.id, from, t.status);
    persist(); render(); toast("状态已更新");
    return;
  }
  const ms = e.target.dataset.mileStatus;
  if (ms){
    if (!canManage()){ toast("仅管理员可改验收状态"); render(); return; }
    const m = S.miles.find(x=>x.id===Number(ms));
    if (m){ const from=m.status; m.status = e.target.value; note("改验收状态", m.name, from, m.status); persist(); render(); toast("状态已更新"); }
    return;
  }
  const ps = e.target.dataset.partStatus;
  if (ps){
    if (!canManage()){ toast("仅管理员可改配件状态"); render(); return; }
    const p = S.parts.find(x=>x.id===Number(ps));
    if (p){ const from=p.status; p.status = e.target.value; note("改配件状态", p.name, from, p.status); persist(); render(); toast("状态已更新"); }
    return;
  }
  const rs = e.target.dataset.riskStatus;
  if (rs){
    if (!canManage()){ toast("仅管理员可改风险状态"); render(); return; }
    const r = S.risks.find(x=>x.id===Number(rs));
    if (r){ const from=r.status; r.status = e.target.value; note("改风险状态", r.name, from, r.status); persist(); render(); toast("状态已更新"); }
  }
});

document.addEventListener("keydown", e=>{ if (e.key==="Escape") closeModal(); });

/* ---------- 导出 / 导入 / 重置 ---------- */
$("#btn-export").addEventListener("click", ()=>{
  const payload = {
    app:"SNM-2027-task-manager", version:2, exportedAt:new Date().toISOString(),
    month:S.month, refDate:S.refDate, audit:S.audit,
    tasks:S.tasks.map(t=>({id:t.id,status:t.status,ownerGrp:t.ownerGrp,ownerName:t.ownerName,done:t.done,note:t.note,week:t.week,start:t.start,month:t.month,by:t.by,at:t.at})),
    pw:S.pw,
    users:S.users,
    miles:S.miles.map(m=>({id:m.id,status:m.status})),
    parts:S.parts.map(p=>({id:p.id,status:p.status})),
    risks:S.risks.map(r=>({id:r.id,status:r.status}))
  };
  const blob = new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `SNM-2027-任务进度-${today()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast("已导出进度 JSON");
});

$("#btn-import").addEventListener("click", ()=>{
  if (isGuest()){ toast("游客不能导入数据"); return; }
  $("#file").click();
});
$("#file").addEventListener("change", e=>{
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const raw = JSON.parse(reader.result);
      if (!raw || !raw.tasks) throw new Error("格式不对");
      const mt = new Map(S.tasks.map(x=>[x.id,x]));
      raw.tasks.forEach(r=>{ const t = mt.get(r.id); if(t){
        t.status=r.status||t.status; t.done=r.done||"";
        if (r.ownerGrp !== undefined){ t.ownerGrp=r.ownerGrp||""; t.ownerName=r.ownerName||""; }
        else if (r.owner){ if (String(r.owner).endsWith("组")) t.ownerGrp=r.owner; else t.ownerName=r.owner; }
        t.note=r.note||""; t.week=r.week||t.week; t.start=r.start||t.start; t.by=r.by||""; t.at=r.at||"";
      }});
      const mm = new Map(S.miles.map(x=>[x.id,x]));
      (raw.miles||[]).forEach(r=>{ const m = mm.get(r.id); if(m) m.status=r.status||m.status; });
      const mp = new Map(S.parts.map(x=>[x.id,x]));
      (raw.parts||[]).forEach(r=>{ const p = mp.get(r.id); if(p) p.status=r.status||p.status; });
      const mr = new Map(S.risks.map(x=>[x.id,x]));
      (raw.risks||[]).forEach(r=>{ const x = mr.get(r.id); if(x) x.status=r.status||x.status; });
      if (raw.month) S.month = raw.month;
      if (Array.isArray(raw.users)) S.users = mergeUsers(raw.users);
      if (raw.pw && typeof raw.pw === "object") S.pw = raw.pw;
      if (raw.refDate) S.refDate = raw.refDate;
      if (Array.isArray(raw.audit)) S.audit = raw.audit.concat(S.audit).slice(0,300);
      note("导入数据", file.name, "", `${raw.tasks.length} 条任务`);
      persist(); render(); toast("已导入 " + raw.tasks.length + " 条任务进度");
    }catch(err){ toast("导入失败：文件格式不正确"); }
    e.target.value = "";
  };
  reader.readAsText(file);
});

$("#btn-reset").addEventListener("click", ()=>{
  if (!isAdmin()){ toast("只有管理员可以重置数据"); return; }
  if (!confirm("确定清空本机保存的全部进度、备注与操作记录？此操作不可撤销。")) return;
  localStorage.removeItem(STORE);
  location.reload();
});

window.addEventListener("hashchange", ()=>{
  const h = location.hash.replace("#","");
  if (VIEWS.includes(h) && h!==S.view){ S.view = h; render(); }
});

/* ---------- 启动 ---------- */
(function init(){
  const h = location.hash.replace("#","");
  if (VIEWS.includes(h)) S.view = h;
  if (!ME){ showLogin(); return; }
  boot();
})();
