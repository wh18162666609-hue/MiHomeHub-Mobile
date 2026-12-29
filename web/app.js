/* MiHomeHub Mobile 前端 (GPL-3.0) */
const $ = s => document.querySelector(s);
const S = { homes: [], homeId: null, devices: [], scenes: [], specs: {}, panel: null, values: {} };

async function api(path, opts = {}) {
  const r = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || `请求失败 ${r.status}`);
  return data;
}
const post = (p, body) => api(p, { method: 'POST', body: JSON.stringify(body) });

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function iconOf(d) {
  const s = ((d.model || '') + ' ' + (d.spec_type || '') + ' ' + (d.name || '')).toLowerCase();
  if (/light|lamp|灯/.test(s)) return '💡';
  if (/aircond|ac\b|空调/.test(s)) return '❄️';
  if (/curtain|blind|窗帘/.test(s)) return '🪟';
  if (/fan|风扇/.test(s)) return '🌀';
  if (/camera|cam|摄像/.test(s)) return '📷';
  if (/speaker|音箱|小爱/.test(s)) return '🔊';
  if (/plug|outlet|switch|插座|开关/.test(s)) return '🔌';
  if (/sensor|thermo|温湿度|传感器/.test(s)) return '🌡️';
  if (/lock|门锁/.test(s)) return '🔐';
  if (/tv|电视/.test(s)) return '📺';
  return '📱';
}

/* ---------- 登录 ---------- */
async function init() {
  try {
    const st = await api('/api/status');
    if (st.logged_in) enterMain(); else showLogin();
  } catch (e) {
    $('#qrHint').textContent = '连接服务失败: ' + e.message;
  }
}
async function showLogin() {
  $('#loginView').classList.add('active');
  $('#mainView').classList.remove('active');
  await requestQr();
}
async function requestQr() {
  $('#qrImg').hidden = true;
  $('#qrLoader').style.display = 'block';
  $('#qrHint').textContent = '正在获取登录二维码…';
  $('#refreshQr').hidden = true;
  try {
    const d = await post('/api/login/qr', {});
    if (d.logged_in) return enterMain();
    $('#qrImg').src = `/api/qr/image?url=${encodeURIComponent(d.qr)}`;
    $('#qrImg').hidden = false;
    $('#qrLoader').style.display = 'none';
    $('#qrHint').textContent = '请用米家 App 扫一扫，确认登录';
    pollLogin(d.sid);
  } catch (e) {
    $('#qrLoader').style.display = 'none';
    $('#qrHint').textContent = '获取失败: ' + e.message;
    $('#refreshQr').hidden = false;
  }
}
async function pollLogin(sid) {
  const timer = setInterval(async () => {
    try {
      const r = await api('/api/login/poll?sid=' + encodeURIComponent(sid));
      if (r.status === 'success') { clearInterval(timer); toast('登录成功'); enterMain(); }
      else if (r.status === 'error') {
        clearInterval(timer);
        $('#qrHint').textContent = r.error || '登录失败，请重试';
        $('#refreshQr').hidden = false;
      }
    } catch (_) {}
  }, 1500);
}

/* ---------- 主界面 ---------- */
async function enterMain() {
  $('#loginView').classList.remove('active');
  $('#mainView').classList.add('active');
  await loadAll();
}
async function loadAll() {
  try {
    const [homes, devices, scenes] = await Promise.all([
      api('/api/homes'), api('/api/devices'), api('/api/scenes'),
    ]);
    S.homes = homes || [];
    S.homeId = S.homeId && S.homes.some(h => h.id === S.homeId)
      ? S.homeId : (S.homes[0]?.id || null);
    S.devices = devices || [];
    S.scenes = scenes || [];
    const sel = $('#homeSelect');
    sel.innerHTML = S.homes.map(h => `<option value="${esc(h.id)}">${esc(h.name || '我的家')}</option>`).join('');
    sel.hidden = S.homes.length < 2;
    if (S.homeId) sel.value = S.homeId;
    $('#homeName').textContent = `${S.homes.find(h => h.id === S.homeId)?.name || '我的家'} · ${S.devices.length} 台设备 · ${S.scenes.length} 个场景`;
    renderHome();
    renderDevices();
    renderScenes();
  } catch (e) { toast(e.message); }
}

