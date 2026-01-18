// ============================
// MONE Frontend — Apps Script (GET payload) [anti-CORS] + LITE
// - Usa listAllLite (rápido)
// - Wizard Acompañado: tipo -> día -> hora -> confirmar
// - Menos refresh + feedback "Cargando..."
// ============================

const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzyPCXL-xYmDh_ngIT11duRxOKQ8Yl3jdm0LrhsHOdGXuFS358uEConokoTFWG8XgEpYQ/exec"; // .../exec

const LS_SESSION = "mone_session";
function loadSession(){ try{return JSON.parse(localStorage.getItem(LS_SESSION));}catch{return null;} }
function saveSession(s){ localStorage.setItem(LS_SESSION, JSON.stringify(s)); }
function clearSession(){ localStorage.removeItem(LS_SESSION); }

async function api(action, payload={}){
  if (!SCRIPT_URL || SCRIPT_URL.includes("PEGA_AQUI")) throw new Error("Falta configurar SCRIPT_URL en app.js");
  const params = new URLSearchParams();
  params.set("action", action);
  params.set("payload", JSON.stringify(payload));
  const url = `${SCRIPT_URL}?${params.toString()}`;
  const res = await fetch(url, { method:"GET", cache:"no-store" });
  let data;
  try { data = await res.json(); }
  catch { throw new Error(`Respuesta no válida (HTTP ${res.status})`); }
  if(!data.ok) throw new Error(data.error || "API error");
  return data;
}

let DB = { me:null, users:[], requests:[], ratings:[], notifications:[] };
let BUSY = false;

function setBusy(on, msg="Cargando…"){
  BUSY = on;
  const el = document.getElementById("busyBar");
  if(!el) return;
  el.style.display = on ? "flex" : "none";
  const t = document.getElementById("busyText");
  if(t) t.textContent = msg;
}

function truthy(v){
  if(v===true) return true;
  if(typeof v==="string") return v.toLowerCase()==="true";
  return Boolean(v);
}

function userRatingLabel(userId){
  const u = DB.users.find(x=>String(x.id)===String(userId));
  if(!u || !Number(u.ratingCount)) return "Sin valoraciones";
  const avg = (Number(u.ratingSum)/Number(u.ratingCount)).toFixed(1);
  return `${avg} / 5 (${u.ratingCount})`;
}

function hasRated(requestId, fromUserId){
  return DB.ratings.some(r => String(r.requestId)===String(requestId) && String(r.fromUserId)===String(fromUserId));
}

function statusChip(status){
  const map = {
    "NUEVA": { cls:"new", label:"Buscando acompañante" },
    "ACEPTADA": { cls:"accepted", label:"Acompañante asignado" },
    "CIERRE_SOLICITADO": { cls:"pending", label:"Confirma finalización" },
    "COMPLETADA": { cls:"accepted", label:"Completada" }
  };
  const m = map[status] || {cls:"", label:status};
  return `<span class="chip ${m.cls}">${m.label}</span>`;
}

/* ---------- NAV ---------- */
function moneNav(which){
  const home = document.getElementById("home");
  const help = document.getElementById("help");
  const notifications = document.getElementById("notifications");

  const navHome = document.getElementById("navHome");
  const navHelp = document.getElementById("navHelp");
  const navNotif = document.getElementById("navNotif");

  const show = (el,on)=>{ if(el) el.style.display = on ? "block":"none"; };
  show(home, which==="home");
  show(help, which==="help");
  show(notifications, which==="notifications");

  if(navHome) navHome.classList.toggle("active", which==="home");
  if(navHelp) navHelp.classList.toggle("active", which==="help");
  if(navNotif) navNotif.classList.toggle("active", which==="notifications");

  if(which==="notifications") renderNotifications();
}

/* ---------- AUTH ---------- */
async function moneRegister(){
  const name = (document.getElementById("regName")?.value || "").trim();
  const role = document.getElementById("regRole")?.value;
  const zone = document.getElementById("regZone")?.value;
  const adminPass = (document.getElementById("adminPass")?.value || "").trim();

  if(!name){ alert("Pon un nombre"); return; }
  if(role === "admin" && !adminPass){
    alert("Para crear admin necesitas la contraseña.");
    return;
  }

  try{
    setBusy(true, "Creando cuenta…");
    const data = await api("register",{name,role,zone, adminPass});
    saveSession({userId: data.user.id});
    window.location.href = "dashboard.html";
  } catch(e){
    alert("Error en registro: " + e.message);
  } finally {
    setBusy(false);
  }
}

