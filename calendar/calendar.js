// SalesHub — tab Lịch (dữ liệu lưu trên máy; sao lưu qua gói dữ liệu ở tab Thêm)
(function () {
  'use strict';
  var MARKUP = "<div id=\"calRoot\"><div class=\"main\">\n    <div class=\"fbar\">\n      <button class=\"fbtn\" id=\"prev\">‹</button>\n      <span class=\"fbtn mid\" id=\"monthLabel\"></span>\n      <button class=\"fbtn\" id=\"next\">›</button>\n      <button class=\"fbtn\" id=\"today\" style=\"margin-left:auto\">Hôm nay</button>\n      <button class=\"fbtn on\" id=\"fab\" style=\"margin-left:8px\">+ Thêm</button>\n    </div>\n    <div class=\"cal\">\n      <div class=\"dow\"><span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span></div>\n      <div id=\"grid\"></div>\n    </div>\n    <section class=\"st\">\n      <div class=\"sth\"><b>Thiếu chấm công</b><em id=\"missingTotal\"></em></div>\n      <div id=\"missingRows\"></div>\n      <div class=\"note\">Chỉ tính ngày làm việc, đã trừ T7, CN và ngày nghỉ công ty.</div>\n    </section>\n    <section class=\"st\" style=\"margin-top:10px\">\n      <div class=\"sth\"><b>Khác</b></div>\n      <div id=\"otherRows\"></div>\n      <div class=\"note\">Không tính vào Thiếu chấm công.</div>\n    </section>\n  </div><div class=\"ov\" id=\"ov\" hidden></div>\n<div class=\"dlg\" id=\"dlg\" hidden>\n  <div class=\"grab\"></div>\n  <h2 id=\"dlgTitle\"></h2>\n  <div class=\"seg\" id=\"calTabs\">\n    <span data-tab=\"event\">Sự kiện</span><span data-tab=\"trip\">Công tác</span><span data-tab=\"leave\" class=\"on\">Ngày nghỉ</span>\n  </div>\n  <div id=\"formLeave\">\n    <div class=\"fl\"><label>Loại</label>\n      <div class=\"seg sm\" id=\"leaveType\"><span data-v=\"paid\" class=\"on\">Có phép</span><span data-v=\"unpaid\">Không phép</span></div></div>\n    <div class=\"fl\"><label>Từ – Đến</label><div class=\"row2\"><input type=\"date\" class=\"inp\" id=\"lvStart\"><input type=\"date\" class=\"inp\" id=\"lvEnd\"></div></div>\n    <div class=\"fl\"><label>Thời gian</label>\n      <div class=\"seg sm\" id=\"leavePart\"><span data-v=\"full\" class=\"on\">Cả ngày</span><span data-v=\"am\">Sáng</span><span data-v=\"pm\">Chiều</span></div></div>\n    <textarea class=\"inp nt\" id=\"leaveNote\" placeholder=\"Ghi chú (lý do, người duyệt...)\"></textarea>\n  </div>\n  <div id=\"formEvent\" hidden>\n    <input class=\"inp\" id=\"evTitle\" placeholder=\"Tên sự kiện\">\n    <div class=\"fl\"><label>Ngày</label><input type=\"date\" class=\"inp\" id=\"evDate\"></div>\n    <div class=\"fl\"><label>Giờ</label><div class=\"row2\"><input type=\"time\" class=\"inp\" id=\"evStart\" value=\"09:00\"><input type=\"time\" class=\"inp\" id=\"evEnd\" value=\"10:00\"></div></div>\n    <input class=\"inp\" id=\"evLoc\" placeholder=\"Địa điểm\">\n    <label class=\"gck\"><input type=\"checkbox\" id=\"evG\"> Thêm vào Google Calendar</label>\n  </div>\n  <div id=\"formTrip\" hidden>\n    <p class=\"hint-txt\">Tạo chuyến công tác nhập tay. Mục Lịch trình và Chi phí sẽ nằm ở tab Công tác.</p>\n    <div class=\"fl\"><label>Tên</label><input class=\"inp\" id=\"trName\" placeholder=\"Khảo sát nhà máy A HN-HCM\"></div>\n    <div class=\"fl\"><label>Từ – Đến</label><div class=\"row2\"><input type=\"date\" class=\"inp\" id=\"trStart\"><input type=\"date\" class=\"inp\" id=\"trEnd\"></div></div>\n  </div>\n  <button class=\"save\" id=\"save\">✓ LƯU</button>\n</div>\n\n</div>";
  var KEY = 'calLayers', DATA = 'calData';
  // Ngày nghỉ công ty (SNES 2026, SESV 2027). Chỉ là dữ liệu đã xác nhận từ lịch PDF; ngày "est." cần kiểm tra.
  var COMPANY = {
    '2026-01-01':'Tết Dương lịch','2026-01-02':'Tết Dương lịch','2026-01-03':'Tết Dương lịch','2026-01-04':'Tết Dương lịch',
    '2026-02-14':'Tết Nguyên đán','2026-02-15':'Tết Nguyên đán','2026-02-16':'Tết Nguyên đán','2026-02-17':'Tết Nguyên đán','2026-02-18':'Tết Nguyên đán','2026-02-19':'Tết Nguyên đán','2026-02-20':'Tết Nguyên đán','2026-02-21':'Tết Nguyên đán','2026-02-22':'Tết Nguyên đán',
    
    
    '2026-08-29':'Quốc khánh','2026-08-30':'Quốc khánh','2026-08-31':'Quốc khánh','2026-09-01':'Quốc khánh','2026-09-02':'Quốc khánh',
    '2026-12-30':'Nghỉ cuối năm','2026-12-31':'Nghỉ cuối năm',
    '2026-04-25':'Giỗ Tổ Hùng Vương','2026-04-26':'Giỗ Tổ Hùng Vương','2026-04-27':'Giỗ Tổ Hùng Vương','2026-04-30':'Giải phóng miền Nam & Quốc tế Lao động','2026-05-01':'Quốc tế Lao động','2026-05-02':'Quốc tế Lao động','2026-05-03':'Quốc tế Lao động','2026-05-04':'Nghỉ dưỡng (Refreshment)','2026-05-05':'Nghỉ dưỡng (Refreshment)','2026-05-06':'Nghỉ dưỡng (Refreshment)','2026-11-21':'Ngày Di sản văn hóa VN','2026-11-22':'Ngày Di sản văn hóa VN','2026-11-23':'Ngày Di sản văn hóa VN',
    '2027-01-01':'Tết Dương lịch','2027-01-02':'Tết Dương lịch','2027-01-03':'Tết Dương lịch',
    '2027-02-04':'Tết Nguyên đán','2027-02-05':'Tết Nguyên đán','2027-02-06':'Tết Nguyên đán','2027-02-07':'Tết Nguyên đán','2027-02-08':'Tết Nguyên đán','2027-02-09':'Tết Nguyên đán','2027-02-10':'Tết Nguyên đán',
    '2027-04-16':'Giỗ Tổ Hùng Vương','2027-04-17':'Giỗ Tổ Hùng Vương','2027-04-18':'Giỗ Tổ Hùng Vương',
    '2027-04-30':'Giải phóng miền Nam & Quốc tế Lao động','2027-05-01':'Quốc tế Lao động','2027-05-02':'Quốc tế Lao động','2027-05-03':'Quốc tế Lao động','2027-05-04':'Nghỉ dưỡng (Refreshment)','2027-05-05':'Nghỉ dưỡng (Refreshment)',
    '2027-09-02':'Quốc khánh','2027-09-03':'Quốc khánh','2027-09-04':'Quốc khánh','2027-09-05':'Quốc khánh',
    '2027-09-23':'Ngày Thu phân (Autumnal Equinox)','2027-11-24':'Ngày Di sản văn hóa VN','2027-12-30':'Nghỉ cuối năm','2027-12-31':'Nghỉ cuối năm'
  };
  // Ngày lễ Nhật Bản (CẦN đối chiếu nguồn chính thức trước khi phát hành)
  // Ngày lễ Nhật Bản 2026–2027 (theo luật 国民の祝日; xuân/thu phân theo công bố của 国立天文台)
  var JP = {
    '2026-01-01':'元日','2026-01-12':'成人の日','2026-02-11':'建国記念の日','2026-02-23':'天皇誕生日','2026-03-20':'春分の日',
    '2026-04-29':'昭和の日','2026-05-03':'憲法記念日','2026-05-04':'みどりの日','2026-05-05':'こどもの日','2026-05-06':'振替休日',
    '2026-07-20':'海の日','2026-08-11':'山の日','2026-09-21':'敬老の日','2026-09-22':'国民の休日','2026-09-23':'秋分の日',
    '2026-10-12':'スポーツの日','2026-11-03':'文化の日','2026-11-23':'勤労感謝の日',
    '2027-01-01':'元日','2027-01-11':'成人の日','2027-02-11':'建国記念の日','2027-02-23':'天皇誕生日','2027-03-21':'春分の日','2027-03-22':'振替休日',
    '2027-04-29':'昭和の日','2027-05-03':'憲法記念日','2027-05-04':'みどりの日','2027-05-05':'こどもの日','2027-07-19':'海の日',
    '2027-08-11':'山の日','2027-09-20':'敬老の日','2027-09-23':'秋分の日','2027-10-11':'スポーツの日','2027-11-03':'文化の日','2027-11-23':'勤労感謝の日'
  };
  // Ngày đặc biệt (dự kiến/ghi chú trong lịch công ty): hiện như sự kiện, không tô ô
  // Màu theo chú thích: tím = ngày thành lập SNES/SESV, xanh lá = ngày thành lập SHARP, xanh dương = trở thành công ty 100% vốn Sharp
  var SPECIAL = {
    '2026-03-12':{t:'Thành lập SNES',c:'#D9CCF0',k:'#5B3E96'},'2026-09-15':{t:'Thành lập SHARP',c:'#D4EDA0',k:'#4F7A12'},
    '2027-03-12':{t:'Thành lập SESV',c:'#D9CCF0',k:'#5B3E96'},'2027-05-28':{t:'Kỷ niệm 100% vốn Sharp',c:'#A9CCEB',k:'#1F4E79'},'2027-09-15':{t:'Thành lập SHARP',c:'#D4EDA0',k:'#4F7A12'}
  };
  var DEFAULT_LAYERS = { co: true, lv: true, jp: false, lu: false, tr: true, ev: true };
  var COLOR = { co: '#FCDCDC', lv: '#E3E0E0', jp: '#D3EFDC' };
  var state = {
    y: new Date().getFullYear(), m: new Date().getMonth(), sel: null, tab: 'leave', leaveType: 'paid', leavePart: 'full',
    layers: DEFAULT_LAYERS, order: ['co', 'lv', 'tr', 'ev', 'jp', 'lu'], data: load(DATA, { leaves: [], events: [], trips: [] })
  };
  // Bật/tắt và thứ tự lớp lịch chỉnh ở tab Thêm → Hiển thị lịch (salesHub.settings.calLayers)
  function readLayers() {
    var arr = null;
    try { arr = (JSON.parse(localStorage.getItem('salesHub.settings')) || {}).calLayers; } catch (e) { }
    if (Array.isArray(arr) && arr.length) {
      var o = {}; arr.forEach(function (l) { o[l.id] = !!l.on; });
      state.layers = Object.assign({}, DEFAULT_LAYERS, o);
      state.order = arr.map(function (l) { return l.id; }).concat(['co', 'lv', 'tr', 'ev', 'jp', 'lu']).filter(function (x, i, a) { return a.indexOf(x) === i; });
    } else { state.layers = load(KEY, DEFAULT_LAYERS); }
  }
  function lvBg(l) {
    return l.part === 'full' ? COLOR.lv : l.part === 'am'
      ? 'linear-gradient(to bottom right,' + COLOR.lv + ' 50%,transparent 50.5%)'
      : 'linear-gradient(to top left,' + COLOR.lv + ' 50%,transparent 50.5%)';
  }
  function load(k, d) { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k)) || {}); } catch (e) { return d; } }
  function save() { localStorage.setItem(DATA, JSON.stringify(state.data)); }
  function iso(y, m, d) { return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
  function isWE(dt) { var w = dt.getDay(); return w === 0 || w === 6; }
  function dayOf(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function ymd(dt) { return iso(dt.getFullYear(), dt.getMonth(), dt.getDate()); }
  // Chuyến công tác: lấy từ module Công tác (SalesHub.trips) nếu có, nếu không thì dùng kho tạm của Lịch
  function allTrips() { var m = window.SalesHub && window.SalesHub.trips; return (m && m.list) ? m.list() : state.data.trips; }
  function inTrip(s) { return allTrips().find(function (t) { return s >= t.start && s <= t.end; }); }

  function leaveOn(s) { return state.data.leaves.filter(function (l) { return l.date === s; }); }

  function render() {
    readLayers();
    document.getElementById('monthLabel').textContent = 'Tháng ' + (state.m + 1) + '/' + state.y;
    var first = new Date(state.y, state.m, 1), off = (first.getDay() + 6) % 7, html = '';
    for (var w = 0; w < 6; w++) {
      var cells = '';
      for (var i = 0; i < 7; i++) {
        var dt = new Date(state.y, state.m, 1 - off + w * 7 + i), s = ymd(dt), inM = dt.getMonth() === state.m;
        var tiers = [], tag = '', cls = 'd' + (inM ? '' : ' o') + (isWE(dt) ? ' we' : '') + (state.sel === s ? ' sel' : '');
        if (s === ymd(new Date())) cls += ' today';
        var lv = leaveOn(s);
        state.order.forEach(function (id) {
          if (!state.layers[id]) return;
          if (id === 'co' && COMPANY[s]) tiers.push(COLOR.co);
          if (id === 'lv' && lv.length) tiers.push(lvBg(lv[0]));
          if (id === 'jp' && JP[s]) tiers.push(COLOR.jp);
        });
        if (SPECIAL[s] && state.layers.ev) tiers.push(SPECIAL[s].c);
        var lu = state.layers.lu ? lunarTag(dt) : '';
        if (state.layers.ev) {
          var evs = state.data.events.filter(function (e) { return e.date === s; });
          if (evs.length) tag = '<div class="tag" style="color:#8A5A00">📌 ' + esc(evs[0].title) + '</div>';
          else if (SPECIAL[s]) tag = '<div class="tag" style="color:' + SPECIAL[s].k + '">' + esc(SPECIAL[s].t) + '</div>';
        }
        if (!tag && state.layers.co && COMPANY[s]) tag = '<div class="tag" style="color:#C62828">' + esc(COMPANY[s]) + '</div>';
        if (!tag && state.layers.jp && JP[s]) tag = '<div class="tag" style="color:#2E7D4F">' + esc(JP[s]) + '</div>';
        var tierHtml = tiers.length ? '<div class="tiers">' + tiers.map(function (b) { return '<i style="background:' + b + '"></i>'; }).join('') + '</div>' : '';
        cells += '<div class="' + cls + '" data-s="' + s + '">' + tierHtml + '<b>' + dt.getDate() + '</b>' + lu + tag + '</div>';
      }
      var bar = '';
      var tr = state.layers.tr ? tripBar(w, off) : '';
      html += '<div class="wk">' + cells + tr + '</div>';
    }
    document.getElementById('grid').innerHTML = html;
    renderStats();
  }
  function lunarTag(dt) {
    var L = LUNAR(dt.getDate(), dt.getMonth() + 1, dt.getFullYear());
    return (L.d === 1 || L.d === 15) ? '<s class="r">' + (L.d === 15 ? 'Rằm' : L.d + '/' + L.m) + '</s>' : '<s>' + L.d + '</s>';
  }
  function tripBar(w, off) {
    var out = '';
    allTrips().forEach(function (t) {
      var ws = ymd(new Date(state.y, state.m, 1 - off + w * 7)), we = ymd(new Date(state.y, state.m, 1 - off + w * 7 + 6));
      if (t.end < ws || t.start > we) return;
      var a = t.start > ws ? dayOf(t.start) : dayOf(ws), b = t.end < we ? dayOf(t.end) : dayOf(we);
      var c0 = (a - dayOf(ws)) / 864e5, c1 = (b - dayOf(ws)) / 864e5;
      out += '<div class="bar" style="left:calc(100%/7*' + c0 + ' + 3px);width:calc(100%/7*' + (c1 - c0 + 1) + ' - 6px)">✈ ' + esc(t.name) + '</div>';
    });
    return out;
  }
  // Thiếu chấm công: nghỉ (ngày làm việc, không phải ngày nghỉ công ty) + ngày công tác (ngày làm việc)
  function renderStats() {
    var days = new Date(state.y, state.m + 1, 0).getDate(), paid = 0, unpaid = 0, paidRows = [], unpaidRows = [], tripDays = 0, tripRows = {};
    for (var d = 1; d <= days; d++) {
      var dt = new Date(state.y, state.m, d), s = ymd(dt);
      if (isWE(dt) || COMPANY[s]) continue;
      leaveOn(s).forEach(function (l) {
        var v = l.part === 'full' ? 1 : 0.5;
        if (l.type === 'paid') { paid += v; paidRows.push([s, l.part, v]); } else { unpaid += v; unpaidRows.push([s, l.part, v]); }
      });
      var t = inTrip(s);
      if (t) { tripDays += 1; tripRows[t.id] = tripRows[t.id] || { t: t, n: 0 }; tripRows[t.id].n += 1; }
    }
    var total = paid + unpaid + tripDays;
    document.getElementById('missingTotal').innerHTML = fmt(total) + '<small style="font-size:13px;opacity:.9"> ngày</small>';
    var rows = '';
    rows += row('🌿', '#2E9E5B', 'Nghỉ có phép', fmt(paid), paidRows.map(sub));
    rows += row('☕', '#F08A3C', 'Nghỉ không phép', fmt(unpaid), unpaidRows.map(sub));
    rows += row('✈', '#1E88E5', 'Công tác', fmt(tripDays), Object.keys(tripRows).map(function (k) { var r = tripRows[k]; return '<div class="sr sub"><span></span><span>' + fmtD(r.t.start).slice(0, 5) + ' – ' + fmtD(r.t.end).slice(0, 5) + ' · ' + esc(r.t.name) + '</span><em>' + r.n + '</em></div>'; }));
    document.getElementById('missingRows').innerHTML = rows;
    var oth = '';
    var co = [], ev = [];
    Object.keys(COMPANY).forEach(function (k) { if (k.slice(0, 7) === iso(state.y, state.m, 1).slice(0, 7)) co.push(k); });
    oth += row('🏢', '#E5484D', 'Nghỉ công ty', String(co.length), co.map(function (k) { return '<div class="sr sub"><span></span><span>' + k.slice(8) + '/' + (state.m + 1) + ' · ' + COMPANY[k] + '</span><em></em></div>'; }));
    var evs = state.data.events.filter(function (e) { return e.date.slice(0, 7) === iso(state.y, state.m, 1).slice(0, 7); });
    var spec = Object.keys(SPECIAL).filter(function (k) { return k.slice(0, 7) === iso(state.y, state.m, 1).slice(0, 7); });
    spec.forEach(function (k) { evs.push({ date: k, title: SPECIAL[k].t }); });
    oth += row('📌', '#E0A100', 'Sự kiện', String(evs.length), evs.map(function (e) { return '<div class="sr sub"><span></span><span>' + e.date.slice(8) + '/' + (state.m + 1) + ' · ' + esc(e.title) + '</span><em></em></div>'; }));
    document.getElementById('otherRows').innerHTML = oth;
  }
  function sub(r) { return '<div class="sr sub"><span></span><span>' + (r[1] === 'full' || r[1] === undefined ? '' : r[1] === 'am' ? 'buổi sáng · ' : 'buổi chiều · ') + r[0].slice(8) + '/' + (state.m + 1) + '</span><em>' + fmt(r[2]) + '</em></div>'; }
  function row(ic, c, label, val, subs) {
    return '<div class="sr"><span style="width:24px;height:24px;border-radius:7px;background:' + c + ';color:#fff;display:grid;place-items:center;font-size:13px">' + ic + '</span><div>' + label + '</div><em>' + val + '</em></div>' + subs.join('');
  }
  function fmt(n) { return String(n).replace('.', ','); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }


  // ---- thông tin ngày (chạm) ----
  var WD = ['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'];
  function openInfo(s) {
    var p = s.split('-'), dt = dayOf(s), L = LUNAR(dt.getDate(), dt.getMonth() + 1, dt.getFullYear());
    var rows = [];
    rows.push(['☾', 'Âm lịch: ' + L.d + '/' + L.m + (L.leap ? ' (nhuận)' : '') + (L.d === 1 ? ' · mùng 1' : L.d === 15 ? ' · rằm' : '')]);
    if (COMPANY[s]) rows.push(['🏢', 'Ngày nghỉ công ty: ' + COMPANY[s]]);
    if (JP[s]) rows.push(['🇯🇵', 'Lễ Nhật: ' + JP[s]]);
    if (SPECIAL[s]) rows.push(['📌', SPECIAL[s].t]);
    leaveOn(s).forEach(function (l) {
      rows.push(['🌿', 'Nghỉ ' + (l.type === 'paid' ? 'có phép' : 'không phép') + ' · ' + (l.part === 'full' ? 'cả ngày' : l.part === 'am' ? 'buổi sáng' : 'buổi chiều') + (l.note ? ' · ' + esc(l.note) : ''), 'lv:' + l.id]);
    });
    state.data.events.filter(function (e) { return e.date === s; }).forEach(function (e) {
      rows.push(['📌', esc(e.title) + (e.start ? ' · ' + e.start + '–' + e.end : '') + (e.loc ? ' · ' + esc(e.loc) : '') + (e.gcalId ? ' · <span style="color:#1E88E5">Google ✓</span>' : ''), 'ev:' + e.id]);
    });
    var t = inTrip(s);
    if (t) rows.push(['✈', 'Công tác: ' + esc(t.name)]);
    var el = document.getElementById('info');
    el.className = 'dlg pop';
    state.sel = s; render();
    el.innerHTML = '<h2>' + WD[dt.getDay()] + ', ' + p[2] + '/' + p[1] + '/' + p[0] + '</h2>' +
      rows.map(function (r) { return '<div class="ir' + (r[2] ? ' x' : '') + '"><span>' + r[0] + '</span><div>' + r[1] + '</div>' + (r[2] ? '<button class="del" data-del="' + r[2] + '" aria-label="Xóa">✕</button>' : '') + '</div>'; }).join('') +
      '<button class="save pop-add" id="infoAdd">+ Thêm sự kiện</button>';
    document.getElementById('infoAdd').onclick = function () { el.hidden = true; openDlg(s); };
    el.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.del.split(':');
        if (!confirm(k[0] === 'lv' ? 'Xóa ngày nghỉ này?' : 'Xóa sự kiện này?')) return;
        if (k[0] === 'lv') state.data.leaves = state.data.leaves.filter(function (x) { return x.id !== k[1]; });
        else state.data.events = state.data.events.filter(function (x) { return x.id !== k[1]; });
        save(); openInfo(s);
      };
    });
    var ov = document.getElementById('ov'); ov.className = 'ov light'; ov.hidden = false; el.hidden = false;
  }

  // ---- dialog ----
  function openDlg(s) {
    state.sel = s; var p = s.split('-');
    document.getElementById('dlgTitle').textContent = 'Ngày ' + p[2] + '/' + p[1] + '/' + p[0];
    document.getElementById('evDate').value = s; document.getElementById('lvStart').value = s; document.getElementById('lvEnd').value = s; document.getElementById('trStart').value = s; document.getElementById('trEnd').value = s;
    setTab('leave'); document.getElementById('ov').className = 'ov'; document.getElementById('ov').hidden = false; document.getElementById('dlg').hidden = false;
    render();
  }
  function closeDlg() { document.getElementById('ov').hidden = true; document.getElementById('dlg').hidden = true; var inf = document.getElementById('info'); if (inf) inf.hidden = true; state.sel = null; render(); }
  function setTab(t) {
    state.tab = t;
    document.querySelectorAll('#calTabs span').forEach(function (el) { el.classList.toggle('on', el.dataset.tab === t); });
    document.getElementById('formLeave').hidden = t !== 'leave';
    document.getElementById('formEvent').hidden = t !== 'event';
    document.getElementById('formTrip').hidden = t !== 'trip';
    document.getElementById('save').hidden = t === 'trip';
  }
  function seg(id, key) {
    document.querySelectorAll('#' + id + ' span').forEach(function (el) {
      el.addEventListener('click', function () {
        state[key] = el.dataset.v;
        document.querySelectorAll('#' + id + ' span').forEach(function (x) { x.classList.toggle('on', x === el); });
      });
    });
  }
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function saveForm() {
    var s = state.sel;
    if (state.tab === 'leave') {
      // Nghỉ nhiều ngày: tạo một dòng cho mỗi ngày làm việc trong khoảng (bỏ T7, CN, ngày nghỉ công ty)
      var a = document.getElementById('lvStart').value || s, b = document.getElementById('lvEnd').value || a;
      if (b < a) return alert('Ngày kết thúc phải sau ngày bắt đầu');
      var note = document.getElementById('leaveNote').value, n = 0;
      for (var d = dayOf(a); ymd(d) <= b && n < 60; d.setDate(d.getDate() + 1)) {
        var k = ymd(d);
        if (a !== b && (isWE(d) || COMPANY[k])) continue;
        state.data.leaves = state.data.leaves.filter(function (x) { return x.date !== k; });
        state.data.leaves.push({ id: uid(), date: k, type: state.leaveType, part: state.leavePart, note: note }); n++;
      }
      document.getElementById('leaveNote').value = '';
    } else if (state.tab === 'event') {
      var title = document.getElementById('evTitle').value.trim(); if (!title) return alert('Nhập tên sự kiện');
      var ev = { id: uid(), date: document.getElementById('evDate').value, title: title,
        start: document.getElementById('evStart').value, end: document.getElementById('evEnd').value, loc: document.getElementById('evLoc').value };
      state.data.events.push(ev);
      document.getElementById('evTitle').value = ''; document.getElementById('evLoc').value = '';
      if (document.getElementById('evG').checked && window.SalesHub && SalesHub.gcal) {
        SalesHub.gcal.upsertEvent(ev).then(function (id) { ev.gcalId = id; save(); render(); SalesHub.toast('Đã thêm vào Google Calendar'); })
          .catch(function (e) { SalesHub.toast('Chưa thêm được vào Google Calendar: ' + e.message); });
      }
    } else {
      var name = document.getElementById('trName').value.trim(), a = document.getElementById('trStart').value, b = document.getElementById('trEnd').value;
      if (!name || !a || !b || b < a) return alert('Nhập tên và khoảng ngày hợp lệ');
      var m = window.SalesHub && window.SalesHub.trips;
      if (m && m.add) m.add({ name: name, start: a, end: b }); else state.data.trips.push({ id: uid(), name: name, start: a, end: b });
    }
    save(); closeDlg();
  }

  var wired = false;
  function mount(host) {
    if (!host.querySelector("#calRoot")) host.innerHTML = MARKUP;
    if (!wired) { wire(); wired = true; }
    render();
  }
  function wire() {
    var ft = document.getElementById('formTrip');
    if (ft && !document.getElementById('tripManual')) {
      var bx = document.createElement('div'); bx.className = 'trip-btns';
      bx.innerHTML = '<button class="save" id="tripManual">Tạo chuyến thủ công</button><button class="save ghost" id="tripAI">📷 Tạo chuyến từ ảnh (AI)</button>';
      ft.appendChild(bx);
      document.getElementById('tripManual').onclick = function () { saveForm(); };
      document.getElementById('tripAI').onclick = function () {
        var m = window.SalesHub && window.SalesHub.trips;
        closeDlg();
        if (m && m.openCreate) m.openCreate(); else alert('Tạo chuyến từ ảnh sẽ có sau khi module Công tác được tải.');
      };
    }
    if (!document.getElementById('info')) {
      var inf = document.createElement('div'); inf.id = 'info'; inf.className = 'dlg'; inf.hidden = true;
      document.getElementById('calRoot').appendChild(inf);
    }
  document.getElementById('prev').onclick = function () { state.m--; if (state.m < 0) { state.m = 11; state.y--; } render(); };
  document.getElementById('next').onclick = function () { state.m++; if (state.m > 11) { state.m = 0; state.y++; } render(); };
  document.getElementById('today').onclick = function () { var t = new Date(); state.y = t.getFullYear(); state.m = t.getMonth(); render(); };
  var fab = document.getElementById('fab'); if (fab) fab.onclick = function () { openDlg(ymd(new Date())); };
  document.getElementById('ov').onclick = closeDlg;
  document.getElementById('save').onclick = saveForm;
  document.getElementById('calTabs').addEventListener('click', function (e) { if (e.target.dataset.tab) setTab(e.target.dataset.tab); });
  seg('leaveType', 'leaveType'); seg('leavePart', 'leavePart');
  document.getElementById('grid').addEventListener('click', function (e) {
    var d = e.target.closest('.d'); if (d && !longFired) openInfo(d.dataset.s);
  });
  var grid = document.getElementById('grid'), pressTimer = null, longFired = false, pressCell = null;
  grid.addEventListener('pointerdown', function (e) {
    var d = e.target.closest('.d'); if (!d) return;
    longFired = false; pressCell = d;
    pressTimer = setTimeout(function () { longFired = true; openDlg(d.dataset.s); }, 500);
  });
  ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(function (ev) {
    grid.addEventListener(ev, function () { clearTimeout(pressTimer); });
  });
  grid.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  function goTo(s) { var p = s.split('-'); state.y = +p[0]; state.m = +p[1] - 1; render(); openInfo(s); }
  // Tìm kiếm trong Lịch: ngày nghỉ, sự kiện, ngày nghỉ công ty, lễ Nhật, chuyến công tác
  function search(q) {
    var SH = window.SalesHub, out = [];
    state.data.events.forEach(function (e) { if (SH.match(q, [e.title, e.loc])) out.push({ ic: '📌', title: e.title, sub: fmtD(e.date) + (e.loc ? ' · ' + e.loc : ''), d: e.date }); });
    state.data.leaves.forEach(function (l) { var t = 'Nghỉ ' + (l.type === 'paid' ? 'có phép' : 'không phép'); if (SH.match(q, [t, l.note, 'nghi'])) out.push({ ic: '🌿', title: t + (l.note ? ' · ' + l.note : ''), sub: fmtD(l.date), d: l.date }); });
    Object.keys(COMPANY).forEach(function (k) { if (SH.match(q, [COMPANY[k]])) out.push({ ic: '🏢', title: COMPANY[k], sub: fmtD(k), d: k }); });
    Object.keys(JP).forEach(function (k) { if (SH.match(q, [JP[k], 'nhat', 'japan'])) out.push({ ic: '🇯🇵', title: JP[k], sub: fmtD(k), d: k }); });
    Object.keys(SPECIAL).forEach(function (k) { if (SH.match(q, [SPECIAL[k].t])) out.push({ ic: '⭐', title: SPECIAL[k].t, sub: fmtD(k), d: k }); });
    allTrips().forEach(function (t) { if (SH.match(q, [t.name])) out.push({ ic: '✈', title: t.name, sub: fmtD(t.start) + ' – ' + fmtD(t.end), d: t.start }); });
    out.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    return out.map(function (r) { r.go = function () { goTo(r.d); }; return r; });
  }
  function fmtD(s) { var p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  window.SalesHub = window.SalesHub || {};
  window.SalesHub.search = window.SalesHub.search || {};
  window.SalesHub.search.calendar = search;
  window.SalesHub.calendar = window.SalesHubCalendar = { mount: mount, state: state, save: save, render: render, openDlg: openDlg, goTo: goTo };
})();