function switchHtml(on) {
  return `<div class="switch ${on ? 'on' : ''}"></div>`;
}

/* 常用设备：取可写 bool 主开关 */
async function renderHome() {
  const el = $('#tabHome');
  el.innerHTML = `<div class="section-title">常用设备</div><div class="empty">加载中…</div>`;
  const items = [];
  for (const d of S.devices.slice(0, 40)) {
    const spec = await getSpec(d.spec_type);
    const p = primarySwitch(spec);
    if (p) items.push({ d, p, on: false });
  }
  // 读取主开关当前值
  if (items.length) {
    try {
      const vals = await post('/api/prop/get', items.map(x => ({ did: x.d.did, siid: x.p.siid, piid: x.p.piid })));
      vals.forEach((v, i) => { if (items[i]) items[i].on = !!v.value; });
    } catch (_) {}
  }
  el.innerHTML = `
    <div class="section-title">快捷控制</div>
    ${items.length ? `<div class="grid">${items.slice(0, 8).map((x, i) => `
      <div class="glass card" data-open="${esc(x.d.did)}">
        <div class="card-top"><div class="dev-icon">${iconOf(x.d)}</div>
          <div class="switch ${x.on ? 'on' : ''}" data-toggle="${i}"></div></div>
        <div class="dev-name">${esc(x.d.name)}</div>
        <div class="dev-room">${esc(x.d.room_name || '客厅')}</div>
      </div>`).join('')}</div>` : '<div class="empty">暂无可快捷开关的设备</div>'}
    <div class="section-title">场景</div>
    ${S.scenes.slice(0, 6).map(s => `
      <div class="glass row-card" data-scene="${esc(s.id)}" data-home="${esc(s.home_id || S.homeId)}">
        <div class="row-left"><div class="scene-icon">✦</div><div>
          <div class="dev-name">${esc(s.name)}</div><div class="dev-room">点击执行</div></div></div>
        <span style="color:var(--muted)">›</span>
      </div>`).join('') || '<div class="empty">暂无场景</div>'}
  `;
  el.querySelectorAll('[data-toggle]').forEach(sw => {
    sw.addEventListener('click', async e => {
      e.stopPropagation();
      const item = items[+sw.dataset.toggle];
      sw.classList.toggle('on');
      try {
        await post('/api/prop/set', { did: item.d.did, siid: item.p.siid, piid: item.p.piid, value: sw.classList.contains('on') });
      } catch (err) { sw.classList.toggle('on'); toast(err.message); }
    });
  });
  el.querySelectorAll('[data-open]').forEach(c => c.addEventListener('click', () => openDevice(c.dataset.open)));
  bindScenes(el);
}
function primarySwitch(spec) {
  for (const svc of (spec?.specs?.services || [])) {
    for (const p of (svc.properties || [])) {
      if (p.type === 'bool' && (p.access || []).includes('write') && /on|power|switch|状态|开关/i.test(p.description || '')) {
        return { siid: svc.iid, piid: p.iid, prop: p };
      }
    }
  }
  for (const svc of (spec?.specs?.services || [])) {
    for (const p of (svc.properties || [])) {
      if (p.type === 'bool' && (p.access || []).includes('write')) return { siid: svc.iid, piid: p.iid, prop: p };
    }
  }
  return null;
}
async function getSpec(type) {
  if (!type) return null;
  if (S.specs[type]) return S.specs[type];
  try { S.specs[type] = await api('/api/spec?spec_type=' + encodeURIComponent(type)); }
  catch (_) { S.specs[type] = {}; }
  return S.specs[type];
}