async function moneLogin(){
  const name = (document.getElementById("name")?.value || "").trim();
  const role = (document.getElementById("role")?.value || "").trim();
  if(!name){ alert("Pon un nombre"); return; }

  try{
    setBusy(true, "Entrando…");
    const data = await api("login",{name,role});
    saveSession({userId: data.user.id});
    window.location.href = "dashboard.html";
  } catch(e){
    alert("Login: " + e.message);
  } finally {
    setBusy(false);
  }
}

function moneLogout(){
  clearSession();
  window.location.href = "index.html";
}

/* ---------- BOOT / REFRESH (LITE) ---------- */
async function moneBootDashboard(){
  const session = loadSession();
  if(!session?.userId){ window.location.href="index.html"; return; }

  try{
    setBusy(true, "Cargando…");
    const data = await api("listAllLite",{userId: session.userId});
    DB = {
      me: data.me,
      users: data.users||[],
      requests: data.requests||[],
      ratings: data.ratings||[],
      notifications: data.notifications||[]
    };

    const who = document.getElementById("whoami");
    if(who) who.textContent = `${DB.me.name} · ${DB.me.zone}`;

    const rolePill = document.getElementById("rolePill");
    if(rolePill) rolePill.textContent = (DB.me.role==="acompañado" ? "Acompañado" : DB.me.role==="acompañante" ? "Acompañante" : "Admin");

    const tag = document.getElementById("verifyTag");
    if(tag){
      if(DB.me.role==="acompañante" && !truthy(DB.me.verified)) tag.style.display = "inline-flex";
      else tag.style.display = "none";
    }

    const views = {
      "acompañado": "view-acompañado",
      "acompañante": "view-acompañante",
      "admin": "view-admin"
    };
    Object.values(views).forEach(id=>{
      const el = document.getElementById(id);
      if(el) el.style.display="none";
    });
    const v = document.getElementById(views[DB.me.role]);
    if(v) v.style.display="block";

    updateNotifUI();
    moneNav("home");
    renderAll();

  } catch(e){
    alert("Error cargando: " + e.message);
    moneLogout();
  } finally {
    setBusy(false);
  }
}

async function refreshLite_(msg="Actualizando…"){
  if(BUSY) return;
  try{
    setBusy(true, msg);
    const data = await api("listAllLite",{userId: DB.me.id});
    DB = {
      me: data.me,
      users: data.users||[],
      requests: data.requests||[],
      ratings: data.ratings||[],
      notifications: data.notifications||[]
    };

    const tag = document.getElementById("verifyTag");
    if(tag){
      if(DB.me.role==="acompañante" && !truthy(DB.me.verified)) tag.style.display="inline-flex";
      else tag.style.display="none";
    }

    renderAll();
    updateNotifUI();
  } finally {
    setBusy(false);
  }
}

/* ---------- WIZARD ACOMPAÑADO ---------- */
const WIZ = { step: 1, type: null, date: null, time: null, notes: "" };

function wizShow(step){
  WIZ.step = step;
  const s1 = document.getElementById("wizStep1");
  const s2 = document.getElementById("wizStep2");
  const s3 = document.getElementById("wizStep3");
  const s4 = document.getElementById("wizStep4");
  if(s1) s1.style.display = step===1 ? "block" : "none";
  if(s2) s2.style.display = step===2 ? "block" : "none";
  if(s3) s3.style.display = step===3 ? "block" : "none";
  if(s4) s4.style.display = step===4 ? "block" : "none";

  const p = document.getElementById("wizProgress");
  if(p) p.textContent = step<=3 ? `Paso ${step} de 3` : "Confirmar";

  const sum = document.getElementById("wizSummary");
  if(sum){
    const parts = [];
    if(WIZ.type) parts.push(WIZ.type);
    if(WIZ.date) parts.push(WIZ.date);
    if(WIZ.time) parts.push(WIZ.time);
    sum.textContent = parts.length ? parts.join(" · ") : "—";
  }
}

function wizStart(){
  WIZ.step = 1; WIZ.type=null; WIZ.date=null; WIZ.time=null; WIZ.notes="";
  const notes = document.getElementById("wizNotes");
  if(notes) notes.value="";
  wizShow(1);
}

