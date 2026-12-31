/* AORA Journey Plan: offline form with PDF output. Saved plans are sent to the course check-in. */
(function () {
  'use strict';
  var KEY = 'aora-journey-plan-v1';
  var form = document.getElementById('form');
  var state = { fields: {}, groups: {}, sig: '', legs: [], drivers: [''], vehicleAuto: false };
  var NAVS = ['Maps app', 'Local knowledge', 'Convoy', 'Topographic mapping'];
  function blankLeg() { return { start: '', dest: '', nav: [], navOther: '', etaDate: '', etaTime: '' }; }

  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------- load / save ---------- */
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') { state.fields = s.fields || {}; state.groups = s.groups || {}; state.sig = s.sig || ''; state.legs = Array.isArray(s.legs) ? s.legs : []; state.vehicleAuto = s.vehicleAuto === true; state.drivers = Array.isArray(s.drivers) && s.drivers.length ? s.drivers.slice(0, 4) : [state.fields.driver || '']; } } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }
  function collectFields() {
    var els = form.querySelectorAll('input[name], textarea[name], select[name]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      state.fields[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    }
  }
  function applyState() {
    var els = form.querySelectorAll('input[name], textarea[name], select[name]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], v = state.fields[el.name];
      if (el.type === 'checkbox') el.checked = v === true;
      else if (el.name === 'regoState') el.value = REGO_STATES.indexOf(v) >= 0 ? v : 'QLD';
      else el.value = (v == null ? '' : v);
    }
    var groups = form.querySelectorAll('.chips');
    for (var g = 0; g < groups.length; g++) paintGroup(groups[g]);
  }
  function paintGroup(group) {
    var name = group.getAttribute('data-group');
    var val = state.groups[name];
    var btns = group.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var v = btns[i].getAttribute('data-v');
      var on = Array.isArray(val) ? val.indexOf(v) >= 0 : val === v;
      btns[i].classList.toggle('on', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  /* ---------- signature pad ---------- */
  var canvas = document.getElementById('sig');
  var ctx = canvas.getContext('2d');
  var drawing = false, last = null, sigDirty = false;
  function sizeCanvas() {
    var r = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#001E3C';
    if (state.sig) {
      var img = new Image();
      img.onload = function () { ctx.drawImage(img, 0, 0, r.width, r.height); };
      img.src = state.sig;
    }
  }
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.arc(last.x, last.y, 1.2, 0, Math.PI * 2); ctx.fillStyle = '#001E3C'; ctx.fill(); sigDirty = true; });
  canvas.addEventListener('pointermove', function (e) { if (!drawing) return; e.preventDefault(); var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
  function endStroke() { if (!drawing) return; drawing = false; if (sigDirty) { state.sig = canvas.toDataURL('image/png'); save(); } }
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
  canvas.addEventListener('pointerleave', endStroke);
  document.getElementById('clearSig').addEventListener('click', function () { state.sig = ''; sigDirty = false; ctx.clearRect(0, 0, canvas.width, canvas.height); save(); });



  /* ---------- drivers ---------- */
  var driversEl = document.getElementById('drivers');
  var addDriverBtn = document.getElementById('addDriver');
  function renderDrivers() {
    if (!state.drivers || !state.drivers.length) state.drivers = [''];
    if (state.drivers.length > 4) state.drivers = state.drivers.slice(0, 4);
    var html = '';
    state.drivers.forEach(function (nm, i) {
      html += '<div class="driverrow" data-i="' + i + '">' +
        '<label class="field"><span>Driver ' + (i + 1) + (i === 0 ? ' (lead driver)' : '') + '</span>' +
        '<input type="text" data-driver="' + i + '" value="' + esc(nm) + '" placeholder="Full name"' + (i === 0 ? ' autocomplete="name"' : '') + '></label>' +
        (i > 0 ? '<button type="button" class="rmleg rmdriver" data-rmdriver="' + i + '" aria-label="Remove driver ' + (i + 1) + '">Remove</button>' : '') +
        '</div>';
    });
    driversEl.innerHTML = html;
    addDriverBtn.style.display = state.drivers.length >= 4 ? 'none' : '';
  }
  driversEl.addEventListener('input', function (e) {
    var i = e.target.getAttribute('data-driver'); if (i == null) return;
    state.drivers[+i] = e.target.value; save();
  });
  driversEl.addEventListener('click', function (e) {
    var rb = e.target.closest('button[data-rmdriver]'); if (!rb) return;
    var i = +rb.getAttribute('data-rmdriver');
    if (state.drivers[i] && !window.confirm('Remove driver ' + (i + 1) + '?')) return;
    state.drivers.splice(i, 1); save(); renderDrivers();
  });
  addDriverBtn.addEventListener('click', function () {
    if (state.drivers.length >= 4) return;
    state.drivers.push(''); save(); renderDrivers();
    var ins = driversEl.querySelectorAll('input[data-driver]');
    if (ins.length) ins[ins.length - 1].focus();
  });
  function driverList() { return (state.drivers || []).map(function (d) { return String(d || '').trim(); }).filter(function (d) { return d; }); }


  /* ---------- rego -> vehicle ---------- */
  // AORA fleet regos, same list as the fuel app (DEFAULT_REGOS).
  var FLEET = { '177JV6': 'Tundra', '629EQ6': 'GR Sport', '803IV4': 'Hilux GR', '348HOK': 'Fortuner' };
  var REGO_CACHE_KEY = 'aora-journey-rego-cache-v2';
  var REGO_LOOKUP_URL = 'https://vehicle-checklist.apps.grok.bot/api/public/rego-lookup';
  var REGO_STATES = ['QLD', 'NSW', 'VIC', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
  var NO_SIGNAL = 'No signal: enter vehicle manually.';
  var regoHint = document.getElementById('regoHint');
  var vehicleInput = form.querySelector('[name=vehicle]');
  var regoInput = form.querySelector('[name=rego]');
  var regoStateInput = form.querySelector('[name=regoState]');
  var regoTimer = null, lookupSeq = 0, activeRegoKey = '';
  var lookupInFlight = Object.create(null), memoryRegoCache = Object.create(null);
  var failedRegoKey = '';
  function normRego(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function regoState() { return REGO_STATES.indexOf(regoStateInput.value) >= 0 ? regoStateInput.value : 'QLD'; }
  function regoKey() { var r = normRego(regoInput.value); return r ? regoState() + ':' + r : ''; }
  function setHint(msg) { regoHint.textContent = msg || ''; regoHint.hidden = !msg; }
  function readRegoCache() {
    try { var c = JSON.parse(localStorage.getItem(REGO_CACHE_KEY) || '{}'); return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; } catch (e) { return {}; }
  }
  function cachedVehicle(key) {
    var c = readRegoCache();
    if (Object.prototype.hasOwnProperty.call(c, key) && typeof c[key] === 'string' && c[key]) return c[key];
    return memoryRegoCache[key] || '';
  }
  function fleetVehicle(rego) { return Object.prototype.hasOwnProperty.call(FLEET, rego) ? FLEET[rego] : ''; }
  function vehicleIsFree() { return !vehicleInput.value.trim() || state.vehicleAuto === true; }
  function fillVehicle(v) {
    vehicleInput.value = v;
    state.fields.vehicle = v;
    state.vehicleAuto = true;
    save();
  }
  function clearAutoVehicle() {
    if (state.vehicleAuto) { vehicleInput.value = ''; state.fields.vehicle = ''; state.vehicleAuto = false; save(); }
  }
  function fillLocalVehicle() {
    var rego = normRego(regoInput.value), key = regoKey();
    if (!rego || !vehicleIsFree()) return false;
    var fleet = fleetVehicle(rego);
    if (fleet) { fillVehicle(fleet); setHint('Filled from the AORA fleet list.'); return true; }
    var cached = cachedVehicle(key);
    if (cached) { fillVehicle(cached); setHint('Filled from a saved rego lookup.'); return true; }
    return false;
  }
  function lookupRego() {
    var rego = normRego(regoInput.value), st = regoState(), key = regoKey();
    var seq = ++lookupSeq;
    if (!rego) { setHint(''); return; }
    if (!vehicleIsFree()) { setHint(''); return; }
    if (fillLocalVehicle()) return;
    clearAutoVehicle();
    if (!navigator.onLine) { setHint(NO_SIGNAL); return; }
    if (failedRegoKey === key && !lookupInFlight[key]) { setHint(NO_SIGNAL); return; }
    setHint('Looking up vehicle\u2026');
    if (!lookupInFlight[key]) {
      lookupInFlight[key] = onlineRegoLookup(rego, st).then(function (v) {
        delete lookupInFlight[key];
        return v;
      }, function (e) {
        delete lookupInFlight[key];
        throw e;
      });
    }
    lookupInFlight[key].then(function (v) {
      if (seq !== lookupSeq || key !== regoKey()) return;
      if (v && vehicleIsFree()) { fillVehicle(v); setHint('Vehicle filled from the rego lookup.'); }
      else if (v) setHint('');
      else { failedRegoKey = key; setHint(vehicleIsFree() ? NO_SIGNAL : ''); }
    }, function () {
      if (seq !== lookupSeq || key !== regoKey()) return;
      failedRegoKey = key;
      setHint(vehicleIsFree() ? NO_SIGNAL : '');
    });
  }
  function textOf(v) { return v == null ? '' : String(v).trim(); }
  function onlineRegoLookup(rego, st) {
    return new Promise(function (resolve, reject) {
      var ctrl = window.AbortController ? new AbortController() : null;
      var finished = false;
      var timer = setTimeout(function () {
        if (finished) return;
        finished = true;
        if (ctrl) ctrl.abort();
        reject(new Error('timeout'));
      }, 6000);
      function fail(e) {
        if (finished) return;
        finished = true; clearTimeout(timer); reject(e);
      }
      try {
        fetch(REGO_LOOKUP_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rego: rego, state: st }),
          credentials: 'omit',
          mode: 'cors',
          signal: ctrl ? ctrl.signal : undefined
        })
          .then(function (r) {
            if (!r.ok) throw new Error('lookup failed');
            return r.json();
          })
          .then(function (d) {
            if (finished) return;
            finished = true; clearTimeout(timer);
            if (!d || !d.ok || !d.vehicle) { resolve(''); return; }
            var v = d.vehicle;
            var makeModel = textOf(v.makeModel) || [textOf(v.make), textOf(v.model)].filter(Boolean).join(' ');
            var text = textOf(v.description) || (makeModel ? [textOf(v.year), makeModel].filter(Boolean).join(' ') : '');
            if (text) {
              var key = st + ':' + rego;
              memoryRegoCache[key] = text;
              var c = readRegoCache(); c[key] = text;
              try { localStorage.setItem(REGO_CACHE_KEY, JSON.stringify(c)); } catch (e) {}
            }
            resolve(text);
          }, fail);
      } catch (e) { fail(e); }
    });
  }
  function regoEdited() {
    var key = regoKey();
    if (key === activeRegoKey) return false;
    activeRegoKey = key;
    lookupSeq++;
    clearTimeout(regoTimer); regoTimer = null;
    failedRegoKey = '';
    setHint('');
    if (vehicleIsFree()) {
      clearAutoVehicle();
      fillLocalVehicle();
    }
    return true;
  }
  function scheduleRegoLookup() {
    regoEdited();
    clearTimeout(regoTimer);
    regoTimer = setTimeout(function () { regoTimer = null; lookupRego(); }, 300);
  }
  // Typing only uses the fleet list and saved lookups. Online lookup waits for blur or change.
  regoInput.addEventListener('input', function () {
    regoEdited();
    if (normRego(regoInput.value) && vehicleIsFree() && !vehicleInput.value.trim() && !navigator.onLine) setHint(NO_SIGNAL);
  });
  regoInput.addEventListener('change', scheduleRegoLookup);
  regoInput.addEventListener('blur', scheduleRegoLookup);
  regoStateInput.addEventListener('change', scheduleRegoLookup);
  vehicleInput.addEventListener('input', function () { state.vehicleAuto = false; setHint(''); });
  window.addEventListener('offline', function () { if (normRego(regoInput.value) && vehicleIsFree() && !vehicleInput.value.trim()) setHint(NO_SIGNAL); });
  window.addEventListener('online', function () { failedRegoKey = ''; });

  /* ---------- legs ---------- */
  var legsEl = document.getElementById('legs');
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function renderLegs() {
    if (!state.legs.length) state.legs = [blankLeg(), blankLeg()];
    var html = '';
    state.legs.forEach(function (lg, i) {
      html += '<div class="leg" data-i="' + i + '">' +
        '<div class="leghead"><strong>Leg ' + (i + 1) + '</strong>' +
        (state.legs.length > 1 ? '<button type="button" class="rmleg" data-rm="' + i + '" aria-label="Remove leg ' + (i + 1) + '">Remove</button>' : '') + '</div>' +
        '<div class="grid2">' +
        '<label class="field"><span>Start</span><input type="text" data-k="start" value="' + esc(lg.start) + '" placeholder="Start of leg"></label>' +
        '<label class="field"><span>Destination</span><input type="text" data-k="dest" value="' + esc(lg.dest) + '" placeholder="End of leg"></label>' +
        '</div>' +
        '<div class="field"><span class="lbl">Nav type (tap all that apply)</span><div class="chips legnav">' +
        NAVS.map(function (n) { var on = (lg.nav || []).indexOf(n) >= 0; return '<button type="button" data-nav="' + esc(n) + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '">' + esc(n) + '</button>'; }).join('') +
        '</div></div>' +
        '<div class="grid2">' +
        '<label class="field"><span>Other nav (optional)</span><input type="text" data-k="navOther" value="' + esc(lg.navOther) + '" placeholder="Other"></label>' +
        '<label class="field"><span>Anticipated ETA</span><input type="time" data-k="etaTime" value="' + esc(lg.etaTime) + '"></label>' +
        '</div></div>';
    });
    legsEl.innerHTML = html;
  }
  function legOf(el) { var d = el.closest('.leg'); return d ? state.legs[+d.getAttribute('data-i')] : null; }
  legsEl.addEventListener('input', function (e) {
    var k = e.target.getAttribute('data-k'); if (!k) return;
    var lg = legOf(e.target); if (lg) { lg[k] = e.target.value; save(); }
  });
  legsEl.addEventListener('click', function (e) {
    var nb = e.target.closest('button[data-nav]');
    if (nb) {
      var lg = legOf(nb), n = nb.getAttribute('data-nav');
      lg.nav = lg.nav || [];
      var j = lg.nav.indexOf(n);
      if (j >= 0) lg.nav.splice(j, 1); else lg.nav.push(n);
      var on = j < 0;
      nb.classList.toggle('on', on); nb.setAttribute('aria-pressed', on);
      save(); return;
    }
    var rb = e.target.closest('button[data-rm]');
    if (rb) {
      var i = +rb.getAttribute('data-rm');
      var lg2 = state.legs[i];
      var filled = lg2.start || lg2.dest || (lg2.nav && lg2.nav.length) || lg2.navOther || lg2.etaTime;
      if (filled && !window.confirm('Remove leg ' + (i + 1) + '?')) return;
      state.legs.splice(i, 1); save(); renderLegs();
    }
  });
  document.getElementById('addLeg').addEventListener('click', function () {
    var prev = state.legs[state.legs.length - 1];
    var lg = blankLeg();
    if (prev && prev.dest) lg.start = prev.dest;
    state.legs.push(lg); save(); renderLegs();
    var cards = legsEl.querySelectorAll('.leg');
    var last = cards[cards.length - 1];
    if (last) { last.scrollIntoView({ behavior: 'smooth', block: 'center' }); var f = last.querySelector('[data-k=start]'); if (f && !f.value) f.focus({ preventScroll: true }); }
  });

  /* ---------- events ---------- */
  form.addEventListener('input', function () { collectFields(); save(); });
  form.addEventListener('change', function () { collectFields(); save(); });
  form.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.chips button') : null;
    if (!b) return;
    var group = b.parentNode, name = group.getAttribute('data-group'), v = b.getAttribute('data-v');
    if (group.getAttribute('data-type') === 'multi') {
      var arr = Array.isArray(state.groups[name]) ? state.groups[name].slice() : [];
      var i = arr.indexOf(v);
      if (i >= 0) arr.splice(i, 1); else arr.push(v);
      state.groups[name] = arr;
    } else {
      state.groups[name] = state.groups[name] === v ? '' : v;
    }
    paintGroup(group);
    save();
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); });

  document.getElementById('clearForm').addEventListener('click', function () {
    if (!window.confirm('Clear the whole form? Your driver and vehicle details will be cleared too.')) return;
    state = { fields: {}, groups: {}, sig: '', legs: [], drivers: [''], vehicleAuto: false };
    lookupSeq++;
    clearTimeout(regoTimer); regoTimer = null;
    activeRegoKey = ''; failedRegoKey = '';
    setHint('');
    save();
    applyState();
    renderLegs();
    renderDrivers();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDefaults();
    window.scrollTo(0, 0);
    courseCurrent = '';
    courseSet(COURSE_CURRENT, '');
    courseOverride = '';
    renderCourse();
    toast('Form cleared');
  });

  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function setDefaults() {
    var dep = form.querySelector('[name=depDate]');
    if (!dep.value) { dep.value = todayISO(); }
    collectFields(); save();
  }

  /* ---------- PDF ---------- */
  function fmtDate(iso) { if (!iso) return ''; var p = iso.split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso; }
  function fmtTime(t) { if (!t) return ''; var p = t.split(':'); var h = +p[0]; var ap = h >= 12 ? 'pm' : 'am'; var h12 = h % 12 || 12; return h12 + ':' + p[1] + ' ' + ap; }
  function dt(d, t) { var s = (fmtDate(d) + '  ' + fmtTime(t)).trim(); return s; }
  function val(n) { var v = state.fields[n]; return v == null ? '' : String(v).trim(); }
  function grp(n) { var v = state.groups[n]; return Array.isArray(v) ? v.join(', ') : (v || ''); }
  function safe(s) { return String(s || '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); }

  function buildPdf() {
    collectFields();
    var jsPDF = window.jspdf.jsPDF;
    var doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    var NAVY = [0, 30, 60], ORANGE = [210, 70, 40], GREY = [90, 100, 112], LINE = [213, 219, 227];
    var W = 210, M = 14, y = 0;

    // header
    doc.setFillColor(255, 255, 255); doc.rect(0, 0, W, 30, 'F');
    var logo = document.getElementById('logo');
    try { doc.addImage(logo, 'PNG', M, 6, 52, 52 * logo.naturalHeight / logo.naturalWidth); } catch (e) {}
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]); doc.setFont('helvetica', 'bold'); doc.setFontSize(20);
    doc.text('Journey Plan', W - M, 15, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(GREY[0], GREY[1], GREY[2]);
    var now = new Date();
    doc.text('Created ' + fmtDate(todayISO()) + ' ' + fmtTime(String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0')), W - M, 21, { align: 'right' });
    doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]); doc.rect(0, 30, W, 2, 'F');
    doc.text('Australian Offroad Academy  |  australianoffroadacademy.com.au', W - M, 26.5, { align: 'right' });
    y = 40;

    function section(num, title) {
      doc.setFillColor(NAVY[0], NAVY[1], NAVY[2]); doc.roundedRect(M, y - 5, W - 2 * M, 8, 1.5, 1.5, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
      doc.text(num + '.  ' + title, M + 3, y + 0.6);
      y += 9;
    }
    function tick(x, yy, on) {
      doc.setDrawColor(NAVY[0], NAVY[1], NAVY[2]); doc.setLineWidth(0.35);
      doc.rect(x, yy - 3.4, 4, 4);
      if (on) { doc.setDrawColor(ORANGE[0], ORANGE[1], ORANGE[2]); doc.setLineWidth(0.8); doc.line(x + 0.8, yy - 1.4, x + 1.8, yy - 0.3); doc.line(x + 1.8, yy - 0.3, x + 3.4, yy - 2.9); }
    }
    // rows: array of [label, value] or [label, value, 'check', bool]; two columns
    function rows(list) {
      var colW = (W - 2 * M) / 2;
      for (var i = 0; i < list.length; i += 2) {
        var pair = [list[i], list[i + 1]];
        var heights = [];
        var cells = [];
        for (var c = 0; c < 2; c++) {
          var it = pair[c];
          if (!it) { cells.push(null); heights.push(0); continue; }
          var full = it[4] === 'full';
          if (full && c === 1) {}
          doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
          var labelW = it[2] === 'check' ? 0 : 36;
          var avail = (it.full ? (W - 2 * M) : colW) - labelW - 6;
          var lines = it[2] === 'check' ? [''] : doc.splitTextToSize(it[1] || '-', avail);
          cells.push({ it: it, lines: lines, labelW: labelW });
          heights.push(Math.max(7.5, lines.length * 4.8 + 2.8));
        }
        var h = Math.max(heights[0], heights[1]);
        for (var k = 0; k < 2; k++) {
          var cell = cells[k]; if (!cell) continue;
          var x = M + k * colW;
          var it2 = cell.it;
          if (it2[2] === 'check') {
            tick(x + 1, y + 4.6, !!it2[3]);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(20, 32, 46);
            doc.text(it2[0], x + 8, y + 4.6);
          } else {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
            doc.text(it2[0], x + 1, y + 4.6);
            doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(20, 32, 46);
            for (var l = 0; l < cell.lines.length; l++) doc.text(cell.lines[l], x + 1 + cell.labelW, y + 4.6 + l * 4.8);
          }
        }
        y += h;
        doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(M, y - 1.2, W - M, y - 1.2);
      }
      y += 5;
    }
    function fullRow(label, value) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
      var lines = doc.splitTextToSize(value || '-', W - 2 * M - 42);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
      doc.text(label, M + 1, y + 4.6);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(20, 32, 46);
      for (var l = 0; l < lines.length; l++) doc.text(lines[l], M + 41, y + 4.6 + l * 4.8);
      y += Math.max(7.5, lines.length * 4.8 + 2.8);
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(M, y - 1.2, W - M, y - 1.2);
    }

    section('1', 'Drivers');
    (function () { var dl = driverList(); if (!dl.length) dl = ['']; dl.forEach(function (d, i) { fullRow(dl.length > 1 || i > 0 ? 'Driver ' + (i + 1) : 'Driver', d); }); })();
    doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(GREY[0], GREY[1], GREY[2]);
    doc.text('Name must match the enrolment form.', M + 1, y + 3.6); y += 6;
    rows([['Lead driver mobile', val('mobile')], null,
          ['Fit and rested to drive', '', 'check', state.fields.fit === true], ['No alcohol or drugs', '', 'check', state.fields.sober === true]]);

    section('2', 'Vehicle');
    rows([['Registration', val('rego').toUpperCase()], ['Vehicle', val('vehicle')]]);
    fullRow('Gear on board', grp('gear'));
    y += 3;

    section('3', 'Trip');
    rows([['Trip date', fmtDate(val('depDate'))], ['Leaving time', fmtTime(val('depTime'))], ['Purpose', grp('purpose')], null]);

    section('4', 'Journey legs');
    (function () {
      var cols = [M, M + 14, M + 58, M + 102, M + 156, W - M]; // #, start, dest, nav, eta
      var heads = ['Leg #', 'Start', 'Destination', 'Nav type', 'ETA'];
      function header() {
        doc.setFillColor(232, 236, 241); doc.rect(M, y - 4.5, W - 2 * M, 7.5, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
        for (var h = 0; h < heads.length; h++) doc.text(heads[h], cols[h] + 2, y + 0.5);
        y += 4.5;
      }
      header();
      var legs = state.legs.filter(function (l) { return l.start || l.dest || (l.nav && l.nav.length) || l.navOther || l.etaTime; });
      if (!legs.length) legs = state.legs;
      legs.forEach(function (lg, i) {
        var nav = (lg.nav || []).slice();
        if (lg.navOther) nav.push(lg.navOther);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
        var c1 = doc.splitTextToSize(lg.start || '-', cols[2] - cols[1] - 4);
        var c2 = doc.splitTextToSize(lg.dest || '-', cols[3] - cols[2] - 4);
        var c3 = doc.splitTextToSize(nav.join(', ') || '-', cols[4] - cols[3] - 4);
        var eta = fmtTime(lg.etaTime) || '-';
        var n = Math.max(c1.length, c2.length, c3.length);
        var rh = n * 4.6 + 3.2;
        if (y + rh > 262) { doc.addPage(); y = 20; header(); }
        doc.setTextColor(20, 32, 46);
        doc.setFont('helvetica', 'bold'); doc.text(String(i + 1), cols[0] + 2, y + 4.6);
        doc.setFont('helvetica', 'normal');
        for (var k = 0; k < c1.length; k++) doc.text(c1[k], cols[1] + 2, y + 4.6 + k * 4.6);
        for (var k2 = 0; k2 < c2.length; k2++) doc.text(c2[k2], cols[2] + 2, y + 4.6 + k2 * 4.6);
        for (var k3 = 0; k3 < c3.length; k3++) doc.text(c3[k3], cols[3] + 2, y + 4.6 + k3 * 4.6);
        doc.text(eta, cols[4] + 2, y + 4.6);
        y += rh;
        doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.2); doc.line(M, y, W - M, y);
      });
      y += 6;
    })();

    section('5', 'Fatigue');
    rows([['Rest breaks', grp('breaks')], ['Overnight stop', val('overnight')]]);
    tick(M + 1, y + 4.6, state.fields.shared === true);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(20, 32, 46);
    doc.text('Driving shared with another driver', M + 8, y + 4.6);
    y += 12;

    section('6', 'Contact and emergency');
    rows([['Contact person', val('contact')], ['Contact mobile', val('contactMobile')]]);
    fullRow('Check in', grp('checkin'));
    fullRow('If overdue', grp('overdue'));
    fullRow('Emergency notes', val('emergency'));
    y += 4;
    if (y + 23 > 295) { doc.addPage(); y = 20; }

    section('7', 'Sign');
    var sigTop = y - 1;
    var sigH = 11, sigW = sigH * canvas.width / canvas.height;
    if (sigW > 80) { sigW = 80; sigH = sigW * canvas.height / canvas.width; }
    var sigY = sigTop + 12;
    if (state.sig) {
      try { doc.addImage(state.sig, 'PNG', M + 2, sigY - sigH - 0.5, sigW, sigH); } catch (e) {}
    }
    doc.setDrawColor(NAVY[0], NAVY[1], NAVY[2]); doc.setLineWidth(0.3);
    doc.line(M + 1, sigY, M + 80, sigY);
    doc.line(M + 100, sigY, M + 150, sigY);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(GREY[0], GREY[1], GREY[2]);
    doc.text('Driver signature', M + 1, sigY + 4.5);
    doc.text('Date', M + 100, sigY + 4.5);
    if (state.sig) { doc.setTextColor(20, 32, 46); doc.setFontSize(10.5); doc.text(fmtDate(todayISO()), M + 100, sigY - 2); }

    doc.setFontSize(8); doc.setTextColor(GREY[0], GREY[1], GREY[2]);

    var datePart = val('depDate') || todayISO();
    var driver = safe(driverList()[0]) || 'Driver';
    return { doc: doc, name: 'Journey_Plan_' + datePart + '_' + driver + '.pdf' };
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  document.getElementById('savePdf').addEventListener('click', function () {
    var out;
    try { out = buildPdf(); } catch (e) { toast('Could not make the PDF'); return; }
    var blob = out.doc.output('blob');
    try {
      // Start saving first, while the tap still allows the iPhone share sheet to open.
      var file = null;
      try { file = new File([blob], out.name, { type: 'application/pdf' }); } catch (e) {}
      var standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
      var iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }) && (iOS || standalone)) {
        navigator.share({ files: [file], title: out.name }).then(function () { toast('PDF ready: ' + out.name); }, function (err) {
          if (err && err.name === 'AbortError') return;
          download(blob, out.name);
        });
        return;
      }
      download(blob, out.name);
      toast('PDF saved: ' + out.name);
    } finally {
      try { submitCourse(out, blob); } catch (e) {}
    }
  });

  /* ---------- course records ---------- */
  var COURSE_URL = 'https://student-enrolment.apps.grok.bot/api/completions';
  var COURSE_CURRENT = 'aora-journey-course-current';
  var COURSE_FALLBACK = 'aora-journey-course-item:';
  var COURSE_LIMIT = 'aora-journey-course-retry-after';
  var COURSE_WAIT = 'Saved; will send to course when signal returns';
  var courseEl = document.getElementById('courseStatus');
  var courseCurrent = courseGet(COURSE_CURRENT);
  var courseOverride = '';
  var courseUnsaved = Object.create(null);
  var courseDbPromise = null, courseDbFailed = false;
  var courseOps = Promise.resolve();
  var courseFlushing = false, courseAgain = false, courseSending = '';
  var courseLastRetry = 0, courseRetryTimer = null, courseRetries = 0;
  var courseRenderSeq = 0;

  function courseGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function courseSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
  function courseSerial(fn) {
    var p = courseOps.then(fn, fn);
    courseOps = p.catch(function () {});
    return p;
  }
  function courseDb() {
    if (courseDbFailed) return Promise.reject(new Error('IndexedDB unavailable'));
    if (!courseDbPromise) {
      courseDbPromise = new Promise(function (resolve, reject) {
        var done = false;
        var timer = setTimeout(function () { fail(new Error('IndexedDB timeout')); }, 3000);
        function fail(e) { if (done) return; done = true; clearTimeout(timer); courseDbFailed = true; reject(e); }
        try {
          if (!window.indexedDB) throw new Error('IndexedDB unavailable');
          var req = window.indexedDB.open('aora-journey-course-v1', 1);
          req.onupgradeneeded = function () { req.result.createObjectStore('plans', { keyPath: 'submissionId' }); };
          req.onsuccess = function () {
            if (done) { req.result.close(); return; }
            done = true; clearTimeout(timer);
            req.result.onversionchange = function () { req.result.close(); courseDbPromise = null; };
            resolve(req.result);
          };
          req.onerror = function () { fail(req.error); };
          req.onblocked = function () { fail(new Error('IndexedDB blocked')); };
        } catch (e) { fail(e); }
      });
    }
    return courseDbPromise;
  }
  function courseTx(mode, action) {
    return courseDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('plans', mode);
        var req = action(tx.objectStore('plans'));
        tx.oncomplete = function () { resolve(req ? req.result : undefined); };
        tx.onerror = tx.onabort = function () { reject(tx.error || new Error('IndexedDB write failed')); };
      });
    });
  }
  function courseRead() {
    return courseTx('readonly', function (s) { return s.getAll(); }).catch(function () { return []; }).then(function (list) {
      var map = Object.create(null);
      (list || []).forEach(function (r) { map[r.submissionId] = r; });
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf(COURSE_FALLBACK) === 0) {
            try { var r = JSON.parse(localStorage.getItem(k)); if (r && r.submissionId) map[r.submissionId] = r; } catch (e) {}
          }
        }
      } catch (e) {}
      Object.keys(courseUnsaved).forEach(function (id) { map[id] = courseUnsaved[id]; });
      return Object.keys(map).map(function (id) { return map[id]; }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    });
  }
  function coursePut(rec) {
    return courseTx('readwrite', function (s) { return s.put(rec); }).then(function () {
      try { localStorage.removeItem(COURSE_FALLBACK + rec.submissionId); } catch (e) {}
      delete courseUnsaved[rec.submissionId];
      return true;
    }).catch(function () {
      try {
        localStorage.setItem(COURSE_FALLBACK + rec.submissionId, JSON.stringify(rec));
        delete courseUnsaved[rec.submissionId];
        return true;
      } catch (e) {
        courseUnsaved[rec.submissionId] = rec;
        return false;
      }
    });
  }
  function courseDelete(id) {
    return courseTx('readwrite', function (s) { return s.delete(id); }).catch(function () {}).then(function () {
      try { localStorage.removeItem(COURSE_FALLBACK + id); } catch (e) {}
      delete courseUnsaved[id];
    });
  }

  function fitCourseBar() {
    var bar = document.querySelector('.bar');
    if (!bar) return;
    var h = Math.ceil(bar.getBoundingClientRect().height);
    document.body.style.paddingBottom = (h + 20) + 'px';
    document.getElementById('toast').style.bottom = (h + 12) + 'px';
  }
  function courseRecordText(r) {
    if (r.status === 'sent') return r.message;
    if (courseSending === r.submissionId) return 'Course record: sending\u2026';
    if (courseUnsaved[r.submissionId]) return 'PDF saved. This phone could not keep the course copy; keep this page open until it sends.';
    if (r.lastError === 'rejected') return 'Saved; course did not accept this plan yet. It will try again when the form is reopened.';
    return COURSE_WAIT;
  }
  function renderCourse() {
    var seq = ++courseRenderSeq;
    return courseSerial(courseRead).then(function (list) {
      if (seq !== courseRenderSeq) return;
      var current = list.filter(function (r) { return r.submissionId === courseCurrent; })[0];
      var others = list.filter(function (r) { return r.status === 'pending' && (!current || r.submissionId !== current.submissionId); });
      var msg = courseOverride || (current ? courseRecordText(current) : '');
      if (others.length) {
        if (!msg) msg = COURSE_WAIT;
        else msg += ' ' + others.length + (others.length === 1 ? ' other plan waiting to send.' : ' other plans waiting to send.');
      }
      courseEl.textContent = msg;
      courseEl.hidden = !msg;
      fitCourseBar();
    }).catch(function () {});
  }

  function courseNewId(date) {
    var rand = '';
    try {
      var bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) rand += ('0' + bytes[i].toString(16)).slice(-2);
    } catch (e) {
      rand = Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
    return 'journey-' + date + '-' + rand;
  }
  function courseBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var s = String(reader.result || '');
        resolve(s.slice(s.indexOf(',') + 1));
      };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(blob);
    });
  }
  function courseShortName(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length < 2) return parts[0] || '';
    return parts[0] + ' ' + parts[parts.length - 1].charAt(0).toUpperCase() + '.';
  }
  function courseMatchText(matches, names) {
    var matched = [], other = [];
    matches.forEach(function (m, i) {
      var name = m && m.displayName ? String(m.displayName) : courseShortName((m && m.name) || names[i]);
      if (m && m.status === 'matched') matched.push(name);
      else other.push(name);
    });
    if (!matched.length) return 'Not matched to a course today. Trainer can assign it.';
    var msg = 'Course record: ticked for ' + matched.join(', ');
    if (other.length) msg += (msg.endsWith('.') ? '' : '.') + ' Not matched: ' + other.filter(Boolean).join(', ') + '. Trainer can assign it.';
    return msg;
  }

  function submitCourse(out, blob) {
    var drivers = driverList().slice(0, 4);
    var date = val('depDate') || todayISO();
    courseOverride = '';
    if (!drivers.length) {
      courseOverride = 'PDF saved. Add a driver name and tap Save PDF again to send it to the course.';
      renderCourse();
      return;
    }
    if (blob.size > 4 * 1024 * 1024) {
      courseOverride = 'PDF saved. It is over 4 MB, so it could not be sent to the course.';
      renderCourse();
      return;
    }
    var snapshot = {
      date: date,
      names: drivers,
      filename: out.name,
      summary: { rego: val('rego').toUpperCase(), vehicle: val('vehicle'), purpose: grp('purpose') }
    };
    var fingerprint = JSON.stringify({ fields: state.fields, groups: state.groups, sig: state.sig, legs: state.legs, drivers: drivers, date: date });
    var base64 = courseBase64(blob);
    base64.catch(function () {});
    var previousId = courseCurrent;
    courseSerial(function () {
      return Promise.all([courseRead(), base64]).then(function (res) {
        var list = res[0];
        var prev = list.filter(function (r) { return r.submissionId === (courseCurrent || previousId); })[0];
        if (prev && prev.fingerprint === fingerprint) {
          if (prev.status === 'pending') prev.lastError = '';
          return prev.status === 'pending' ? coursePut(prev) : true;
        }
        var id = courseNewId(date);
        var rec = {
          submissionId: id,
          createdAt: Date.now(),
          status: 'pending',
          attempted: false,
          fingerprint: fingerprint,
          payload: {
            formType: 'journey-plan',
            date: snapshot.date,
            names: snapshot.names,
            pdfBase64: res[1],
            filename: snapshot.filename,
            submissionId: id,
            summary: snapshot.summary
          }
        };
        return coursePut(rec).then(function () {
          courseCurrent = id;
          courseSet(COURSE_CURRENT, id);
          // An edited plan replaces the earlier version only if that version never tried to send.
          var clean = Promise.resolve();
          list.forEach(function (r) {
            if ((r.submissionId === (prev && prev.submissionId) && r.status === 'pending' && !r.attempted && courseSending !== r.submissionId) ||
                (r.status === 'sent' && r.submissionId !== id)) {
              clean = clean.then(function () { return courseDelete(r.submissionId); });
            }
          });
          return clean;
        });
      });
    }).then(function () {
      renderCourse();
      courseRetries = 0;
      flushCourse(true);
    }).catch(function () {
      courseOverride = 'PDF saved. Could not prepare this plan for the course; tap Save PDF to try again.';
      renderCourse();
    });
  }

  function coursePost(payload) {
    return new Promise(function (resolve, reject) {
      var ctrl = window.AbortController ? new AbortController() : null;
      var done = false;
      var timer = setTimeout(function () { fail(new Error('timeout')); }, 30000);
      function fail(e) {
        if (done) return;
        done = true; clearTimeout(timer);
        if (ctrl) { try { ctrl.abort(); } catch (x) {} }
        reject(e);
      }
      try {
        fetch(COURSE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'omit',
          mode: 'cors',
          signal: ctrl ? ctrl.signal : undefined
        }).then(function (r) {
          if (r.status !== 200 && r.status !== 201) {
            var err = new Error('HTTP ' + r.status);
            err.status = r.status;
            if (r.status === 429) {
              var wait = 60000;
              try {
                var h = r.headers.get('Retry-After');
                if (h) {
                  var secs = Number(h);
                  var ms = isFinite(secs) ? secs * 1000 : Date.parse(h) - Date.now();
                  if (isFinite(ms) && ms > 0) wait = Math.min(ms, 15 * 60 * 1000);
                }
              } catch (e) {}
              err.wait = wait;
            }
            throw err;
          }
          return r.json();
        }).then(function (d) {
          if (!d || !Array.isArray(d.matches)) throw new Error('Unexpected course response');
          if (done) return;
          done = true; clearTimeout(timer); resolve(d);
        }).catch(fail);
      } catch (e) { fail(e); }
    });
  }

  function courseScheduleRetry(ms) {
    clearTimeout(courseRetryTimer);
    if (courseRetries >= 5) return;
    courseRetries++;
    courseRetryTimer = setTimeout(function () {
      if (navigator.onLine && document.visibilityState !== 'hidden') flushCourse(false);
    }, Math.max(ms || 0, 60000));
  }

  function courseSendAll() {
    if (!navigator.onLine) return Promise.resolve();
    var limitedUntil = Number(courseGet(COURSE_LIMIT)) || 0;
    if (Date.now() < limitedUntil) return Promise.resolve();
    var seen = Object.create(null);
    function next() {
      if (!navigator.onLine) return Promise.resolve();
      return courseSerial(function () {
        return courseRead().then(function (list) {
          var rec = list.filter(function (r) { return r.status === 'pending' && !seen[r.submissionId]; })[0];
          if (!rec) return null;
          seen[rec.submissionId] = true;
          rec.attempted = true;
          courseSending = rec.submissionId;
          return coursePut(rec).then(function () { return rec; });
        });
      }).then(function (rec) {
        if (!rec) return;
        renderCourse();
        return coursePost(rec.payload).then(function (d) {
          return courseSerial(function () {
            rec.status = 'sent';
            rec.lastError = '';
            rec.message = courseMatchText(d.matches, rec.payload.names);
            delete rec.payload.pdfBase64;
            courseSending = '';
            if (rec.submissionId !== courseCurrent) {
              if (courseCurrent) return courseDelete(rec.submissionId);
              courseCurrent = rec.submissionId;
              courseSet(COURSE_CURRENT, rec.submissionId);
            }
            return coursePut(rec);
          }).then(function () {
            courseRetries = 0;
            clearTimeout(courseRetryTimer);
            renderCourse();
            return next();
          });
        }, function (err) {
          return courseSerial(function () {
            courseSending = '';
            rec.lastError = err && (err.status === 400 || err.status === 413 || err.status === 422) ? 'rejected' : 'failed';
            if (err && err.status === 429) courseSet(COURSE_LIMIT, String(Date.now() + err.wait));
            return coursePut(rec);
          }).then(function () {
            renderCourse();
            courseScheduleRetry(err && err.wait ? err.wait : 60000);
            if (rec.lastError === 'rejected') return next();
          });
        });
      });
    }
    return next();
  }

  function flushCourse(again) {
    if (courseFlushing) { if (again) courseAgain = true; return; }
    if (!navigator.onLine) { renderCourse(); return; }
    courseFlushing = true;
    courseLastRetry = Date.now();
    var p;
    try {
      p = navigator.locks && navigator.locks.request
        ? navigator.locks.request('aora-journey-course-send', function () { return courseSendAll(); })
        : courseSendAll();
    } catch (e) { p = courseSendAll(); }
    Promise.resolve(p).catch(function () {}).then(function () {
      courseFlushing = false;
      courseSending = '';
      renderCourse();
      if (courseAgain) { courseAgain = false; flushCourse(false); }
    });
  }

  // If the connection drops during a send, the next online event retries the same submission.
  window.addEventListener('online', function () { courseRetries = 0; flushCourse(true); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - courseLastRetry > 30000) flushCourse(false);
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted) flushCourse(false); });
  window.addEventListener('resize', fitCourseBar);

  /* ---------- start ---------- */
  load();
  applyState();
  activeRegoKey = regoKey();
  renderLegs();
  renderDrivers();
  setDefaults();
  sizeCanvas();
  window.addEventListener('resize', function () { sizeCanvas(); });
  renderCourse();
  flushCourse(false);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  window.AORAJourney = { buildPdf: buildPdf };
})();
