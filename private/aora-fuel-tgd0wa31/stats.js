/* AORA Fuel App: Stats and Map pages (1.2.0). Shares one set of car + date filters. No external libraries except the self-hosted Leaflet. */
(function () {
  'use strict';
  var A = null;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var fmtN = function (v, dp) { return v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('en-AU', { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 }); };
  var money = function (v) { return v == null || !isFinite(v) ? '–' : '$' + fmtN(v, 2); };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fdate(d) { return d ? d.getDate() + ' ' + MON[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2) : '–'; }
  var OTHER = { isuzu: 'Isuzu', rental: 'Rental', container: 'Fuel container' };
  var XCATS = ['Servicing', 'Repairs', 'Tyres', 'Rego', 'Insurance', 'Finance', 'Accessories', 'Tolls', 'Other'];

  // ------------------------------------------------------------------ shared filters
  var F = { cars: null, range: '12m', from: '', to: '', group: 'month' };
  var saveT = null;
  function saveFilters() { clearTimeout(saveT); saveT = setTimeout(function () { A.DB.setMeta('statsFilters', { cars: F.cars, range: F.range, from: F.from, to: F.to, group: F.group }).catch(function () {}); }, 300); }
  function vehicles() { return A.S.settings.vehicles; }
  function currentKeys() { return vehicles().filter(function (v) { return !v.archived; }).map(function (v) { return v.key; }); }
  function selectedCars() { return F.cars && F.cars.length ? F.cars : currentKeys(); }
  function carKey(f) { return OTHER[f.vehicle] ? 'other' : f.vehicle; }
  function carLabel(k) { if (k === 'other') return 'Other'; var v = A.vehicles().filter(function (x) { return x.key === k; })[0]; return v ? v.label : k; }
  function carColor(k) { return k === 'other' ? '#9AA6B2' : A.vColor(k); }
  function carsText() {
    var sel = selectedCars(), cur = currentKeys();
    if (!F.cars || (sel.length === cur.length && cur.every(function (k) { return sel.indexOf(k) >= 0; }))) return 'All current cars';
    if (sel.length === 1) return carLabel(sel[0]);
    return sel.map(carLabel).join(', ');
  }
  function rangeBounds() {
    var now = new Date(), y = now.getFullYear(), from = null, to = null, r = F.range;
    if (r === 'month') from = new Date(y, now.getMonth(), 1);
    else if (r === 'year') from = new Date(y, 0, 1);
    else if (r === 'fy') from = new Date(now.getMonth() >= 6 ? y : y - 1, 6, 1);
    else if (r === '12m') from = new Date(y - 1, now.getMonth(), now.getDate());
    else if (r === 'lastyear') { from = new Date(y - 1, 0, 1); to = new Date(y, 0, 1); }
    else if (r === 'custom') {
      from = F.from ? A.parseLocal(F.from) : null; to = F.to ? A.parseLocal(F.to) : null;
      if (from) from.setHours(0, 0, 0, 0);
      if (to) { to.setHours(0, 0, 0, 0); to = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1); }
    }
    return { from: from, to: to };
  }
  var RANGES = [['month', 'This month'], ['year', 'This year'], ['fy', 'This financial year'], ['12m', 'Last 12 months'], ['lastyear', 'Last year'], ['all', 'All time'], ['custom', 'Custom dates']];
  function rangeText() {
    if (F.range === 'custom') return (F.from ? fdate(A.parseLocal(F.from)) : 'start') + ' to ' + (F.to ? fdate(A.parseLocal(F.to)) : 'today');
    var r = RANGES.filter(function (x) { return x[0] === F.range; })[0]; return r ? r[1] : '';
  }
  function filtersHtml() {
    var sel = selectedCars(), cur = currentKeys();
    var allCur = !F.cars || (sel.length === cur.length && cur.every(function (k) { return sel.indexOf(k) >= 0; }));
    var chip = function (k, label, archived) {
      var on = !allCur && sel.indexOf(k) >= 0;
      if (allCur && cur.indexOf(k) >= 0) on = false;
      return '<button type="button" class="vchip small' + (on ? ' on' : '') + (archived ? ' arch' : '') + '" data-car="' + esc(k) + '" style="--c:' + esc(carColor(k)) + '" aria-pressed="' + on + '"><span class="dot"></span>' + esc(label) + '</button>';
    };
    var h = '<div class="card filt"><div class="fl"><span class="lbl">Cars</span><span class="hint">' + (allCur ? 'All current cars' : sel.length + ' selected · tap to add or remove') + '</span></div><div class="vchips">';
    h += '<button type="button" class="vchip small' + (allCur ? ' on' : '') + '" data-car="__all" aria-pressed="' + allCur + '">All current</button>';
    vehicles().filter(function (v) { return !v.archived; }).forEach(function (v) { h += chip(v.key, v.label, false); });
    h += '</div><details class="archdet"' + (sel.some(function (k) { var v = vehicles().filter(function (x) { return x.key === k; })[0]; return k === 'other' || (v && v.archived); }) ? ' open' : '') + '><summary>Archived and other vehicles</summary><div class="vchips">';
    vehicles().filter(function (v) { return v.archived; }).forEach(function (v) { h += chip(v.key, v.label, true); });
    h += chip('other', 'Other (Isuzu, rentals, containers)', true);
    h += '</div></details>';
    h += '<div class="fl" style="margin-top:10px"><span class="lbl">Date range</span></div><div class="ctrls" style="margin:0"><select data-range aria-label="Date range">' +
      RANGES.map(function (r) { return '<option value="' + r[0] + '"' + (F.range === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select></div>';
    if (F.range === 'custom') h += '<div class="ctrls" style="margin:8px 0 0"><label class="dl">From<input type="date" data-from value="' + esc(F.from) + '"></label><label class="dl">To<input type="date" data-to value="' + esc(F.to) + '"></label></div>';
    return h + '</div>';
  }
  function wireFilters(box, rerender) {
    box.querySelectorAll('[data-car]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.car;
        if (k === '__all') F.cars = null;
        else {
          var sel = F.cars ? F.cars.slice() : [];
          var i = sel.indexOf(k);
          if (i >= 0) sel.splice(i, 1); else sel.push(k);
          F.cars = sel.length ? sel : null;
        }
        saveFilters(); rerender();
      };
    });
    var rs = box.querySelector('[data-range]'); rs.onchange = function () { F.range = rs.value; saveFilters(); rerender(); };
    var fi = box.querySelector('[data-from]'), ti = box.querySelector('[data-to]');
    if (fi) fi.onchange = function () { F.from = fi.value; saveFilters(); rerender(); };
    if (ti) ti.onchange = function () { F.to = ti.value; saveFilters(); rerender(); };
  }
  function pickData() {
    var b = rangeBounds(), sel = selectedCars();
    var all = A.allFills();
    var fills = all.filter(function (f) { return sel.indexOf(carKey(f)) >= 0 && (!b.from || f._d >= b.from) && (!b.to || f._d < b.to); });
    var expenses = A.S.expenses.filter(function (x) {
      if (x.deleted) return false;
      var d = A.parseLocal(x.date) || new Date(x.createdAt || 0); x._d = d;
      if ((b.from && d < b.from) || (b.to && d >= b.to)) return false;
      if (!x.vehicle) return true; // not assigned to a car: always counted
      return sel.indexOf(OTHER[x.vehicle] ? 'other' : x.vehicle) >= 0;
    });
    return { fills: fills, expenses: expenses, bounds: b, cars: sel };
  }

  // ------------------------------------------------------------------ stats maths (same rules as History)
  function stats(fills) {
    var km = 0, cost = 0, costD = 0, L = 0, n = 0, sKm = 0, sL = 0, Lp = 0, costL = 0;
    fills.forEach(function (f) {
      n++; L += f.litres || 0; cost += f.total || 0;
      if (f.dist) { km += f.dist; costD += f.total || 0; }
      if (f.segKm) { sKm += f.segKm; sL += f.segL; }
      if (f.litres && f.total) { Lp += f.litres; costL += f.total; }
    });
    return { n: n, km: km, L: L, cost: cost, l100: sKm ? sL / sKm * 100 : null, cpk: km ? costD / km : null, ppl: Lp ? costL / Lp : null };
  }
  function monday(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); var w = (x.getDay() + 6) % 7; x.setDate(x.getDate() - w); return x; }
  function bucketOf(d, g) {
    if (g === 'week') { var m = monday(d); return { key: m.getFullYear() + '-' + pad(m.getMonth() + 1) + '-' + pad(m.getDate()), t: m.getTime(), label: m.getDate() + ' ' + MON[m.getMonth()] + (m.getFullYear() !== new Date().getFullYear() ? ' ' + String(m.getFullYear()).slice(2) : '') }; }
    if (g === 'total') return { key: 'total', t: 0, label: 'Whole range' };
    if (g === 'year') return { key: String(d.getFullYear()), t: new Date(d.getFullYear(), 0, 1).getTime(), label: String(d.getFullYear()) };
    return { key: d.getFullYear() + '-' + pad(d.getMonth() + 1), t: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), label: MON[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2) };
  }
  // Build buckets. metric: 'l100' | 'ppl' | 'cpk' | 'km' | 'spend'
  function series(fills, expenses, g, metric, cars) {
    var buckets = {};
    var add = function (d) { var b = bucketOf(d, g); if (!buckets[b.key]) buckets[b.key] = { key: b.key, t: b.t, label: b.label, by: {} }; return buckets[b.key]; };
    fills.forEach(function (f) { var b = add(f._d); var k = carKey(f); (b.by[k] = b.by[k] || []).push(f); (b.by.__all = b.by.__all || []).push(f); });
    if (metric === 'spend') expenses.forEach(function (x) { var b = add(x._d); var k = x.vehicle ? (OTHER[x.vehicle] ? 'other' : x.vehicle) : '__none'; b.x = (b.x || 0) + (x.amount || 0); b.xk = b.xk || {}; b.xk[k] = (b.xk[k] || 0) + (x.amount || 0); });
    var keys = Object.keys(buckets).sort(function (a, b) { return buckets[a].t - buckets[b].t; });
    var val = function (arr, bk, k) {
      if (!arr || !arr.length) { if (metric === 'spend' && bk.xk && bk.xk[k]) return bk.xk[k]; return null; }
      var s = stats(arr);
      if (metric === 'l100') return s.l100;
      if (metric === 'ppl') return s.ppl;
      if (metric === 'cpk') return s.cpk;
      if (metric === 'km') return s.km || null;
      if (metric === 'spend') return (s.cost || 0) + ((bk.xk && bk.xk[k]) || 0) || null;
      return null;
    };
    var multi = cars.length > 1;
    var lines = [];
    if (multi) cars.forEach(function (k) { lines.push({ key: k, label: carLabel(k), color: carColor(k), pts: [] }); });
    else lines.push({ key: cars[0], label: carLabel(cars[0]), color: '#4FB3E8', pts: [] });
    var labels = [];
    keys.forEach(function (bk, i) {
      var b = buckets[bk]; labels.push({ label: b.label, t: b.t });
      lines.forEach(function (ln) {
        var v = multi ? val(b.by[ln.key], b, ln.key) : val(b.by.__all, b, '__all');
        if (!multi && metric === 'spend' && b.xk && b.xk.__none) v = (v || 0) + b.xk.__none;
        ln.pts.push(v == null || !isFinite(v) ? null : v);
      });
    });
    return { labels: labels, lines: lines, multi: multi };
  }
  function fmtMetric(metric, v) {
    if (v == null) return '–';
    if (metric === 'l100') return fmtN(v, 1) + ' L/100 km';
    if (metric === 'ppl') return '$' + fmtN(v, 3) + '/L';
    if (metric === 'cpk') return '$' + fmtN(v, 3) + '/km';
    if (metric === 'km') return fmtN(v) + ' km';
    return money(v);
  }
  function axisFmt(metric, v) {
    if (metric === 'l100') return fmtN(v, 1);
    if (metric === 'ppl' || metric === 'cpk') return fmtN(v, 2);
    if (v >= 10000) return fmtN(v / 1000, 0) + 'k';
    return fmtN(v, 0);
  }
  // Robust scale: obvious outliers (far outside the quartiles) do not stretch the axis.
  function scaleFor(vals, metric, opts) {
    opts = opts || {};
    var v = vals.filter(function (x) { return x != null && isFinite(x); }).sort(function (a, b) { return a - b; });
    if (!v.length) return null;
    var q = function (p) { var i = (v.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return v[lo] + (v[hi] - v[lo]) * (i - lo); };
    var lo = v[0], hi = v[v.length - 1], clipped = 0;
    if (v.length >= 6) {
      var q1 = q(0.25), q3 = q(0.75), iqr = q3 - q1;
      var flo = q1 - 2.5 * iqr, fhi = q3 + 2.5 * iqr;
      var inLo = v.filter(function (x) { return x >= flo; })[0], inHi = v.filter(function (x) { return x <= fhi; }).pop();
      if (inLo != null && inLo > lo) lo = inLo;
      if (inHi != null && inHi < hi) hi = inHi;
    }
    var bars = metric === 'km' || metric === 'spend' || opts.bars;
    var min = bars ? 0 : lo, max = hi;
    if (max === min) { max = min + (min ? Math.abs(min) * 0.1 : 1); if (!bars) min = min - (min ? Math.abs(min) * 0.1 : 1); }
    var padV = (max - min) * 0.08;
    max += padV; if (!bars) min -= padV;
    if (!bars && min < 0 && lo >= 0) min = 0;
    v.forEach(function (x) { if (x > max || x < min) clipped++; });
    return { min: min, max: max, clipped: clipped, bars: bars };
  }
  function trend(pts) {
    var xs = [], ys = [];
    pts.forEach(function (p, i) { if (p != null) { xs.push(i); ys.push(p); } });
    if (xs.length < 3) return null;
    var n = xs.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (var i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; }
    var den = n * sxx - sx * sx; if (!den) return null;
    var m = (n * sxy - sx * sy) / den, c = (sy - m * sx) / n;
    return { x1: xs[0], y1: m * xs[0] + c, x2: xs[n - 1], y2: m * xs[n - 1] + c };
  }
  var chartSeq = 0, chartData = {};
  function chartSvg(sr, metric, opts) {
    opts = opts || {};
    var W = 360, H = 210, L = 40, R = 10, T = 14, B = 34;
    var allVals = [];
    sr.lines.forEach(function (ln) { ln.pts.forEach(function (p) { allVals.push(p); }); });
    var sc = scaleFor(allVals, metric, opts);
    if (!sc) return '<p class="empty">' + esc(opts.empty || 'Nothing to graph in this range.') + '</p>';
    var n = sr.labels.length;
    var x = function (i) { return n === 1 ? (L + (W - R)) / 2 : L + (W - L - R) * (i / (n - 1)); };
    var y = function (v) { var c = Math.max(sc.min, Math.min(sc.max, v)); return T + (H - T - B) * (1 - (c - sc.min) / (sc.max - sc.min)); };
    var id = 'ch' + (++chartSeq);
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opts.title || '') + '" data-chart="' + id + '">';
    s += '<defs><linearGradient id="g' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9FB3C8" stop-opacity=".55"/><stop offset="1" stop-color="#9FB3C8" stop-opacity=".05"/></linearGradient></defs>';
    for (var g = 0; g <= 3; g++) {
      var gv = sc.min + (sc.max - sc.min) * g / 3, gy = y(gv);
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" stroke="#E3E8EE"/>';
      s += '<text x="' + (L - 5) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" class="ax">' + axisFmt(metric, gv) + '</text>';
    }
    var step = Math.max(1, Math.ceil(n / 5));
    sr.labels.forEach(function (lb, i) {
      if (i % step !== 0 && i !== n - 1) return;
      if (i !== n - 1 && n - 1 - i < step * 0.6) return;
      s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - B + 16) + '" text-anchor="middle" class="ax">' + esc(lb.label) + '</text>';
    });
    var hits = [];
    var bw = Math.max(3, Math.min(26, (W - L - R) / Math.max(1, n) * 0.62 / (sc.bars && sr.multi ? sr.lines.length : 1)));
    sr.lines.forEach(function (ln, li) {
      if (sc.bars) {
        ln.pts.forEach(function (p, i) {
          if (p == null) return;
          var cx = x(i);
          if (sr.multi) cx += (li - (sr.lines.length - 1) / 2) * bw;
          var y0 = y(sc.min), y1 = y(p);
          var out = p > sc.max;
          s += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + Math.min(y0, y1).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, Math.abs(y0 - y1)).toFixed(1) + '" rx="2" fill="' + ln.color + '" opacity=".9"/>';
          if (out) s += '<path d="M' + (cx - 4).toFixed(1) + ' ' + (T + 7) + 'l4 -6 4 6z" fill="' + ln.color + '"/>';
          hits.push({ x: cx, y: y1, v: p, i: i, label: ln.label, color: ln.color });
        });
      } else {
        var d = '', area = '', started = false, first = null, last = null;
        ln.pts.forEach(function (p, i) {
          if (p == null) { started = false; return; }
          var px = x(i), py = y(p);
          d += (started ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1) + ' ';
          if (!sr.multi) { area += (started ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1) + ' '; if (first == null) first = px; last = px; }
          started = true;
        });
        if (!sr.multi && area) {
          // close each area segment simply: only if no gaps
          if (ln.pts.every(function (p) { return p != null; })) s += '<path d="' + area + 'L' + last.toFixed(1) + ' ' + (H - B) + ' L' + first.toFixed(1) + ' ' + (H - B) + ' Z" fill="url(#g' + id + ')"/>';
        }
        s += '<path d="' + d + '" fill="none" stroke="' + ln.color + '" stroke-width="' + (sr.multi ? 2 : 2.4) + '" stroke-linejoin="round" stroke-linecap="round"/>';
        ln.pts.forEach(function (p, i) {
          if (p == null) return;
          var out = p > sc.max || p < sc.min;
          s += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p).toFixed(1) + '" r="' + (n > 60 ? 2 : 3.2) + '" fill="' + (out ? '#fff' : ln.color) + '" stroke="' + ln.color + '" stroke-width="1.6"/>';
          hits.push({ x: x(i), y: y(p), v: p, i: i, label: ln.label, color: ln.color });
        });
        if (opts.trend) {
          var tr = trend(ln.pts.filter(function (p, i) { return true; }).map(function (p) { return p; }));
          if (tr) s += '<line x1="' + x(tr.x1).toFixed(1) + '" y1="' + y(tr.y1).toFixed(1) + '" x2="' + x(tr.x2).toFixed(1) + '" y2="' + y(tr.y2).toFixed(1) + '" stroke="#D24628" stroke-width="2" stroke-dasharray="6 4" opacity=".9"><title>Trend</title></line>';
        }
      }
    });
    s += '<line class="cursor" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" stroke="#001E3C" stroke-opacity=".35" style="display:none"/>';
    s += '<rect x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '" fill="transparent" class="hit"/>';
    s += '</svg>';
    chartData[id] = { hits: hits, labels: sr.labels, metric: metric, W: W };
    var legend = '';
    if (sr.multi) legend = '<div class="legend">' + sr.lines.map(function (ln) { return '<span><i style="background:' + ln.color + '"></i>' + esc(ln.label) + '</span>'; }).join('') + '</div>';
    if (opts.trend && !sr.multi) legend += '<div class="legend"><span><i class="dash"></i>Trend</span></div>';
    var note = sc.clipped ? '<p class="hint" style="margin:4px 0 0">' + sc.clipped + ' unusual value' + (sc.clipped > 1 ? 's' : '') + ' left off the scale so the rest stays readable. Tap the top or bottom edge to see ' + (sc.clipped > 1 ? 'them' : 'it') + '.</p>' : '';
    return '<div class="chartwrap">' + s + '<div class="ctip" hidden></div></div>' + legend + note;
  }
  function wireCharts(root) {
    root.querySelectorAll('svg.chart').forEach(function (svg) {
      var cd = chartData[svg.dataset.chart]; if (!cd) return;
      var wrap = svg.parentNode, tip = wrap.querySelector('.ctip');
      var show = function (ev) {
        var pt = ev.touches ? ev.touches[0] : ev;
        var r = svg.getBoundingClientRect();
        var px = (pt.clientX - r.left) / r.width * cd.W, py = (pt.clientY - r.top) / r.height * 210;
        var best = null, bd = 1e9;
        cd.hits.forEach(function (h) { var d = Math.abs(h.x - px) * 1.0 + Math.abs(h.y - py) * 0.35; if (d < bd) { bd = d; best = h; } });
        if (!best) return;
        // if several series share this bucket, list them all
        var same = cd.hits.filter(function (h) { return h.i === best.i; });
        tip.innerHTML = '<b>' + esc(cd.labels[best.i].label) + '</b>' + same.map(function (h) { return '<span><i style="background:' + h.color + '"></i>' + (same.length > 1 || h.label ? esc(h.label) + ': ' : '') + esc(fmtMetric(cd.metric, h.v)) + '</span>'; }).join('');
        tip.hidden = false;
        var left = best.x / cd.W * r.width;
        tip.style.left = Math.max(4, Math.min(r.width - tip.offsetWidth - 4, left - tip.offsetWidth / 2)) + 'px';
        var cur = svg.querySelector('.cursor'); cur.setAttribute('x1', best.x); cur.setAttribute('x2', best.x); cur.style.display = '';
      };
      svg.addEventListener('click', show);
      svg.addEventListener('touchstart', show, { passive: true });
      svg.addEventListener('touchmove', show, { passive: true });
    });
  }

  // ------------------------------------------------------------------ Stats page
  function renderStats() {
    A = window.__aoraFuel; if (!A || !A.S.settings) return;
    var fb = $('statsFilters'); fb.innerHTML = filtersHtml(); wireFilters(fb, renderStats);
    var D = pickData(), h = '';
    var st = stats(D.fills), xTot = D.expenses.reduce(function (a, x) { return a + (x.amount || 0); }, 0);
    var head = esc(rangeText()) + ' · ' + esc(carsText());
    if (!D.fills.length && !D.expenses.length) {
      $('statsBody').innerHTML = '<div class="sumcard"><div class="lbl2">' + head + '</div><p style="margin:6px 0 0">No fill-ups or expenses in this range. Pick another date range or car.</p></div>';
      return;
    }
    h += '<div class="sumcard"><div class="lbl2">' + head + '</div><div class="sumgrid">' +
      '<div><b>' + fmtN(st.km) + ' km</b><span>Distance</span></div><div><b>' + money(st.cost) + '</b><span>Fuel spend</span></div>' +
      '<div><b>' + fmtN(st.L, 1) + ' L</b><span>Litres</span></div><div><b>' + (st.l100 ? fmtN(st.l100, 1) : '–') + '</b><span>Average L/100 km</span></div>' +
      '<div><b>' + (st.ppl ? '$' + fmtN(st.ppl, 3) : '–') + '</b><span>Average $/L</span></div><div><b>' + (st.cpk ? '$' + fmtN(st.cpk, 3) : '–') + '</b><span>Fuel $/km</span></div>' +
      '<div><b>' + st.n + '</b><span>Fill-ups</span></div><div><b>' + money(xTot) + '</b><span>Other expenses (' + D.expenses.length + ')</span></div>' +
      '</div></div>';
    var g = F.group;
    h += '<div class="seg grp" id="stGroup"><button type="button" data-g="week"' + (g === 'week' ? ' class="on"' : '') + '>Week</button><button type="button" data-g="month"' + (g === 'month' ? ' class="on"' : '') + '>Month</button><button type="button" data-g="year"' + (g === 'year' ? ' class="on"' : '') + '>Year</button><button type="button" data-g="total"' + (g === 'total' ? ' class="on"' : '') + '>Total</button></div>';
    var cars = D.cars.filter(function (k) { return D.fills.some(function (f) { return carKey(f) === k; }) || D.expenses.some(function (x) { return (x.vehicle ? (OTHER[x.vehicle] ? 'other' : x.vehicle) : '') === k; }); });
    if (!cars.length) cars = D.cars;
    var charts = [
      ['l100', 'L/100 km', { trend: true, empty: 'No full-tank to full-tank readings in this range.' }],
      ['ppl', '$/litre', {}],
      ['cpk', 'Fuel $/km', {}],
      ['km', 'Distance', {}],
      ['spend', 'Spend (fuel + expenses)', {}]
    ];
    charts.forEach(function (c) {
      h += '<div class="card"><h3>' + c[1] + '</h3>' + chartSvg(series(D.fills, D.expenses, g, c[0], cars), c[0], Object.assign({ title: c[1], bars: g === 'total' }, c[2])) + '</div>';
    });
    // per-car comparison
    if (cars.length > 1) {
      var rows = cars.map(function (k) {
        var s = stats(D.fills.filter(function (f) { return carKey(f) === k; }));
        var xs = D.expenses.filter(function (x) { return x.vehicle && (OTHER[x.vehicle] ? 'other' : x.vehicle) === k; }).reduce(function (a, x) { return a + (x.amount || 0); }, 0);
        return { k: k, s: s, x: xs };
      });
      var maxL = Math.max.apply(null, rows.map(function (r) { return r.s.l100 || 0; })) || 1;
      h += '<div class="card"><h3>Car comparison</h3><div class="cmp">' + rows.map(function (r) {
        return '<div class="cmprow"><div class="cn"><i style="background:' + carColor(r.k) + '"></i>' + esc(carLabel(r.k)) + '</div>' +
          '<div class="bar"><span style="width:' + ((r.s.l100 || 0) / maxL * 100).toFixed(1) + '%;background:' + carColor(r.k) + '"></span><b>' + (r.s.l100 ? fmtN(r.s.l100, 1) : '–') + ' L/100</b></div>' +
          '<div class="cd">' + fmtN(r.s.km) + ' km · ' + money(r.s.cost) + ' fuel · ' + (r.s.cpk ? '$' + fmtN(r.s.cpk, 3) + '/km' : '–') + ' · ' + r.s.n + ' fill-ups' + (r.x ? ' · ' + money(r.x) + ' expenses' : '') + '</div></div>';
      }).join('') + '</div></div>';
    }
    // towing
    var tw = { none: [], some: [], all: [] };
    D.fills.forEach(function (f) { if (f.source === 'app' && f.segKm && f.segTow && tw[f.segTow]) tw[f.segTow].push(f); });
    var towRows = [['none', 'Not towing'], ['some', 'Some towing'], ['all', 'All towing']].map(function (t) {
      var km = 0, L = 0; tw[t[0]].forEach(function (f) { km += f.segKm; L += f.segL; });
      return { label: t[1], n: tw[t[0]].length, km: km, l100: km ? L / km * 100 : null };
    });
    var anyTow = towRows.some(function (r) { return r.n; });
    h += '<div class="card"><h3>L/100 km by towing</h3>' + (anyTow ? hbars(towRows.map(function (r) { return { label: r.label, v: r.l100, text: (r.l100 ? fmtN(r.l100, 1) : '–') + (r.n ? ' · ' + r.n + ' full tanks' : '') }; }), '#5B8DB8') :
      '<p class="empty">Shows once fill-ups recorded in this app have odometer readings and a towing choice. Imported Road Trip history has no towing data.</p>') + '</div>';
    // expenses by category
    var byCat = {}; D.expenses.forEach(function (x) { var c = x.category || 'Not set'; byCat[c] = (byCat[c] || 0) + (x.amount || 0); });
    var cats = XCATS.concat(['Not set']).filter(function (c) { return byCat[c] != null; }).map(function (c) { return { label: c, v: byCat[c], text: money(byCat[c]) }; }).sort(function (a, b) { return b.v - a.v; });
    h += '<div class="card"><h3>Expenses by category</h3>' + (cats.length ? hbars(cats, '#C8912A') : '<p class="empty">No vehicle expenses in this range.</p>') + '</div>';
    h += '<p class="hint" style="text-align:center">L/100 km uses full tank to full tank, with "Not filled" litres carried to the next full tank. Tap a graph to see a value.</p>';
    $('statsBody').innerHTML = h;
    $('stGroup').querySelectorAll('button').forEach(function (b) { b.onclick = function () { F.group = b.dataset.g; saveFilters(); renderStats(); }; });
    wireCharts($('statsBody'));
  }
  function hbars(rows, color) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.v || 0; })) || 1;
    return '<div class="hbars">' + rows.map(function (r) {
      return '<div class="hb"><span class="hl">' + esc(r.label) + '</span><span class="ht"><span style="width:' + ((r.v || 0) / max * 100).toFixed(1) + '%;background:' + color + '"></span></span><span class="hv">' + esc(r.text) + '</span></div>';
    }).join('') + '</div>';
  }

  // ------------------------------------------------------------------ Map page
  var map = null, layer = null, geoCache = null, geoQueue = [], geoBusy = false, lastGeo = 0, geoLoaded = false;
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function placeText(f) { return [f.servo, f.location].filter(Boolean).join(', '); }
  function hasLL(f) { return typeof f.lat === 'number' && typeof f.lon === 'number' && isFinite(f.lat) && isFinite(f.lon) && !(f.lat === 0 && f.lon === 0); }
  function knownStops(all) {
    // past stops with coordinates, keyed by their text; keep the median-ish first coordinate
    var by = {};
    all.forEach(function (f) {
      if (!hasLL(f)) return;
      [f.servo, f.location, placeText(f)].forEach(function (t) { var k = norm(t); if (k.length >= 3) { (by[k] = by[k] || []).push([f.lat, f.lon]); } });
    });
    return by;
  }
  function matchKnown(f, by) {
    var keys = [placeText(f), f.servo, f.location].map(norm).filter(function (k) { return k.length >= 3; });
    for (var i = 0; i < keys.length; i++) if (by[keys[i]]) { var a = by[keys[i]]; return { ll: a[Math.floor(a.length / 2)], how: 'past stop' }; }
    // loose match: one text contains the other (e.g. "BP Maryborough" vs "Bp Maryborough QLD")
    var all = Object.keys(by);
    for (var j = 0; j < keys.length; j++) {
      for (var m = 0; m < all.length; m++) {
        if (all[m].length >= 5 && keys[j].length >= 5 && (keys[j].indexOf(all[m]) >= 0 || all[m].indexOf(keys[j]) >= 0)) { var b = by[all[m]]; return { ll: b[Math.floor(b.length / 2)], how: 'past stop' }; }
      }
    }
    return null;
  }
  async function loadGeo() { if (geoLoaded) return; geoCache = (await A.DB.meta('geocache')) || {}; geoLoaded = true; }
  function queueGeo(key, text) {
    if (!navigator.onLine || geoCache[key] !== undefined || geoQueue.some(function (q) { return q.key === key; })) return;
    geoQueue.push({ key: key, text: text }); runGeo();
  }
  async function runGeo() {
    if (geoBusy) return; geoBusy = true;
    while (geoQueue.length) {
      var q = geoQueue.shift();
      var wait = 1100 - (Date.now() - lastGeo); if (wait > 0) await new Promise(function (r) { setTimeout(r, wait); });
      lastGeo = Date.now();
      try {
        var u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=au&q=' + encodeURIComponent(q.text + ', Australia');
        var res = await fetch(u, { headers: { 'Accept': 'application/json' } });
        if (res.ok) {
          var js = await res.json();
          geoCache[q.key] = js && js[0] ? { lat: Number(js[0].lat), lon: Number(js[0].lon), name: js[0].display_name || '' } : null;
          await A.DB.setMeta('geocache', geoCache);
          if (A.S.screen === 'map') renderMap(true);
        }
      } catch (e) { /* offline or blocked: try again next time the map opens */ break; }
    }
    geoBusy = false;
  }
  function locate(fills, all) {
    var by = knownStops(all), missing = [];
    fills.forEach(function (f) {
      f._ll = null; f._how = '';
      if (hasLL(f)) { f._ll = [f.lat, f.lon]; f._how = 'recorded'; return; }
      var t = placeText(f); if (!norm(t)) { missing.push(f); return; }
      var m = matchKnown(f, by);
      if (m) { f._ll = m.ll; f._how = m.how; return; }
      var k = norm(t);
      if (geoCache && geoCache[k]) { f._ll = [geoCache[k].lat, geoCache[k].lon]; f._how = 'looked up'; return; }
      if (geoCache && geoCache[k] === null) { missing.push(f); return; }
      queueGeo(k, t); missing.push(f);
    });
    return missing;
  }
  function renderMap(keepView) {
    A = window.__aoraFuel; if (!A || !A.S.settings) return;
    var fb = $('mapFilters'); fb.innerHTML = filtersHtml(); wireFilters(fb, function () { renderMap(false); });
    var body = $('mapBody');
    if (!body.querySelector('#mapCanvas')) {
      body.innerHTML = '<div class="card mapcard"><div id="mapCanvas"></div><div id="mapNote" class="mapnote" hidden></div></div><div id="mapInfo"></div><div id="mapLegend" class="legend"></div>';
    }
    if (!window.L) { $('mapInfo').innerHTML = '<p class="empty">The map could not load.</p>'; return; }
    loadGeo().then(function () { drawMap(keepView); });
  }
  function drawMap(keepView) {
    var D = pickData(), all = A.allFills();
    var missing = locate(D.fills, all);
    var pts = D.fills.filter(function (f) { return f._ll; });
    if (!map) {
      map = L.map('mapCanvas', { scrollWheelZoom: true, tap: true }).setView([-25.5, 152.7], 7);
      var tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' });
      var fails = 0;
      tiles.on('tileerror', function () { fails++; if (fails >= 2) showMapNote(!navigator.onLine ? 'No signal: the map background needs internet. Fill-up pins still show on a plain background.' : 'The map background could not load. Fill-up pins still show.'); });
      tiles.on('tileload', function () { if (navigator.onLine && fails < 2) showMapNote(''); });
      tiles.addTo(map);
    }
    if (!navigator.onLine) showMapNote('No signal: the map background needs internet. Fill-up pins still show on a plain background.');
    if (layer) { map.removeLayer(layer); layer = null; }
    layer = L.markerClusterGroup ? L.markerClusterGroup({ maxClusterRadius: 44, showCoverageOnHover: false, spiderfyOnMaxZoom: true }) : L.layerGroup();
    pts.forEach(function (f) {
      var c = carColor(carKey(f));
      var mk = L.circleMarker(f._ll, { radius: 8, color: '#fff', weight: 2, fillColor: c, fillOpacity: 0.92 });
      mk.bindPopup('<b>' + esc(A.vLabel(f)) + '</b> · ' + esc(fdate(f._d)) + '<br>' + esc(placeText(f) || 'Place not recorded') +
        '<br>' + (f.litres ? fmtN(f.litres, 2) + ' L' : 'Litres not recorded') + (f.total ? ' · ' + money(f.total) : '') + (f.ppl ? ' · $' + fmtN(f.ppl, 3) + '/L' : '') +
        (f.odometer ? '<br>Odometer ' + fmtN(f.odometer) + ' km' : '') + (f.partial ? '<br>Not filled' : '') +
        (f._how === 'past stop' ? '<br><small>Placed at the same stop from past fill-ups</small>' : f._how === 'looked up' ? '<br><small>Placed from the servo or location name</small>' : ''));
      layer.addLayer(mk);
    });
    map.addLayer(layer);
    setTimeout(function () { map.invalidateSize(); }, 50);
    if (!keepView) {
      if (pts.length) { var bnd = L.latLngBounds(pts.map(function (f) { return f._ll; })); map.fitBounds(bnd.pad(0.15), { maxZoom: 14 }); }
      else map.setView([-25.5, 134.5], 4);
    }
    var cars = D.cars.filter(function (k) { return pts.some(function (f) { return carKey(f) === k; }); });
    $('mapLegend').innerHTML = cars.map(function (k) { return '<span><i style="background:' + carColor(k) + '"></i>' + esc(carLabel(k)) + '</span>'; }).join('');
    var info = '<p class="sub" style="margin:8px 2px">' + esc(rangeText()) + ' · ' + esc(carsText()) + ': ' + pts.length + ' of ' + D.fills.length + ' fill-ups on the map.';
    if (missing.length) {
      var noText = missing.filter(function (f) { return !norm(placeText(f)); }).length;
      info += ' ' + missing.length + ' could not be placed' + (noText === missing.length ? ' (no servo or location recorded)' : !navigator.onLine ? ' yet (look-up needs signal)' : '') + '.';
    }
    if (!D.fills.length) info = '<p class="sub" style="margin:8px 2px">No fill-ups in this range. Pick another date range or car.</p>';
    else info += '</p>';
    $('mapInfo').innerHTML = info;
  }
  function showMapNote(t) { var n = $('mapNote'); if (!n) return; n.textContent = t || ''; n.hidden = !t; }

  async function init() {
    A = window.__aoraFuel;
    if (!A) return;
    try {
      var s = await A.DB.meta('statsFilters');
      if (s) { F.cars = Array.isArray(s.cars) && s.cars.length ? s.cars : null; F.range = s.range || '12m'; F.from = s.from || ''; F.to = s.to || ''; F.group = s.group || 'month'; }
    } catch (e) {}
    if (A.S.screen === 'stats') renderStats();
    if (A.S.screen === 'map') renderMap();
  }
  window.AORA_STATS = { renderStats: renderStats, renderMap: renderMap, filters: F };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('online', function () { if (window.__aoraFuel && window.__aoraFuel.S.screen === 'map') renderMap(true); });
  window.addEventListener('offline', function () { if (window.__aoraFuel && window.__aoraFuel.S.screen === 'map') showMapNote('No signal: the map background needs internet. Fill-up pins still show on a plain background.'); });
})();