function wizPickType(t){
  WIZ.type = t;
  // marcar visualmente
  document.querySelectorAll("[data-wiztype]").forEach(btn=>{
    btn.classList.toggle("selected", btn.getAttribute("data-wiztype")===t);
  });
  wizShow(2);
}

function wizNextFromDate(){
  const d = document.getElementById("wizDate")?.value;
  if(!d){ alert("Elige un día"); return; }
  WIZ.date = d;
  wizShow(3);
}

function wizNextFromTime(){
  const t = document.getElementById("wizTime")?.value;
  if(!t){ alert("Elige una hora"); return; }
  WIZ.time = t;
  WIZ.notes = (document.getElementById("wizNotes")?.value || "").trim();
  wizShow(4);
}

function wizBack(){
  if(WIZ.step===2) wizShow(1);
  else if(WIZ.step===3) wizShow(2);
  else if(WIZ.step===4) wizShow(3);
}

async function wizConfirm(){
  if(!WIZ.type || !WIZ.date || !WIZ.time){
    alert("Falta completar la solicitud.");
    return;
  }
  const when = `${WIZ.date} ${WIZ.time}${WIZ.notes ? " · " + WIZ.notes : ""}`;
  try{
    await api("createRequest",{userId: DB.me.id, type: WIZ.type, when});
    await refreshLite_("Guardando solicitud…");
    wizStart();
    // feedback suave
    toast_("Solicitud enviada");
  } catch(e){
    alert("Error creando: " + e.message);
  }
}

/* ---------- REQUESTS (companion/admin) ---------- */
async function moneClaimRequest(requestId){
  try{
    await api("claimRequest",{companionId: DB.me.id, requestId});
    await refreshLite_("Aceptando…");
    toast_("Aceptada");
  } catch(e){
    alert("No se pudo aceptar: " + e.message);
  }
}

async function moneRequestClose(requestId){
  try{
    await api("requestClose",{companionId: DB.me.id, requestId});
    await refreshLite_("Marcando finalizado…");
    toast_("Cierre solicitado");
  } catch(e){
    alert("Error cierre: " + e.message);
  }
}

async function moneConfirmClose(requestId){
  try{
    await api("confirmClose",{accompaniedId: DB.me.id, requestId});
    await refreshLite_("Confirmando…");
    toast_("Confirmado");
  } catch(e){
    alert("Error confirmación: " + e.message);
  }
}

/* ---------- RATINGS (stars) ---------- */
function starsWidgetHTML(requestId, targetUserId){
  const id = `stars_${requestId}_${targetUserId}`;
  return `
    <div class="starbox" role="group" aria-label="Valoración de 1 a 5">
      <div class="stars" id="${id}">
        ${[1,2,3,4,5].map(n=>`
          <button class="starbtn" type="button" aria-label="${n} estrellas"
            onclick="moneClickStar('${requestId}','${targetUserId}',${n})">★</button>
        `).join("")}
      </div>
      <div class="starhint">Toca una estrella</div>
    </div>
  `;
}

function paintStars(containerId,n){
  const box = document.getElementById(containerId);
  if(!box) return;
  box.querySelectorAll(".starbtn").forEach((b,i)=>b.classList.toggle("on", i<n));
}

async function moneClickStar(requestId, targetUserId, score){
  if(hasRated(requestId, DB.me.id)){
    alert("Ya has valorado este acompañamiento.");
    return;
  }
  paintStars(`stars_${requestId}_${targetUserId}`, score);

  try{
    await api("submitRating",{fromUserId: DB.me.id, requestId, toUserId: targetUserId, score});
    await refreshLite_("Guardando valoración…");
    toast_("Valoración enviada");
  } catch(e){
    alert("Error valoración: " + e.message);
  }
}

/* ---------- NOTIFICATIONS ---------- */
function updateNotifUI(){
  if(!DB.me) return;
  const unread = DB.notifications.filter(n=>!truthy(n.read)).length;

  const badge = document.getElementById("notifBadge");
  const pill = document.getElementById("notifCountPill");
  if(badge){
    badge.style.display = unread>0 ? "inline-flex":"none";
    badge.textContent = String(unread);
  }
  if(pill) pill.textContent = unread>0 ? `${unread} sin leer` : "Todo al día";
}

