// ─── CORE RECONNECT — shared across Anchor · Esquiva · El Diablito ───────────
// Each reconnect.html defines window.BRAND and window.T before loading this file:
//
//   window.BRAND = {
//     prefix:      'an_',           // localStorage namespace
//     defaultLang: 'en',
//     langs:       ['en','es','pt'],
//   };
//   window.T = { en:{...}, es:{...}, pt:{...} }; // brand-specific translations
//
// Deployment note: see sync-shared.sh for multi-domain deploy.

const _B = window.BRAND;

// ── NATIVE BRIDGE CONTRACT ─────────────────────────────────────────────────────
// window.MYLINE_NUMBER        — string: activated number e.g. "+52 55 1234 5678"
// window.MYLINE_DETECTED_PKGS — string[]: installed package names (Android only)
// window.onVerificationCode(appId) — called by native when SMS/call code captured
//
// ⚠️  FOUNDER REVIEW REQUIRED — SPEC §9.4
// Auto-capture requires RECEIVE_SMS + READ_CALL_LOG on Android.
// DO NOT add to Android manifest until Reconnector + Founder sign off.

// ── APPS LIST ─────────────────────────────────────────────────────────────────
const APPS = [
  {id:'whatsapp',   name:'WhatsApp',      icon:'💬', weight:100, pkg:'com.whatsapp',                     deeplink:'whatsapp://'},
  {id:'bbva',       name:'BBVA',          icon:'🏦', weight:95,  pkg:'com.bancomer.mobilebanking',        deeplink:'bbvamx://'},
  {id:'banamex',    name:'Citibanamex',   icon:'🏦', weight:95,  pkg:'com.citibank.mobile.mx',            deeplink:'citi://'},
  {id:'santander',  name:'Santander',     icon:'🏦', weight:95,  pkg:'es.bancosantander.apps.supermovil', deeplink:'supermovil://'},
  {id:'banorte',    name:'Banorte',       icon:'🏦', weight:95,  pkg:'com.banorte.movil',                 deeplink:'banorte://'},
  {id:'telegram',   name:'Telegram',      icon:'✈️', weight:90,  pkg:'org.telegram.messenger',            deeplink:'tg://'},
  {id:'signal',     name:'Signal',        icon:'🔒', weight:80,  pkg:'org.thoughtcrime.securesms',        deeplink:'sgnl://'},
  {id:'uber',       name:'Uber',          icon:'🚗', weight:70,  pkg:'com.ubercab',                       deeplink:'uber://'},
  {id:'rappi',      name:'Rappi',         icon:'🛵', weight:70,  pkg:'com.grability.rappi',               deeplink:'rappi://'},
  {id:'mercadopago',name:'Mercado Pago',  icon:'💳', weight:65,  pkg:'com.mercadopago.android.px',        deeplink:'mercadopago://'},
];

const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const detectedPkgs = window.MYLINE_DETECTED_PKGS || null;

function getVisibleApps() {
  if (isIOS || !detectedPkgs) return [...APPS];
  return APPS.filter(a => detectedPkgs.includes(a.pkg));
}

// ── STATE ─────────────────────────────────────────────────────────────────────
const DONE_KEY    = _B.prefix + 'reconnect_done';
const SKIPPED_KEY = _B.prefix + 'reconnect_skipped';
const REVISIT_KEY = _B.prefix + 'reconnect_revisit';
const LANG_KEY    = _B.prefix + 'lang';

let lang        = localStorage.getItem(LANG_KEY) || detectLang();
const myNumber  = window.MYLINE_NUMBER || '';
let doneSet     = new Set(JSON.parse(localStorage.getItem(DONE_KEY)    || '[]'));
let skippedSet  = new Set(JSON.parse(localStorage.getItem(SKIPPED_KEY) || '[]'));
let revisitQueue  = JSON.parse(localStorage.getItem(REVISIT_KEY) || '[]');
let waitingId   = null;
let waitingStartTs = null;
let timerInterval  = null;

function detectLang() {
  try {
    const tz  = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const nav = (navigator.language || '').toLowerCase();
    const isBR = /^America\/(Sao_Paulo|Noronha|Manaus|Porto_Velho|Boa_Vista|Belem|Fortaleza|Recife|Maceio|Aracaju|Salvador)|^Brazil/.test(tz);
    const isPT = /^Europe\/Lisbon|^Atlantic\/(Azores|Madeira)/.test(tz);
    const isES = /^America\/(Mexico|Bogota|Lima|Santiago|Argentina|Caracas|Guayaquil|Montevideo|Asuncion|La_Paz|Costa_Rica|El_Salvador|Guatemala|Managua|Panama|Tegucigalpa)|^Europe\/Madrid|^Atlantic\/Canary/.test(tz);
    if ((isBR || isPT || nav.startsWith('pt')) && T.pt) return 'pt';
    if ((isES || nav.startsWith('es')) && T.es) return 'es';
    return _B.defaultLang;
  } catch(e) { return _B.defaultLang; }
}

