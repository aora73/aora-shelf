/* AORA Fuel App — offline-first fuel and mileage log. No build step, no dependencies. */
(function () {
  'use strict';
  var APP_VERSION = '1.3.0';
  var CFG = window.AORA_FUEL_CONFIG || {};
  var BACKEND = String(CFG.BACKEND_URL || '').trim();
  var PHOTO_KEEP_DAYS = 120;

  var DEFAULT_VEHICLES = [
    { key: 'tundra', label: 'Tundra', name: 'Toyota Tundra', color: '#C8912A', photo: 'tundra', home: true, archived: false },
    { key: 'grsport', label: 'GR Sport', name: 'LandCruiser 300 GR Sport', color: '#5B8DB8', photo: 'grsport', home: true, archived: false },
    { key: 'hilux', label: 'Hilux GR', name: 'Hilux GR Sport', color: '#D24628', photo: 'hilux', home: true, archived: false },
    { key: 'lc200', label: 'LC 200', name: 'P707 LandCruiser 200', color: '#7A8794', home: false, archived: true },
    { key: 'rav4', label: 'RAV4', name: 'RAV4', color: '#7A8794', home: false, archived: true },
    { key: 'fortuner', label: 'Fortuner', name: 'Fortuner', color: '#7A8794', home: false, archived: true },
    { key: 'dmax', label: 'D-Max', name: 'P706 Isuzu D-Max', color: '#7A8794', home: false, archived: true },
    { key: 'mazda', label: 'Mazda', name: 'P704 Mazda', color: '#7A8794', home: false, archived: true },
    { key: 'fj', label: 'FJ Cruiser', name: 'P705 FJ Cruiser', color: '#7A8794', home: false, archived: true },
    { key: 'patrol', label: 'Patrol', name: 'P7 Patrol', color: '#7A8794', home: false, archived: true },
    { key: 'jeep', label: 'Jeep', name: 'P703 Jeep', color: '#7A8794', home: false, archived: true }
  ];
  var OTHER = {
    isuzu: { label: 'Isuzu', ask: 'Which Isuzu?', ph: 'e.g. D-Max, rego 123ABC', odo: true },
    rental: { label: 'Rental', ask: 'Which rental?', ph: 'e.g. Hertz Prado, rego ABC123', odo: true },
    container: { label: 'Fuel container', ask: 'What was filled?', ph: 'e.g. 2 x 20 L jerry cans', odo: false }
  };
  var PALETTE = ['#2E8B57', '#8E44AD', '#16A085', '#B9770E', '#34495E', '#C0392B'];

  // ------------------------------------------------------------------ tiny helpers
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function num(v) { if (v === '' || v == null) return null; var n = Number(String(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) && String(v).trim() !== '' ? n : null; }
  function blank(v) { return v === '' || v == null || v === 0; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function localIso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function parseLocal(s) { if (!s) return null; var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0)) : null; }
  var fmtN = function (v, dp) { return v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('en-AU', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 }); };
  var money = function (v) { return v == null || !isFinite(v) ? '–' : '$' + fmtN(v, 2); };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fdate(d, withTime) { if (!d) return '–'; var s = d.getDate() + ' ' + MON[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2); if (withTime) { var h = d.getHours(), ap = h >= 12 ? 'pm' : 'am'; s += ', ' + (h % 12 || 12) + ':' + pad(d.getMinutes()) + ap; } return s; }
  function toast(msg, ms) { var t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, ms || 2600); }
  function abToB64(buf) { var b = new Uint8Array(buf), s = '', CH = 0x8000; for (var i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, b.subarray(i, i + CH)); return btoa(s); }
  function b64ToAb(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b.buffer; }
  function vPhoto(v) { var P = window.AORA_PHOTOS || {}; return v && v.photo ? (P[v.photo] || '') : ''; }
  function photoUrl(p) { return URL.createObjectURL(new Blob([p.data], { type: p.mime || 'image/jpeg' })); }

  // ------------------------------------------------------------------ IndexedDB
  var DB = {
    db: null,
    open: function () {
      return new Promise(function (res, rej) {
        var rq = indexedDB.open('aora-fuel', 2);
        rq.onupgradeneeded = function () {
          var db = rq.result;
          if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('expenses')) db.createObjectStore('expenses', { keyPath: 'id' });
        };
        rq.onsuccess = function () { DB.db = rq.result; DB.db.onversionchange = function () { DB.db.close(); }; res(); };
        rq.onerror = function () { rej(rq.error); };
      });
    },
    tx: function (store, mode, fn) {
      return new Promise(function (res, rej) {
        var t = DB.db.transaction(store, mode), st = t.objectStore(store), out;
        var r = fn(st); if (r) r.onsuccess = function () { out = r.result; };
        t.oncomplete = function () { res(out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('Storage error')); };
      });
    },
    get: function (s, k) { return DB.tx(s, 'readonly', function (st) { return st.get(k); }); },
    put: function (s, v) { return DB.tx(s, 'readwrite', function (st) { return st.put(v); }); },
    del: function (s, k) { return DB.tx(s, 'readwrite', function (st) { return st.delete(k); }); },
    all: function (s) { return DB.tx(s, 'readonly', function (st) { return st.getAll(); }); },
    keys: function (s) { return DB.tx(s, 'readonly', function (st) { return st.getAllKeys(); }); },
    meta: function (k) { return DB.get('meta', k).then(function (r) { return r ? r.value : null; }); },
    setMeta: function (k, v) { return DB.put('meta', { key: k, value: v }); }
  };

  // ------------------------------------------------------------------ state
  var S = {
    settings: null, token: null, entries: [], history: [], lastSync: null, lastPull: '', syncing: false, syncError: '',
    form: null, histLimit: 40, screen: 'home', expenses: [], lastPullX: ''
  };
  function vehicles() { return S.settings.vehicles; }
  function vByKey(k) { for (var i = 0; i < vehicles().length; i++) if (vehicles()[i].key === k) return vehicles()[i]; return null; }
  function vLabel(e) {
    if (OTHER[e.vehicle]) return e.vehicleLabel || OTHER[e.vehicle].label;
    var v = vByKey(e.vehicle); return v ? v.label : (e.vehicleLabel || e.vehicle || 'Vehicle');
  }
  function vColor(k) { var v = vByKey(k); return v ? v.color : (OTHER[k] ? '#9AA6B2' : '#7A8794'); }
  function newForm() {
    return { vehicle: S.form ? S.form.vehicle : '', other: '', otherLabel: '', photo: null, noReceipt: false, towing: 'none', partial: false, tag: '', hubdoc: true };
  }

  async function loadSettings() {
    var s = await DB.meta('settings');
    if (!s || !s.vehicles) s = { vehicles: DEFAULT_VEHICLES.map(function (v) { return Object.assign({}, v); }), updatedAt: 0 };
    // make sure built-in vehicles keep their photos/colours even after a settings merge
    s.vehicles.forEach(function (v) { var d = DEFAULT_VEHICLES.filter(function (x) { return x.key === v.key; })[0]; if (d && !v.photo && d.photo) v.photo = d.photo; });
    S.settings = s;
  }
  async function saveSettings() { S.settings.updatedAt = Date.now(); S.settings.dirty = true; await DB.setMeta('settings', S.settings); renderChips(); renderHeader(); syncSoon(); }

  async function loadEntries() { S.entries = await DB.all('entries'); S.expenses = await DB.all('expenses'); }

  // ------------------------------------------------------------------ navigation
  function go(screen) {
    S.screen = screen;
    ['home', 'history', 'stats', 'map', 'settings'].forEach(function (n) { $('s-' + n).classList.toggle('active', n === screen); });
    document.querySelectorAll('nav.tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.go === screen); });
    window.scrollTo(0, 0);
    if (screen === 'history') renderHistory();
    if (screen === 'settings') renderSettings();
    if (screen === 'stats' && window.AORA_STATS) window.AORA_STATS.renderStats();
    if (screen === 'map' && window.AORA_STATS) window.AORA_STATS.renderMap();
    if (screen === 'home') renderHomeBanners();
  }

  // ------------------------------------------------------------------ header + status pill
  function renderHeader() {
    var home = vehicles().filter(function (v) { return v.home && !v.archived; }).map(function (v) { return v.label; });
    $('hdrSub').textContent = home.length ? home.join(' · ') : 'Australian Offroad Academy';
  }
  function pendingCount() { return S.entries.concat(S.expenses).filter(function (e) { return e.sync !== 'synced'; }).length; }
  function renderStatus() {
    var p = $('syncPill'), n = pendingCount(), cls = '', txt;
    if (!BACKEND) { txt = n ? n + ' saved on phone' : 'Saved on phone'; cls = n ? 'pend' : ''; }
    else if (!S.token) { txt = n ? n + ' waiting · link phone' : 'Link phone'; cls = 'pend'; }
    else if (S.syncing) { txt = 'Syncing…'; cls = 'busy'; }
    else if (!navigator.onLine && n) { txt = 'Offline · ' + n + ' to sync'; cls = 'pend'; }
    else if (S.syncError && n) { txt = n + ' to sync'; cls = 'err'; }
    else if (n) { txt = n + ' to sync'; cls = 'pend'; }
    else if (!navigator.onLine) { txt = 'Offline'; cls = ''; }
    else { txt = S.lastSync ? 'Synced' : 'Up to date'; cls = 'ok'; }
    p.className = 'pillbtn ' + cls; p.querySelector('span').textContent = txt;
    if (S.screen === 'settings') renderSyncCard();
  }

  // ------------------------------------------------------------------ HOME
  function homeVehicles() { return vehicles().filter(function (v) { return v.home && !v.archived; }); }
  function renderChips() {
    var f = S.form, h = '';
    homeVehicles().forEach(function (v) {
      h += '<button type="button" class="vchip' + (f.vehicle === v.key ? ' on' : '') + '" data-v="' + esc(v.key) + '" style="--c:' + esc(v.color) + '"><span class="dot"></span>' + esc(v.label) + '</button>';
    });
    var otherOn = !!f.other;
    h += '<button type="button" class="vchip small' + (otherOn ? ' on' : '') + '" id="otherChip">' + (otherOn ? '&#9660; ' : '&#9654; ') + 'Other' + (otherOn ? ': ' + esc(OTHER[f.other].label) : '') + '</button>';
    if (!homeVehicles().length) h += '<p class="hint">No vehicles on Home. Tap the gear to choose some.</p>';
    $('vchips').innerHTML = h;
    $('otherPanel').classList.toggle('hidden', !S.otherOpen && !otherOn);
    document.querySelectorAll('#otherOpts .opt').forEach(function (b) { b.classList.toggle('on', b.dataset.other === f.other); });
    if (f.other) { $('otherLabelL').textContent = OTHER[f.other].ask; $('otherLabel').placeholder = OTHER[f.other].ph; }
    $('otherLabel').parentNode.classList.toggle('hidden', !f.other);
    $('odoField').classList.toggle('hidden', f.other === 'container');
    $('fillRow').classList.toggle('hidden', f.other === 'container');
    $('odo').previousElementSibling.textContent = f.other && OTHER[f.other].odo ? 'Odometer (km, optional)' : 'Odometer (km)';
    renderSuggest();
  }
  function renderNotFilled() {
    var on = !!S.form.partial, b = $('notFilledBtn');
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    $('nfHint').textContent = on ? 'Marked as not filled. L/100 km is worked out at your next full fill.' : "Tap if you didn't fill the tank to full.";
  }
  function renderPhoto() {
    var f = S.form;
    $('snapBtn').classList.toggle('hidden', !!f.photo || f.noReceipt);
    $('pickBtn').classList.toggle('hidden', !!f.photo || f.noReceipt);
    $('photoPrev').classList.toggle('hidden', !f.photo);
    $('noReceiptNote').classList.toggle('hidden', !f.noReceipt);
    $('noReceiptBtn').classList.toggle('on', f.noReceipt);
    if (f.photo) { if (S.prevUrl) URL.revokeObjectURL(S.prevUrl); S.prevUrl = photoUrl(f.photo); $('photoImg').src = S.prevUrl; }
    var hd = $('hubdoc');
    if (f.noReceipt) { hd.checked = false; hd.disabled = true; $('hubdocHint').textContent = 'Nothing to send without a receipt photo.'; }
    else { hd.disabled = false; hd.checked = f.hubdoc; $('hubdocHint').textContent = 'The receipt photo goes to your Hubdoc inbox for bookkeeping.'; }
  }
  function detailFieldsHtml(p, e) {
    e = e || {};
    var v = function (k) { return e[k] == null ? '' : esc(e[k]); };
    return '' +
      '<div class="field"><label for="' + p + 'date">Date and time</label><input type="datetime-local" id="' + p + 'date" value="' + v('date') + '"></div>' +
      '<div class="field"><label for="' + p + 'servo">Servo</label><input id="' + p + 'servo" maxlength="80" autocomplete="off" placeholder="e.g. BP Maryborough" value="' + v('servo') + '"></div>' +
      '<div class="field"><label for="' + p + 'location">Location</label><input id="' + p + 'location" maxlength="80" autocomplete="off" placeholder="Town or area" value="' + v('location') + '"></div>' +
      '<div class="grid3">' +
      '<div class="field"><label for="' + p + 'litres">Litres</label><input id="' + p + 'litres" inputmode="decimal" autocomplete="off" value="' + v('litres') + '"></div>' +
      '<div class="field"><label for="' + p + 'ppl">$ per L</label><input id="' + p + 'ppl" inputmode="decimal" autocomplete="off" value="' + v('ppl') + '"></div>' +
      '<div class="field"><label for="' + p + 'total">Total $</label><input id="' + p + 'total" inputmode="decimal" autocomplete="off" value="' + v('total') + '"></div>' +
      '</div><small class="hint" style="margin:-6px 0 10px">Enter any two and the third is worked out.</small>' +
      (p === 'd_' ? '' : '<label class="check"><input type="checkbox" id="' + p + 'partial"' + (e.partial ? ' checked' : '') + '> Not filled (tank not filled to full)</label>') +
      '<fieldset><legend>Trip tag</legend><div class="vchips" id="' + p + 'tags">' +
      ['course', 'tour', 'personal'].map(function (t) { return '<button type="button" class="vchip small' + (e.tag === t ? ' on' : '') + '" data-tag="' + t + '">' + t.charAt(0).toUpperCase() + t.slice(1) + '</button>'; }).join('') +
      '</div></fieldset>' +
      '<div class="field"><label for="' + p + 'notes">Notes</label><textarea id="' + p + 'notes" rows="2" maxlength="500">' + v('notes') + '</textarea></div>';
  }
  function wireCalc(p) {
    var ids = ['litres', 'ppl', 'total'], last = [];
    ids.forEach(function (k) {
      $(p + k).addEventListener('input', function () {
        last = last.filter(function (x) { return x !== k; }); last.push(k);
        var L = num($(p + 'litres').value), P = num($(p + 'ppl').value), T = num($(p + 'total').value);
        // work out the field the user did not touch most recently
        var target = ids.filter(function (x) { return last.indexOf(x) < 0; })[0] || last[0];
        if (last.length < 2) { if (!(L && P && T == null) && !(L && T && P == null) && !(P && T && L == null)) return; target = T == null ? 'total' : P == null ? 'ppl' : 'litres'; }
        if (target === 'total' && L && P) $(p + 'total').value = r2(L * P).toFixed(2);
        else if (target === 'ppl' && L && T) $(p + 'ppl').value = r3(T / L);
        else if (target === 'litres' && P && T) $(p + 'litres').value = r2(T / P);
      });
    });
    $(p + 'tags').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-tag]'); if (!b) return;
      var on = b.classList.contains('on');
      $(p + 'tags').querySelectorAll('[data-tag]').forEach(function (x) { x.classList.remove('on'); });
      if (!on) b.classList.add('on');
    });
  }
  function readDetails(p) {
    var tagB = $(p + 'tags').querySelector('.on');
    return {
      date: $(p + 'date').value || '', servo: $(p + 'servo').value.trim(), location: $(p + 'location').value.trim(),
      litres: num($(p + 'litres').value), ppl: num($(p + 'ppl').value), total: num($(p + 'total').value),
      partial: $(p + 'partial') ? $(p + 'partial').checked : !!(S.form && S.form.partial), tag: tagB ? tagB.dataset.tag : '', notes: $(p + 'notes').value.trim()
    };
  }
  function completeThird(e) {
    var L = e.litres, P = e.ppl, T = e.total;
    if (L && P && !T) e.total = r2(L * P); else if (L && T && !P) e.ppl = r3(T / L); else if (P && T && !L) e.litres = r2(T / P);
  }
  function resetHome() {
    S.form = newForm(); S.otherOpen = false;
    $('odo').value = ''; $('otherLabel').value = '';
    $('detailFields').innerHTML = detailFieldsHtml('d_', {}); wireCalc('d_');
    $('details').open = false;
    document.querySelectorAll('#towSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.tow === 'none'); });
    renderNotFilled();
    renderChips(); renderPhoto();
  }

  // last odometer per vehicle (imported history + app entries)
  function lastOdos() {
    var m = {};
    S.history.concat(S.entries.filter(function (e) { return !e.deleted; })).forEach(function (f) {
      if (f.odometer && f.vehicle && (!m[f.vehicle] || f.odometer > m[f.vehicle])) m[f.vehicle] = f.odometer;
    });
    return m;
  }
  function suggestVehicle(odo) {
    if (!odo) return null;
    var m = lastOdos(), best = null;
    vehicles().filter(function (v) { return !v.archived; }).forEach(function (v) {
      var last = m[v.key]; if (!last) return;
      var d = odo - last;
      if (d >= 0 && d <= 3000 && (!best || d < best.d)) best = { v: v, d: d, last: last };
    });
    return best;
  }
  function renderSuggest() {
    var f = S.form, box = $('vSuggest');
    var s = !f.vehicle && !f.other ? suggestVehicle(num($('odo').value)) : null;
    S.suggest = s;
    box.classList.toggle('hidden', !s);
    if (s) $('vSuggestText').textContent = 'Looks like the ' + s.v.label + ' (last fill-up at ' + fmtN(s.last) + ' km).';
  }
  function renderHomeBanners() {
    $('linkBanner').classList.toggle('hidden', !BACKEND || !!S.token);
    // 1.3.0: entries save without review. The banner appears only when a logic check fails.
    var n = flaggedCount();
    $('reviewBanner').classList.toggle('hidden', !n);
    $('reviewText').textContent = n === 1 ? '1 saved entry needs a check. Tap to see why.' : n + ' saved entries need a check. Tap to see why.';
  }

  async function processPhoto(file) {
    var url = URL.createObjectURL(file);
    try {
      var img = await new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { rej(new Error('Could not open that photo')); }; i.src = url; });
      var w = img.naturalWidth, h = img.naturalHeight, max = 1800, sc = Math.min(1, max / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
      var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      var blob = await new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.82); });
      if (!blob) throw new Error('Could not process that photo');
      var data = await blob.arrayBuffer();
      return { data: data, mime: 'image/jpeg', w: c.width, h: c.height, bytes: data.byteLength };
    } finally { URL.revokeObjectURL(url); }
  }

  async function saveHome() {
    var f = S.form, btn = $('saveBtn');
    var odo = num($('odo').value);
    var vehicle = f.other || f.vehicle, auto = false;
    if (!vehicle && S.suggest) { vehicle = S.suggest.v.key; auto = true; }
    if (!vehicle) { toast('Pick a vehicle first'); return; }
    var fleet = !OTHER[vehicle];
    if (!f.photo && !f.noReceipt) { toast('Snap the receipt, or tap No receipt'); return; }
    if (fleet && !odo) { toast('Enter the odometer'); $('odo').focus(); return; }
    var d = readDetails('d_');
    if (vehicle === 'container') d.partial = false;
    completeThird(d);
    if (f.noReceipt && !d.litres && !d.total) { $('details').open = true; toast('Enter the litres or total'); return; }
    if (fleet && odo) {
      var last = lastOdos()[vehicle];
      if (last && odo < last && !confirm('That odometer is lower than the last ' + vByKey(vehicle).label + ' fill-up (' + fmtN(last) + ' km). Save anyway?')) return;
      if (last && odo - last > 3000 && !confirm('That is ' + fmtN(odo - last) + ' km since the last ' + vByKey(vehicle).label + ' fill-up. Save anyway?')) return;
    }
    btn.disabled = true;
    try {
      var now = Date.now(), id = uuid();
      if (!d.date && f.noReceipt) d.date = localIso(new Date());
      var e = Object.assign({
        id: id, createdAt: now, updatedAt: now, rev: 1, deleted: false,
        kind: vehicle === 'container' ? 'container' : 'fill', vehicle: vehicle,
        vehicleLabel: OTHER[vehicle] ? (OTHER[vehicle].label + (f.otherLabel ? ' - ' + f.otherLabel : '')) : vByKey(vehicle).label,
        odometer: vehicle === 'container' ? null : odo, towing: f.towing,
        partial: vehicle === 'container' ? false : !!f.partial,
        hubdoc: !f.noReceipt && $('hubdoc').checked, hasPhoto: !!f.photo, photoSynced: false,
        sync: 'pending', needsReview: false
      }, d);
      if (f.photo) await DB.put('photos', Object.assign({ id: id, savedAt: now }, f.photo));
      await DB.put('entries', e);
      S.entries.push(e);
      requestPersist();
      var keepVeh = f.vehicle;
      resetHome();
      S.form.vehicle = keepVeh; renderChips();
      toast((auto ? 'Saved to ' + vLabel(e) + '. ' : 'Saved. ') + (BACKEND && S.token && navigator.onLine ? 'Syncing…' : 'Kept on this phone until it can sync.'), 3200);
      renderStatus(); renderHomeBanners();
      syncSoon();
    } catch (err) {
      toast('Could not save: ' + err.message, 5000);
    } finally { btn.disabled = false; }
  }

  function wireHome() {
    $('vchips').addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      if (b.id === 'otherChip') { S.otherOpen = !S.otherOpen || !!S.form.other; if (S.form.other) { S.form.other = ''; S.otherOpen = false; } renderChips(); return; }
      var k = b.dataset.v; S.form.vehicle = S.form.vehicle === k ? '' : k; S.form.other = ''; S.otherOpen = false; renderChips();
    });
    $('otherOpts').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-other]'); if (!b) return;
      S.form.other = S.form.other === b.dataset.other ? '' : b.dataset.other; S.form.vehicle = ''; S.otherOpen = true; renderChips();
    });
    $('otherLabel').addEventListener('input', function () { S.form.otherLabel = this.value.trim(); });
    $('odo').addEventListener('input', function () { this.value = this.value.replace(/[^0-9]/g, ''); renderSuggest(); });
    $('vSuggestBtn').addEventListener('click', function () { if (S.suggest) { S.form.vehicle = S.suggest.v.key; renderChips(); } });
    $('snapBtn').addEventListener('click', function () { $('photoInput').click(); });
    $('pickBtn').addEventListener('click', function () { $('pickInput').click(); });
    $('retakeBtn').addEventListener('click', function () { $('photoInput').click(); });
    $('removePhotoBtn').addEventListener('click', function () { S.form.photo = null; renderPhoto(); });
    var onPhoto = async function () {
      var file = this.files && this.files[0]; this.value = '';
      if (!file) return;
      try { S.form.photo = await processPhoto(file); S.form.noReceipt = false; renderPhoto(); }
      catch (err) { toast(err.message, 4000); }
    };
    $('photoInput').addEventListener('change', onPhoto);
    $('xFileInput').addEventListener('change', onXFile);
    $('xPhotoInput').addEventListener('change', onXFile);
    $('pickInput').addEventListener('change', onPhoto);
    $('noReceiptBtn').addEventListener('click', function () {
      S.form.noReceipt = !S.form.noReceipt;
      if (S.form.noReceipt) { S.form.photo = null; $('details').open = true; if (!$('d_date').value) $('d_date').value = localIso(new Date()); }
      renderPhoto();
    });
    $('usePhotoBtn').addEventListener('click', function () { S.form.noReceipt = false; renderPhoto(); $('photoInput').click(); });
    $('towSeg').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-tow]'); if (!b) return;
      S.form.towing = b.dataset.tow;
      $('towSeg').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
    $('hubdoc').addEventListener('change', function () { S.form.hubdoc = this.checked; });
    $('notFilledBtn').addEventListener('click', function () { S.form.partial = !S.form.partial; renderNotFilled(); });
    $('saveBtn').addEventListener('click', saveHome);
    $('gearBtn').addEventListener('click', function () { go('settings'); });
    $('linkBannerBtn').addEventListener('click', function () { go('settings'); });
    $('reviewBtn').addEventListener('click', function () { S.reviewOnly = true; go('history'); });
    $('syncPill').addEventListener('click', function () { go('settings'); syncNow(true); });
  }

  // ------------------------------------------------------------------ calculations
  function allFills() {
    var hist = S.history.map(function (h) {
      return { id: h.id, vehicle: h.vehicle, date: h.date, odometer: h.odometer, litres: h.litres, ppl: h.ppl, total: h.total,
        servo: h.location || '', location: '', lat: h.lat, lon: h.lon, partial: !!h.partial, towing: null, tripKm: h.tripKm, importedL100: h.l100 || null, source: 'roadtrip', notes: h.note || '' };
    });
    var app = S.entries.filter(function (e) { return !e.deleted; }).map(function (e) { return Object.assign({ source: 'app' }, e); });
    var all = hist.concat(app);
    all.forEach(function (f) { f._d = parseLocal(f.date) || new Date(f.createdAt || 0); });
    // distance since the previous fill-up of the same vehicle
    var by = {};
    all.forEach(function (f) { if (f.kind === 'container' || !f.vehicle) return; (by[f.vehicle] = by[f.vehicle] || []).push(f); });
    Object.keys(by).forEach(function (k) {
      var arr = by[k].sort(function (a, b) { return (a._d - b._d) || ((a.odometer || 0) - (b.odometer || 0)); });
      // Full-to-full: litres and km of "Not filled" (partial) fills roll into the next full fill.
      var prev = null, acc = null;
      var fresh = function () { return { L: 0, km: 0, cost: 0, tows: {}, bad: false, unknownTow: false }; };
      arr.forEach(function (f) {
        f.dist = null; f.l100 = null; f.segKm = 0; f.segL = 0; f.segCost = 0; f.segTow = null;
        var valid = false;
        if (f.odometer && prev && prev.odometer && f.odometer > prev.odometer && f.odometer - prev.odometer < 5000) { f.dist = f.odometer - prev.odometer; valid = true; }
        else if (f.source === 'roadtrip' && f.tripKm) { f.dist = f.tripKm; valid = true; }
        if (!valid || !acc) {
          // chain broken or no full tank to measure from yet: a full fill becomes the new starting point
          acc = f.partial ? null : fresh();
        } else {
          acc.L += f.litres || 0; acc.km += f.dist; acc.cost += f.total || 0;
          if (!f.litres) acc.bad = true;
          if (f.source === 'app') acc.tows[f.towing || 'none'] = 1; else acc.unknownTow = true;
          if (!f.partial) {
            if (!acc.bad && acc.km > 0 && acc.L > 0) {
              f.segKm = acc.km; f.segL = acc.L; f.segCost = acc.cost;
              var tk = Object.keys(acc.tows);
              f.segTow = acc.unknownTow ? null : (tk.length === 1 ? tk[0] : 'some');
              f.l100 = acc.L / acc.km * 100;
            }
            acc = fresh();
          }
        }
        if (f.source === 'roadtrip' && f.importedL100) {
          // keep Road Trip's own figure (it is already full-to-full)
          f.l100 = f.importedL100;
          if (!f.partial) {
            if (!f.segKm && f.dist) { f.segKm = f.dist; f.segCost = f.total || 0; }
            if (f.segKm) f.segL = f.importedL100 * f.segKm / 100;
          }
        }
        if (f.odometer) prev = f;
      });
    });
    return all;
  }
  function rangeBounds() {
    var r = $('hRange').value, now = new Date(), y = now.getFullYear(), from = null, to = null;
    if (r === 'month') from = new Date(y, now.getMonth(), 1);
    else if (r === '30') from = new Date(now.getTime() - 30 * 864e5);
    else if (r === 'fy') from = new Date(now.getMonth() >= 6 ? y : y - 1, 6, 1);
    else if (r === 'year') from = new Date(y, 0, 1);
    else if (r === 'lastyear') { from = new Date(y - 1, 0, 1); to = new Date(y, 0, 1); }
    else if (r === '12m') from = new Date(y - 1, now.getMonth(), now.getDate());
    else if (r === 'custom') { from = parseLocal($('hFrom').value); to = parseLocal($('hTo').value); if (from) from.setHours(0, 0); if (to) { to.setHours(0, 0); to = new Date(to.getTime() + 864e5); } }
    return { from: from, to: to };
  }
  // km counts each fill's own distance once; L/100 uses full-to-full segments ending in the range.
  function stats(fills) {
    var km = 0, cost = 0, costD = 0, L = 0, n = 0, sKm = 0, sL = 0;
    fills.forEach(function (f) {
      n++; L += f.litres || 0; cost += f.total || 0;
      if (f.dist) { km += f.dist; costD += f.total || 0; }
      if (f.segKm) { sKm += f.segKm; sL += f.segL; }
    });
    return { n: n, km: km, L: L, cost: cost, l100: sKm ? sL / sKm * 100 : null, cpk: km ? costD / km : null };
  }
  function segStats(fills) {
    var n = 0, km = 0, L = 0, c = 0;
    fills.forEach(function (f) { n++; km += f.segKm; L += f.segL; c += f.segCost; });
    return { n: n, km: km, l100: km ? L / km * 100 : null, cpk: km ? c / km : null };
  }

  // ------------------------------------------------------------------ HISTORY
  function renderVehSelect() {
    var sel = $('hVeh'), cur = sel.value || 'current', h = '<option value="current">Current vehicles</option><option value="everything">All vehicles</option>';
    vehicles().forEach(function (v) { h += '<option value="' + esc(v.key) + '">' + esc(v.label) + (v.archived ? ' (archived)' : '') + '</option>'; });
    h += '<option value="other">Other (Isuzu, rentals, containers)</option>';
    sel.innerHTML = h; sel.value = cur; if (!sel.value) sel.value = 'current';
  }
  function renderHistory() {
    renderVehSelect();
    var all = allFills(), b = rangeBounds(), vk = $('hVeh').value;
    $('hFrom').classList.toggle('hidden', $('hRange').value !== 'custom'); $('hTo').classList.toggle('hidden', $('hRange').value !== 'custom');
    var inRange = all.filter(function (f) { return (!b.from || f._d >= b.from) && (!b.to || f._d < b.to); });
    var current = vehicles().filter(function (v) { return !v.archived; }).map(function (v) { return v.key; });
    var sel = inRange.filter(function (f) {
      if (vk === 'everything') return true;
      if (vk === 'current') return current.indexOf(f.vehicle) >= 0;
      if (vk === 'other') return !!OTHER[f.vehicle];
      return f.vehicle === vk;
    });
    var xsel = S.expenses.filter(function (x) {
      if (x.deleted) return false;
      var d = parseLocal(x.date) || new Date(x.createdAt || 0); x._d = d;
      if ((b.from && d < b.from) || (b.to && d >= b.to)) return false;
      x._x = true;
      if (!x.vehicle || vk === 'everything') return true;
      if (vk === 'current') return current.indexOf(x.vehicle) >= 0;
      if (vk === 'other') return !!OTHER[x.vehicle];
      return x.vehicle === vk;
    });
    var xsum = function (arr) { return arr.reduce(function (a, x) { return a + (x.amount || 0); }, 0); };
    var st = stats(sel), h = '', xTot = xsum(xsel);
    var allIn = st.km ? (st.cpk * st.km + xTot) / st.km : null;
    var gaps = sel.filter(function (f) { return f.source === 'app' && fillChecks(f, all).length; }).concat(xsel.filter(function (x) { return expenseChecks(x, all).length; })).sort(function (a, b) { return b._d - a._d; });
    if (gaps.length) {
      h += '<div class="card" style="border-left:4px solid var(--orange)"><h3>Check these (' + gaps.length + ')</h3><p class="sub" style="margin:0 0 6px">These were saved, but something does not look right. Tap one to see why and fix it.</p><div class="list" style="margin:0">' + gaps.map(function (g) { return g._x ? xRowHtml(g) : rowHtml(g); }).join('') + '</div></div>';
    }
    h += '<div class="sumcard"><div class="lbl2">' + esc($('hRange').selectedOptions[0].text) + ' · ' + esc($('hVeh').selectedOptions[0].text) + '</div><div class="sumgrid">' +
      '<div><b>' + fmtN(st.km) + ' km</b><span>Distance</span></div><div><b>' + money(st.cost) + '</b><span>Fuel spend</span></div>' +
      '<div><b>' + (st.l100 ? fmtN(st.l100, 1) : '–') + '</b><span>L/100 km</span></div><div><b>' + (st.cpk ? '$' + fmtN(st.cpk, 3) : '–') + '</b><span>Fuel cost per km</span></div>' +
      '<div><b>' + fmtN(st.L, 1) + ' L</b><span>Fuel bought</span></div><div><b>' + st.n + '</b><span>Fill-ups</span></div>' +
      '<div><b>' + money(xTot) + '</b><span>Vehicle expenses (' + xsel.length + ')</span></div><div><b>' + (allIn ? '$' + fmtN(allIn, 3) : '–') + '</b><span>Total cost per km</span></div>' +
      '<div class="wide"><b>' + money(st.cost + xTot) + '</b><span>Total spend (fuel + expenses)</span></div></div></div>';
    // per vehicle cards
    var keys = {};
    sel.forEach(function (f) { var k = OTHER[f.vehicle] ? 'other' : f.vehicle; keys[k] = true; });
    xsel.forEach(function (x) { if (x.vehicle) keys[OTHER[x.vehicle] ? 'other' : x.vehicle] = true; });
    var order = vehicles().map(function (v) { return v.key; }).concat(['other']).filter(function (k) { return keys[k]; });
    if (order.length > 1 || (order.length === 1 && vk !== order[0])) {
      h += '<div class="vcards">' + order.map(function (k) {
        var v = vByKey(k), s2 = stats(sel.filter(function (f) { return k === 'other' ? !!OTHER[f.vehicle] : f.vehicle === k; }));
        var x2 = xsum(xsel.filter(function (x) { return k === 'other' ? !!OTHER[x.vehicle] : x.vehicle === k; })), a2 = s2.km ? (s2.cpk * s2.km + x2) / s2.km : null;
        return '<div class="vcard" style="--c:' + esc(v ? v.color : '#9AA6B2') + '">' + (vPhoto(v) ? '<img src="' + vPhoto(v) + '" alt="">' : '') +
          '<div class="b"><h4>' + esc(v ? v.name : 'Other') + '</h4><dl><dt>Distance</dt><dd>' + fmtN(s2.km) + ' km</dd><dt>Fuel</dt><dd>' + fmtN(s2.L, 0) + ' L</dd><dt>Spend</dt><dd>' + money(s2.cost) + '</dd><dt>L/100</dt><dd>' + (s2.l100 ? fmtN(s2.l100, 1) : '–') + '</dd><dt>Fuel $/km</dt><dd>' + (s2.cpk ? fmtN(s2.cpk, 3) : '–') + '</dd><dt>Expenses</dt><dd>' + money(x2) + '</dd><dt>All-in $/km</dt><dd>' + (a2 ? fmtN(a2, 3) : '–') + '</dd></dl></div></div>';
      }).join('') + '</div>';
    }
    // towing comparison (fill-ups recorded in this app only)
    var tw = { none: [], some: [], all: [] };
    sel.forEach(function (f) { if (f.source === 'app' && f.segKm && f.segTow && tw[f.segTow]) tw[f.segTow].push(f); });
    var twRows = [['none', 'Not towing'], ['some', 'Some towing'], ['all', 'All towing']].map(function (t) {
      var s3 = segStats(tw[t[0]]); return '<tr><td>' + t[1] + '</td><td>' + (s3.n || '–') + '</td><td>' + (s3.km ? fmtN(s3.km) : '–') + '</td><td><b>' + (s3.l100 ? fmtN(s3.l100, 1) : '–') + '</b></td><td>' + (s3.cpk ? fmtN(s3.cpk, 3) : '–') + '</td></tr>';
    }).join('');
    var anyTow = tw.none.length + tw.some.length + tw.all.length;
    h += '<div class="card"><h3>Towing vs not towing</h3>' + (anyTow ? '<table class="tow"><tr><th></th><th>Fills</th><th>km</th><th>L/100</th><th>$/km</th></tr>' + twRows + '</table>' : '<p class="empty">Shows once you have fill-ups recorded in this app with odometer readings. Imported Road Trip history has no towing data.</p>') + '</div>';
    if (xsel.length) {
      var byCat = {}; xsel.forEach(function (x) { var c = x.category || 'Not set'; byCat[c] = (byCat[c] || 0) + (x.amount || 0); });
      h += '<div class="card"><h3>Vehicle expenses</h3><table class="tow"><tr><th>Category</th><th>Total</th></tr>' + XCATS.concat(['Not set']).filter(function (c) { return byCat[c] != null; }).map(function (c) { return '<tr><td>' + esc(c) + '</td><td><b>' + money(byCat[c]) + '</b></td></tr>'; }).join('') + '</table><p class="hint">Expenses count in total spend and cost per km, never in L/100 km.</p></div>';
    }
    // list
    var list = sel.slice().sort(function (a, b) { return b._d - a._d; });
    var xlist = xsel.slice();
    var mixed = list.concat(xlist).sort(function (a, b) { return b._d - a._d; });
    h += '<div class="rhead"><span class="lbl">Fill-ups (' + list.length + ') · Expenses (' + xlist.length + ')</span><span class="btnrow"><button type="button" class="mini acc" id="addExpBtn">+ Add expense</button><button type="button" class="mini" id="exportBtn">Export CSV</button></span></div>';
    h += '<div class="list">' + (mixed.length ? mixed.slice(0, S.histLimit).map(function (r) { return r._x ? xRowHtml(r) : rowHtml(r); }).join('') : '<p class="empty" style="padding:12px">No fill-ups in this range.</p>') +
      (mixed.length > S.histLimit ? '<button type="button" class="more" id="moreBtn">Show more (' + (mixed.length - S.histLimit) + ' more)</button>' : '') + '</div>';
    $('histBody').innerHTML = h;
    S._histList = list; S._allFills = all;
    var mb = $('moreBtn'); if (mb) mb.onclick = function () { S.histLimit += 60; renderHistory(); };
    $('exportBtn').onclick = function () { exportCsv(list, xlist); };
    $('addExpBtn').onclick = function () { openExpense(null, { vehicle: vByKey(vk) && !vByKey(vk).archived ? vk : '' }); };
  }

  // ------------------------------------------------------------------ logic checks (1.3.0)
  // Normal entries save with no review. An entry is flagged only when one of these checks fails, with the reason.
  function pctile(a, p) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }); var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.min(lo + 1, s.length - 1); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
  function fillChecks(f, all) {
    var r = [], srv = f.server || {}, waiting = f.source === 'app' && f.sync !== 'synced' && f.hasPhoto;
    var L = +f.litres || 0, P = +f.ppl || 0, T = +f.total || 0, O = +f.odometer || 0;
    var container = f.kind === 'container';
    if (f.source === 'app') {
      if (!f.vehicle) r.push('vehicle is missing');
      if (!container && !O) r.push('odometer is missing');
    }
    if (!waiting) {
      if (!L && !T) r.push('litres and total are missing');
      else if (!L) r.push('litres are missing');
      else if (!T) r.push('total is missing');
      if (L && T && P && Math.abs(L * P - T) > Math.max(0.10, T * 0.015)) r.push('litres x price per litre is ' + money(L * P) + ', but the total is ' + money(T));
      var price = P || (L && T ? T / L : 0);
      if (price && (price < 0.70 || price > 3.80)) r.push('price per litre $' + fmtN(price, 3) + ' is outside the usual range ($0.70 to $3.80)');
      if (L && L < 3 && !f.partial && !container) r.push('only ' + fmtN(L, 1) + ' L, which is unusually small for a fill-up');
      if (T && T > 450) r.push('total ' + money(T) + ' is unusually high for a fill-up');
      if (T && T < 2) r.push('total ' + money(T) + ' is unusually low for a fill-up');
      if (f.source === 'app' && f.hasPhoto && !f.servo) r.push('servo is missing');
    }
    if (L && f.vehicle && !container) {
      var same = all.filter(function (x) { return x.vehicle === f.vehicle && x.id !== f.id && x.kind !== 'container' && +x.litres >= 5; }).map(function (x) { return +x.litres; });
      var limit = same.length >= 8 ? pctile(same, 0.95) * 1.50 : 180;
      if (L > limit) r.push(fmtN(L, 1) + ' L is more than this vehicle usually takes (about ' + fmtN(limit) + ' L at most)');
    }
    if (O > 1 && f.vehicle && !container) {
      var seq = all.filter(function (x) { return x.vehicle === f.vehicle && x.kind !== 'container' && +x.odometer > 1; })
        .sort(function (a, b) { return (a._d - b._d) || ((+a.odometer || 0) - (+b.odometer || 0)); });
      var idx = -1;
      for (var q = 0; q < seq.length; q++) if (seq[q].id === f.id) { idx = q; break; }
      if (idx >= 0) {
        var prev = idx > 0 ? seq[idx - 1] : null, next = idx < seq.length - 1 ? seq[idx + 1] : null;
        if (prev && O < +prev.odometer) r.push('odometer ' + fmtN(O) + ' km is lower than the previous reading for this vehicle (' + fmtN(prev.odometer) + ' km on ' + fdate(prev._d) + ')');
        if (next && O > +next.odometer) r.push('odometer ' + fmtN(O) + ' km is higher than a later reading for this vehicle (' + fmtN(next.odometer) + ' km on ' + fdate(next._d) + ')');
        if (prev && O - +prev.odometer > 25000) r.push('odometer jumped ' + fmtN(O - prev.odometer) + ' km since the previous fill-up');
        if (prev && +prev.odometer >= 1000 && O >= +prev.odometer * 5) r.push('odometer ' + fmtN(O) + ' km looks like an extra digit compared with the previous reading (' + fmtN(prev.odometer) + ' km)');
      }
    }
    if (!f.partial && !container && f.l100) {
      if (f.l100 > 40) r.push('fuel use works out to ' + fmtN(f.l100, 1) + ' L/100 km, which is implausibly high');
      if (f.l100 < 1.0) r.push('fuel use works out to ' + fmtN(f.l100, 1) + ' L/100 km, which is implausibly low');
    }
    if (srv.ocrStatus === 'failed' && (!L || !T)) r.unshift('receipt could not be read');
    return r;
  }
  function expenseChecks(x, all) {
    if (x.deleted) return [];
    var r = [], srv = x.server || {}, has = x.hasFile || srv.file, waiting = x.sync !== 'synced' && has;
    if (!x.vehicle) r.push('vehicle is missing');
    if (!waiting) {
      if (!x.amount) r.push('amount is missing');
      if (!x.category) r.push('category is missing');
      if (!x.date) r.push('date is missing');
    }
    var A = +x.amount || 0;
    if (A < 0) r.push('amount is negative');
    if (A > 20000) r.push('amount ' + money(A) + ' is unusually high for an expense');
    var d = x.date ? parseLocal(x.date) : null;
    if (d && d.getTime() > Date.now() + 2 * 86400000) r.push('date ' + fdate(d) + ' is in the future');
    if (d && d.getFullYear() < 2005) r.push('date ' + fdate(d) + ' is too far in the past');
    var O = +x.odometer || 0;
    if (O > 1 && x.vehicle && d) {
      var seq = all.filter(function (f) { return f.vehicle === x.vehicle && f.kind !== 'container' && +f.odometer > 1; }).sort(function (a, b) { return a._d - b._d; });
      var prev = null, next = null;
      seq.forEach(function (f) { if (f._d <= d) prev = f; else if (!next) next = f; });
      if (prev && O < +prev.odometer - 50) r.push('odometer ' + fmtN(O) + ' km is lower than the previous fill-up for this vehicle (' + fmtN(prev.odometer) + ' km)');
      if (next && O > +next.odometer + 50) r.push('odometer ' + fmtN(O) + ' km is higher than a later fill-up for this vehicle (' + fmtN(next.odometer) + ' km)');
    }
    if (srv.ocrStatus === 'failed' && !A) r.unshift('invoice could not be read');
    return r;
  }
  function checkedFill(e) {
    var all = S._allFills || allFills();
    for (var i = 0; i < all.length; i++) if (all[i].id === e.id) return all[i];
    return Object.assign({ source: 'app', _d: parseLocal(e.date) || new Date(e.createdAt || 0) }, e);
  }
  function flaggedCount() {
    var all = allFills();
    var byId = {};
    all.forEach(function (f) { byId[f.id] = f; });
    return S.entries.filter(function (e) { return !e.deleted && fillChecks(byId[e.id] || Object.assign({ source: 'app' }, e), all).length; }).length +
      S.expenses.filter(function (x) { return !x.deleted && expenseChecks(x, all).length; }).length;
  }

  // What is missing on a saved entry. Never blocks saving; shown on the entry so it can be tapped and fixed.
  function fillGaps(f) {
    if (f.source !== 'app' || f.deleted) return [];
    var g = [], srv = f.server || {}, waiting = f.sync !== 'synced' && f.hasPhoto;
    if (!f.vehicle) g.push('vehicle');
    if (f.kind !== 'container' && !f.odometer) g.push('odometer');
    if (!waiting) {
      if (!f.litres && !f.total) g.push('litres or total');
      else { if (!f.litres) g.push('litres'); if (!f.total) g.push('total');
        if (f.litres && f.total && f.ppl && Math.abs(f.litres * f.ppl - f.total) > Math.max(1, f.total * 0.03)) g.push('litres x price does not match total'); }
      if (f.hasPhoto && !f.servo) g.push('servo');
    }
    if (srv.ocrStatus === 'failed' && (!f.litres || !f.total)) g.unshift('receipt could not be read');
    return g;
  }
  function expenseGaps(x) {
    if (x.deleted) return [];
    var g = [], srv = x.server || {}, has = x.hasFile || srv.file, waiting = x.sync !== 'synced' && has;
    if (!x.vehicle) g.push('vehicle');
    if (!waiting) {
      if (!x.amount) g.push('amount');
      if (!x.category) g.push('category');
      if (!x.date) g.push('date');
    }
    if (srv.ocrStatus === 'failed' && !x.amount) g.unshift('invoice could not be read');
    return g;
  }
  function gapHtml(g) { return g.length ? '<span class="gap">Check: ' + esc(g.join('; ')) + '. Tap to fix.</span>' : ''; }
  function rowHtml(f) {
    var tags = '';
    if (f.source === 'app' && f.sync !== 'synced') tags += '<span class="tag p">to sync</span>';
    if (f.partial) tags += '<span class="tag nfl">not filled</span>';
    if (f.towing === 'some' || f.towing === 'all') tags += '<span class="tag t">' + (f.towing === 'all' ? 'towing' : 'some towing') + '</span>';
    if (f.hasPhoto || (f.server && f.server.receipt)) tags += '<span class="tag">receipt</span>';
    if (f.source === 'roadtrip') tags += '<span class="tag">Road Trip</span>';
    var d = parseLocal(f.date) || new Date(f.createdAt || 0);
    return '<button type="button" class="row" data-open="' + esc(f.id) + '" style="--c:' + esc(vColor(f.vehicle)) + '"><span class="dot"></span><span class="m"><b>' + esc(fdate(d)) + ' · ' + esc(vLabel(f)) + tags + '</b><small>' +
      esc([f.servo, f.location].filter(Boolean).join(', ') || (f.date ? '' : 'Waiting for receipt details')) + (f.odometer ? ' · ' + fmtN(f.odometer) + ' km' : '') + '</small></span><span class="r"><b>' + (f.total ? money(f.total) : '–') + '</b>' +
      (f.litres ? fmtN(f.litres, 1) + ' L' : '') + (f.l100 ? ' · ' + fmtN(f.l100, 1) : '') + '</span>' + gapHtml(f.source === 'app' ? fillChecks(f, S._allFills || allFills()) : []) + '</button>';
  }
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  async function exportCsv(list, xlist) {
    var cols = ['Type', 'Date', 'Vehicle', 'Odometer km', 'Distance km', 'Litres', 'Price per L', 'Total', 'L/100 km', 'Servo / supplier', 'Location', 'Towing', 'Trip tag', 'Not filled', 'Category', 'Notes', 'Source', 'Hubdoc'];
    var rowsAll = list.concat(xlist || []).sort(function (a, b) { return a._d - b._d; });
    var lines = [cols.join(',')].concat(rowsAll.map(function (f) {
      if (f._x) return ['Expense', f.date || '', f.vehicle ? vLabel(f) : 'Vehicle not set', f.odometer, '', '', '', f.amount, '', f.supplier, '', '', '', '', f.category || '', f.notes, 'AORA Fuel app', (f.server && f.server.hubdocStatus) || ''].map(csvCell).join(',');
      return ['Fuel', f.date || '', vLabel(f), f.odometer, f.dist, f.litres, f.ppl, f.total, f.l100 ? r2(f.l100) : '', f.servo, f.location, f.towing || '', f.tag || '', f.partial ? 'yes' : '', '', f.notes, f.source === 'app' ? 'AORA Fuel app' : 'Road Trip', (f.server && f.server.hubdocStatus) || ''].map(csvCell).join(',');
    }));
    var name = 'aora-fuel-' + localIso(new Date()).slice(0, 10) + '.csv';
    var file = new File([lines.join('\r\n')], name, { type: 'text/csv' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  // ------------------------------------------------------------------ entry sheet (view / edit / delete)
  function closeSheet() { $('sheet').classList.add('hidden'); if (S.sheetUrl) { URL.revokeObjectURL(S.sheetUrl); S.sheetUrl = null; } }
  async function openEntry(id) {
    var e = S.entries.filter(function (x) { return x.id === id; })[0];
    var p = $('sheetPanel');
    if (!e) {
      var f = (S._allFills || []).filter(function (x) { return x.id === id; })[0]; if (!f) return;
      p.innerHTML = '<div class="ph"><h3>' + esc(vLabel(f)) + '</h3><button class="mini" id="shClose">Close</button></div><div class="card"><dl class="kv">' +
        '<dt>Date</dt><dd>' + esc(fdate(f._d, true)) + '</dd><dt>Odometer</dt><dd>' + fmtN(f.odometer) + ' km</dd><dt>Distance</dt><dd>' + (f.dist ? fmtN(f.dist) + ' km' : '–') + '</dd>' +
        '<dt>Litres</dt><dd>' + fmtN(f.litres, 2) + '</dd><dt>Price per L</dt><dd>' + (f.ppl ? '$' + fmtN(f.ppl, 3) : '–') + '</dd><dt>Total</dt><dd>' + money(f.total) + '</dd><dt>L/100 km</dt><dd>' + (f.l100 ? fmtN(f.l100, 1) : '–') + '</dd>' +
        '<dt>Location</dt><dd>' + esc(f.servo || '–') + '</dd>' + (f.partial ? '<dt>Not filled</dt><dd>Yes</dd>' : '') + '<dt>Source</dt><dd>Road Trip app import</dd></dl></div><p class="hint">Imported history is kept as it was recorded and cannot be edited here.</p>';
      $('sheet').classList.remove('hidden'); $('shClose').onclick = closeSheet; return;
    }
    var v = vByKey(e.vehicle), isOther = !!OTHER[e.vehicle];
    var vOpts = vehicles().map(function (x) { return '<option value="' + esc(x.key) + '"' + (x.key === e.vehicle ? ' selected' : '') + '>' + esc(x.label) + (x.archived ? ' (archived)' : '') + '</option>'; }).join('') +
      Object.keys(OTHER).map(function (k) { return '<option value="' + k + '"' + (k === e.vehicle ? ' selected' : '') + '>' + OTHER[k].label + '</option>'; }).join('');
    var srv = e.server || {};
    var hubTxt = srv.hubdocStatus === 'sent' ? 'Sent to Hubdoc' : srv.hubdocStatus && srv.hubdocStatus.indexOf('failed') === 0 ? 'Hubdoc send failed, will retry' : srv.hubdocStatus === 'sending' ? 'Hubdoc send not confirmed' : e.hubdoc ? (e.sync === 'synced' ? 'Hubdoc pending' : 'Goes to Hubdoc when it syncs') : 'Not sent to Hubdoc';
    p.innerHTML = '<div class="ph"><h3>Edit fill-up</h3><button class="mini" id="shClose">Close</button></div>' +
      (fillChecks(checkedFill(e), S._allFills || allFills()).length ? '<div class="banner warn">Check: ' + esc(fillChecks(checkedFill(e), S._allFills || allFills()).join('; ')) + '. Correct it below, then tap Save.</div>' : '') +
      '<div id="shImgWrap"></div>' +
      '<div class="field"><label for="e_vehicle">Vehicle</label><select id="e_vehicle">' + vOpts + '</select></div>' +
      (isOther ? '<div class="field"><label for="e_vlabel">Label</label><input id="e_vlabel" maxlength="60" value="' + esc(e.vehicleLabel || '') + '"></div>' : '') +
      '<div class="field"><label for="e_odo">Odometer (km)</label><input id="e_odo" inputmode="numeric" value="' + (e.odometer || '') + '"></div>' +
      '<fieldset><legend>Towing</legend><div class="seg" id="e_tow">' + [['none', 'Not towing'], ['some', 'Some towing'], ['all', 'All towing']].map(function (t) { return '<button type="button" data-tow="' + t[0] + '"' + (e.towing === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>'; }).join('') + '</div></fieldset>' +
      detailFieldsHtml('e_', e) +
      '<div class="card hubdoc"><div><b>Send copy to Hubdoc</b><small>' + esc(hubTxt) + '</small></div><label class="switch"><input type="checkbox" id="e_hubdoc"' + (e.hubdoc ? ' checked' : '') + ((srv.hubdocStatus === 'sent' || srv.hubdocStatus === 'sending') ? ' disabled' : '') + '><span></span></label></div>' +
      '<p class="hint">' + (e.sync === 'synced' ? 'Synced to Google Drive.' : 'Saved on this phone, waiting to sync.') + ' Added ' + esc(fdate(new Date(e.createdAt), true)) + '.</p>' +
      '<div class="btnrow" style="margin-top:10px"><button class="btn orange" id="shSave" style="flex:1">Save</button><button class="btn danger" id="shDel">Delete</button></div>';
    $('sheet').classList.remove('hidden');
    wireCalc('e_');
    $('shClose').onclick = closeSheet;
    $('e_tow').onclick = function (ev) { var b = ev.target.closest('[data-tow]'); if (!b) return; $('e_tow').querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); };
    renderSheetImage(e);
    $('shSave').onclick = async function () {
      var d = readDetails('e_'); completeThird(d);
      var cur = await DB.get('entries', e.id);
      var nv = $('e_vehicle').value;
      Object.assign(cur, d, {
        vehicle: nv, kind: nv === 'container' ? 'container' : 'fill',
        vehicleLabel: OTHER[nv] ? ($('e_vlabel') ? $('e_vlabel').value.trim() : OTHER[nv].label) || OTHER[nv].label : vByKey(nv).label,
        odometer: nv === 'container' ? null : num($('e_odo').value),
        towing: ($('e_tow').querySelector('.on') || { dataset: { tow: 'none' } }).dataset.tow,
        hubdoc: $('e_hubdoc').checked && cur.hasPhoto, needsReview: false,
        updatedAt: Math.max(Date.now(), (cur.updatedAt || 0) + 1), rev: (cur.rev || 1) + 1, sync: 'pending'
      });
      await DB.put('entries', cur); await loadEntries();
      closeSheet(); toast('Saved'); renderStatus(); renderHistory(); renderHomeBanners(); syncSoon();
    };
    $('shDel').onclick = async function () {
      if (!confirm('Delete this fill-up? It is kept in the Google Sheet marked as deleted, and its receipt stays in Drive.')) return;
      var cur = await DB.get('entries', e.id);
      Object.assign(cur, { deleted: true, needsReview: false, updatedAt: Math.max(Date.now(), (cur.updatedAt || 0) + 1), rev: (cur.rev || 1) + 1, sync: 'pending' });
      await DB.put('entries', cur); await loadEntries();
      closeSheet(); toast('Deleted'); renderStatus(); renderHistory(); renderHomeBanners(); syncSoon();
    };
  }
  async function renderSheetImage(e) {
    var w = $('shImgWrap'); if (!w) return;
    var p = await DB.get('photos', e.id);
    if (p) { S.sheetUrl = photoUrl(p); w.innerHTML = '<img class="rimg" alt="Receipt" src="' + S.sheetUrl + '">'; w.firstChild.onclick = function () { this.classList.toggle('big'); }; return; }
    if (!e.hasPhoto && !(e.server && e.server.receipt) && !e.deleted) {
      w.innerHTML = '<button class="btn" id="shAddImg" style="width:100%;margin-bottom:12px">Add receipt photo</button>';
      $('shAddImg').onclick = function () { $('sheetPhotoInput').click(); };
      $('sheetPhotoInput').onchange = async function () {
        var file = this.files && this.files[0]; this.value = ''; if (!file) return;
        try {
          var ph = await processPhoto(file);
          await DB.put('photos', Object.assign({ id: e.id, savedAt: Date.now() }, ph));
          var cur = await DB.get('entries', e.id);
          Object.assign(cur, { hasPhoto: true, photoSynced: false, hubdoc: true, updatedAt: Math.max(Date.now(), (cur.updatedAt || 0) + 1), rev: (cur.rev || 1) + 1, sync: 'pending' });
          await DB.put('entries', cur); await loadEntries();
          toast('Receipt added. It goes to Drive and Hubdoc when it syncs.', 3200);
          closeSheet(); renderStatus(); if (S.screen === 'history') renderHistory(); syncSoon();
        } catch (err) { toast(err.message, 4000); }
      };
      return;
    }
    if (e.hasPhoto || (e.server && e.server.receipt)) {
      w.innerHTML = '<button class="btn" id="shLoadImg" style="width:100%;margin-bottom:12px">View receipt photo</button>';
      $('shLoadImg').onclick = async function () {
        this.textContent = 'Loading…';
        try {
          var r = await api({ action: 'receipt', token: S.token, id: e.id }, 45000);
          if (!r.ok) throw new Error(r.error);
          var rec = { id: e.id, data: b64ToAb(r.base64), mime: 'image/jpeg', savedAt: Date.now(), fromServer: true };
          await DB.put('photos', rec); renderSheetImage(e);
        } catch (err) { this.textContent = 'Could not load the photo (' + err.message + ')'; }
      };
    }
  }

  // ------------------------------------------------------------------ SETTINGS
  function renderSettings() { renderSyncCard(); renderLinkCard(); renderVehList(); renderStorage(); }
  function renderSyncCard() {
    var n = pendingCount(), errs = S.entries.filter(function (e) { return e.syncError; });
    $('syncCard').innerHTML = '<h3>Sync</h3><dl class="kv">' +
      '<dt>Waiting to sync</dt><dd>' + n + (n ? ' fill-up' + (n > 1 ? 's' : '') : '') + '</dd>' +
      '<dt>Last sync</dt><dd>' + (S.lastSync ? esc(fdate(new Date(S.lastSync), true)) : 'Not yet') + '</dd>' +
      '<dt>Connection</dt><dd>' + (navigator.onLine ? 'Online' : 'Offline') + '</dd>' +
      '<dt>Google backend</dt><dd>' + (BACKEND ? 'Set up' : 'Not set up yet') + '</dd>' +
      (S.syncError ? '<dt>Last problem</dt><dd>' + esc(S.syncError) + '</dd>' : '') +
      (errs.length ? '<dt>Rejected</dt><dd>' + errs.length + ' (' + esc(errs[0].syncError) + ')</dd>' : '') +
      '</dl><div class="btnrow" style="margin-top:12px"><button class="btn primary" id="syncNowBtn"' + (S.syncing ? ' disabled' : '') + '>' + (S.syncing ? 'Syncing…' : 'Sync now') + '</button></div>' +
      '<p class="hint">Fill-ups and photos stay on this phone until Google confirms it has them. Sync runs when the app opens, when signal returns, and every minute while something is waiting.</p>';
    $('syncNowBtn').onclick = function () { syncNow(true); };
  }
  function renderLinkCard() {
    var c = $('linkCard');
    if (!BACKEND) { c.innerHTML = '<h3>This phone</h3><p class="sub" style="margin:0">The Google Drive backend is not set up yet. Everything you save is kept on this phone and syncs once it is.</p>'; return; }
    if (S.token) {
      c.innerHTML = '<h3>This phone</h3><p class="sub">Linked to the AORA Google Drive.</p><button class="btn danger" id="unlinkBtn">Unlink this phone</button>';
      $('unlinkBtn').onclick = async function () {
        if (pendingCount() && !confirm(pendingCount() + ' fill-ups have not synced yet. They stay on this phone. Unlink anyway?')) return;
        if (!confirm('Unlink this phone? You will need a new emailed code to sync again.')) return;
        S.token = null; await DB.del('meta', 'token'); renderSettings(); renderStatus(); renderHomeBanners();
      };
      return;
    }
    c.innerHTML = '<h3>Link this phone</h3><p class="sub">We email a 6-digit code to the AORA info@ inbox. Type it here to link this phone. You only do this once.</p>' +
      '<button class="btn primary" id="reqCodeBtn">Email me a code</button><div id="codeStep" class="hidden" style="margin-top:12px">' +
      '<div class="field"><label for="codeIn">Code from the email</label><input id="codeIn" class="codein" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"></div>' +
      '<button class="btn orange" id="verifyBtn" style="width:100%">Link phone</button></div><p class="hint" id="linkMsg"></p>';
    $('reqCodeBtn').onclick = async function () {
      var b = this; b.disabled = true; $('linkMsg').textContent = 'Sending…';
      try {
        var r = await api({ action: 'requestCode', deviceName: deviceName() }, 30000);
        if (r.ok) { $('linkMsg').textContent = 'Code sent to ' + r.sentTo + '. It works for 10 minutes.'; $('codeStep').classList.remove('hidden'); $('codeIn').focus(); }
        else if (r.error === 'too_soon') { $('linkMsg').textContent = 'A code was just sent. Wait ' + r.waitSec + ' seconds to ask again.'; $('codeStep').classList.remove('hidden'); }
        else if (r.error === 'rate_limited') $('linkMsg').textContent = 'Too many codes this hour. Try again later.';
        else $('linkMsg').textContent = 'Could not send a code (' + (r.message || r.error) + ').';
      } catch (err) { $('linkMsg').textContent = 'No connection to Google: ' + err.message; }
      b.disabled = false; b.textContent = 'Send another code';
    };
    $('verifyBtn').onclick = async function () {
      var code = $('codeIn').value.replace(/\D/g, '');
      if (code.length !== 6) { $('linkMsg').textContent = 'Enter the 6 digits from the email.'; return; }
      this.disabled = true;
      try {
        var r = await api({ action: 'verifyCode', code: code, deviceName: deviceName() }, 30000);
        if (r.ok && r.token) {
          S.token = r.token; await DB.setMeta('token', r.token);
          toast('Phone linked. Syncing…'); renderSettings(); renderHomeBanners(); syncNow(true);
        } else {
          $('linkMsg').textContent = r.error === 'wrong_code' ? 'That code is not right. ' + r.attemptsLeft + ' tries left.' : r.error === 'expired' ? 'That code has expired. Ask for a new one.' : r.error === 'too_many_attempts' ? 'Too many wrong tries. Ask for a new code.' : r.error === 'no_code' ? 'Ask for a new code first.' : 'Could not link (' + r.error + ').';
        }
      } catch (err) { $('linkMsg').textContent = 'No connection to Google: ' + err.message; }
      this.disabled = false;
    };
  }
  function deviceName() { var ua = navigator.userAgent; return (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : 'Browser') + (window.matchMedia && matchMedia('(display-mode: standalone)').matches ? ' (home screen app)' : ''); }
  function renderVehList() {
    var h = '';
    vehicles().forEach(function (v) {
      h += '<div class="vrow" style="--c:' + esc(v.color) + '"><span class="dot"></span><span class="nm"><b>' + esc(v.label) + '</b><small>' + esc(v.name) + (v.archived ? ' · archived' : '') + '</small></span>' +
        (v.archived ? '' : '<label class="check" style="margin:0"><input type="checkbox" data-home="' + esc(v.key) + '"' + (v.home ? ' checked' : '') + '> Home</label>') +
        '<button class="mini" data-arch="' + esc(v.key) + '">' + (v.archived ? 'Restore' : 'Archive') + '</button></div>' +
        '<details class="vmatch"><summary>Rego and invoice words' + (v.rego ? ' · ' + esc(v.rego) : '') + '</summary><div class="grid2">' +
        '<div class="field"><label>Rego</label><input data-rego="' + esc(v.key) + '" maxlength="10" autocapitalize="characters" autocomplete="off" placeholder="e.g. 123ABC" value="' + esc(v.rego || '') + '"></div>' +
        '<div class="field"><label>Invoice words</label><input data-kw="' + esc(v.key) + '" maxlength="200" autocomplete="off" placeholder="Comma separated" value="' + esc(vKeywords(v).join(', ')) + '"></div></div>' +
        '<small class="hint">Used to pick the vehicle from an expense invoice. A rego match wins over words.</small></details>';
    });
    $('vehList').innerHTML = h;
  }
  async function renderStorage() {
    var persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
    var est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    var photos = await DB.keys('photos');
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    $('storageCard').innerHTML = '<h3>On this phone</h3><dl class="kv"><dt>Fill-ups</dt><dd>' + S.entries.length + '</dd><dt>Receipt photos</dt><dd>' + photos.length + '</dd>' +
      '<dt>Imported history</dt><dd>' + (S.history.length ? fmtN(S.history.length) + ' fill-ups' : 'Downloads after linking') + '</dd>' +
      (est ? '<dt>Storage used</dt><dd>' + fmtN((est.usage || 0) / 1048576, 1) + ' MB</dd>' : '') +
      '<dt>Protected storage</dt><dd>' + (persisted ? 'Yes' : 'Not granted') + '</dd><dt>Installed</dt><dd>' + (standalone ? 'Home screen app' : 'In the browser') + '</dd><dt>Version</dt><dd>' + APP_VERSION + '</dd></dl>' +
      (standalone ? '' : '<p class="hint">For the most reliable offline use on iPhone, tap Share, then Add to Home Screen, and open the app from there.</p>');
  }
  function wireSettings() {
    $('vehList').addEventListener('change', function (ev) {
      var rk = ev.target.dataset.rego, kk = ev.target.dataset.kw;
      if (rk) { vByKey(rk).rego = ev.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); saveSettings(); renderVehList(); return; }
      if (kk) { vByKey(kk).keywords = ev.target.value.split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 2; }).slice(0, 20); saveSettings(); return; }
      var k = ev.target.dataset.home; if (!k) return;
      vByKey(k).home = ev.target.checked; saveSettings();
    });
    $('vehList').addEventListener('click', function (ev) {
      var k = ev.target.dataset && ev.target.dataset.arch; if (!k) return;
      var v = vByKey(k); v.archived = !v.archived; if (v.archived) v.home = false;
      if (S.form.vehicle === k) S.form.vehicle = '';
      saveSettings(); renderVehList();
    });
    $('nvAdd').addEventListener('click', function () {
      var name = $('nvName').value.trim(), short = $('nvShort').value.trim() || name.slice(0, 14);
      if (!name) { toast('Give the vehicle a name'); return; }
      var base = (short || name).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'vehicle', key = base, i = 2;
      while (vByKey(key) || OTHER[key]) key = base + (i++);
      vehicles().push({ key: key, label: short, name: name, color: PALETTE[vehicles().length % PALETTE.length], home: true, archived: false });
      $('nvName').value = ''; $('nvShort').value = '';
      saveSettings(); renderVehList(); toast(short + ' added to Home');
    });
  }

  // ------------------------------------------------------------------ sync engine
  function api(body, timeoutMs) {
    if (!BACKEND) return Promise.reject(new Error('Backend not set up'));
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, timeoutMs || 30000);
    return fetch(BACKEND, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('Google replied ' + r.status); return r.text(); })
      .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('Unexpected reply from Google'); } })
      .catch(function (err) { if (err && err.name === 'AbortError') throw new Error('Timed out (weak signal)'); if (err instanceof TypeError) throw new Error('No connection'); throw err; })
      .finally(function () { clearTimeout(timer); });
  }
  function toServer(e) {
    return { id: e.id, createdAt: e.createdAt, updatedAt: e.updatedAt, deleted: !!e.deleted, kind: e.kind, vehicle: e.vehicle, vehicleLabel: e.vehicleLabel,
      date: e.date || '', odometer: e.odometer, litres: e.litres, ppl: e.ppl, total: e.total, servo: e.servo || '', location: e.location || '',
      towing: e.towing, tag: e.tag || '', partial: !!e.partial, notes: e.notes || '', hubdoc: !!e.hubdoc, needsReview: !!e.needsReview };
  }
  function serverInfo(s) { return { hubdocStatus: s.hubdocStatus || '', ocrStatus: s.ocrStatus || '', receipt: !!s.receiptFileId }; }
  var FIELDS = ['date', 'servo', 'location', 'litres', 'ppl', 'total'];

  async function pushEntry(e) {
    var sentRev = e.rev, photo = null;
    if (e.hasPhoto && !e.photoSynced && !e.deleted) {
      var p = await DB.get('photos', e.id);
      if (p) photo = { base64: abToB64(p.data), mime: 'image/jpeg' };
    }
    var res = await api({ action: 'saveEntry', token: S.token, entry: toServer(e), photo: photo }, photo ? 120000 : 30000);
    if (!res.ok) {
      if (res.error === 'unauthorized') { var u = new Error('This phone is no longer linked'); u.unauth = true; throw u; }
      if (res.retry || res.error === 'server_error') throw new Error(res.message || 'Google was busy, will retry');
      var bad = await DB.get('entries', e.id); bad.syncError = res.error; await DB.put('entries', bad); return;
    }
    var cur = await DB.get('entries', e.id), s = res.entry || {};
    if (!cur) return;
    cur.server = serverInfo(s);
    if (res.photoSaved) cur.photoSynced = true;
    if (Number(s.updatedAt) > Number(cur.updatedAt)) {
      // the server already had a newer edit (from another phone): take it
      FIELDS.concat(['vehicle', 'vehicleLabel', 'odometer', 'towing', 'tag', 'partial', 'notes', 'hubdoc', 'deleted', 'kind']).forEach(function (k) { cur[k] = s[k]; });
      cur.updatedAt = Number(s.updatedAt);
    } else {
      var filled = false;
      FIELDS.forEach(function (k) { if (blank(cur[k]) && !blank(s[k])) { cur[k] = s[k]; filled = true; } });
      cur.needsReview = false; // 1.3.0: no review step
    }
    if (cur.rev === sentRev) { cur.sync = 'synced'; cur.syncedAt = Date.now(); }
    delete cur.syncError;
    await DB.put('entries', cur);
    if (cur.deleted && cur.sync === 'synced') await DB.del('photos', cur.id);
  }
  async function pullEntries() {
    var res = await api({ action: 'list', token: S.token, since: S.lastPull || '' }, 45000);
    if (!res.ok) { if (res.error === 'unauthorized') { var u = new Error('This phone is no longer linked'); u.unauth = true; throw u; } throw new Error(res.error); }
    for (var i = 0; i < res.entries.length; i++) {
      var s = res.entries[i], cur = await DB.get('entries', s.id);
      if (cur && cur.sync !== 'synced') continue; // local edits win until they are pushed
      if (cur && Number(cur.updatedAt) > Number(s.updatedAt)) continue;
      var n = Object.assign(cur || { rev: 1, hasPhoto: !!s.receiptFileId, photoSynced: true }, {
        id: s.id, createdAt: Number(s.createdAt) || Date.now(), updatedAt: Number(s.updatedAt) || 0, deleted: !!s.deleted, kind: s.kind, vehicle: s.vehicle,
        vehicleLabel: s.vehicleLabel, date: s.date, odometer: s.odometer, litres: s.litres, ppl: s.ppl, total: s.total, servo: s.servo, location: s.location,
        towing: s.towing, tag: s.tag, partial: !!s.partial, notes: s.notes, hubdoc: !!s.hubdoc, needsReview: false, server: serverInfo(s), sync: 'synced'
      });
      if (s.receiptFileId) n.hasPhoto = true;
      await DB.put('entries', n);
    }
    S.lastPull = res.serverTime || ''; await DB.setMeta('lastPull', S.lastPull);
  }
  async function syncSettings() {
    var st = S.settings;
    if (st.dirty) {
      var copy = { vehicles: st.vehicles.map(function (v) { var c = Object.assign({}, v); return c; }), updatedAt: st.updatedAt };
      var r = await api({ action: 'putSettings', token: S.token, settings: copy }, 20000);
      if (r.ok) { st.dirty = false; if (r.kept === 'server') adoptSettings(r.settings); await DB.setMeta('settings', st); }
    } else {
      var g = await api({ action: 'getSettings', token: S.token }, 20000);
      if (g.ok && g.settings && Number(g.settings.updatedAt) > Number(st.updatedAt || 0)) { adoptSettings(g.settings); await DB.setMeta('settings', S.settings); }
      if (g.ok && g.defaults && g.defaults.regos) {
        var added = false;
        S.settings.vehicles.forEach(function (v) { if (v.rego === undefined && g.defaults.regos[v.key]) { v.rego = String(g.defaults.regos[v.key]); added = true; } });
        if (added) { S.settings.updatedAt = Date.now(); S.settings.dirty = true; await DB.setMeta('settings', S.settings); }
      }
    }
  }
  function adoptSettings(s) {
    if (!s || !s.vehicles) return;
    S.settings = { vehicles: s.vehicles, updatedAt: s.updatedAt, dirty: false };
    S.settings.vehicles.forEach(function (v) { var d = DEFAULT_VEHICLES.filter(function (x) { return x.key === v.key; })[0]; if (d && d.photo) v.photo = d.photo; });
    renderChips(); renderHeader();
  }
  async function maybeHistory(force) {
    var at = await DB.meta('historyAt');
    if (!force && S.history.length && at && Date.now() - at < 7 * 864e5) return;
    var r = await api({ action: 'history', token: S.token }, 60000);
    if (r.ok && r.fills) { S.history = r.fills; await DB.setMeta('history', r.fills); await DB.setMeta('historyAt', Date.now()); }
  }
  async function prunePhotos() {
    var cutoff = Date.now() - PHOTO_KEEP_DAYS * 864e5;
    var ents = {}; S.entries.forEach(function (e) { ents[e.id] = e; });
    S.expenses.forEach(function (x) { ents[x.id] = { photoSynced: x.fileSynced, sync: x.sync, syncedAt: x.syncedAt, createdAt: x.createdAt }; });
    var photos = await DB.keys('photos');
    for (var i = 0; i < photos.length; i++) {
      var e = ents[photos[i]];
      if (e && e.photoSynced && e.sync === 'synced' && (e.syncedAt || e.createdAt) < cutoff) await DB.del('photos', photos[i]);
    }
  }

  var syncTimer = null;
  function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(function () { syncNow(false); }, 400); }
  async function syncNow(manual) {
    if (S.syncing) return;
    if (!BACKEND || !S.token) { renderStatus(); if (manual && BACKEND && !S.token) toast('Link this phone first (Settings)'); return; }
    if (!navigator.onLine && !manual) { renderStatus(); return; }
    S.syncing = true; renderStatus();
    var pushed = 0;
    try {
      var pend = (await DB.all('entries')).filter(function (e) { return e.sync !== 'synced' && !e.syncError; }).sort(function (a, b) { return a.createdAt - b.createdAt; });
      for (var i = 0; i < pend.length; i++) { await pushEntry(pend[i]); pushed++; }
      var pendX = (await DB.all('expenses')).filter(function (x) { return x.sync !== 'synced' && !x.syncError; }).sort(function (a, b) { return a.createdAt - b.createdAt; });
      for (var j = 0; j < pendX.length; j++) { await pushExpense(pendX[j]); pushed++; }
      await pullEntries();
      await pullExpenses();
      await syncSettings();
      await maybeHistory(false);
      S.lastSync = Date.now(); await DB.setMeta('lastSync', S.lastSync); S.syncError = '';
      if (manual) toast(pushed ? 'Synced ' + pushed + (pushed > 1 ? ' items' : ' item') : 'All synced');
    } catch (err) {
      S.syncError = err.message;
      if (err.unauth) { S.token = null; await DB.del('meta', 'token'); toast('This phone needs linking again (Settings)', 4000); }
      else if (manual) toast('Sync paused: ' + err.message + '. Your entries are safe on this phone.', 4200);
    } finally {
      S.syncing = false;
      await loadEntries();
      renderStatus(); renderHomeBanners();
      if (S.screen === 'history' && $('sheet').classList.contains('hidden')) renderHistory();
      if (S.screen === 'settings') renderSettings();
    }
  }
  function requestPersist() {
    if (navigator.storage && navigator.storage.persist && !S.persistAsked) { S.persistAsked = true; navigator.storage.persist().catch(function () {}); }
  }

  // ------------------------------------------------------------------ VEHICLE EXPENSES
  var XCATS = ['Servicing', 'Repairs', 'Tyres', 'Rego', 'Insurance', 'Finance', 'Accessories', 'Tolls', 'Other'];
  var X_MAX_BYTES = 10 * 1024 * 1024;
  // words on an invoice that point to a vehicle (editable in Settings; regos are kept privately with the settings)
  var DEFAULT_KEYWORDS = {
    tundra: ['Tundra'], grsport: ['LandCruiser 300', 'Land Cruiser 300', 'LC300', 'LC 300', '300 Series', 'LandCruiser', 'Land Cruiser'],
    hilux: ['Hilux', 'HiLux'], lc200: ['LC200', 'LC 200', '200 Series'], rav4: ['RAV4', 'RAV 4'], fortuner: ['Fortuner'],
    dmax: ['D-Max', 'DMax'], mazda: ['Mazda', 'BT-50', 'BT50'], fj: ['FJ Cruiser'], patrol: ['Patrol'], jeep: ['Jeep', 'Wrangler']
  };
  function vKeywords(v) { return v.keywords !== undefined ? v.keywords : (DEFAULT_KEYWORDS[v.key] || []); }
  function fmtBytes(n) { return n > 1048576 ? fmtN(n / 1048576, 1) + ' MB' : fmtN(Math.max(1, Math.round(n / 1024))) + ' KB'; }
  function xLabel(x) { return x.vehicle ? vLabel(x) : 'Vehicle not set'; }
  function xRowHtml(x) {
    var tags = '<span class="tag x">' + esc(x.category || 'expense') + '</span>';
    if (x.sync !== 'synced') tags += '<span class="tag p">to sync</span>';
    if (x.hasFile || (x.server && x.server.file)) tags += '<span class="tag">' + (/pdf/.test(x.fileMime || '') ? 'PDF' : 'invoice') + '</span>';
    var d = parseLocal(x.date) || new Date(x.createdAt || 0);
    return '<button type="button" class="row xrow" data-openx="' + esc(x.id) + '" style="--c:' + esc(x.vehicle ? vColor(x.vehicle) : '#B0B8C1') + '"><span class="dot"></span><span class="m"><b>' + esc(fdate(d)) + ' · ' + esc(xLabel(x)) + tags + '</b><small>' +
      esc(x.supplier || (x.sync === 'synced' ? 'Supplier not set' : 'Details read from the invoice when it syncs')) + (x.odometer ? ' · ' + fmtN(x.odometer) + ' km' : '') + '</small></span><span class="r"><b>' + (x.amount ? money(x.amount) : '–') + '</b>Expense</span>' + gapHtml(expenseChecks(x, S._allFills || allFills())) + '</button>';
  }

  async function readXFile(file) {
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (isPdf) {
      if (file.size > X_MAX_BYTES) throw new Error('That PDF is ' + fmtBytes(file.size) + '. The limit is 10 MB.');
      var data = await file.arrayBuffer(), h = new Uint8Array(data.slice(0, 4));
      if (!(h[0] === 0x25 && h[1] === 0x50 && h[2] === 0x44 && h[3] === 0x46)) throw new Error('That file is not a PDF');
      return { data: data, mime: 'application/pdf', name: String(file.name || 'invoice.pdf').slice(0, 80), bytes: data.byteLength };
    }
    if (/^image\//.test(file.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(file.name || '')) {
      var p = await processPhoto(file); p.name = 'invoice-photo.jpg'; return p;
    }
    throw new Error('Choose a PDF or a photo');
  }

  // the expense sheet (add / edit / check)
  function openExpense(id, opts) {
    opts = opts || {};
    var x = id ? S.expenses.filter(function (e) { return e.id === id; })[0] : null;
    if (id && !x) return;
    var isNew = !x;
    S.xf = { id: x ? x.id : uuid(), isNew: isNew, file: null, reading: 0, cands: [], readNote: '' };
    var e = x || { vehicle: opts.vehicle || '', category: '', date: localIso(new Date()).slice(0, 10), supplier: '', amount: null, odometer: null, notes: '', hubdoc: true };
    S.xf.vehicle = e.vehicle || ''; S.xf.category = e.category || ''; S.xf.defaultDate = isNew ? e.date : null;
    if (x && x.vehicleMatch && x.vehicleMatch.indexOf('ambiguous:') === 0) S.xf.cands = x.vehicleMatch.slice(10).split(',');
    var srv = (x && x.server) || {};
    var sentHub = srv.hubdocStatus === 'sent' || srv.hubdocStatus === 'sending';
    var v = function (k) { return e[k] == null ? '' : esc(e[k]); };
    var active = vehicles().filter(function (q) { return !q.archived; }), old = vehicles().filter(function (q) { return q.archived; });
    var p = $('sheetPanel');
    p.innerHTML = '<div class="ph"><h3>' + (isNew ? 'Add expense' : 'Edit expense') + '</h3><button class="mini" id="shClose">Close</button></div>' +
      (x && expenseChecks(x, S._allFills || allFills()).length ? '<div class="banner warn">Check: ' + esc(expenseChecks(x, S._allFills || allFills()).join('; ')) + '. ' + (!x.vehicle && x.vehicleMatch && x.vehicleMatch.indexOf('ambiguous:') === 0 ? 'The invoice mentions ' + x.vehicleMatch.slice(10).split(',').map(function (k) { return vByKey(k) ? vByKey(k).label : k; }).join(' and ') + '. ' : '') + 'Fill it in below, then tap Save.</div>' : '') +
      '<div class="card xfile" id="xFileBox"></div>' +
      '<p class="hint" id="xReadNote"></p>' +
      '<fieldset><legend>Vehicle</legend><div class="vchips" id="xVeh">' + active.map(function (q) { return '<button type="button" class="vchip" data-xv="' + esc(q.key) + '" style="--c:' + esc(q.color) + '"><span class="dot"></span>' + esc(q.label) + '</button>'; }).join('') + '</div>' +
      (old.length ? '<select id="xVehOld" aria-label="Older vehicle"><option value="">Older vehicle…</option>' + old.map(function (q) { return '<option value="' + esc(q.key) + '">' + esc(q.label) + '</option>'; }).join('') + '</select>' : '') + '</fieldset>' +
      '<fieldset><legend>Category</legend><div class="vchips cats" id="xCats">' + XCATS.map(function (c) { return '<button type="button" class="vchip small" data-cat="' + c + '">' + c + '</button>'; }).join('') + '</div></fieldset>' +
      '<div class="grid2"><div class="field"><label for="x_date">Date</label><input type="date" id="x_date" value="' + v('date') + '"></div>' +
      '<div class="field"><label for="x_amount">Amount $</label><input id="x_amount" inputmode="decimal" autocomplete="off" value="' + v('amount') + '"></div></div>' +
      '<div class="field"><label for="x_supplier">Supplier</label><input id="x_supplier" maxlength="80" autocomplete="off" placeholder="e.g. Hervey Bay Toyota" value="' + v('supplier') + '"></div>' +
      '<div class="field"><label for="x_odo">Odometer (km, optional)</label><input id="x_odo" inputmode="numeric" autocomplete="off" value="' + v('odometer') + '"></div>' +
      '<div class="field"><label for="x_notes">Notes</label><textarea id="x_notes" rows="2" maxlength="500">' + v('notes') + '</textarea></div>' +
      '<div class="card hubdoc"><div><b>Send copy to Hubdoc</b><small id="xHubHint"></small></div><label class="switch"><input type="checkbox" id="xHub"' + (e.hubdoc ? ' checked' : '') + (sentHub ? ' disabled' : '') + '><span></span></label></div>' +
      '<button type="button" class="save" id="xSave">' + (isNew ? 'Save expense' : 'Save') + '</button>' +
      (isNew ? '' : '<button type="button" class="btn danger wide" id="xDel">Delete expense</button>');
    $('sheet').classList.remove('hidden');
    $('shClose').onclick = closeSheet;
    $('xVeh').onclick = function (ev) { var b = ev.target.closest('[data-xv]'); if (!b) return; S.xf.vehicle = S.xf.vehicle === b.dataset.xv ? '' : b.dataset.xv; if ($('xVehOld')) $('xVehOld').value = ''; renderXChips(); };
    if ($('xVehOld')) $('xVehOld').onchange = function () { S.xf.vehicle = this.value; renderXChips(); };
    $('xCats').onclick = function (ev) { var b = ev.target.closest('[data-cat]'); if (!b) return; S.xf.category = S.xf.category === b.dataset.cat ? '' : b.dataset.cat; renderXChips(); };
    $('x_odo').oninput = function () { this.value = this.value.replace(/[^0-9]/g, ''); };
    $('xSave').onclick = saveExpense;
    if ($('xDel')) $('xDel').onclick = deleteExpense;
    renderXChips(); renderXFile(x);
  }
  function renderXChips() {
    var f = S.xf;
    document.querySelectorAll('#xVeh [data-xv]').forEach(function (b) { b.classList.toggle('on', b.dataset.xv === f.vehicle); b.classList.toggle('cand', !f.vehicle && f.cands.indexOf(b.dataset.xv) >= 0); });
    if ($('xVehOld')) { var o = vByKey(f.vehicle); $('xVehOld').value = o && o.archived ? f.vehicle : ''; }
    document.querySelectorAll('#xCats [data-cat]').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === f.category); });
  }
  function renderXFile(x) {
    var f = S.xf, box = $('xFileBox'), has = !!f.file || !!(x && (x.hasFile || (x.server && x.server.file)));
    var name = f.file ? f.file.name : x ? (x.fileName || 'Invoice') : '';
    if (has) {
      box.innerHTML = '<div class="xf"><span class="ic">' + (/pdf/.test((f.file && f.file.mime) || (x && x.fileMime) || '') ? 'PDF' : 'IMG') + '</span><span class="nm"><b>' + esc(name) + '</b><small>' + (f.file ? fmtBytes(f.file.bytes) + ' · not saved yet' : x.fileSynced ? 'Saved to Google Drive' : 'On this phone, uploads when it syncs') + '</small></span></div>' +
        '<div class="btnrow"><button type="button" class="mini" id="xView">View</button>' + (f.file || (x && !x.fileSynced && x.sync !== 'synced') ? '<button type="button" class="mini" id="xRemove">Remove</button>' : '') + '</div><div id="xViewer"></div>';
      $('xView').onclick = function () { viewXFile(x); };
      if ($('xRemove')) $('xRemove').onclick = function () { f.file = null; f.removed = true; if (x) { x._removeFile = true; } renderXFile(f.removed && x ? Object.assign({}, x, { hasFile: false, server: {} }) : null); };
    } else {
      box.innerHTML = '<b>Invoice or receipt</b><p class="hint" style="margin:2px 0 8px">Attach the PDF from Files or a photo. The date, supplier, amount and vehicle are read from it.</p>' +
        '<div class="btnrow"><button type="button" class="mini acc" id="xPdfBtn">Attach PDF (Files)</button><button type="button" class="mini" id="xPhotoBtn">Photo</button></div>';
      $('xPdfBtn').onclick = function () { $('xFileInput').click(); };
      $('xPhotoBtn').onclick = function () { $('xPhotoInput').click(); };
    }
    var hub = $('xHub'), srv = (x && x.server) || {};
    if (srv.hubdocStatus === 'sent') { hub.checked = true; hub.disabled = true; $('xHubHint').textContent = 'Sent to Hubdoc.'; }
    else if (!has) { hub.checked = false; hub.disabled = true; $('xHubHint').textContent = 'Nothing to send without an invoice.'; }
    else { hub.disabled = false; if (f.file && f.isNew && !f.hubTouched) hub.checked = true; $('xHubHint').textContent = 'The original file goes to your Hubdoc inbox once.'; }
    hub.onchange = function () { f.hubTouched = true; };
    $('xReadNote').textContent = f.readNote || '';
  }
  async function viewXFile(x) {
    var f = S.xf, out = $('xViewer');
    var show = function (data, mime, name) {
      if (S.sheetUrl) URL.revokeObjectURL(S.sheetUrl);
      S.sheetUrl = URL.createObjectURL(new Blob([data], { type: mime }));
      if (/^image\//.test(mime)) out.innerHTML = '<img class="xprev" src="' + S.sheetUrl + '" alt="Invoice">';
      else out.innerHTML = '<a class="mini acc openpdf" href="' + S.sheetUrl + '" target="_blank" rel="noopener">Open ' + esc(name || 'PDF') + '</a>';
    };
    if (f.file) return show(f.file.data, f.file.mime, f.file.name);
    var local = x ? await DB.get('photos', x.id) : null;
    if (local) return show(local.data, local.mime || 'image/jpeg', local.name || x.fileName);
    if (!BACKEND || !S.token || !navigator.onLine) { out.innerHTML = '<p class="hint">The invoice is in Google Drive. Connect to the internet to view it here.</p>'; return; }
    out.innerHTML = '<p class="hint">Loading from Google Drive…</p>';
    try {
      var r = await api({ action: 'expenseFile', token: S.token, id: x.id }, 90000);
      if (!r.ok) throw new Error(r.error);
      show(b64ToAb(r.base64), r.mime, r.name);
    } catch (err) { out.innerHTML = '<p class="hint">Could not load the invoice (' + esc(err.message) + ').</p>'; }
  }
  // online: read the invoice now so the suggested vehicle and details show before saving
  async function readXNow() {
    var f = S.xf, file = f.file;
    if (!file) return;
    if (!BACKEND || !S.token || !navigator.onLine) { f.readNote = 'Offline: the details and vehicle are read from the invoice when it syncs.'; $('xReadNote').textContent = f.readNote; return; }
    var my = ++f.reading;
    f.readNote = 'Reading the invoice…'; $('xReadNote').textContent = f.readNote;
    try {
      var r = await api({ action: 'readExpense', token: S.token, file: { base64: abToB64(file.data), mime: file.mime, name: file.name } }, 90000);
      if (S.xf !== f || my !== f.reading || f.file !== file) return;
      if (!r.ok) { f.readNote = r.error === 'unknown_action' ? 'Invoice reading is not switched on yet. Fill in the details below.' : 'Could not read the invoice. Fill in the details below.'; $('xReadNote').textContent = f.readNote; return; }
      var p = r.parsed || {}, got = [];
      if (p.date && !$('x_date').value || (p.date && f.isNew && $('x_date').value === localIso(new Date()).slice(0, 10))) { $('x_date').value = p.date; got.push('date'); }
      if (p.supplier && !$('x_supplier').value.trim()) { $('x_supplier').value = p.supplier; got.push('supplier'); }
      if (p.amount && !num($('x_amount').value)) { $('x_amount').value = Number(p.amount).toFixed(2); got.push('amount'); }
      if (p.category && !f.category) { f.category = p.category; got.push('category'); }
      var m = r.match || {}, vnote = '';
      if (m.vehicle && vByKey(m.vehicle)) {
        if (!f.vehicle) { f.vehicle = m.vehicle; vnote = ' Vehicle: ' + vByKey(m.vehicle).label + (m.by === 'rego' ? ' (rego on the invoice).' : ' (named on the invoice).'); }
        else if (f.vehicle !== m.vehicle) vnote = ' The invoice looks like the ' + vByKey(m.vehicle).label + ', not the ' + vByKey(f.vehicle).label + '. Check the vehicle.';
      } else if (!f.vehicle) {
        f.cands = (m.candidates || []).filter(function (k) { return vByKey(k); });
        vnote = f.cands.length ? ' It mentions ' + f.cands.map(function (k) { return vByKey(k).label; }).join(' and ') + '. Pick the vehicle.' : ' Could not tell which vehicle. Pick one.';
      }
      f.read = true;
      f.readNote = (got.length ? 'Read from the invoice: ' + got.join(', ') + '.' : 'Nothing could be read from the invoice.') + vnote;
      renderXChips(); $('xReadNote').textContent = f.readNote;
    } catch (err) {
      if (S.xf === f) { f.readNote = 'Could not read the invoice now. It is read again when it syncs.'; $('xReadNote').textContent = f.readNote; }
    }
  }
  async function onXFile() {
    var file = this.files && this.files[0]; this.value = '';
    if (!file || !S.xf) return;
    try {
      S.xf.file = await readXFile(file); S.xf.removed = false; S.xf.readNote = '';
      var x = S.xf.isNew ? null : S.expenses.filter(function (e) { return e.id === S.xf.id; })[0];
      renderXFile(x); readXNow();
    } catch (err) { toast(err.message, 4000); }
  }
  async function saveExpense() {
    var f = S.xf, btn = $('xSave');
    var x = f.isNew ? null : S.expenses.filter(function (e) { return e.id === f.id; })[0];
    var hasFile = !!f.file || !!(x && !x._removeFile && (x.hasFile || (x.server && x.server.file)));
    var d = { date: $('x_date').value || '', supplier: $('x_supplier').value.trim(), amount: num($('x_amount').value), odometer: num($('x_odo').value), notes: $('x_notes').value.trim() };
    var waitRead = hasFile && f.file && !f.read;   // details come from the invoice after sync
    if (waitRead && f.isNew && d.date === f.defaultDate) d.date = '';   // let the invoice date win
    if (!f.vehicle && !waitRead) { toast('Pick the vehicle'); return; }
    if (!waitRead || !hasFile) {
      if (!f.category) { toast('Pick a category'); return; }
      if (!d.amount) { toast('Enter the amount'); $('x_amount').focus(); return; }
      if (!d.date) { toast('Enter the date'); return; }
    }
    if (d.amount != null && (d.amount <= 0 || d.amount > 500000)) { toast('Check the amount'); return; }
    btn.disabled = true;
    try {
      var now = Date.now();
      var v = vByKey(f.vehicle);
      var e = Object.assign(x || { id: f.id, createdAt: now, rev: 0, deleted: false, hasFile: false, fileSynced: false, server: {} }, d, {
        vehicle: f.vehicle, vehicleLabel: v ? v.label : '', category: f.category, hubdoc: hasFile && $('xHub').checked,
        updatedAt: now, sync: 'pending', needsReview: false
      });
      e.rev = (e.rev || 0) + 1;
      if (!e.vehicle && f.cands.length) e.vehicleMatch = 'ambiguous:' + f.cands.join(','); else if (e.vehicle) e.vehicleMatch = e.vehicleMatch || '';
      if (f.file) {
        await DB.put('photos', { id: e.id, savedAt: now, data: f.file.data, mime: f.file.mime, name: f.file.name, w: f.file.w, h: f.file.h, bytes: f.file.bytes });
        e.hasFile = true; e.fileSynced = false; e.fileMime = f.file.mime; e.fileName = f.file.name;
      }
      if (x && x._removeFile && !f.file) { e.hasFile = false; e.fileSynced = false; e.hubdoc = false; await DB.del('photos', e.id); }
      delete e._removeFile; delete e._d; delete e._x; delete e.syncError;
      await DB.put('expenses', e);
      if (f.isNew) S.expenses.push(e);
      requestPersist();
      closeSheet();
      toast('Expense saved. ' + (BACKEND && S.token && navigator.onLine ? 'Syncing…' : 'Kept on this phone until it can sync.'), 3000);
      renderStatus(); renderHomeBanners(); if (S.screen === 'history') renderHistory();
      syncSoon();
    } catch (err) { toast('Could not save: ' + err.message, 5000); }
    finally { btn.disabled = false; }
  }
  async function deleteExpense() {
    var x = S.expenses.filter(function (e) { return e.id === S.xf.id; })[0];
    if (!x || !confirm('Delete this expense? The invoice stays in Google Drive.')) return;
    x.deleted = true; x.updatedAt = Date.now(); x.rev = (x.rev || 0) + 1; x.sync = 'pending';
    delete x._d; delete x._x;
    await DB.put('expenses', x);
    closeSheet(); toast('Expense deleted'); renderStatus(); renderHomeBanners(); if (S.screen === 'history') renderHistory(); syncSoon();
  }

  var XFIELDS = ['vehicle', 'vehicleLabel', 'category', 'date', 'supplier', 'amount'];
  function xServerInfo(s) { return { hubdocStatus: s.hubdocStatus || '', ocrStatus: s.ocrStatus || '', file: !!s.fileId }; }
  function xToServer(x) {
    var o = {}; ['id', 'createdAt', 'updatedAt', 'deleted', 'vehicle', 'vehicleLabel', 'category', 'date', 'supplier', 'amount', 'odometer', 'notes', 'hubdoc', 'needsReview'].forEach(function (k) { o[k] = x[k]; });
    return o;
  }
  async function pushExpense(x) {
    var sentRev = x.rev, file = null;
    if (x.hasFile && !x.fileSynced && !x.deleted) {
      var p = await DB.get('photos', x.id);
      if (p) file = { base64: abToB64(p.data), mime: p.mime || 'image/jpeg', name: p.name || x.fileName || '' };
    }
    var res = await api({ action: 'saveExpense', token: S.token, expense: xToServer(x), file: file }, file ? 180000 : 30000);
    if (!res.ok) {
      if (res.error === 'unauthorized') { var u = new Error('This phone is no longer linked'); u.unauth = true; throw u; }
      if (res.retry || res.error === 'server_error' || res.error === 'unknown_action') throw new Error(res.message || (res.error === 'unknown_action' ? 'Expenses need the updated Google script' : 'Google was busy, will retry'));
      var bad = await DB.get('expenses', x.id); bad.syncError = res.error; await DB.put('expenses', bad); return;
    }
    var cur = await DB.get('expenses', x.id), s = res.expense || {};
    if (!cur) return;
    cur.server = xServerInfo(s);
    if (res.fileSaved) { cur.fileSynced = true; cur.fileMime = s.fileMime || cur.fileMime; cur.fileName = s.fileName || cur.fileName; }
    cur.vehicleMatch = s.vehicleMatch || '';
    if (Number(s.updatedAt) > Number(cur.updatedAt)) {
      XFIELDS.concat(['odometer', 'notes', 'hubdoc', 'deleted']).forEach(function (k) { cur[k] = s[k]; });
      cur.updatedAt = Number(s.updatedAt);
    } else {
      var filled = false;
      XFIELDS.forEach(function (k) { if (blank(cur[k]) && !blank(s[k])) { cur[k] = s[k]; filled = true; } });
      cur.needsReview = false; // 1.3.0: no review step
    }
    if (cur.rev === sentRev) { cur.sync = 'synced'; cur.syncedAt = Date.now(); }
    delete cur.syncError;
    await DB.put('expenses', cur);
    if (cur.deleted && cur.sync === 'synced') await DB.del('photos', cur.id);
  }
  async function pullExpenses() {
    var res = await api({ action: 'listExpenses', token: S.token, since: S.lastPullX || '' }, 45000);
    if (!res.ok) { if (res.error === 'unknown_action') return; if (res.error === 'unauthorized') { var u = new Error('This phone is no longer linked'); u.unauth = true; throw u; } throw new Error(res.error); }
    for (var i = 0; i < res.expenses.length; i++) {
      var s = res.expenses[i], cur = await DB.get('expenses', s.id);
      if (cur && cur.sync !== 'synced') continue;
      if (cur && Number(cur.updatedAt) > Number(s.updatedAt)) continue;
      var n = Object.assign(cur || { rev: 1, hasFile: !!s.fileId, fileSynced: true }, {
        id: s.id, createdAt: Number(s.createdAt) || Date.now(), updatedAt: Number(s.updatedAt) || 0, deleted: !!s.deleted, vehicle: s.vehicle, vehicleLabel: s.vehicleLabel,
        category: s.category, date: s.date, supplier: s.supplier, amount: s.amount, odometer: s.odometer, notes: s.notes, hubdoc: !!s.hubdoc, needsReview: false,
        vehicleMatch: s.vehicleMatch || '', fileMime: s.fileMime || '', fileName: s.fileName || '', server: xServerInfo(s), sync: 'synced'
      });
      if (s.fileId) { n.hasFile = true; n.fileSynced = true; }
      await DB.put('expenses', n);
    }
    S.lastPullX = res.serverTime || ''; await DB.setMeta('lastPullX', S.lastPullX);
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    try { await DB.open(); } catch (err) { document.body.insertAdjacentHTML('afterbegin', '<div class="banner warn">This browser blocked storage, so the app cannot save offline. Open it in Safari (not private browsing).</div>'); return; }
    await loadSettings(); await loadEntries();
    S.token = await DB.meta('token');
    S.history = (await DB.meta('history')) || [];
    S.lastSync = await DB.meta('lastSync');
    S.lastPull = (await DB.meta('lastPull')) || '';
    S.lastPullX = (await DB.meta('lastPullX')) || '';
    S.form = newForm();
    renderHeader(); wireHome(); wireSettings(); resetHome();
    document.querySelectorAll('nav.tabs button').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.go); }); });
    ['hRange', 'hVeh', 'hFrom', 'hTo'].forEach(function (id) { $(id).addEventListener('change', function () { S.histLimit = 40; renderHistory(); }); });
    $('histBody').addEventListener('click', function (ev) { var x = ev.target.closest('[data-openx]'); if (x) { openExpense(x.dataset.openx); return; } var b = ev.target.closest('[data-open]'); if (b) openEntry(b.dataset.open); });
    $('addExpLink').addEventListener('click', function () { openExpense(null, { vehicle: S.form.vehicle || '' }); });
    $('sheet').addEventListener('click', function (ev) { if (ev.target === $('sheet')) closeSheet(); });
    renderStatus(); renderHomeBanners();
    window.addEventListener('online', function () { renderStatus(); syncSoon(); });
    window.addEventListener('offline', renderStatus);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') syncSoon(); });
    setInterval(function () {
      var due = pendingCount() > 0 || !S.lastSync || Date.now() - S.lastSync > 5 * 60e3;
      if (due && document.visibilityState === 'visible') syncNow(false);
    }, 60e3);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () {});
    if (S.entries.length) requestPersist();
    prunePhotos().catch(function () {});
    syncNow(false);
    window.__aoraFuel = { S: S, syncNow: syncNow, DB: DB, allFills: allFills, stats: stats, openExpense: openExpense, go: go, vehicles: vehicles, vLabel: vLabel, vColor: vColor, parseLocal: parseLocal }; // for testing
  }
  boot();
})();
