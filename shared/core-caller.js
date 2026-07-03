// ─── CORE CALLER — shared across Anchor · Esquiva · El Diablito ───────────────
// Each caller.html defines window.BRAND before loading this file:
//
//   window.BRAND = {
//     prefix:      'an_',           // localStorage namespace
//     displayName: 'Anchor',        // SIP UA display_name
//     defaultLang: 'en',            // fallback / primary language
//     langs:       ['en','es','pt'], // supported languages in cycle order
//     onlineClass: true,            // toggle body.is-online on SIP register (Anchor only)
//     L: { en:{...}, es:{...}, pt:{...} }  // translation strings
//   };
//
// Deployment note: referenced as ../shared/core-caller.js in dev. For production
// on separate domains, run sync-shared.sh to copy into each brand directory and
// update the script src to ./core-caller.js before deploying.

const _B = window.BRAND;
const LS = {
  get: k => localStorage.getItem(_B.prefix + k) || '',
  set: (k, v) => localStorage.setItem(_B.prefix + k, v)
};

let ua = null, session = null, incoming = null;
let muted = false, timerID = null, secs = 0, dialed = '';
let lang = _B.defaultLang;

function l(k) { return (_B.L[lang] || _B.L[_B.defaultLang])[k] || k; }

// ── I18N ──────────────────────────────────────────────────────────────────────
function renderLangPills() {
  const c = document.getElementById('lang-pills');
  if (!c) return;
  c.innerHTML = _B.langs.map(lc =>
    `<button class="lang-pill${lc === lang ? ' active' : ''}" data-lang="${lc}" onclick="setLang('${lc}')">${lc.toUpperCase()}</button>`
  ).join('');
}

function setLang(newLang) {
  if (!_B.L[newLang]) return;
  lang = newLang;
  LS.set('lang', lang);
  applyLang();
}

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('#lang-pills .lang-pill').forEach(b => {
    b.classList.toggle('active', b.dataset.lang === lang);
  });
  document.getElementById('mh-sub').textContent = l('mh_sub');
  document.getElementById('setup-hed').textContent = l('setup_hed');
  document.getElementById('setup-sub').textContent = l('setup_sub');
  document.getElementById('lbl-user').textContent = l('lbl_user');
  document.getElementById('lbl-pass').textContent = l('lbl_pass');
  document.getElementById('lbl-ws').textContent = l('lbl_ws');
  document.getElementById('lbl-domain').textContent = l('lbl_domain');
  document.getElementById('btn-connect').textContent = l('btn_connect');
  document.getElementById('btn-call').textContent = l('btn_call');
  document.getElementById('settings-link').textContent = l('settings_link');
  document.getElementById('btn-mute').textContent = muted ? l('btn_unmute') : l('btn_mute');
  document.getElementById('btn-kpad').textContent = l('btn_kpad');
  document.getElementById('btn-hangup').textContent = l('btn_hangup');
  document.getElementById('incoming-hed').textContent = l('incoming_hed');
  document.getElementById('btn-answer').textContent = l('btn_answer');
  document.getElementById('btn-reject').textContent = l('btn_reject');
  if (!dialed) {
    const d = document.getElementById('display');
    d.textContent = l('empty_display');
  }
}

// ── STATUS ────────────────────────────────────────────────────────────────────
function setStatus(key, blink) {
  document.getElementById('status-text').textContent = l('st_' + key);
  const blocks = document.getElementById('status-blocks');
  const sqs = blocks.querySelectorAll('.sq');
  const active = ['online','calling','ringing','incoming','incall'].includes(key);
  sqs.forEach(s => s.classList.toggle('on', active));
  blocks.classList.toggle('blinking', !!blink);
}

// ── SCREENS ───────────────────────────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function showSetup() {
  document.getElementById('inp-user').value = LS.get('user');
  document.getElementById('inp-ws').value = LS.get('ws') || 'wss://global.sip.twilio.com:5061';
  document.getElementById('inp-domain').value = LS.get('domain') || 'libregroup.sip.us1.twilio.com';
  showScreen('screen-setup');
}

// ── TOAST ─────────────────────────────────────────────────────────────────────
let toastT;
function toast(msg, dur = 3000) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), dur);
}