function renderLangPills() {
  const c = document.getElementById('lang-pills');
  if (!c) return;
  c.innerHTML = _B.langs.map(lc =>
    `<button class="lang-pill${lc === lang ? ' active' : ''}" data-lang="${lc}" onclick="setLang('${lc}')">${lc.toUpperCase()}</button>`
  ).join('');
}

function setLang(l) {
  lang = l; localStorage.setItem(LANG_KEY, l);
  document.querySelectorAll('#lang-pills .lang-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.lang === l);
  });
  renderAll();
}

// ⚠️ DO NOT wire RECEIVE_SMS + READ_CALL_LOG — Founder review required (spec §9.4)
window.onVerificationCode = function(appId) {
  if (appId === waitingId) markDone(appId);
};

function initiateReconnectById(id) {
  if (waitingId) return;
  const app = APPS.find(a => a.id === id);
  if (!app) return;
  waitingId = id; waitingStartTs = Date.now();
  window.location.href = app.deeplink;
  startTimer(); renderApps();
}

function startTimer() {
  clearInterval(timerInterval);
  timerInterval = setInterval(tickTimer, 1000);
}

function tickTimer() {
  if (!waitingStartTs) return;
  const remaining = Math.max(0, Math.ceil((60000 - (Date.now() - waitingStartTs)) / 1000));
  const el = document.getElementById('active-timer');
  if (el) el.textContent = T[lang].timer(remaining);
  if (remaining <= 0) {
    clearInterval(timerInterval); timerInterval = null;
    const r = document.getElementById('btn-resend');
    if (r) r.style.display = 'block';
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && waitingId) tickTimer();
});

function resendById(id) {
  const app = APPS.find(a => a.id === id);
  if (!app) return;
  waitingStartTs = Date.now();
  const r = document.getElementById('btn-resend');
  if (r) r.style.display = 'none';
  window.location.href = app.deeplink;
  startTimer();
}

function iOSConfirmById(id) {
  if (id === waitingId) markDone(id);
}

// spec §10: skip clears timer if the app was mid-wait; app goes to skipped section, never hidden
// spec §10: skip also prunes revisitQueue if this app was previously revisited
function skipById(id) {
  if (waitingId === id) {
    clearInterval(timerInterval); timerInterval = null;
    waitingId = null; waitingStartTs = null;
  }
  skippedSet.add(id);
  revisitQueue = revisitQueue.filter(x => x !== id);
  localStorage.setItem(SKIPPED_KEY, JSON.stringify([...skippedSet]));
  localStorage.setItem(REVISIT_KEY, JSON.stringify(revisitQueue));
  renderAll();
}

// spec §10: revisit appends literally last — after all currently pending apps, never re-sorted by weight
function revisitById(id) {
  skippedSet.delete(id);
  if (!revisitQueue.includes(id)) revisitQueue.push(id);
  localStorage.setItem(SKIPPED_KEY, JSON.stringify([...skippedSet]));
  localStorage.setItem(REVISIT_KEY, JSON.stringify(revisitQueue));
  renderAll();
}

function markDone(appId) {
  clearInterval(timerInterval); timerInterval = null;
  waitingId = null; waitingStartTs = null;
  doneSet.add(appId);
  skippedSet.delete(appId);
  revisitQueue = revisitQueue.filter(x => x !== appId);
  localStorage.setItem(DONE_KEY,    JSON.stringify([...doneSet]));
  localStorage.setItem(SKIPPED_KEY, JSON.stringify([...skippedSet]));
  localStorage.setItem(REVISIT_KEY, JSON.stringify(revisitQueue));
  const app = APPS.find(a => a.id === appId);
  if (app) showToast(T[lang].toast(app.name));
  renderAll();
  setTimeout(() => { const el = document.querySelector('.active-wrap'); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); }, 80);
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2600);
}

function renderAll() {
  const t = T[lang];
  document.documentElement.lang = lang;
  document.getElementById('nav-back').textContent   = t.nav_back;
  document.getElementById('prog-label').textContent = t.prog_label;
  document.getElementById('num-label').textContent  = t.num_label;
  renderNumber(); renderApps(); updateProgress();
}

function renderNumber() {
  const t = T[lang];
  const disp = document.getElementById('num-display');
  const copy = document.getElementById('btn-copy');
  if (myNumber) {
    disp.className = 'num-display'; disp.textContent = myNumber;
    copy.style.display = 'block'; copy.textContent = t.btn_copy;
  } else {
    disp.className = 'num-pending'; disp.textContent = t.num_pending;
    copy.style.display = 'none';
  }
}

function copyNum() {
  if (!myNumber) return;
  const btn = document.getElementById('btn-copy'), t = T[lang];
  navigator.clipboard.writeText(myNumber).then(() => {
    btn.textContent = t.btn_copied; btn.classList.add('copied');
    setTimeout(() => { btn.textContent = t.btn_copy; btn.classList.remove('copied'); }, 2000);
  });
}