function renderDevices() {
  const el = $('#tabDevices');
  if (!S.devices.length) { el.innerHTML = '<div class="empty">暂无设备</div>'; return; }
  const rooms = {};
  S.devices.forEach(d => {
    const r = d.room_name || '其他';
    (rooms[r] ||= []).push(d);
  });
  el.innerHTML = Object.entries(rooms).map(([room, list]) => `
    <div class="section-title">${esc(room)} · ${list.length}</div>
    ${list.map(d => `
      <div class="glass row-card" data-open="${esc(d.did)}">
        <div class="row-left"><div class="dev-icon">${iconOf(d)}</div><div>
          <div class="dev-name">${esc(d.name)}</div>
          <div class="dev-room">${esc(d.model || '')}${d.online === false ? ' · <span style="color:var(--danger)">离线</span>' : ''}</div></div></div>
        <span style="color:var(--muted)">›</span>
      </div>`).join('')}
  `).join('');
  el.querySelectorAll('[data-open]').forEach(c => c.addEventListener('click', () => openDevice(c.dataset.open)));
}
function renderScenes() {
  const el = $('#tabScenes');
  el.innerHTML = `<div class="section-title">一键场景</div>` +
    (S.scenes.length ? S.scenes.map(s => `
      <div class="glass row-card" data-scene="${esc(s.id)}" data-home="${esc(s.home_id || S.homeId)}">
        <div class="row-left"><div class="scene-icon">✦</div><div>
          <div class="dev-name">${esc(s.name)}</div><div class="dev-room">${esc(s.name ? '点击立即执行' : '')}</div></div></div>
        <span style="color:var(--muted)">›</span>
      </div>`).join('') : '<div class="empty">暂无场景</div>');
  bindScenes(el);
}
function bindScenes(el) {
  el.querySelectorAll('[data-scene]').forEach(c => c.addEventListener('click', async () => {
    try { await post('/api/scene/run', { scene_id: c.dataset.scene, home_id: c.dataset.home }); toast('已执行：' + c.querySelector('.dev-name').textContent); }
    catch (e) { toast(e.message); }
  }));
}