function renderNotifications(){
  const list = document.getElementById("notifList");
  if(!list) return;

  const items = DB.notifications.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  if(!items.length){
    list.innerHTML = `<div class="item"><p class="muted">No tienes notificaciones aún.</p></div>`;
    return;
  }

  list.innerHTML = items.map(n=>{
    const read = truthy(n.read);
    const dotClass = read ? "notifDot read" : "notifDot";
    const d = new Date(n.createdAt);
    const whenTxt = `${d.toLocaleDateString()} ${String(d.toLocaleTimeString()).slice(0,5)}`;

    return `
      <div class="item">
        <div class="notif">
          <div class="${dotClass}"></div>
          <div style="flex:1;">
            <p class="notifTitle">${n.title}</p>
            <p class="notifBody">${n.body}</p>
            <p class="notifMeta">${whenTxt}</p>
            <div class="actions">
              ${read ? "" : `<button class="btn ghost" onclick="moneMarkNotificationRead('${n.id}')">Marcar leído</button>`}
            </div>
          </div>
        </div>
      </div>
    `;
  }).join("");

  updateNotifUI();
}

async function moneMarkNotificationRead(notifId){
  try{
    await api("markNotifRead",{userId: DB.me.id, notifId});
    await refreshLite_("Actualizando…");
  } catch(e){
    alert("Error notif: " + e.message);
  }
}

async function moneMarkAllNotificationsRead(){
  try{
    await api("markAllNotifRead",{userId: DB.me.id});
    await refreshLite_("Marcando leído…");
  } catch(e){
    alert("Error notif: " + e.message);
  }
}

async function moneClearNotifications(){
  if(!confirm("¿Vaciar notificaciones?")) return;
  try{
    await api("clearNotifications",{userId: DB.me.id});
    await refreshLite_("Vaciando…");
  } catch(e){
    alert("Error notif: " + e.message);
  }
}

/* ---------- ADMIN ---------- */
async function moneToggleVerified(userId, nextVal){
  try{
    await api("setUserVerified",{adminId: DB.me.id, userId, verified: nextVal});
    await refreshLite_("Actualizando…");
  } catch(e){
    alert("Error verificación: " + e.message);
  }
}

/* ---------- RENDER ---------- */
function renderAll(){
  if(DB.me.role==="acompañado") renderAccompanied();
  if(DB.me.role==="acompañante") renderCompanion();
  if(DB.me.role==="admin") renderAdmin();
  updateNotifUI();
}

function renderAccompanied(){
  // wizard always visible, list requests below
  const list = document.getElementById("myRequests");
  if(!list) return;

  const reqs = DB.requests
    .filter(r=>String(r.accompaniedId)===String(DB.me.id))
    .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));

  if(!reqs.length){
    list.innerHTML = `<div class="item"><p class="muted">Aún no tienes solicitudes. Pulsa “Pedir acompañamiento”.</p></div>`;
    return;
  }

  list.innerHTML = reqs.map(r=>{
    const showComp = (["ACEPTADA","CIERRE_SOLICITADO","COMPLETADA"].includes(r.status))
      ? `<p class="meta"><b>Acompañante:</b> ${r.companionName} · <span class="muted small">${userRatingLabel(r.companionId)}</span></p>` : "";

    const confirmBtn = (r.status==="CIERRE_SOLICITADO")
      ? `<button class="btn primary big" onclick="moneConfirmClose('${r.id}')">Confirmar finalización</button>` : "";

    const rateBlock = (r.status==="COMPLETADA" && !hasRated(r.id, DB.me.id))
      ? starsWidgetHTML(r.id, r.companionId)
      : (r.status==="COMPLETADA" ? `<span class="muted small">Gracias, valoración enviada.</span>` : "");

    return `
      <div class="item">
        <h4>${r.type}</h4>
        <p class="meta"><b>Cuándo:</b> ${r.when}</p>
        ${showComp}
        ${statusChip(r.status)}
        <div class="actions">
          ${confirmBtn}
          ${rateBlock}
        </div>
      </div>
    `;
  }).join("");
}