function renderApps() {
  const t = T[lang];
  const visible    = getVisibleApps();
  const allPending = visible.filter(a => !doneSet.has(a.id) && !skippedSet.has(a.id));
  // spec §10: normal pending sorted by weight; revisited apps appended in revisit order
  const normal    = allPending.filter(a => !revisitQueue.includes(a.id)).sort((a,b) => b.weight - a.weight);
  const revisited = revisitQueue.filter(id => allPending.some(a => a.id === id)).map(id => allPending.find(a => a.id === id));
  const pending   = [...normal, ...revisited];
  const done      = visible.filter(a => doneSet.has(a.id)).sort((a,b) => b.weight - a.weight);
  const skipped   = visible.filter(a => skippedSet.has(a.id)).sort((a,b) => b.weight - a.weight);

  if (visible.length === 0) { document.getElementById('app-list').innerHTML = ''; return; }

  let html = '';
  const [active, ...queue] = pending;

  if (active) {
    const isWaiting = waitingId === active.id;
    const elapsed   = waitingStartTs ? Date.now() - waitingStartTs : 0;
    const remaining = Math.max(0, Math.ceil((60000 - elapsed) / 1000));
    const path    = t.paths[active.id] || '';
    const numLine = myNumber ? ` → ${myNumber}` : '';

    html += `<div class="active-wrap">
      <div class="active-card">
        <div class="active-hdr">
          <div class="active-hdr-name">${active.icon} ${active.name}</div>
          ${isWaiting ? `<span class="active-timer" id="active-timer" onclick="window.onVerificationCode('${active.id}')" title="dev: simulate code">${t.timer(remaining)}</span>` : ''}
        </div>
        <div class="active-body">
          <div class="hint-path">${path}${numLine}</div>
          ${isWaiting ? `<div class="capture-note">${isIOS ? t.note_ios : t.note_android}</div>` : ''}
          <div class="btn-row">
            <button class="btn-reconnect" onclick="initiateReconnectById('${active.id}')" ${isWaiting?'disabled':''}>${isWaiting ? t.btn_waiting : t.btn_start(active.name)}</button>
            <button class="btn-skip" onclick="skipById('${active.id}')">${t.btn_skip}</button>
          </div>
          ${isWaiting && isIOS ? `<button class="btn-ios-confirm" onclick="iOSConfirmById('${active.id}')">${t.btn_ios}</button>` : ''}
          ${isWaiting ? `<button class="btn-resend" id="btn-resend" onclick="resendById('${active.id}')">${t.btn_resend}</button>` : ''}
        </div>
      </div>
    </div>`;
  }

  if (queue.length) {
    html += `<div class="queue-section"><div class="queue-label">${t.lbl_next}</div>`;
    queue.forEach(app => {
      html += `<div class="queue-item"><div class="queue-left"><span class="queue-icon">${app.icon}</span><span class="queue-name">${app.name}</span></div><span class="q-badge pend">—</span></div>`;
    });
    html += '</div>';
  }

  if (done.length) {
    html += `<div class="queue-section" style="margin-top:12px"><div class="queue-label">${t.lbl_done}</div>`;
    done.forEach(app => {
      html += `<div class="queue-item"><div class="queue-left"><span class="queue-icon">${app.icon}</span><span class="queue-name">${app.name}</span></div><span class="q-badge done">✓</span></div>`;
    });
    html += '</div>';
  }

  // spec §10: skipped apps always visible, always revisitable
  if (skipped.length) {
    html += `<div class="queue-section" style="margin-top:12px"><div class="queue-label">${t.lbl_skipped}</div>`;
    skipped.forEach(app => {
      html += `<div class="queue-item"><div class="queue-left"><span class="queue-icon">${app.icon}</span><span class="queue-name">${app.name}</span></div><button class="btn-revisit" onclick="revisitById('${app.id}')">${t.btn_revisit}</button></div>`;
    });
    html += '</div>';
  }

  document.getElementById('app-list').innerHTML = html;

  if (waitingId && waitingStartTs && (Date.now() - waitingStartTs) >= 60000) {
    const r = document.getElementById('btn-resend');
    if (r) r.style.display = 'block';
  }
}

function updateProgress() {
  const t = T[lang];
  const visible = getVisibleApps();
  const n     = visible.filter(a => doneSet.has(a.id)).length;
  const total = visible.length;
  document.getElementById('prog-fill').style.width = total ? (n/total*100)+'%' : '0%';
  document.getElementById('prog-count').textContent = t.prog_count(n, total);
  // spec §10: completion requires all apps done — skipped apps block it
  const comp = document.getElementById('complete-screen');
  if (total > 0 && n >= total) {
    comp.className = 'complete show';
    document.getElementById('comp-hed').innerHTML = t.comp_hed;
    document.getElementById('comp-sub').textContent = t.comp_sub;
  } else { comp.className = 'complete'; }
}

// ── INIT ──────────────────────────────────────────────────────────────────────
renderLangPills();
renderAll();