/* ---------- 设备控制面板 ---------- */
async function openDevice(did) {
  const d = S.devices.find(x => x.did === did);
  if (!d) return;
  S.panel = d;
  $('#sheetTitle').textContent = d.name;
  $('#sheetSub').textContent = `${d.room_name || ''} · ${d.model || ''}`;
  $('#sheetBody').innerHTML = '<div class="empty">加载设备能力…</div>';
  $('#sheetMask').classList.add('show');
  $('#deviceSheet').classList.add('show');

  const spec = await getSpec(d.spec_type);
  const services = spec?.specs?.services || [];
  const props = [];
  const acts = [];
  services.forEach(svc => (svc.properties || []).forEach(p => props.push({ siid: svc.iid, p })));
  services.forEach(svc => (svc.actions || []).forEach(a => acts.push({ siid: svc.iid, a })));

  // 读取当前属性值
  const readable = props.filter(x => (x.p.access || []).includes('read')).slice(0, 30);
  let vals = [];
  if (readable.length) {
    try { vals = await post('/api/prop/get', readable.map(x => ({ did, siid: x.siid, piid: x.p.iid }))); } catch (_) {}
  }
  S.values = {};
  readable.forEach((x, i) => { if (vals[i] && vals[i].code === 0) S.values[`${x.siid}-${x.p.iid}`] = vals[i].value; });

  const writable = props.filter(x => (x.p.access || []).includes('write') && !/^xiaomi\.io$/i.test(x.p.type)).slice(0, 20);
  let html = writable.length ? '' : '<div class="empty">该设备暂无可写属性</div>';
  writable.forEach(x => {
    const key = `${x.siid}-${x.p.iid}`;
    const val = S.values[key];
    const label = esc(x.p.description || x.p.type);
    if (x.p.type === 'bool') {
      html += `<div class="prop-row"><div class="prop-label">${label}</div>
        <div class="switch ${val ? 'on' : ''}" data-prop-bool="${key}"></div></div>`;
    } else if (x.p.type === 'int' || x.p.type === 'uint') {
      const range = x.p['value-range'] || [];
      const min = range[0] ?? 0, max = range[1] ?? 100, step = range[2] ?? 1;
      const cur = typeof val === 'number' ? val : min;
      html += `<div class="prop-row"><div class="prop-label">${label}<div class="prop-val">${cur}</div></div>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${cur}" data-prop-num="${key}" data-unit="${esc(x.p.unit || '')}"></div>`;
    } else if (Array.isArray(x.p['value-list'])) {
      const opts = x.p['value-list'].map(v => `<option value="${esc(v.value)}" ${String(v.value) === String(val) ? 'selected' : ''}>${esc(v.description || v.value)}</option>`).join('');
      html += `<div class="prop-row"><div class="prop-label">${label}</div>
        <select class="prop-sel" data-prop-enum="${key}">${opts}</select></div>`;
    }
  });
  if (acts.length) {
    html += `<div class="section-title">动作</div>`;
    acts.slice(0, 10).forEach(x => {
      html += `<div class="prop-row"><div class="prop-label">${esc(x.a.description || x.a.type)}</div>
        <button class="action-btn" data-act="${x.siid}-${x.a.iid}">执行</button></div>`;
    });
  }
  $('#sheetBody').innerHTML = html;

  $('#sheetBody').querySelectorAll('[data-prop-bool]').forEach(el => el.addEventListener('click', async () => {
    const [siid, piid] = el.dataset.propBool.split('-').map(Number);
    const v = !el.classList.contains('on');
    el.classList.toggle('on', v);
    try { await post('/api/prop/set', { did, siid, piid, value: v }); }
    catch (e) { el.classList.toggle('on'); toast(e.message); }
  }));
  $('#sheetBody').querySelectorAll('[data-prop-num]').forEach(el => el.addEventListener('change', async () => {
    const [siid, piid] = el.dataset.propNum.split('-').map(Number);
    try { await post('/api/prop/set', { did, siid, piid, value: Number(el.value) }); toast('已设置'); }
    catch (e) { toast(e.message); }
  }));
  $('#sheetBody').querySelectorAll('[data-prop-enum]').forEach(el => el.addEventListener('change', async () => {
    const [siid, piid] = el.dataset.propEnum.split('-').map(Number);
    const raw = el.selectedOptions[0].textContent;
    const opt = (S.panel && S.specs[d.spec_type]?.specs?.services || []).flatMap(s => s.properties || []).find(p => p.iid === piid)?.['value-list']?.find(v => String(v.description || v.value) === raw);
    try { await post('/api/prop/set', { did, siid, piid, value: opt ? opt.value : el.value }); toast('已设置'); }
    catch (e) { toast(e.message); }
  }));
  $('#sheetBody').querySelectorAll('[data-act]').forEach(el => el.addEventListener('click', async () => {
    const [siid, aiid] = el.dataset.act.split('-').map(Number);
    try { await post('/api/action', { did, siid, aiid }); toast('已执行'); }
    catch (e) { toast(e.message); }
  }));
}
function closeSheet() { $('#sheetMask').classList.remove('show'); $('#deviceSheet').classList.remove('show'); }

/* ---------- 事件绑定 ---------- */
document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
  document.querySelectorAll('.tab-page').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  $('#tab' + b.dataset.tab).classList.add('active');
}));
$('#homeSelect').addEventListener('change', e => { S.homeId = e.target.value; loadAll(); });
$('#refreshBtn').addEventListener('click', loadAll);
$('#refreshQr').addEventListener('click', requestQr);
$('#sheetClose').addEventListener('click', closeSheet);
$('#sheetMask').addEventListener('click', closeSheet);
$('#logoutBtn').addEventListener('click', async () => {
  await post('/api/logout', {});
  S.homes = []; S.devices = []; S.scenes = []; S.homeId = null;
  toast('已退出'); showLogin();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
init();