// ── DIALPAD ───────────────────────────────────────────────────────────────────
function pressKey(d) {
  dialed += d;
  const el = document.getElementById('display');
  el.textContent = dialed;
  el.classList.remove('empty');
  el.dataset.empty = 'false';
}

function backspace() {
  dialed = dialed.slice(0, -1);
  const el = document.getElementById('display');
  if (dialed) {
    el.textContent = dialed;
    el.classList.remove('empty');
  } else {
    el.textContent = l('empty_display');
    el.classList.add('empty');
    el.dataset.empty = 'true';
  }
}

// ── SIP ───────────────────────────────────────────────────────────────────────
function connect() {
  const user   = document.getElementById('inp-user').value.trim();
  const pass   = document.getElementById('inp-pass').value;
  const ws     = document.getElementById('inp-ws').value.trim();
  const domain = document.getElementById('inp-domain').value.trim();

  if (!user || !pass || !ws || !domain) { toast(l('toast_fill')); return; }

  LS.set('user', user); LS.set('ws', ws); LS.set('domain', domain);
  setStatus('connecting', true);
  if (ua) { try { ua.stop(); } catch (e) {} ua = null; }

  const socket = new JsSIP.WebSocketInterface(ws);
  ua = new JsSIP.UA({
    sockets: [socket],
    uri: `sip:${user}@${domain}`,
    password: pass,
    display_name: _B.displayName,
    register: true,
    register_expires: 600,
    connection_recovery_min_interval: 2,
    connection_recovery_max_interval: 30,
  });

  ua.on('registered', () => {
    if (_B.onlineClass) document.body.classList.add('is-online');
    setStatus('online', false); toast(l('toast_online')); showScreen('screen-dialer');
  });
  ua.on('unregistered', () => {
    if (_B.onlineClass) document.body.classList.remove('is-online');
    setStatus('offline', false);
  });
  ua.on('registrationFailed', e => {
    if (_B.onlineClass) document.body.classList.remove('is-online');
    setStatus('error', true); toast(l('toast_error') + (e.cause ? ' · ' + e.cause : ''));
  });
  ua.on('disconnected', () => {
    if (_B.onlineClass) document.body.classList.remove('is-online');
    setStatus('offline', false);
  });

  ua.on('newRTCSession', data => {
    const s = data.session;
    if (s.direction === 'incoming') {
      incoming = s;
      const num = s.remote_identity?.uri?.user || '???';
      document.getElementById('incoming-num').textContent = num;
      document.getElementById('overlay-incoming').classList.add('active');
      setStatus('incoming', true);
      s.on('ended', () => { document.getElementById('overlay-incoming').classList.remove('active'); incoming = null; if (!session) setStatus('online', false); });
      s.on('failed', () => { document.getElementById('overlay-incoming').classList.remove('active'); incoming = null; if (!session) setStatus('online', false); });
    }
  });

  ua.start();
}

// ── MAKE CALL ─────────────────────────────────────────────────────────────────
function makeCall() {
  if (!ua || !ua.isRegistered()) { toast(l('toast_no_line')); return; }
  if (!dialed) { toast(l('toast_no_num')); return; }

  const domain = LS.get('domain') || 'libregroup.sip.us1.twilio.com';
  session = ua.call(`sip:${dialed}@${domain}`, {
    mediaConstraints: { audio: true, video: false },
    pcConfig: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
  });

  openInCall(dialed, false);
  session.on('progress', () => { setStatus('calling', true); document.getElementById('incall-hed').textContent = l('incall_calling'); });
  session.on('confirmed', () => { setStatus('incall', false); document.getElementById('incall-hed').textContent = l('incall_incall'); startTimer(); bindAudio(session); });
  session.on('ended', () => endCall());
  session.on('failed', e => { endCall(); toast((e.cause || 'FAILED').toUpperCase()); });
}

// ── ANSWER / REJECT ───────────────────────────────────────────────────────────
function answerCall() {
  if (!incoming) return;
  const num = incoming.remote_identity?.uri?.user || '???';
  incoming.answer({ mediaConstraints: { audio: true, video: false } });
  session = incoming; incoming = null;
  document.getElementById('overlay-incoming').classList.remove('active');
  openInCall(num, true);
  setStatus('incall', false);
  document.getElementById('incall-hed').textContent = l('incall_incall');
  startTimer(); bindAudio(session);
  session.on('ended', endCall);
  session.on('failed', endCall);
}