function renderCompanion(){
  const avail = document.getElementById("availableRequests");
  const active = document.getElementById("myAssignmentsActive");
  if(!avail || !active) return;

  const available = DB.requests
    .filter(r=>r.status==="NUEVA" && r.zone===DB.me.zone)
    .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));

  if(!available.length){
    avail.innerHTML = `<div class="item"><p class="muted">No hay solicitudes nuevas en tu barrio.</p></div>`;
  } else {
    avail.innerHTML = available.map(r=>`
      <div class="item compact">
        <div class="rowline">
          <div>
            <h4>${r.type}</h4>
            <p class="meta">${r.when}</p>
            <p class="meta muted small">${r.accompaniedName} · ${r.zone}</p>
          </div>
          <div class="actions">
            <button class="btn primary" onclick="moneClaimRequest('${r.id}')">Aceptar</button>
          </div>
        </div>
        ${truthy(DB.me.verified) ? "" : `<p class="hint">⚠️ No verificado: un admin debe validarte.</p>`}
      </div>
    `).join("");
  }

  const mineShow = DB.requests
    .filter(r=>String(r.companionId)===String(DB.me.id))
    .filter(r=>["ACEPTADA","CIERRE_SOLICITADO","COMPLETADA"].includes(r.status))
    .sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));

  if(!mineShow.length){
    active.innerHTML = `<div class="item"><p class="muted">No tienes acompañamientos aún.</p></div>`;
    return;
  }

  active.innerHTML = mineShow.map(r=>{
    const closeBtn = (r.status==="ACEPTADA")
      ? `<button class="btn primary" onclick="moneRequestClose('${r.id}')">Finalizado</button>` : "";

    const waiting = (r.status==="CIERRE_SOLICITADO")
      ? `<span class="muted small">Esperando confirmación.</span>` : "";

    const rateBlock = (r.status==="COMPLETADA" && !hasRated(r.id, DB.me.id))
      ? starsWidgetHTML(r.id, r.accompaniedId)
      : (r.status==="COMPLETADA" ? `<span class="muted small">Valoración enviada.</span>` : "");

    return `
      <div class="item">
        <h4>${r.type}</h4>
        <p class="meta"><b>Cuándo:</b> ${r.when}</p>
        <p class="meta muted small">${r.accompaniedName} · ${r.zone}</p>
        ${statusChip(r.status)}
        <div class="actions">
          ${closeBtn}
          ${waiting}
          ${rateBlock}
        </div>
      </div>
    `;
  }).join("");
}

function renderAdmin(){
  const box = document.getElementById("adminUsers");
  if(!box) return;

  const companions = DB.users
    .filter(u=>u.role==="acompañante")
    .sort((a,b)=>String(a.name).localeCompare(String(b.name)));

  if(!companions.length){
    box.innerHTML = `<div class="item"><p class="muted">No hay acompañantes aún.</p></div>`;
    return;
  }

  box.innerHTML = companions.map(u=>{
    const isV = truthy(u.verified);
    return `
      <div class="item">
        <div class="rowline">
          <div>
            <h4>${u.name}</h4>
            <p class="meta"><b>${u.zone}</b> · ${isV ? "Verificado" : "No verificado"}</p>
            <p class="meta muted small">${userRatingLabel(u.id)}</p>
          </div>
          <div class="actions">
            <button class="btn ${isV ? "danger" : "primary"}"
              onclick="moneToggleVerified('${u.id}', ${isV ? "false" : "true"})">
              ${isV ? "Quitar" : "Verificar"}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

/* ---------- Toast ---------- */
function toast_(text){
  const el = document.getElementById("toast");
  if(!el) return;
  el.textContent = text;
  el.style.display = "block";
  el.classList.add("show");
  setTimeout(()=>{ el.classList.remove("show"); el.style.display="none"; }, 1300);
}

/* ---------- expose ---------- */
window.moneRegister = moneRegister;
window.moneLogin = moneLogin;
window.moneBootDashboard = moneBootDashboard;
window.moneLogout = moneLogout;

window.moneNav = moneNav;

window.wizStart = wizStart;
window.wizPickType = wizPickType;
window.wizNextFromDate = wizNextFromDate;
window.wizNextFromTime = wizNextFromTime;
window.wizBack = wizBack;
window.wizConfirm = wizConfirm;

window.moneClaimRequest = moneClaimRequest;
window.moneRequestClose = moneRequestClose;
window.moneConfirmClose = moneConfirmClose;

window.moneClickStar = moneClickStar;

window.moneMarkNotificationRead = moneMarkNotificationRead;
window.moneMarkAllNotificationsRead = moneMarkAllNotificationsRead;
window.moneClearNotifications = moneClearNotifications;

window.moneToggleVerified = moneToggleVerified;