function rejectCall() {
  if (!incoming) return;
  incoming.terminate(); incoming = null;
  document.getElementById('overlay-incoming').classList.remove('active');
  setStatus('online', false);
}

// ── IN-CALL UI ────────────────────────────────────────────────────────────────
function openInCall(num, confirmed) {
  document.getElementById('incall-num').textContent = num;
  document.getElementById('incall-hed').textContent = confirmed ? l('incall_incall') : l('incall_calling');
  document.getElementById('incall-timer').textContent = '00:00';
  document.getElementById('overlay-incall').classList.add('active');
}

function hangup() {
  if (session) { try { session.terminate(); } catch (e) {} }
  endCall();
}

function endCall() {
  session = null; stopTimer();
  document.getElementById('overlay-incall').classList.remove('active');
  document.getElementById('dtmf-pad').classList.add('hidden');
  muted = false;
  document.getElementById('btn-mute').textContent = l('btn_mute');
  document.getElementById('btn-mute').classList.remove('muted');
  setStatus('online', false);
  toast(l('toast_ended'));
}

function toggleMute() {
  if (!session) return;
  muted = !muted;
  muted ? session.mute() : session.unmute();
  document.getElementById('btn-mute').textContent = muted ? l('btn_unmute') : l('btn_mute');
  document.getElementById('btn-mute').classList.toggle('muted', muted);
}

function toggleDTMF() { document.getElementById('dtmf-pad').classList.toggle('hidden'); }
function sendDTMF(d) { if (session) { try { session.sendDTMF(d); } catch (e) {} } }

// ── AUDIO ─────────────────────────────────────────────────────────────────────
function bindAudio(s) {
  const el = document.getElementById('remote-audio');
  const pc = s.connection;
  if (!pc) return;
  pc.ontrack = e => { if (e.streams[0]) el.srcObject = e.streams[0]; };
  if (pc.getReceivers) {
    pc.getReceivers().forEach(r => {
      if (r.track?.kind === 'audio' && !el.srcObject) el.srcObject = new MediaStream([r.track]);
    });
  }
}

// ── TIMER ─────────────────────────────────────────────────────────────────────
function startTimer() {
  secs = 0;
  timerID = setInterval(() => {
    secs++;
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    document.getElementById('incall-timer').textContent = m + ':' + s;
  }, 1000);
}

function stopTimer() { clearInterval(timerID); timerID = null; secs = 0; }

// ── KEYBOARD ──────────────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (!document.getElementById('screen-dialer').classList.contains('active')) return;
  if (document.activeElement.tagName === 'INPUT') return;
  if ('0123456789*#'.includes(e.key)) pressKey(e.key);
  if (e.key === 'Backspace') { e.preventDefault(); backspace(); }
  if (e.key === 'Enter') makeCall();
});

// ── INIT ──────────────────────────────────────────────────────────────────────
(function init() {
  const saved = LS.get('lang');
  if (saved && _B.L[saved]) {
    lang = saved;
  } else {
    const tz  = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
    const nav = (navigator.language || '').toLowerCase();
    const isBR = /brazil|sao_paulo|recife|manaus|belem|fortaleza|maceio|cuiaba|porto_velho|boa_vista/.test(tz);
    const isPT = /lisbon|azores|madeira/.test(tz);
    const isES = /mexico|monterrey|hermosillo|mazatlan|chihuahua|tijuana|cancun|merida|bogota|lima|santiago|argentina|caracas|guayaquil|montevideo|asuncion|la_paz|costa_rica|el_salvador|guatemala|managua|panama|tegucigalpa|madrid|canary/.test(tz);
    if ((isBR || isPT || nav.startsWith('pt')) && _B.L.pt) lang = 'pt';
    else if ((isES || nav.startsWith('es')) && _B.L.es)   lang = 'es';
    else if (nav.startsWith('en') && _B.L.en)             lang = 'en';
    else lang = _B.defaultLang;
  }
  renderLangPills();
  applyLang();
  setStatus('offline', false);
  const su = LS.get('user'); if (su) document.getElementById('inp-user').value = su;
  const sw = LS.get('ws');   if (sw) document.getElementById('inp-ws').value   = sw;
  const sd = LS.get('domain'); if (sd) document.getElementById('inp-domain').value = sd;
})();
