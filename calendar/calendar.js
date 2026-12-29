// MeishiDesk — tab Lịch (dữ liệu lưu trên máy; sao lưu qua gói dữ liệu ở Cài đặt)
(function () {
  'use strict';
  var MARKUP = "<div id=\"calRoot\"><div class=\"main\">\n    <div class=\"fbar\">\n      <div class=\"mwrap\"><button class=\"mar l\" id=\"prev\" aria-label=\"prev\"><svg viewBox=\"0 0 24 24\"><path d=\"M15 5l-7 7 7 7\"/></svg></button><button class=\"mpill\" id=\"monthLabel\"></button><button class=\"mar r\" id=\"next\" aria-label=\"next\"><svg viewBox=\"0 0 24 24\"><path d=\"M9 5l7 7-7 7\"/></svg></button></div>\n      <button class=\"tdy\" id=\"today\"><svg viewBox=\"0 0 24 24\"><path d=\"M3 12a9 9 0 1 0 3-6.7\"/><path d=\"M3 4v5h5\"/></svg></button>\n      <button class=\"tdy\" id=\"yrBtn\"><svg viewBox=\"0 0 24 24\"><path d=\"M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z\"/></svg></button>\n      <div class=\"lgd\" id=\"lgd\"></div>\n    </div>\n    <div id=\"gcTop\"></div><div id=\"bdTop\"></div><div class=\"cal\">\n      <div class=\"dow\"><span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span></div>\n      <div id=\"grid\"></div>\n    </div><div id=\"yearGrid\" hidden></div>\n    <section class=\"st\">\n      <div class=\"sth\"><b>Ngày cần khai chấm công</b><em id=\"missingTotal\"></em></div>\n      <div id=\"missingRows\"></div>\n      <div class=\"note\">Chỉ tính ngày làm việc, đã trừ T7, CN và ngày nghỉ công ty.</div>\n    </section>\n    <section class=\"st\" style=\"margin-top:10px\">\n      <div class=\"sth\"><b>Khác</b></div>\n      <div id=\"otherRows\"></div>\n      <div class=\"note\">Không tính vào Ngày cần khai chấm công.</div>\n    </section>\n  </div><div class=\"ov\" id=\"ov\" hidden></div>\n<div class=\"dlg\" id=\"dlg\" hidden>\n  <div class=\"grab\"></div>\n  <h2 id=\"dlgTitle\"></h2>\n  <div class=\"seg\" id=\"calTabs\">\n    <span data-tab=\"event\">Sự kiện</span><span data-tab=\"trip\">Công tác</span><span data-tab=\"leave\" class=\"on\">Ngày nghỉ</span>\n  </div>\n  <div id=\"formLeave\">\n    <div class=\"fl\"><label>Loại</label>\n      <div class=\"seg sm\" id=\"leaveType\"><span data-v=\"paid\" class=\"on\">Có phép</span><span data-v=\"unpaid\">Không phép</span></div></div>\n    <div class=\"fl\"><label>Từ – Đến</label><div class=\"row2\"><input type=\"date\" class=\"inp\" id=\"lvStart\"><input type=\"date\" class=\"inp\" id=\"lvEnd\"></div></div>\n    <div class=\"fl\"><label>Thời gian</label>\n      <div class=\"seg sm\" id=\"leavePart\"><span data-v=\"full\" class=\"on\">Cả ngày</span><span data-v=\"am\">Sáng</span><span data-v=\"pm\">Chiều</span></div></div>\n    <textarea class=\"inp nt\" id=\"leaveNote\" placeholder=\"Ghi chú (lý do, người duyệt...)\"></textarea>\n  </div>\n  <div id=\"formEvent\" hidden></div>\n  <div id=\"formTrip\" hidden>\n\n    <div class=\"fl\"><label>Tên</label><input class=\"inp\" id=\"trName\" placeholder=\"Khảo sát nhà máy A HN-HCM\"></div>\n    <div class=\"fl\"><label>Từ – Đến</label><div class=\"row2\"><input type=\"date\" class=\"inp\" id=\"trStart\"><input type=\"date\" class=\"inp\" id=\"trEnd\"></div></div>\n  </div>\n  <button class=\"save\" id=\"save\">✓ Lưu</button>\n</div>\n\n</div>";
  var KEY = 'calLayers', DATA = 'calData';
  // Lịch nghỉ công ty gắn sẵn 2026, 2027 (Kevin 24/12: tạm giữ). Nhập lịch từ file thì năm đó thay hẳn.
  var CO_BASE = {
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
  // Lịch nghỉ tạo từ file (⚙ → Lịch làm việc công ty): { '2028': { '2028-01-01': 'Tết Dương lịch', ... } }. 
  var HOL_KEY = 'saleshub.cal.holidays', COMPANY = {};
  function holidays() { var o = jl(HOL_KEY, null); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  function loadCompany() {
    var o = holidays(), out = {};
    Object.keys(CO_BASE).forEach(function (k) { if (!o[k.slice(0, 4)]) out[k] = CO_BASE[k]; });
    Object.keys(o).forEach(function (y) { Object.keys(o[y] || {}).forEach(function (k) { out[k] = o[y][k]; }); });
    COMPANY = out;
  }
  loadCompany();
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
  // Ngày riêng của công ty (thành lập, kỷ niệm...): sửa trong ⚙ → Lịch làm việc công ty. Lặp lại hằng năm.
  var CD_KEY = 'saleshub.cal.companyDays', BD_KEY = 'saleshub.cal.birthdays', BDR_KEY = 'saleshub.cal.bdRemind', BDG_KEY = 'saleshub.cal.bdGroups';
  var CD_DEFAULT = [
    { id: 'c1', m: 3, d: 12, vi: 'Thành lập SESV', en: 'SESV founded', ja: 'SESV設立', c: '#D9CCF0', k: '#5B3E96' },
    { id: 'c2', m: 5, d: 28, vi: 'Chuyển đổi thành công ty 100% vốn Sharp JP', en: 'Became wholly owned by Sharp JP', ja: 'Sharp JP 100%出資会社へ移行', c: '#A9CCEB', k: '#1F4E79' },
    { id: 'c3', m: 9, d: 15, vi: 'Thành lập SHARP JP', en: 'SHARP JP founded', ja: 'SHARP JP創業', c: '#D4EDA0', k: '#4F7A12' }
  ];
  // Tên ngày riêng theo ngôn ngữ app; mục mặc định chưa có tiếng Nhật thì lấy từ bản gốc
  function cdName(x, lg) {
    var d = CD_DEFAULT.filter(function (o) { return o.id === x.id && o.vi === x.vi; })[0];
    if (lg === 'ja') return x.ja || (d && d.ja) || x.en || x.vi;
    if (lg === 'en') return x.en === 'Became 100% Sharp JP-owned company' ? d && d.en || x.en : x.en || x.vi;
    return x.vi || x.en;
  }
  function jl(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function companyDays() { var a = jl(CD_KEY, null); return Array.isArray(a) ? a : CD_DEFAULT; }
  function isBaseDay(x) { return CD_DEFAULT.some(function (o) { return o.id === x.id && o.vi === x.vi; }); }
  function birthdays() { var a = jl(BD_KEY, []); return Array.isArray(a) ? a : []; }
  // Nhóm sinh nhật (Kevin 24/12). Người chưa có nhóm là danh sách cũ "Sinh nhật thành viên" nên tính là đồng nghiệp.
  var BD_G = [{ id: 'fam', vi: 'Người thân', en: 'Family', ja: '家族' }, { id: 'fri', vi: 'Bạn bè', en: 'Friends', ja: '友人' }, { id: 'col', vi: 'Đồng nghiệp', en: 'Colleagues', ja: '同僚' }];
  function bdG(b) { return b.g === 'fam' || b.g === 'fri' ? b.g : 'col'; }
  // Báo trước của từng nhóm = số phút (0 = đúng ngày, -1 = không báo); gg = có gửi lên Google Calendar
  function bdSet() {
    var o = jl(BDG_KEY, null) || {}, v = jl(BDR_KEY, 1), d = typeof v !== 'number' ? 1440 : v < 0 ? -1 : v * 1440, r = { gg: !!o.gg };
    BD_G.forEach(function (g) { r[g.id] = typeof o[g.id] === 'number' ? o[g.id] : d; });
    return r;
  }
  // Bản sao thứ hai của sinh nhật và ngày riêng công ty trong IndexedDB: bản chính (localStorage) mất hoặc hỏng thì lấy lại từ đây
  function calDb(mode, fn) {
    return new Promise(function (res) {
      try {
        var q = indexedDB.open('sh-cal', 1);
        q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
        q.onerror = function () { res(); };
        q.onsuccess = function () {
          var db = q.result, tx = db.transaction('kv', mode), r = fn(tx.objectStore('kv'));
          tx.oncomplete = function () { db.close(); res(r && r.result); };
          tx.onerror = tx.onabort = function () { db.close(); res(); };
        };
      } catch (e) { res(); }
    });
  }
  function keep(k, v) {
    var ok = true;
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { ok = false; window.SalesHub.toast(T('Chưa lưu được: bộ nhớ của app đã đầy', 'Not saved: app storage is full', '保存できません：容量不足です')); }
    calDb('readwrite', function (st) { st.put(v, k); });
    return ok;
  }
  function healLists() {
    [CD_KEY, BD_KEY, BDR_KEY, BDG_KEY, HOL_KEY].forEach(function (k) {
      var v = jl(k, null);
      if (v !== null) { calDb('readwrite', function (st) { st.put(v, k); }); return; }
      calDb('readonly', function (st) { return st.get(k); }).then(function (b) {
        if (b == null || jl(k, null) !== null) return;
        try { localStorage.setItem(k, JSON.stringify(b)); } catch (e) { return; }
        render();
      });
    });
  }
  function p2(n) { return String(n).padStart(2, '0'); }
  function special(s) {
    var m = +s.slice(5, 7), d = +s.slice(8, 10), r = null;
    companyDays().forEach(function (x) { if (!r && x.m === m && x.d === d) r = { t: cdName(x, LG()), c: x.c || '#D9CCF0', k: x.k || '#5B3E96' }; });
    return r;
  }
  function bdOn(s) { var m = +s.slice(5, 7), d = +s.slice(8, 10); return birthdays().filter(function (b) { return b.m === m && b.d === d; }); }
  // ---- ngôn ngữ: Việt / Anh / Nhật ----
  function T(vi, en, ja) { return window.SalesHub.t('', vi, en, ja); }
  function LG() { var h = window.SalesHub; return h && h.lang ? h.lang() : 'vi'; }
  var COMPANY_EN = { 'Tết Dương lịch': 'New Year’s Day', 'Tết Nguyên đán': 'Lunar New Year (Tet)', 'Giỗ Tổ Hùng Vương': "Hung Kings' Day", 'Giải phóng miền Nam & Quốc tế Lao động': 'Reunification Day & Labour Day', 'Quốc tế Lao động': 'Labour Day', 'Nghỉ dưỡng (Refreshment)': 'Refreshment holiday', 'Quốc khánh': 'National Day', 'Nghỉ cuối năm': 'Year-end holiday', 'Ngày Di sản văn hóa VN': 'Vietnam Cultural Heritage Day', 'Ngày Thu phân (Autumnal Equinox)': 'Autumnal Equinox Day' };
  var COMPANY_JA = { 'Tết Dương lịch': '元日', 'Tết Nguyên đán': '旧正月（テト）', 'Giỗ Tổ Hùng Vương': 'フン王の命日', 'Giải phóng miền Nam & Quốc tế Lao động': '南部解放記念日・メーデー', 'Quốc tế Lao động': 'メーデー', 'Nghỉ dưỡng (Refreshment)': 'リフレッシュ休暇', 'Quốc khánh': '国慶節', 'Nghỉ cuối năm': '年末休暇', 'Ngày Di sản văn hóa VN': 'ベトナム文化遺産の日', 'Ngày Thu phân (Autumnal Equinox)': '秋分の日' };
  function coName(s) { var v = COMPANY[s], l = LG(); return l === 'vi' ? v : l === 'ja' ? (COMPANY_JA[v] || COMPANY_EN[v] || v) : (COMPANY_EN[v] || v); }
  function jx(x) { return '<span lang="ja">' + esc(x) + '</span>'; }
  // 六曜 (theo 旧暦 giờ Nhật: (tháng + ngày) chia 6), 二十四節気, 節分, 彼岸
  var RK = ['大安', '赤口', '先勝', '友引', '先負', '仏滅'];
  var RK_INFO = [
    ['Taian', 'たいあん', 'Tốt cả ngày', 'Lucky all day', '終日吉'],
    ['Shakkō', 'しゃっこう', 'Xấu, chỉ tốt quanh giờ Ngọ (11h–13h)', 'Unlucky, except around noon', '正午のみ吉、他は凶'],
    ['Senshō', 'せんしょう', 'Sáng tốt, chiều xấu', 'Good in the morning, bad in the afternoon', '午前は吉、午後は凶'],
    ['Tomobiki', 'ともびき', 'Tốt, trừ buổi trưa; tránh đám tang', 'Good, except at noon; avoid funerals', '昼は凶、他は吉（葬儀は避ける）'],
    ['Senbu', 'せんぶ', 'Sáng xấu, chiều tốt', 'Bad in the morning, good in the afternoon', '午前は凶、午後は吉'],
    ['Butsumetsu', 'ぶつめつ', 'Xấu cả ngày', 'Unlucky all day', '終日凶']
  ];
  var SEK_JA = ['春分', '清明', '穀雨', '立夏', '小満', '芒種', '夏至', '小暑', '大暑', '立秋', '処暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒', '立春', '雨水', '啓蟄'];
  var SEK_VI = ['Xuân phân', 'Thanh minh', 'Cốc vũ', 'Lập hạ', 'Tiểu mãn', 'Mang chủng', 'Hạ chí', 'Tiểu thử', 'Đại thử', 'Lập thu', 'Xử thử', 'Bạch lộ', 'Thu phân', 'Hàn lộ', 'Sương giáng', 'Lập đông', 'Tiểu tuyết', 'Đại tuyết', 'Đông chí', 'Tiểu hàn', 'Đại hàn', 'Lập xuân', 'Vũ thủy', 'Kinh trập'];
  var SEK_EN = ['Spring Equinox', 'Pure Brightness', 'Grain Rain', 'Start of Summer', 'Grain Buds', 'Grain in Ear', 'Summer Solstice', 'Minor Heat', 'Major Heat', 'Start of Autumn', 'End of Heat', 'White Dew', 'Autumn Equinox', 'Cold Dew', 'Frost Descent', 'Start of Winter', 'Minor Snow', 'Major Snow', 'Winter Solstice', 'Minor Cold', 'Major Cold', 'Start of Spring', 'Rain Water', 'Awakening of Insects'];
  var jpCache = {};
  function jpInfo(dt) {
    var y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate(), key = y + '-' + m + '-' + d;
    if (jpCache[key]) return jpCache[key];
    var Lj = LUNAR.jp(d, m, y), o = { rk: (Lj.m + Lj.d) % 6, sek: LUNAR.jp.sekki(d, m, y), set: false, hig: null };
    var n = new Date(y, m - 1, d + 1); o.set = LUNAR.jp.sekki(n.getDate(), n.getMonth() + 1, n.getFullYear()) === 21;
    if (m === 3 || m === 9) {
      for (var k = -3; k <= 3; k++) {
        if (!k) continue;
        var t = new Date(y, m - 1, d + k), q = LUNAR.jp.sekki(t.getDate(), t.getMonth() + 1, t.getFullYear());
        if (q === 0 || q === 12) o.hig = k === 3 ? 'in' : k === -3 ? 'out' : 'mid';
      }
    }
    return (jpCache[key] = o);
  }
  var BDSVG = '<svg viewBox="0 0 24 24"><path d="M4 20.5h16M5 20.5v-7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v7M5 16.3c2.3 0 2.3-1.4 3.5-1.4s1.2 1.4 3.5 1.4 2.3-1.4 3.5-1.4 1.2 1.4 3.5 1.4M8 12.5V9.5M12 12.5V9.5M16 12.5V9.5"/><circle cx="8" cy="7.4" r="1" fill="currentColor"/><circle cx="12" cy="7.4" r="1" fill="currentColor"/><circle cx="16" cy="7.4" r="1" fill="currentColor"/></svg>';

  var DEFAULT_LAYERS = { co: true, lv: true, jp: false, lu: false, tr: true, ev: true, bd: true };
  var COLOR = { co: '#FCDCDC', lv: '#E3E0E0', jp: '#D3EFDC' };
  var state = {
    y: new Date().getFullYear(), m: new Date().getMonth(), sel: null, tab: 'leave', leaveType: 'paid', leavePart: 'full',
    layers: DEFAULT_LAYERS, order: ['co', 'lv', 'tr', 'ev', 'jp', 'lu', 'bd'], data: load(DATA, { leaves: [], events: [], trips: [] })
  };
  // Bật/tắt và thứ tự lớp lịch lưu ở (salesHub.settings.calLayers)
  var LBK = 'saleshub.cal.layers.v2';
  function readLayers() {
    var arr = null;
    try { arr = (JSON.parse(localStorage.getItem('salesHub.settings')) || {}).calLayers; } catch (e) { }
    if (Array.isArray(arr) && arr.length) {
      var o = {}; arr.forEach(function (l) { o[l.id] = !!l.on; });
      state.layers = Object.assign({}, DEFAULT_LAYERS, o);
      state.order = arr.map(function (l) { return l.id; }).concat(['co', 'lv', 'tr', 'ev', 'jp', 'lu', 'bd']).filter(function (x, i, a) { return a.indexOf(x) === i; });
    } else {
      var bk = null; try { bk = JSON.parse(localStorage.getItem(LBK)); } catch (e) { }
      state.layers = bk ? Object.assign({}, DEFAULT_LAYERS, bk) : load(KEY, DEFAULT_LAYERS);
    }
  }
  function lvBg(l) {
    return l.part === 'full' ? COLOR.lv : l.part === 'am'
      ? 'linear-gradient(to bottom right,' + COLOR.lv + ' 50%,transparent 50.5%)'
      : 'linear-gradient(to top left,' + COLOR.lv + ' 50%,transparent 50.5%)';
  }
  function load(k, d) { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k)) || {}); } catch (e) { return d; } }
  function save() { localStorage.setItem(DATA, JSON.stringify(state.data)); }
  function iso(y, m, d) { return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
  // Tuần bắt đầu từ Thứ Hai (mặc định) hoặc Chủ nhật
  var WS_KEY = 'saleshub.cal.weekStart';
  function sunFirst() { return jl(WS_KEY, 1) === 0; }
  function colOf(dt) { return (dt.getDay() + (sunFirst() ? 0 : 6)) % 7; }
  function weekOrder(a) { return sunFirst() ? [a[6]].concat(a.slice(0, 6)) : a; }   // a xếp từ Thứ Hai
  function isWE(dt) { var w = dt.getDay(); return w === 0 || w === 6; }
  function dayOf(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function ymd(dt) { return iso(dt.getFullYear(), dt.getMonth(), dt.getDate()); }
  // Chuyến công tác: lấy từ module Công tác (SalesHub.trips) nếu có, nếu không thì dùng kho tạm của Lịch
  function allTrips() { var m = window.SalesHub && window.SalesHub.trips; return (m && m.list) ? m.list() : state.data.trips; }
  function tripItems(s) { var m = window.SalesHub && window.SalesHub.trips; return (m && m.allItems ? m.allItems() : []).filter(function (i) { return !s || i.date === s; }); }
  function inTrip(s) { return allTrips().find(function (t) { return s >= t.start && s <= t.end; }); }

  function leaveOn(s) { return state.data.leaves.filter(function (l) { return l.date === s; }); }

  function lunarOf(dt) { return (LG() === 'ja' ? LUNAR.jp : LUNAR)(dt.getDate(), dt.getMonth() + 1, dt.getFullYear()); }
  // Chỉ ghi mùng 1 và rằm ngoài lưới; các ngày khác bấm vào mới xem
  function lunarTag(dt) {
    var L = lunarOf(dt); if (L.d !== 1 && L.d !== 15) return '';
    var lg = LG();
    if (lg === 'ja') return '旧' + L.m + '/' + L.d;
    if (L.d === 15) return lg === 'vi' ? 'Rằm' : '15/' + L.m;
    return L.m === 1 && lg === 'vi' ? 'Tết' : '1/' + L.m;
  }
  // Lịch năm: 12 tháng thu nhỏ, chạm một tháng để phóng to
  function drawYear() {
    var lg = LG(), lay = state.layers, today = ymd(new Date()), ev = {}, trips = lay.tr ? allTrips() : [], h = '';
    var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (lay.ev) state.data.events.forEach(function (e) { ev[e.date] = 1; });
    for (var m = 0; m < 12; m++) {
      var off = colOf(new Date(state.y, m, 1)), n = new Date(state.y, m + 1, 0).getDate(), c = '';
      for (var k = 0; k < off; k++) c += '<i class="x"></i>';
      for (var d = 1; d <= n; d++) {
        var s = iso(state.y, m, d), sp = lay.co ? special(s) : null, lv = leaveOn(s), bg = [];
        if (lay.co && COMPANY[s]) bg.push(COLOR.co);
        if (lay.jp && JP[s]) bg.push(COLOR.jp);
        if (lv.length) bg.push(COLOR.lv);
        if (sp) bg.push(sp.c);
        var st = bg.length === 1 ? bg[0] : bg.length ? 'linear-gradient(' + bg.map(function (b, i) { return b + ' ' + 100 * i / bg.length + '% ' + 100 * (i + 1) / bg.length + '%'; }).join(',') + ')' : '';
        var dots = (ev[s] ? '<u class="e"></u>' : '') + (lay.bd && bdOn(s).length ? '<u class="b"></u>' : '') + (trips.some(function (t) { return s >= t.start && s <= t.end; }) ? '<u class="t"></u>' : '');
        c += '<i class="' + (isWE(new Date(state.y, m, d)) ? 'we' : '') + (s === today ? ' td' : '') + '"><q' + (st ? ' style="background:' + st + '"' : '') + '>' + d + '</q>' + (dots ? '<s>' + dots + '</s>' : '') + '</i>';
      }
      var nm = lg === 'ja' ? (m + 1) + '月' : lg === 'en' ? MN[m] : 'Tháng ' + (m + 1);
      var wdh = weekOrder(lg === 'ja' ? ['月', '火', '水', '木', '金', '土', '日'] : lg === 'en' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']).map(function (x, i) { return '<em' + ((sunFirst() ? i % 6 === 0 : i > 4) ? ' class="we"' : '') + '>' + x + '</em>'; }).join('');
      h += '<button class="ym' + (today.slice(0, 7) === iso(state.y, m, 1).slice(0, 7) ? ' cur' : '') + '" data-m="' + m + '"><b>' + nm + '</b><div class="wh">' + wdh + '</div><span>' + c + '</span></button>';
    }
    document.getElementById('yearGrid').innerHTML = h;
  }
  function zoomMonth(btn) {
    var a = btn.getBoundingClientRect(); state.m = +btn.dataset.m; state.yr = false; render();
    var cal = document.querySelector('#calRoot .cal'), b = cal.getBoundingClientRect();
    if (cal.animate) cal.animate([
      { transformOrigin: '0 0', transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + a.width / b.width + ',' + a.height / b.height + ')', opacity: .3 },
      { transformOrigin: '0 0', transform: 'none', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  // Chuyển tháng: cuộn góc giấy. Tháng sau = trang cũ cuốn đi; tháng trước = trang trước lật trở lại.
  var curlStop = null;
  function pageCurl(gEl, oldHtml, dir) {
    if (curlStop) curlStop();
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var W = gEl.offsetWidth, H = gEl.offsetHeight; if (!W || !H) return;
    function layer(cls, inner) { var e = document.createElement('div'); e.className = cls; if (inner) e.innerHTML = inner; return e; }
    var box = layer('curl');
    box.style.cssText = 'left:' + gEl.offsetLeft + 'px;top:' + gEl.offsetTop + 'px;width:' + W + 'px;height:' + H + 'px';
    if (dir < 0) box.appendChild(layer('curl-pg', oldHtml));
    var sheetHtml = dir > 0 ? oldHtml : gEl.innerHTML;
    var shade = layer('curl-pg'), sheet = layer('curl-pg', sheetHtml), lift = layer('curl-lift'), flap = layer('curl-pg'), ghost = layer('curl-ghost', sheetHtml);
    flap.appendChild(ghost); lift.appendChild(flap);
    box.appendChild(shade); box.appendChild(sheet); box.appendChild(lift);
    gEl.parentNode.appendChild(box);
    function poly(q) { return 'polygon(' + q.map(function (v) { return v[0].toFixed(1) + 'px ' + v[1].toFixed(1) + 'px'; }).join(',') + ')'; }
    function clip(e, q) { var c = poly(q); e.style.webkitClipPath = c; e.style.clipPath = c; }
    function frame(p) {
      // nếp gấp chạy từ (xt,0) tới (xb,H), góc dưới bên phải bong ra trước
      var xb = W - p * (W + W * .62), xt = xb + W * .56 * (1 - p), dx = xb - xt, L = Math.hypot(dx, H), nx = H / L, ny = -dx / L;
      function ref(x, y) { var d = (x - xt) * nx + y * ny; return [x - 2 * d * nx, y - 2 * d * ny]; }
      clip(sheet, [[-W, 0], [xt, 0], [xb, H], [-W, H]]);
      clip(shade, [[xt, 0], [2 * W, 0], [2 * W, H], [xb, H]]);
      clip(flap, [[xt, 0], ref(W, 0), ref(W, H), [xb, H]]);
      var ang = Math.atan2(nx, -ny), len = Math.abs(W * Math.sin(ang)) + Math.abs(H * Math.cos(ang));
      var s0 = (xt - W / 2) * nx + (-H / 2) * ny + len / 2, sw = 14 + 36 * Math.sin(Math.PI * p);
      shade.style.background = 'linear-gradient(' + ang + 'rad,transparent ' + s0 + 'px,rgba(40,10,10,.34) ' + s0 + 'px,rgba(40,10,10,0) ' + (s0 + sw) + 'px)';
      var fw = Math.max(1, ((W - xt) + (W - xb)) / 2 * nx), back = ang + Math.PI, b0 = len - s0;
      flap.style.background = 'linear-gradient(' + back + 'rad,#d8cfcc ' + b0 + 'px,#fff ' + (b0 + fw * .12) + 'px,#f4efed ' + (b0 + fw * .55) + 'px,#e2dad7 ' + (b0 + fw) + 'px)';
      var k = 2 * xt * nx;
      ghost.style.transform = 'matrix(' + [1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * ny, 1 - 2 * ny * ny, k * nx, k * ny].join(',') + ')';
    }
    var t0 = null, raf = 0;
    curlStop = function () { cancelAnimationFrame(raf); box.remove(); curlStop = null; };
    frame(dir > 0 ? 0 : 1);
    raf = requestAnimationFrame(function step(now) {
      if (t0 === null) t0 = now;
      var t = Math.min(1, (now - t0) / 700), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      frame(dir > 0 ? e : 1 - e);
      if (t < 1) raf = requestAnimationFrame(step); else curlStop();
    });
  }
  // Co hàng tuần để cả tháng (6 tuần) nằm gọn giữa dòng thứ và thanh tab dưới, không phải cuộn
  function fitRows() {
    var root = document.getElementById('calRoot'), g = document.getElementById('grid'), tb = document.querySelector('.tabbar');
    if (!root || !g || !tb || !g.offsetParent) return;
    var tTop = tb.getBoundingClientRect().top, gTop = g.getBoundingClientRect().top;
    if (tTop < 200 || window.innerWidth > window.innerHeight) { root.style.removeProperty('--wkh'); return; } // ngang: thanh tab nằm bên trái
    var h = Math.floor((tTop - gTop - 12) / 6);
    root.style.setProperty('--wkh', Math.max(64, Math.min(86, h)) + 'px');
  }
  window.addEventListener('resize', function () { setTimeout(fitRows, 50); });
  document.addEventListener('sh:rotate', function () { setTimeout(fitRows, 80); });
  function render() {
    loadCompany(); readLayers(); drawStrip();
    document.body.classList.toggle('cal-yr', !!(state.yr && document.getElementById('calRoot')));
    drawBdBanner();
    var lg = LG(), MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var yr = !!state.yr; document.getElementById('calRoot').classList.toggle('yr', yr);
    document.getElementById('yearGrid').hidden = !yr;
    document.getElementById('monthLabel').innerHTML = (yr ? state.y + (lg === 'ja' ? '年' : '') : lg === 'ja' ? state.y + '年' + (state.m + 1) + '月' : lg === 'en' ? MN[state.m] + ' ' + state.y : (state.m + 1) + '/' + state.y) + ' <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>';
    var nowD = new Date(); document.getElementById('today').classList.toggle('off', state.y === nowD.getFullYear() && (yr || state.m === nowD.getMonth()));
    var yb = document.getElementById('yrBtn'); yb.classList.toggle('on', yr); yb.setAttribute('aria-label', T('Lịch năm', 'Year view', '年間表示'));
    if (yr) drawYear();
    document.getElementById('today').setAttribute('aria-label', T('Hôm nay', 'Today', '今日'));
    var lgd = document.getElementById('lgd');
    lgd.innerHTML = (state.layers.co && state.layers.jp) ? '<span><i style="background:' + COLOR.co + '"></i>' + T('Nghỉ công ty', 'Company holiday', '会社休日') + '</span><span><i style="background:' + COLOR.jp + '"></i>' + T('Lễ Nhật', 'Japan holiday', '祝日') + '</span>' : '';
    fitLegend();
    var dw = weekOrder(lg === 'ja' ? ['月', '火', '水', '木', '金', '土', '日'] : lg === 'en' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
    var kj = weekOrder(['月', '火', '水', '木', '金', '土', '日']); // chữ Nhật nhỏ dưới thứ (bản tiếng Nhật đã hiện sẵn)
    document.querySelector('#calRoot .dow').classList.toggle('sun', sunFirst());
    document.querySelectorAll('#calRoot .dow span').forEach(function (el, i) { el.textContent = dw[i]; if (lg !== 'ja') el.insertAdjacentHTML('beforeend', '<i class="dj">・</i><b class="jp">' + kj[i] + '</b>'); });
    
    var evBy = {};
    if (state.layers.ev) state.data.events.forEach(function (e) { (evBy[e.date] = evBy[e.date] || []).push(e); });
    // Tắt lớp Công tác: các mục trong chuyến hiện như sự kiện bình thường. Bật: chỉ một đường xanh.
    if (state.layers.ev && !state.layers.tr) tripItems().forEach(function (e) { (evBy[e.date] = evBy[e.date] || []).push(e); });
    var gcm = gcOn() && state.layers.ev ? gc.cache[state.y + '-' + state.m] : null;
    if (gcm) Object.keys(gcm).forEach(function (k) { gcm[k].forEach(function (e) { (evBy[k] = evBy[k] || []).push(e); }); });
    Object.keys(evBy).forEach(function (k) { evBy[k].sort(function (a, b) { return (a.start || '99:99') < (b.start || '99:99') ? -1 : 1; }); });
    var first = new Date(state.y, state.m, 1), off = colOf(first), html = '', todayS = ymd(new Date()), hasNote = {};
    dayNotes().forEach(function (n) { hasNote[n.day] = 1; });
    for (var w = 0; w < 6; w++) {
      var cells = '', rbs = '';
      for (var i = 0; i < 7; i++) {
        var dt = new Date(state.y, state.m, 1 - off + w * 7 + i), s = ymd(dt), inM = dt.getMonth() === state.m;
        var tiers = [], cls = 'd' + (inM ? '' : ' o') + (isWE(dt) ? ' we' : '') + (state.sel === s ? ' sel' : '');
        if (s === todayS) cls += ' today';
        var lv = leaveOn(s), sp = special(s), lay = state.layers;
        state.order.forEach(function (id) {
          if (!lay[id]) return;
          if (id === 'co' && COMPANY[s]) tiers.push(COLOR.co);
          if (id === 'lv' && lv.length) tiers.push(lv.length > 1 ? COLOR.lv : lvBg(lv[0]));
          if (id === 'jp' && JP[s]) tiers.push(COLOR.jp);
        });
        if (sp && lay.co) tiers.push(sp.c);
        var jr = lay.jp ? jpInfo(dt) : null, ln = lay.lu ? lunarTag(dt) : '', l2 = '', tag = '';
        if (ln) l2 = '<s class="r">' + ln + '</s>'; else if (jr) l2 = '<s lang="ja">' + RK[jr.rk] + '</s>';
        if (jr && (jr.sek >= 0 || jr.set || jr.hig)) tag = '<div class="tag" lang="ja" style="color:#C62828">' + (jr.sek >= 0 ? SEK_JA[jr.sek] : jr.set ? '節分' : '彼岸') + '</div>';
        else if (sp && lay.co) tag = '<div class="tag" style="color:' + sp.k + '">' + esc(sp.t) + '</div>';
        else if (lay.co && COMPANY[s]) { var pv = ymd(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - 1)); if (COMPANY[pv] !== COMPANY[s]) tag = '<div class="tag" style="color:#C62828">' + esc(coName(s)) + '</div>'; }
        else if (lay.jp && JP[s]) tag = '<div class="tag" lang="ja" style="color:#2E7D4F">' + esc(JP[s]) + '</div>';
        var tierHtml = tiers.length ? '<div class="tiers">' + tiers.map(function (b) { return '<i style="background:' + b + '"></i>'; }).join('') + '</div>' : '';
        var cake = lay.bd && bdOn(s).length ? '<em class="bdi">' + BDSVG + '</em>' : '';
        if (hasNote[s]) cake += '<em class="nti' + (cake ? ' two' : '') + '"></em>';
        var shd = '';
        if (!inM) {
          var nbM = function (dd) { return new Date(state.y, state.m, 1 - off + w * 7 + i + dd).getMonth() === state.m; }, sh = [];
          if (i > 0 && nbM(-1)) sh.push('inset 7px 0 7px -5px rgba(45,15,15,.42)');
          if (i < 6 && nbM(1)) sh.push('inset -7px 0 7px -5px rgba(45,15,15,.42)');
          if (nbM(-7)) sh.push('inset 0 8px 7px -5px rgba(45,15,15,.42)');
          if (nbM(7)) sh.push('inset 0 -8px 7px -5px rgba(45,15,15,.42)');
          if (sh.length) shd = ' style="box-shadow:' + sh.join(',') + '"';
        }
        cells += '<div class="' + cls + '" data-s="' + s + '"' + shd + '>' + tierHtml + '<b>' + dt.getDate() + '</b>' + cake + l2 + tag + '</div>';
        var es = evBy[s] || [];
        if (es.length) {
          var left = 'left:calc(100%/7*' + i + ' + 2px);width:calc(100%/7 - 4px);';
          rbs += '<div class="rb' + (inM ? '' : ' o') + '" style="' + left + 'top:31px">' + esc(es[0].title) + '</div>';
          if (es.length === 2) rbs += '<div class="rb' + (inM ? '' : ' o') + '" style="' + left + 'top:50px">' + esc(es[1].title) + '</div>';
          else if (es.length > 2) rbs += '<div class="more" style="left:calc(100%/7*' + i + ' + 6px);top:51px">+' + (es.length - 1) + '</div>';
        }
      }
      var tr = state.layers.tr ? tripBar(w, off) : '';
      html += '<div class="wk">' + cells + '<div class="rbs">' + rbs + '</div>' + tr + '</div>';
    }
    var gEl = document.getElementById('grid'), flipDir = window.__flip || 0, oldHtml = flipDir ? gEl.innerHTML : '';
    window.__flip = 0;
    gEl.innerHTML = html;
    if (flipDir && oldHtml) pageCurl(gEl, oldHtml, flipDir);
    renderStats();
    ensureGc();
    fitRows(); setTimeout(fitRows, 0);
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
  // Ngày cần khai chấm công: nghỉ (ngày làm việc, không phải ngày nghỉ công ty) + ngày công tác (ngày làm việc)
  // Chú thích màu luôn nằm trên một dòng: chật thì thu chữ, vẫn chật thì rút gọn tên
  function fitLegend() {
    var el = document.getElementById('lgd'), bar = el && el.parentNode; if (!el || !el.children.length || !bar.clientWidth) return;
    var over = function () { return el.getBoundingClientRect().right > bar.getBoundingClientRect().right + .5; };
    el.className = 'lgd'; if (!over()) return;
    el.classList.add('s1'); if (!over()) return;
    var n = [T('Công ty', 'Company', '会社休日'), T('Lễ Nhật', 'Japan', '祝日')];
    el.querySelectorAll('span').forEach(function (x, i) { x.lastChild.textContent = n[i]; });
  }
  function renderStats() {
    var hs = document.querySelectorAll('#calRoot .st .sth b'), ns = document.querySelectorAll('#calRoot .st .note');
    if (hs[0]) hs[0].textContent = T('Ngày cần khai chấm công', 'Days to report', '勤怠申告が必要な日');
    if (hs[1]) hs[1].textContent = T('Khác', 'Other', 'その他');
    if (ns[0]) ns[0].textContent = T('OT vào ngày nghỉ gồm T7, CN và ngày lễ, không cộng vào tổng.', 'Work on days off covers weekends and holidays and is not in the total.', '休日出勤は土日・祝日の出張日数で、合計には含みません。');
    if (ns[1]) ns[1].textContent = T('Không tính vào Ngày cần khai chấm công.', 'Not counted in Days to report.', '「勤怠申告が必要な日」には含みません。');
    var days = new Date(state.y, state.m + 1, 0).getDate(), paid = 0, unpaid = 0, paidRows = [], unpaidRows = [], tripDays = 0, tripRows = {}, ot = 0, otRows = [];
    for (var d = 1; d <= days; d++) {
      var dt = new Date(state.y, state.m, d), s = ymd(dt);
      if (isWE(dt) || COMPANY[s]) { // công tác rơi vào T7, CN, ngày lễ: tính riêng, không cộng vào tổng
        var ht = inTrip(s), lr = otRows[otRows.length - 1];
        if (ht) { ot++; if (lr && lr.t.id === ht.id && lr.d === d - 1) { lr.b = s; lr.d = d; lr.n++; } else otRows.push({ t: ht, a: s, b: s, d: d, n: 1 }); }
        continue;
      }
      var off = 0;
      leaveOn(s).forEach(function (l) {
        var v = l.part === 'full' ? 1 : 0.5; off += v;
        if (l.type === 'paid') { paid += v; paidRows.push([s, l.part, v]); } else { unpaid += v; unpaidRows.push([s, l.part, v]); }
      });
      var t = inTrip(s);
      var tv = Math.max(0, 1 - off); // ngày vừa nghỉ vừa trong chuyến chỉ tính một lần
      if (t && tv) { tripDays += tv; tripRows[t.id] = tripRows[t.id] || { t: t, n: 0 }; tripRows[t.id].n += tv; }
    }
    var total = paid + unpaid + tripDays;
    document.getElementById('missingTotal').innerHTML = fmt(total) + '<small style="font-size:13px;opacity:.9"> ' + T('ngày', 'days', '日') + '</small>';
    var rows = '';
    rows += row('🌿', '#2E9E5B', T('Nghỉ có phép', 'Paid leave', '有給休暇'), fmt(paid), paidRows.map(sub));
    rows += row('☕', '#F08A3C', T('Nghỉ không phép', 'Unpaid leave', '無給休暇'), fmt(unpaid), unpaidRows.map(sub));
    rows += row('✈', '#1E88E5', T('Công tác', 'Trips', '出張'), fmt(tripDays), Object.keys(tripRows).map(function (k) { var r = tripRows[k]; return '<div class="sr sub"><span></span><span>' + fmtDM(r.t.start) + ' – ' + fmtDM(r.t.end) + ' · ' + esc(r.t.name) + '</span><em>' + fmt(r.n) + '</em></div>'; }));
    rows += row('🕘', '#8A94A6', T('OT vào ngày nghỉ', 'Work on days off', '休日出勤'), fmt(ot), otRows.map(function (r) { return '<div class="sr sub"><span></span><span>' + fmtDM(r.a) + (r.b !== r.a ? ' – ' + fmtDM(r.b) : '') + ' · ' + esc(r.t.name) + '</span><em>' + fmt(r.n) + '</em></div>'; }));
    drawWorkBadge(total);
    document.getElementById('missingRows').innerHTML = rows;
    var oth = '';
    var co = [], ev = [];
    Object.keys(COMPANY).forEach(function (k) { if (k.slice(0, 7) === iso(state.y, state.m, 1).slice(0, 7)) co.push(k); });
    oth += row('🏢', '#E5484D', T('Nghỉ công ty', 'Company holidays', '会社休日'), String(co.length), co.map(function (k) { return '<div class="sr sub"><span></span><span>' + fmtDM(k) + ' · ' + esc(coName(k)) + '</span><em></em></div>'; }));
    var evs = state.data.events.filter(function (e) { return e.date.slice(0, 7) === iso(state.y, state.m, 1).slice(0, 7); });
    companyDays().forEach(function (x) { if (x.m === state.m + 1) { var k = iso(state.y, state.m, x.d); evs.push({ date: k, title: special(k).t }); } });
    oth += row('📌', '#E0A100', T('Sự kiện', 'Events', '予定'), String(evs.length), evs.map(function (e) { return '<div class="sr sub"><span></span><span>' + fmtDM(e.date) + ' · ' + esc(e.title) + '</span><em></em></div>'; }));
    document.getElementById('otherRows').innerHTML = oth;
  }
  /* ---------- bảng ngày cần khai chấm công: nút cạnh kính lúp, sao chép và gửi ---------- */
  function monthTitle() { var lg = LG(); return lg === 'ja' ? state.y + '年' + (state.m + 1) + '月' : lg === 'en' ? MN_EN[state.m] + ' ' + state.y : 'Tháng ' + (state.m + 1) + '/' + state.y; }
  function drawWorkBadge(n) { var b = document.querySelector('#hWork i'); if (b) { b.textContent = fmt(n); b.hidden = !n; } }
  function workText() {
    var out = [T('Ngày cần khai chấm công', 'Days to report', '勤怠申告が必要な日') + ' · ' + monthTitle() + ': ' + document.getElementById('missingTotal').textContent.trim()];
    document.querySelectorAll('#missingRows .sr').forEach(function (x) {
      var c = x.children, v = c[2].textContent.trim(), isSub = x.classList.contains('sub');
      if (!isSub && v === '0') return;
      out.push((isSub ? '  · ' : '- ') + c[1].textContent.trim() + ': ' + v);
    });
    return out.join('\n');
  }
  function openWork() {
    closeEd(); renderStats();
    var ed = mkEd(), st = document.querySelector('#calRoot .st').cloneNode(true);
    st.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
    ed.innerHTML = '<div class="grab"></div><h2>' + monthTitle() + '</h2><div class="wk-box"></div><button class="save" id="wkSend">' + T('Sao chép và Gửi', 'Copy and send', 'コピーして送信') + '</button>';
    ed.querySelector('.wk-box').appendChild(st);
    ed.querySelector('#wkSend').onclick = function () {
      var t = workText(), SH = window.SalesHub, done = function () { SH.toast(T('Đã sao chép', 'Copied', 'コピーしました')); }, bad = function () { SH.toast(T('Không sao chép được', 'Couldn’t copy', 'コピーできませんでした')); };
      var cp = navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject();
      if (navigator.share) { cp.then(done, function () { }); navigator.share({ text: t }).catch(function () { }); }
      else cp.then(done, bad);
    };
  }
  function sub(r) { return '<div class="sr sub"><span></span><span>' + (r[1] === 'full' || r[1] === undefined ? '' : r[1] === 'am' ? T('buổi sáng · ', 'morning · ', '午前 · ') : T('buổi chiều · ', 'afternoon · ', '午後 · ')) + fmtDM(r[0]) + '</span><em>' + fmt(r[2]) + '</em></div>'; }
  function row(ic, c, label, val, subs) {
    return '<div class="sr"><span style="width:24px;height:24px;border-radius:7px;background:' + c + ';color:#fff;display:grid;place-items:center;font-size:13px">' + ic + '</span><div>' + label + '</div><em>' + val + '</em></div>' + subs.join('');
  }
  function fmt(n) { return String(n).replace('.', ','); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }


  // ---- ghi chú của ngày: nằm chung kho với Ghi chú (saleshub.notes), có thêm day = ngày ----
  var NOTES = 'saleshub.notes';
  function notesAll() { return SalesHub.jget(NOTES, []); }
  function dayNotes(s) { return notesAll().filter(function (n) { return s ? n.day === s : n.day; }); }
  function noteLine(n) { return String(n.t || n.b || ((n.k || [])[0] || {}).x || '').trim().split('\n')[0]; }
  function setDayNote(s, id, text) {
    var a = notesAll(), n = a.filter(function (x) { return x.id === id; })[0];
    if (!n) { if (!text.trim()) return ''; n = { id: uid() + uid(), t: '', b: '', k: [], c: 'y', pin: false, day: s }; a.push(n); }
    n.b = text; n.u = Date.now();
    // Xoá hết chữ thì bỏ luôn ghi chú, trừ khi còn tiêu đề hoặc việc cần làm
    if (!text.trim() && !n.t && !(n.k || []).length && !(n.f || []).length) { a = a.filter(function (x) { return x !== n; }); id = ''; } else id = n.id;
    localStorage.setItem(NOTES, JSON.stringify(a)); return id;
  }
  function noteBox(s) {
    var l = dayNotes(s); if (!l.length) l = [{ id: '', b: '' }];
    return '<div class="dnt">' + l.map(function (n) {
      return '<label>' + (n.t ? '<b>' + esc(n.t) + '</b>' : '') + (n.k || []).map(function (k) { return '<i class="' + (k.d ? 'd' : '') + '">' + esc(k.x) + '</i>'; }).join('') +
        '<textarea data-note="' + esc(n.id) + '" rows="1" placeholder="' + T('Ghi chú cho ngày này', 'Note for this day', 'この日のメモ') + '" aria-label="' + T('Ghi chú cho ngày này', 'Note for this day', 'この日のメモ') + '">' + esc(n.b || '') + '</textarea></label>';
    }).join('') + '</div>';
  }
  function wireNotes(el, s) {
    el.querySelectorAll('.dnt textarea').forEach(function (t) {
      function grow() { t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight) + 'px'; }
      grow(); t.oninput = function () { grow(); t.dataset.note = setDayNote(s, t.dataset.note, t.value); };
      t.onchange = render; // vẽ lại lưới khi gõ xong để hiện dấu ghi chú
    });
  }

  // ---- thông tin ngày (chạm) ----
  var WD_VI = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'], WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], WD_JA = ['日', '月', '火', '水', '木', '金', '土'];
  var MN_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayTitle(dt) {
    var lg = LG(), d = dt.getDate(), m = dt.getMonth() + 1, y = dt.getFullYear(), w = dt.getDay();
    return lg === 'ja' ? y + '年' + m + '月' + d + '日（' + WD_JA[w] + '）' : lg === 'en' ? WD_EN[w] + ', ' + d + ' ' + MN_EN[m - 1] + ' ' + y : WD_VI[w] + ', ' + d + '/' + m + '/' + y;
  }
  function openInfo(s) {
    var dt = dayOf(s), lg = LG(), L = lunarOf(dt), jr = jpInfo(dt), rows = [], ix = lg === 'ja' ? 2 : lg === 'en' ? 1 : 0;
    var sp = special(s), JPON = !!state.layers.jp, holRows = [], jpRows = [], lunRows = [], bdRows = [], lvRows = [], gcRows = [];
    if (COMPANY[s]) holRows.push(['🏢', T('Ngày nghỉ công ty: ', 'Company holiday: ', '会社休日：') + esc(coName(s))]);
    if (sp) holRows.push(['📌', esc(sp.t)]);
    // Thông tin lịch Nhật: chỉ tiếng Nhật, không kèm phụ đề Việt/Anh (Kevin 24/12)
    if (JP[s] && JPON) jpRows.push(['🇯🇵', jx('祝日　' + JP[s])]);
    var ri = RK_INFO[jr.rk];
    if (JPON) jpRows.push(['六', jx('六曜　' + RK[jr.rk] + '（' + ri[1] + '）') + '<br><span class="sub" lang="ja">' + ri[4] + '</span>']);
    if (jr.sek >= 0 && JPON) jpRows.push(['節', jx('二十四節気　' + SEK_JA[jr.sek])]);
    if (jr.set && JPON) jpRows.push(['豆', jx('節分（立春の前日）')]);
    if (JPON && (jr.hig || jr.sek === 0 || jr.sek === 12)) {
      var hi = jr.sek === 0 || jr.sek === 12 ? ['彼岸の中日', 'Higan (middle day)', 'Higan (ngày giữa)'] : jr.hig === 'in' ? ['彼岸の入り', 'Higan (first day)', 'Higan (ngày đầu)'] : jr.hig === 'out' ? ['彼岸明け', 'Higan (last day)', 'Higan (ngày cuối)'] : ['彼岸', 'Higan', 'Higan'];
      jpRows.push(['🌸', jx(hi[0])]);
    }
    lunRows.push(['☾', lg === 'ja' ? jx('旧暦　' + L.m + '月' + L.d + '日') + (L.leap ? '（閏）' : '') : T('Âm lịch: ', 'Lunar date: ', '') + L.d + '/' + L.m + (L.leap ? T(' (nhuận)', ' (leap)', '') : '')]);
    bdOn(s).forEach(function (b) { bdRows.push(['🎂', T('Sinh nhật: ', 'Birthday: ', '誕生日：') + esc(b.name || '')]); });
    leaveOn(s).forEach(function (l) {
      lvRows.push(['🌿', T('Nghỉ ', 'Leave: ', '休暇：') + (l.type === 'paid' ? T('có phép', 'paid', '有給') : T('không phép', 'unpaid', '無給')) + ' · ' + (l.part === 'full' ? T('cả ngày', 'full day', '終日') : l.part === 'am' ? T('buổi sáng', 'morning', '午前') : T('buổi chiều', 'afternoon', '午後')) + (l.note ? ' · ' + esc(l.note) : ''), 'lv:' + l.id]);
    });
    var dayTrips = allTrips().filter(function (t) { return s >= t.start && s <= t.end; }), evRows = [], PIN_BLUE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="#2E9E4F" stroke="#2E9E4F" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M16 3l5 5-2.5 1-4 4 .5 3.5-1.5 1.5-3-3-5 5-1-1 5-5-3-3 1.5-1.5 3.5.5 4-4z"/></svg>';
    state.data.events.filter(function (e) { return e.date === s && !dayTrips.some(function (t) { return t.id === e.tripId; }); }).forEach(function (e) {
      evRows.push([PIN_BLUE, esc(e.title) + (e.start ? ' · ' + e.start + '–' + e.end : '') + (e.loc ? ' · ' + esc(e.loc) : '') + (e.note ? '<div class="evn">' + esc(e.note) + '</div>' : ''), 'ev:' + e.id, e.id]);
    });
    if (gcOn() && state.layers.ev) gcEvents(s).forEach(function (e) { gcRows.push(['📅', esc(e.title) + (e.start ? ' · ' + e.start + (e.end ? '–' + e.end : '') : '') + (e.loc ? ' · ' + esc(e.loc) : '') + ' · <span style="color:#1E88E5">Google</span>']); });
    // Thứ tự: sự kiện > lịch nghỉ > sinh nhật > lịch Nhật (tắt thì ẩn) > âm lịch (luôn hiện)
    rows = evRows.concat(gcRows, holRows, lvRows, bdRows, jpRows, lunRows);
    // Ngày có công tác: chuyến ở trên cùng, dưới là các mục của chuyến trong ngày
    var tripHtml = dayTrips.map(function (t) {
      var n = Math.round((dayOf(s) - dayOf(t.start)) / 864e5) + 1, all = Math.round((dayOf(t.end) - dayOf(t.start)) / 864e5) + 1;
      var its = tripItems(s).concat(state.data.events.filter(function (e) { return e.date === s; })).filter(function (e) { return e.tripId === t.id; }).sort(function (a, b) { return (a.start || '99') < (b.start || '99') ? -1 : 1; });
      return '<div class="tpc"><button class="tph" data-trip="' + esc(t.id) + '"><svg viewBox="0 0 24 24"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg><span><b>' + esc(t.name) + '</b><small>' + fmtD(t.start) + ' – ' + fmtD(t.end) + ' · ' + T('Ngày ' + n + '/' + all, 'Day ' + n + '/' + all, n + '/' + all + '日目') + '</small></span><em>›</em></button>' +
        its.map(function (e) { return '<button class="tpi" data-ev="' + esc(e.id) + '"><time>' + (e.start || '') + '</time><span><b>' + esc(e.title) + '</b>' + (e.loc ? '<small>' + esc(e.loc) + '</small>' : '') + '</span></button>'; }).join('') + '</div>';
    }).join('');
    var el = document.getElementById('info');
    el.className = 'dlg pop';
    state.sel = s; render();
    el.innerHTML = '<h2>' + dayTitle(dt) + '</h2>' + tripHtml +
      rows.map(function (r) { return '<div class="ir' + (r[2] ? ' x' : '') + (r[2] && r[2].indexOf('ev:') === 0 ? ' evr' : '') + '"' + (r[3] ? ' data-ev="' + r[3] + '"' : '') + '><span>' + r[0] + '</span><div>' + r[1] + '</div>' + (r[2] ? '<button class="del" data-del="' + r[2] + '" aria-label="' + T('Xóa', 'Delete', '削除') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg></button>' : '') + '</div>'; }).join('') +
      noteBox(s) + '<button class="save pop-add" id="infoAdd">' + T('+ Thêm sự kiện', '+ Add event', '＋ 予定を追加') + '</button>';
    document.getElementById('infoAdd').onclick = function () { el.hidden = true; openDlg(s, 'event'); };
    el.querySelectorAll('[data-trip]').forEach(function (r) { r.onclick = function () { closeDlg(); SalesHub.show('trips'); SalesHub.trips.open(r.dataset.trip); }; });
    el.querySelectorAll('[data-ev]').forEach(function (r) { r.onclick = function (e) { if (e.target.closest('.del')) return; closeDlg(); SalesHub.meet.open(r.dataset.ev); }; });
    el.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.del.split(':');
        if (!(k[0] === 'lv' ? confirm(T('Xóa ngày nghỉ này?', 'Delete this leave?', 'この休暇を削除しますか？')) : SalesHub.meet.askDel(SalesHub.meet.find(k[1])))) return;
        if (k[0] === 'lv') state.data.leaves = state.data.leaves.filter(function (x) { return x.id !== k[1]; });
        else SalesHub.meet.remove(SalesHub.meet.find(k[1]));
        save(); openInfo(s);
      };
    });
    var ov = document.getElementById('ov'); ov.className = 'ov light'; ov.hidden = false; el.hidden = false;
    wireNotes(el, s);
  }

  // ---- dialog ----
  var evForm = null;
  function openDlg(s, tab) {
    state.sel = s; var p = s.split('-');
    document.getElementById('dlgTitle').textContent = T('Ngày ' + p[2] + '/' + p[1] + '/' + p[0], +p[2] + ' ' + MN_EN[p[1] - 1] + ' ' + p[0], p[0] + '年' + +p[1] + '月' + +p[2] + '日');
    dlgLabels();
    evForm = SalesHub.meet.form(document.getElementById('formEvent'), { date: s }); document.getElementById('lvStart').value = s; document.getElementById('lvEnd').value = s; document.getElementById('trStart').value = s; document.getElementById('trEnd').value = s;
    setTab(tab || 'leave'); document.getElementById('ov').className = 'ov'; document.getElementById('ov').hidden = false; document.getElementById('dlg').hidden = false;
    render();
  }
  // Chữ cố định trong cửa sổ thêm ngày nghỉ / sự kiện / công tác (MARKUP viết sẵn tiếng Việt)
  function dlgLabels() {
    function q(sel) { return document.querySelector('#dlg ' + sel); }
    function set(sel, vi, en, ja) { var el = q(sel); if (el) el.textContent = T(vi, en, ja); }
    set('#calTabs [data-tab=event]', 'Sự kiện', 'Event', '予定'); set('#calTabs [data-tab=trip]', 'Công tác', 'Trip', '出張'); set('#calTabs [data-tab=leave]', 'Ngày nghỉ', 'Leave', '休暇');
    var lb = document.querySelectorAll('#formLeave .fl > label');
    [['Loại', 'Type', '種類'], ['Từ – Đến', 'From – To', '期間'], ['Thời gian', 'Time', '時間帯']].forEach(function (x, i) { if (lb[i]) lb[i].textContent = T(x[0], x[1], x[2]); });
    set('#leaveType [data-v=paid]', 'Có phép', 'Paid', '有給'); set('#leaveType [data-v=unpaid]', 'Không phép', 'Unpaid', '無給');
    set('#leavePart [data-v=full]', 'Cả ngày', 'Full day', '終日'); set('#leavePart [data-v=am]', 'Sáng', 'Morning', '午前'); set('#leavePart [data-v=pm]', 'Chiều', 'Afternoon', '午後');
    var nt = q('#leaveNote'); if (nt) nt.placeholder = T('Ghi chú (lý do, người duyệt...)', 'Note (reason, approver…)', 'メモ（理由・承認者など）');
    var tl = document.querySelectorAll('#formTrip .fl > label');
    [['Tên', 'Name', '出張名'], ['Từ – Đến', 'From – To', '期間']].forEach(function (x, i) { if (tl[i]) tl[i].textContent = T(x[0], x[1], x[2]); });
    var tn = q('#trName'); if (tn) tn.placeholder = T('Khảo sát nhà máy A HN-HCM', 'e.g. Plant A site survey', '例：A工場 現地調査');
    set('#save', '✓ Lưu', '✓ Save', '✓ 保存');
    set('#tripAI', '📷 Tạo chuyến từ ảnh', '📷 Create from photo', '📷 写真から作成'); set('#tripManual', 'Tạo chuyến thủ công', 'Create manually', '手動で作成');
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
  // Nghỉ nhiều ngày: tạo một dòng cho mỗi ngày làm việc trong khoảng (bỏ T7, CN, ngày nghỉ công ty). Trả về số ngày đã tạo.
  function addLeave(o) {
    var a = o.start, b = o.end || a, n = 0;
    if (!a || b < a) { SalesHub.toast(T('Ngày kết thúc phải sau ngày bắt đầu', 'The end date must be after the start date', '終了日は開始日以降にしてください')); return 0; }
    for (var d = dayOf(a); ymd(d) <= b && n < 60; d.setDate(d.getDate() + 1)) {
      var k = ymd(d);
      if (a !== b && (isWE(d) || COMPANY[k])) continue;
      // Sáng và chiều là hai nửa riêng: chỉ thay nửa bị trùng, nửa kia giữ nguyên
      state.data.leaves = state.data.leaves.filter(function (x) { return x.date !== k || (o.part !== 'full' && x.part !== 'full' && x.part !== o.part); });
      state.data.leaves.push({ id: uid(), date: k, type: o.type, part: o.part, note: o.note || '' }); n++;
    }
    if (!n) SalesHub.toast(T('Khoảng này toàn ngày nghỉ, không có ngày làm việc nào', 'No working days in this range', 'この期間に営業日はありません'));
    return n;
  }
  function saveForm() {
    var s = state.sel;
    if (state.tab === 'leave') {
      var a = document.getElementById('lvStart').value || s, b = document.getElementById('lvEnd').value || a;
      if (!addLeave({ start: a, end: b, type: state.leaveType, part: state.leavePart, note: document.getElementById('leaveNote').value })) return;
      document.getElementById('leaveNote').value = '';
    } else if (state.tab === 'event') {
      if (!evForm.save()) return;
    } else {
      var name = document.getElementById('trName').value.trim(), a = document.getElementById('trStart').value, b = document.getElementById('trEnd').value;
      if (!name || !a || !b || b < a) return alert('Nhập tên và khoảng ngày hợp lệ');
      var m = window.SalesHub && window.SalesHub.trips;
      if (m && m.add) m.add({ name: name, start: a, end: b }); else state.data.trips.push({ id: uid(), name: name, start: a, end: b });
    }
    save(); closeDlg();
  }


  // ---- dải icon bật/tắt lớp lịch (nằm trong vùng đỏ đầu trang) ----
  var CH = {
    all: '<svg viewBox="0 0 30 24" style="width:28px;stroke-width:2.7"><path d="M3 19 7.2 5 11.4 19M4.6 14.2H9.8M15 5v14h4.4M23 5v14h4.4"/></svg>',
    co: '<svg viewBox="0 0 24 24"><path d="M3 21h18M6 21V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v16M14 9h3a1 1 0 0 1 1 1v11M9 8h2M9 12h2M9 16h2"/></svg>',
    lu: '<svg viewBox="0 0 24 24"><path d="M19.5 14.2A8.3 8.3 0 1 1 9.8 4.5a6.6 6.6 0 0 0 9.7 9.7z"/><path d="M17 3v3M15.5 4.5h3"/></svg>',
    jp: '<svg viewBox="0 0 24 24"><text x="12" y="19" text-anchor="middle" font-size="19" font-weight="700" lang="ja" style="fill:currentColor;stroke:none">和</text></svg>',
    bd: BDSVG,
    tr: '<svg viewBox="0 0 24 24"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>',
    ev: '<svg viewBox="0 0 24 24"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/></svg>'
  };
  var CHIPS = ['all', 'co', 'lu', 'jp', 'bd', 'tr', 'ev'], LAYER_IDS = ['co', 'lu', 'jp', 'bd', 'tr', 'ev'];
  function chipLabel(id) {
    return { all: T('Tất cả', 'All', 'すべて'), co: T('Lịch làm việc công ty', 'Company calendar', '会社カレンダー'), lu: T('Âm lịch', 'Lunar calendar', '旧暦'), jp: T('Lịch Nhật', 'Japan calendar', '日本の暦'), bd: T('Sinh nhật', 'Birthdays', '誕生日'), tr: T('Công tác', 'Trips', '出張'), ev: T('Sự kiện', 'Events', '予定') }[id];
  }
  function writeLayers(map) {
    var o = {}; try { o = JSON.parse(localStorage.getItem('salesHub.settings')) || {}; } catch (e) { }
    o.calLayers = ['co', 'lv', 'jp', 'lu', 'tr', 'ev', 'bd'].map(function (id) { return { id: id, on: id === 'lv' ? true : !!map[id] }; });
    localStorage.setItem('salesHub.settings', JSON.stringify(o));
    var bk = {}; Object.keys(map).forEach(function (k) { bk[k] = !!map[k]; }); localStorage.setItem(LBK, JSON.stringify(bk));
  }
  function toggleChip(id) {
    var m = Object.assign({}, state.layers);
    if (id === 'all') { var all = LAYER_IDS.every(function (k) { return m[k]; }); LAYER_IDS.forEach(function (k) { m[k] = !all; }); }
    else m[id] = !m[id];
    var nowOn = id === 'all' ? LAYER_IDS.every(function (k) { return m[k]; }) : !!m[id];
    writeLayers(m); render(); layerToast(id, nowOn);
  }
  // Thông báo nhanh (ngay dưới vùng đỏ, SH.toastTop) cho biết vừa bật hay tắt lịch nào; chữ theo ngôn ngữ app
  var toastTimer = null;
  function layerToast(id, on) {
    var title, sub = '';
    if (id === 'all') title = on ? T('Đã bật tất cả lịch', 'Showing all calendars', 'すべてのカレンダーを表示') : T('Đã tắt tất cả lịch', 'All calendars hidden', 'すべてのカレンダーを非表示');
    else {
      title = (on ? T('Đã bật: ', 'Shown: ', '表示：') : T('Đã tắt: ', 'Hidden: ', '非表示：')) + chipLabel(id);
      var S = {
        co: [['Hiện ngày nghỉ và ngày riêng công ty', 'Showing company holidays and company days', '会社休業日と記念日を表示'], ['Ẩn ngày nghỉ và ngày riêng công ty', 'Company holidays and company days hidden', '会社休業日と記念日を非表示']],
        lu: [['Hiện mùng 1 và rằm trên ô ngày', 'Showing the 1st and 15th on day cells', '1日と15日を日付に表示'], ['Ẩn âm lịch', 'Lunar dates hidden', '旧暦を非表示']],
        jp: [['Hiện 六曜, tiết khí và ngày lễ Nhật', 'Showing rokuyo, solar terms and Japan holidays', '六曜・二十四節気・祝日を表示'], ['Ẩn 六曜, tiết khí và ngày lễ Nhật', 'Rokuyo, solar terms and Japan holidays hidden', '六曜・二十四節気・祝日を非表示']],
        bd: [['Hiện sinh nhật bạn bè, người thân', 'Showing friends & family birthdays', '友人・家族の誕生日を表示'], ['Ẩn sinh nhật bạn bè, người thân', 'Friends & family birthdays hidden', '友人・家族の誕生日を非表示']],
        tr: [['Hiện chuyến công tác', 'Showing trips', '出張を表示'], ['Ẩn chuyến công tác', 'Trips hidden', '出張を非表示']],
        ev: [['Hiện sự kiện', 'Showing events', '予定を表示'], ['Ẩn sự kiện', 'Events hidden', '予定を非表示']]
      }[id];
      if (S) { var r = S[on ? 0 : 1]; sub = T(r[0], r[1], r[2]); }
    }
    var old = document.getElementById('calToast'); if (old) old.remove();
    clearTimeout(toastTimer);
    var el = document.createElement('div'); el.id = 'calToast'; el.setAttribute('role', 'status');
    el.innerHTML = '<i class="' + (on ? 'on' : 'off') + '"><svg viewBox="0 0 24 24"><path d="' + (on ? 'm5 12.5 4.5 4.5L19 7.5' : 'M6 6l12 12M18 6 6 18') + '"/></svg></i><div><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
    var tp = window.SalesHub.toastTop && window.SalesHub.toastTop(); if (tp) { el.style.top = tp + 'px'; el.classList.add('top'); }
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    if (window.__holdToast) return;
    toastTimer = setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 300); }, 1600);
  }
  function ensureHeader() {
    var inn = document.querySelector('.hero .in');
    if (!inn) return;
    var st = document.getElementById('calStrip');
    if (!st) {
      st = document.createElement('div'); st.id = 'calStrip';
      st.innerHTML = CHIPS.map(function (id) { return '<button class="cs-chip" data-id="' + id + '">' + CH[id] + '</button>'; }).join('');
      st.addEventListener('click', function (e) { var b = e.target.closest('.cs-chip'); if (b) toggleChip(b.dataset.id); });
      inn.appendChild(st);
    }
    var wk = document.getElementById('hWork');
    if (!wk) {
      wk = document.createElement('button'); wk.id = 'hWork'; wk.className = 'b';
      wk.innerHTML = '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.5h6V4M8.5 11l2 2 4-4M8.5 17h7"/></svg><i hidden></i>';
      var sb = document.getElementById('hSearch'); sb.parentNode.insertBefore(wk, sb);
      wk.addEventListener('click', openWork);
    }
    wk.setAttribute('aria-label', T('Ngày cần khai chấm công', 'Days to report', '勤怠申告が必要な日'));
    var g = document.getElementById('hCalGear');
    if (!g) {
      g = document.createElement('button'); g.id = 'hCalGear'; g.className = 'b';
      g.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
      var se = document.getElementById('hSearch'); se.parentNode.insertBefore(g, se.nextSibling);
      g.addEventListener('click', openGear);
    }
    g.setAttribute('aria-label', T('Cài đặt lịch', 'Calendar settings', 'カレンダー設定'));
  }
  function drawStrip() {
    var st = document.getElementById('calStrip'); if (!st) return;
    st.querySelectorAll('.cs-chip').forEach(function (b) {
      var id = b.dataset.id, on = id === 'all' ? LAYER_IDS.every(function (k) { return state.layers[k]; }) : !!state.layers[id];
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', chipLabel(id)); b.title = chipLabel(id);
    });
  }
  // nhắc sinh nhật sắp tới (web không đẩy thông báo được, nên hiện thành dòng nhắc đầu lịch)
  function drawBdBanner() {
    var el = document.getElementById('bdTop'); if (!el) return;
    var set = bdSet(), out = [];
    if (state.layers.bd) {
      var t0 = new Date(); t0 = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate());
      birthdays().forEach(function (b) {
        var d = new Date(t0.getFullYear(), b.m - 1, b.d); if (d < t0) d.setFullYear(d.getFullYear() + 1);
        var diff = Math.round((d - t0) / 864e5);
        var al = set[bdG(b)];
        if (al >= 0 && diff <= Math.ceil(al / 1440)) out.push({ n: b.name || '', diff: diff, d: b.d, m: b.m });
      });
    }
    out.sort(function (a, b) { return a.diff - b.diff; });
    el.innerHTML = out.map(function (o) {
      var when = o.diff === 0 ? T('hôm nay', 'today', '今日') : o.diff === 1 ? T('ngày mai', 'tomorrow', '明日') : T('sau ' + o.diff + ' ngày', 'in ' + o.diff + ' days', o.diff + '日後');
      return '<div class="bdb">🎂 <b>' + esc(o.n) + '</b> · ' + when + ' (' + o.d + '/' + o.m + ')</div>';
    }).join('');
  }

  // ---- Google Calendar: hiển thị lịch Google trong app (chỉ đọc; bỏ qua sự kiện app đã đẩy lên để không trùng) ----
  var GC_KEY = 'saleshub.cal.gcalShow', GC_TOK = 'saleshub.tok';
  var gc = { cache: {}, at: {}, loading: {}, err: '' }, GC_TTL = 5 * 60000;
  function gcOn() { return localStorage.getItem(GC_KEY) === '1'; }
  function gcToken() { try { var t = JSON.parse(localStorage.getItem(GC_TOK)); return t && t.exp > Date.now() + 60000 ? t.v : null; } catch (e) { return null; } }
  function knownGcalIds() {
    var ids = {};
    state.data.events.forEach(function (e) { if (e.gcalId) ids[e.gcalId] = 1; if (e.fuGcalId) ids[e.fuGcalId] = 1; });
    try { var tr = JSON.parse(localStorage.getItem('sh.trips.v1')) || {}; (tr.items || []).forEach(function (i) { if (i.gcalId) ids[i.gcalId] = 1; if (i.fuGcalId) ids[i.fuGcalId] = 1; }); } catch (e) { }
    return ids;
  }
  function gcRange() { var f = new Date(state.y, state.m, 1), off = colOf(f), a = new Date(state.y, state.m, 1 - off), b = new Date(state.y, state.m, 1 - off + 42); return [a, b]; }
  function gcEvents(s) { var key = state.y + '-' + state.m, c = gc.cache[key]; return c ? (c[s] || []) : []; }
  function ensureGc() {
    var el = document.getElementById('gcTop'); if (!el) return;
    if (!gcOn()) { el.innerHTML = ''; return; }
    var key = state.y + '-' + state.m, tok = gcToken();
    if (!tok) {
      el.innerHTML = '<button class="gcb" id="gcLogin">' + T('Lịch Google: chạm để đăng nhập lại', 'Google Calendar: tap to sign in again', 'Googleカレンダー：タップして再ログイン') + '</button>';
      document.getElementById('gcLogin').onclick = function () {
        SalesHub.token().then(function () { gc.err = ''; gc.cache = {}; gc.at = {}; render(); }).catch(function (e) { gc.err = e.message || 'error'; ensureGc(); });
      };
      if (gc.err) el.insertAdjacentHTML('beforeend', '<div class="gcb err">' + esc(gc.err) + '</div>'); // innerHTML += sẽ làm nút trên mất tác dụng
      return;
    }
    el.innerHTML = gc.err ? '<div class="gcb err">' + esc(gc.err) + '</div>' : '';
    if (gc.loading[key] || (gc.cache[key] && Date.now() - gc.at[key] < GC_TTL)) return; // quá 5 phút thì hỏi lại Google
    gc.loading[key] = 1;
    var r = gcRange(), known = knownGcalIds();
    var url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=' + encodeURIComponent(r[0].toISOString()) + '&timeMax=' + encodeURIComponent(r[1].toISOString()) + '&fields=items(id,summary,description,location,start,end,status)';
    fetch(url, { headers: { Authorization: 'Bearer ' + tok } }).then(function (x) {
      if (x.status === 401) { localStorage.removeItem(GC_TOK); throw new Error(T('Phiên Google hết hạn', 'Google session expired', 'Googleのセッションが切れました')); }
      if (!x.ok) throw new Error(T('Google Calendar báo lỗi ', 'Google Calendar error ', 'Googleカレンダーのエラー ') + x.status);
      return x.json();
    }).then(function (j) {
      var by = {};
      (j.items || []).forEach(function (e) {
        if (e.status === 'cancelled' || known[e.id] || /MeishiDesk|SalesHub/.test(e.description || '')) return;
        var sd = e.start && (e.start.date || (e.start.dateTime || '').slice(0, 10)), ed = e.end && (e.end.date || (e.end.dateTime || '').slice(0, 10));
        if (!sd) return;
        var allDay = !!(e.start && e.start.date), n = 0;
        for (var d = dayOf(sd); n < 14; d.setDate(d.getDate() + 1), n++) {
          var k = ymd(d);
          if (allDay ? k >= ed : (k > ed || (n > 0 && k === ed && (e.end.dateTime || '').slice(11, 16) === '00:00'))) break;
          (by[k] = by[k] || []).push({ id: e.id, title: e.summary || '(…)', date: k, start: allDay ? '' : (e.start.dateTime || '').slice(11, 16), end: allDay ? '' : (e.end.dateTime || '').slice(11, 16), loc: e.location || '', gc: 1 });
          if (!ed || ed === sd) break;
        }
      });
      gc.cache[key] = by; gc.at[key] = Date.now(); gc.err = ''; delete gc.loading[key]; render(); gcSaid();
    }).catch(function (e) { delete gc.loading[key]; gc.err = e.message || 'error'; gc.cache[key] = gc.cache[key] || {}; gc.at[key] = Date.now(); ensureGc(); gcSaid(); });
  }
  function gcSaid() { document.dispatchEvent(new CustomEvent('sh:gcal')); }
  function setGc(on) {
    localStorage.setItem(GC_KEY, on ? '1' : '0'); gc.cache = {}; gc.err = '';
    if (!on) { render(); gcSaid(); return Promise.resolve(); }
    return SalesHub.token().then(function () { render(); }).catch(function (e) { gc.err = e.message || 'error'; render(); }).then(gcSaid);
  }

  // ---- ⚙ menu và màn sửa: Sinh nhật bạn bè, người thân, Ngày riêng công ty ----
  function openGear() {
    closeEd();
    var ed = mkEd();
    ed.innerHTML = '<div class="grab"></div><h2>' + T('Cài đặt lịch', 'Calendar settings', 'カレンダー設定') + '</h2>' +
      '<button class="gear-row" id="gBd"><span>🎂</span><div>' + T('Sinh nhật bạn bè, người thân', 'Friends & family birthdays', '友人・家族の誕生日') + '</div><em>›</em></button>' +
      '<button class="gear-row" id="gCd"><span>🏢</span><div>' + T('Lịch làm việc công ty', 'Company calendar', '会社カレンダー') + '</div><em>›</em></button>' +
      '<button class="gear-row" id="gGc"><span>📅</span><div>' + T('Hiển thị lịch Google trong app', 'Show Google Calendar in the app', 'Googleカレンダーをアプリに表示') + '</div><i class="gsw' + (gcOn() ? ' on' : '') + '"></i></button>' +
      '<p class="edn">' + T('Chỉ đọc. Sự kiện app đã đẩy lên Google không hiện lại lần hai. Dùng quyền Google đã cấp khi đăng nhập.', 'View only. Events you sent from this app are not shown twice.', '閲覧のみ。このアプリから登録した予定は重複して表示されません。') + '</p>';
    ed.insertAdjacentHTML('beforeend', '<div class="gear-row ws"><span>🗓️</span><div>' + T('Tuần bắt đầu từ', 'Week starts on', '週の開始日') + '</div><div class="wseg"><button data-ws="1">' + T('Thứ Hai', 'Monday', '月曜') + '</button><button data-ws="0">' + T('Chủ nhật', 'Sunday', '日曜') + '</button></div></div>');
    var wsOn = function () { ed.querySelectorAll('[data-ws]').forEach(function (b) { b.classList.toggle('on', (b.dataset.ws === '0') === sunFirst()); }); }; wsOn();
    ed.querySelector('.wseg').onclick = function (e) { var b = e.target.closest('[data-ws]'); if (!b) return; localStorage.setItem(WS_KEY, b.dataset.ws); gc.cache = {}; wsOn(); render(); };
    ed.querySelector('#gBd').onclick = function () { openList('bd'); };
    ed.querySelector('#gCd').onclick = openCompany;
    ed.querySelector('#gGc').onclick = function () { var on = !gcOn(); ed.querySelector('.gsw').classList.toggle('on', on); setGc(on); };
  }
  function openCompany() {
    closeEd();
    var ed = mkEd();
    ed.innerHTML = '<div class="grab"></div><h2>' + T('Lịch làm việc công ty', 'Company calendar', '会社カレンダー') + '</h2>' +
      '<button class="gear-row" id="coDays"><span>⭐</span><div>' + T('Chỉnh sửa ngày đặc biệt', 'Edit special days', '記念日を編集') + '</div><em>›</em></button>' +
      '<button class="gear-row" id="coFile"><span>📄</span><div>' + T('Tạo lịch từ file', 'Create calendar from a file', 'ファイルから作成') + '</div><em>›</em></button>';
    ed.querySelector('#coDays').onclick = function () { openList('cd'); };
    ed.querySelector('#coFile').onclick = pickCoFile;
  }

  /* ---------- tạo / cập nhật lịch công ty từ file ---------- */
  function pickCoFile() {
    var i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf,image/*'; i.style.display = 'none';
    i.onchange = function () { var f = i.files[0]; i.remove(); if (f) readCoFile(f); };
    document.body.appendChild(i); i.click();
  }
  function fileLine(f) { return '<div class="hf-f"><svg viewBox="0 0 24 24"><path d="M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6"/></svg><span>' + esc(f.name || '') + '</span></div>'; }
  function readCoFile(f, ai) {
    closeEd(); var ed = mkEd(), gone = false;
    ed.innerHTML = '<div class="grab"></div><h2>' + T('Tạo lịch từ file', 'Create calendar from a file', 'ファイルから作成') + '</h2>' + fileLine(f) + '<div class="hf-b"><i></i><span></span></div><button class="save ghost">' + T('Hủy', 'Cancel', 'キャンセル') + '</button>';
    var msg = ed.querySelector('.hf-b span'), alive = function () { return !gone && ed.isConnected; };
    ed.querySelector('.save').onclick = function () { gone = true; openCompany(); };
    SalesHub.coFile.read(f, { ai: ai, busy: function (k) { msg.textContent = k === 'ai' ? T('Gemini đang đọc…', 'Gemini is reading…', 'Geminiで読み取り中…') : T('Đang đọc trên máy…', 'Reading on this device…', '端末で読み取り中…'); } }).then(function (r) {
      if (alive()) reviewCo(f, r);
    }).catch(function (e) {
      if (!alive()) return;
      ed.querySelector('.hf-b').className = 'hf-b err'; msg.textContent = (e && e.message) || T('Không đọc được file này', 'Couldn’t read this file', '読み取れませんでした');
    });
  }
  // Gom các đoạn ngày liền nhau: 04/02 – 10/02
  function spans(days) {
    var out = [];
    days.forEach(function (s) { var l = out[out.length - 1]; if (l && Math.round((dayOf(s) - dayOf(l[1])) / 864e5) === 1) l[1] = s; else out.push([s, s]); });
    function dm(s) { return s.slice(8) + '/' + s.slice(5, 7); }
    return out.map(function (x) { return dm(x[0]) + (x[1] !== x[0] ? ' – ' + dm(x[1]) : ''); }).join(', ');
  }
  // File trùng năm với lịch đang có: thay hẳn lịch năm đó, không giữ lại ngày nào của lịch cũ (Kevin 24/12)
  function reviewCo(f, r) {
    loadCompany();
    var y = String(r.year), fresh = !Object.keys(COMPANY).some(function (k) { return k.slice(0, 4) === y; });
    var rows = r.groups.map(function (g) { return { g: g, on: true }; });
    // Thay lịch cũ thì 3 ngày riêng gắn sẵn (còn nguyên tên) thành 3 dòng trống; ngày người dùng tự sửa hoặc thêm vẫn giữ
    var own = fresh ? [] : companyDays().filter(isBaseDay), clr = !!own.length;
    closeEd(); var ed = mkEd();
    function nm(n) { return LG() === 'vi' ? n : LG() === 'ja' ? (COMPANY_JA[n] || COMPANY_EN[n] || n) : (COMPANY_EN[n] || n); }
    function draw() {
      var on = rows.filter(function (x) { return x.on; }), n = on.reduce(function (a, x) { return a + x.g.days.length; }, 0);
      ed.innerHTML = '<div class="grab"></div><h2>' + T('Lịch ' + y, 'Calendar ' + y, y + '年カレンダー') + '</h2>' + fileLine(f) +
        '<div class="hf-h"><b>' + T(on.length + ' kỳ nghỉ · ' + n + ' ngày', on.length + ' holidays · ' + n + ' days', on.length + '件 · ' + n + '日') + '</b>' +
        (fresh ? '<span class="hf-t add">' + T('Năm mới', 'New', '新規') + '</span>' : '<span class="hf-t chg">' + T('Thay lịch ' + y + ' cũ', 'Replaces current ' + y, '現在の' + y + '年を置き換え') + '</span>') + '</div><div class="hf-l">' +
        rows.map(function (x, i) {
          return '<button class="hf-r' + (x.on ? ' on' : '') + '" data-i="' + i + '"><i>' + (x.on ? '✓' : '') + '</i><span><b>' + esc(nm(x.g.name)) + '</b><small>' + spans(x.g.days) + '</small></span></button>';
        }).join('') + (own.length ? '<button class="hf-r' + (clr ? ' on' : '') + '" data-clr><i>' + (clr ? '✓' : '') + '</i><span><b>' + T('Để trống ' + own.length + ' ngày riêng cũ', 'Clear ' + own.length + ' old special days', '以前の記念日' + own.length + '件を空欄にする') + '</b><small>' + own.map(function (x) { return esc(cdName(x, LG())); }).join(', ') + '</small></span></button>' : '') + '</div>' +
        (r.ai || !SalesHub.geminiKey() ? '' : '<button class="hf-ai">' + T('Đọc lại bằng AI', 'Read again with AI', 'AIで再読み取り') + '</button>') +
        '<div class="hf-2"><button class="save ghost" id="hfNo">' + T('Hủy', 'Cancel', 'キャンセル') + '</button>' +
        '<button class="save" id="hfOk"' + (on.length ? '' : ' disabled') + '>' + (fresh ? T('Tạo lịch ' + y, 'Create ' + y, y + '年を作成') : T('Thay lịch ' + y, 'Replace ' + y, y + '年を置き換える')) + '</button></div>';
      ed.querySelectorAll('.hf-r').forEach(function (b) { b.onclick = function () { var t = ed.querySelector('.hf-l').scrollTop; if (b.dataset.i == null) clr = !clr; else rows[+b.dataset.i].on = !rows[+b.dataset.i].on; draw(); ed.querySelector('.hf-l').scrollTop = t; }; });
      ed.querySelector('#hfNo').onclick = function () { closeEd(); render(); };
      var a = ed.querySelector('.hf-ai'); if (a) a.onclick = function () { readCoFile(f, true); };
      ed.querySelector('#hfOk').onclick = save;
    }
    function save() {
      var out = {};
      rows.forEach(function (x) { if (x.on) x.g.days.forEach(function (d) { if (!out[d]) out[d] = x.g.name; }); });
      var all = holidays(); all[y] = out;
      if (!keep(HOL_KEY, all)) return;
      if (clr) keep(CD_KEY, companyDays().map(function (x) { return isBaseDay(x) ? { id: x.id, slot: 1, m: 0, d: 0, vi: '', en: '', ja: '', c: x.c, k: x.k } : x; }));
      closeEd(); state.yr = false; state.y = +y; state.m = +Object.keys(out).sort()[0].slice(5, 7) - 1; render();
      SalesHub.toast(fresh ? T('Đã tạo lịch ' + y, 'Calendar ' + y + ' created', y + '年を作成しました') : T('Đã thay lịch ' + y, 'Calendar ' + y + ' replaced', y + '年を置き換えました'));
    }
    draw();
  }
  function mkEd() {
    var root = document.getElementById('calRoot'), ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'edOv';
    ov.onclick = function () { closeEd(); render(); };
    var ed = document.createElement('div'); ed.className = 'dlg ed'; ed.id = 'ed';
    root.appendChild(ov); root.appendChild(ed); return ed;
  }
  function closeEd() { ['edOv', 'ed'].forEach(function (id) { var x = document.getElementById(id); if (x) x.remove(); }); }
  var TRASH = '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  var DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  /* Sinh nhật → Google Calendar: mỗi người một sự kiện lặp hằng năm lúc 9:00, để iPhone hiện thông báo theo mức báo trước của nhóm.
   * ask = true (bấm LƯU): được mở cửa sổ đăng nhập. Còn lại chỉ chạy khi phiên Google còn hạn. */
  var bdBusy = false;
  function bdSig(b, al) { return [b.name, b.m, b.d, al].join('|'); }
  function bdNext(b) {
    var t = new Date(), t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()), y = t.getFullYear(), dd = function (y) { return Math.min(b.d, new Date(y, b.m, 0).getDate()); };
    if (new Date(y, b.m - 1, dd(y)) < t0) y++;
    return iso(y, b.m - 1, dd(y));
  }
  function patchBd(id, p) { keep(BD_KEY, birthdays().map(function (b) { return b.id === id ? Object.assign(b, p) : b; })); }
  function syncBd(ask) {
    var set = bdSet(), SH = window.SalesHub, off = [], todo = [];
    birthdays().forEach(function (b) {
      var al = set[bdG(b)], want = set.gg && al >= 0;
      if (!want) { if (b.gcalId) off.push(b); } else if (!b.gcalId || b.gs !== bdSig(b, al)) todo.push({ b: b, al: al });
    });
    if (off.length) { off.forEach(function (b) { patchBd(b.id, { gcalId: '', gs: '' }); }); SH.gcal.drop(off.map(function (b) { return b.gcalId; })); }
    if (!todo.length || bdBusy || !(ask || gcToken())) return;
    bdBusy = true; var n = 0;
    todo.reduce(function (p, x) {
      return p.then(function () {
        var b = x.b;
        return SH.gcal.upsertEvent({ gcalId: b.gcalId || '', title: '🎂 ' + T('Sinh nhật ' + b.name, b.name + '’s birthday', b.name + 'の誕生日'), date: bdNext(b), start: '09:00', end: '09:15', alarm: x.al,
          rrule: b.m === 2 && b.d === 29 ? 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1' : 'RRULE:FREQ=YEARLY' }).then(function (id) {
          n++;
          // Bị xóa trong lúc đang gửi: gỡ luôn bản vừa tạo
          if (!birthdays().some(function (y) { return y.id === b.id; })) SH.gcal.drop([id]); else patchBd(b.id, { gcalId: id, gs: bdSig(b, x.al) });
        });
      });
    }, Promise.resolve()).then(function () {
      bdBusy = false; if (ask) SH.toast(T('Đã lưu ' + n + ' sinh nhật vào Google Calendar', n + ' birthdays saved to Google Calendar', n + '件をGoogleカレンダーに保存しました'));
      syncBd(false);
    }, function (e) { bdBusy = false; if (ask) SH.toast(T('Chưa thêm được vào Google Calendar: ', 'Couldn’t add to Google Calendar: ', 'Googleカレンダーに追加できませんでした：') + e.message); });
  }
  // Hình 3 nhóm sinh nhật, vẽ riêng: gia đình trong nhà, hai người bạn khoác vai, đồng nghiệp đeo cà vạt cầm cặp
  function face(x, y, r, sk) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + sk + '"/><circle cx="' + (x - r * .38) + '" cy="' + (y + r * .08) + '" r="' + r * .13 + '" fill="#3B2A2A"/><circle cx="' + (x + r * .38) + '" cy="' + (y + r * .08) + '" r="' + r * .13 + '" fill="#3B2A2A"/><path d="M' + (x - r * .32) + ' ' + (y + r * .4) + 'q' + r * .32 + ' ' + r * .34 + ' ' + r * .64 + ' 0" fill="none" stroke="#3B2A2A" stroke-width="' + r * .15 + '" stroke-linecap="round"/><circle cx="' + (x - r * .66) + '" cy="' + (y + r * .36) + '" r="' + r * .17 + '" fill="#FF9C94" opacity=".7"/><circle cx="' + (x + r * .66) + '" cy="' + (y + r * .36) + '" r="' + r * .17 + '" fill="#FF9C94" opacity=".7"/>'; }
  function hair(x, y, r, c) { return '<path d="M' + (x - r * 1.06) + ' ' + (y + r * .1) + 'a' + r * 1.06 + ' ' + r * 1.1 + ' 0 0 1 ' + r * 2.12 + ' 0q-' + r * .5 + '-' + r * .1 + '-' + r * .8 + '-' + r * .55 + 'q-' + r * .5 + ' ' + r * .5 + '-' + r * 1.32 + ' ' + r * .55 + 'z" fill="' + c + '"/>'; }
  function gsvg(s) { return '<svg class="bdi3" viewBox="0 0 64 64" aria-hidden="true">' + s + '</svg>'; }
  var BDGI = {
    fam: gsvg('<path d="M32 3 4 26h6v32h44V26h6z" fill="#FFE3B8"/><path d="M32 2 2.500 26.500q3 4 6.500 1.500L32 10l23 18q3.500 2.500 6.500-1.500z" fill="#F0574B"/><path d="M32 23c-2-4-8-2-6 2 1 2 4 4 6 5.500 2-1.500 5-3.500 6-5.500 2-4-4-6-6-2z" fill="#F0574B" transform="translate(0 -6)"/>' +
      '<path d="M10 58q0-11 10-11t10 11z" fill="#4C8DF0"/><path d="M34 58q0-11 10-11t10 11z" fill="#F07FA8"/><path d="M36.500 40q-1.500-13 7.500-13t7.500 13l1 6H35.500z" fill="#7A4326"/>' + face(20, 39, 8, '#FFD2AE') + hair(20, 38, 8, '#4A2E22') + face(44, 39, 7.600, '#FFDABB') + hair(44, 38, 7.600, '#7A4326') +
      '<path d="M24 61q0-8 8-8t8 8z" fill="#FFC533"/>' + face(32, 50, 6, '#FFDABB') + hair(32, 49, 6, '#5B3826')),
    fri: gsvg('<circle cx="32" cy="32" r="29" fill="#D9F1E4"/><path d="M7 47q3-9 13-9 12 0 13 16v7Q17 61 7 47z" fill="#2FA36B"/><path d="M57 47q-3-9-13-9-12 0-13 16v7q16 0 26-14z" fill="#F7A531"/><path d="M19 45q13-6 27 0" fill="none" stroke="#FFD2AE" stroke-width="5" stroke-linecap="round"/>' +
      face(20, 28, 10.500, '#FFD2AE') + hair(20, 27, 10.500, '#33261F') + '<path d="M33.500 30q-2-15 10.500-15t10.500 15q1 6-1 9H34.500q-2-3-1-9z" fill="#A0522D"/>' + face(44, 28, 10, '#FFDABB') + hair(44, 27, 10, '#A0522D') +
      '<path d="M32 5l1.600 3.400 3.700.5-2.700 2.600.6 3.700-3.200-1.800-3.200 1.800.6-3.700-2.700-2.600 3.700-.5z" fill="#FFC533"/>'),
    col: gsvg('<circle cx="32" cy="32" r="29" fill="#DCE8FB"/><path d="M12 55q2-15 20-15t20 15q-8 6.500-20 6.500T12 55z" fill="#2F4F86"/><path d="M25 41l7 9 7-9-7-3z" fill="#fff"/><path d="M30 43.500h4l-1 3 2.500 9L32 59l-3.500-3.500 2.500-9z" fill="#E23B30"/>' +
      face(32, 26, 12.500, '#FFD2AE') + hair(32, 25, 12.500, '#33261F') + '<rect x="40" y="46" width="19" height="14" rx="3" fill="#B06A35"/><path d="M46 46v-2.500h7V46" fill="none" stroke="#7E4820" stroke-width="2.400" stroke-linejoin="round"/><path d="M40 52h19" stroke="#7E4820" stroke-width="1.600"/><rect x="47.500" y="50.300" width="4" height="3.800" rx="1" fill="#FFC533"/>')
  };
  function openList(kind) {
    var lg = LG(), isBd = kind === 'bd', rows, set = bdSet(), tab = 'fam';
    rows = (isBd ? birthdays() : companyDays()).map(function (r) {
      return { id: r.id || uid(), slot: r.slot, g: isBd ? bdG(r) : '', m: r.m, d: r.d, old: isBd ? (r.name || '') : '', text: isBd ? (r.name || '') : cdName(r, lg) || '', c: r.c, k: r.k, vi: r.vi, en: r.en, ja: r.ja || (lg === 'ja' ? cdName(r, 'ja') : '') };
    });
    if (isBd) { var full = BD_G.filter(function (g) { return rows.some(function (r) { return r.g === g.id; }); })[0]; if (full) tab = full.id; }
    closeEd(); var ed = mkEd();
    if (isBd) document.getElementById('edOv').onclick = function () { closeEd(); render(); syncBd(false); };
    // Mọi thay đổi được lưu ngay, đóng cửa sổ mà chưa bấm LƯU cũng không mất
    function persist(final) {
      if (isBd) {
        var was = {}; birthdays().forEach(function (b) { was[b.id] = b; });
        var out = rows.map(function (r) {
          var o = { id: r.id, g: r.g, m: r.m, d: r.d, name: String(r.text).trim() || (final ? '' : r.old || '') }, w = was[r.id];
          if (w && w.gcalId) { o.gcalId = w.gcalId; o.gs = w.gs; }
          return o;
        }).filter(function (r) { delete was[r.name ? r.id : '']; return r.name; });
        var gone = Object.keys(was).map(function (k) { return was[k].gcalId; }).filter(Boolean);
        var ok = keep(BD_KEY, out); keep(BDG_KEY, set);
        if (ok && gone.length) window.SalesHub.gcal.drop(gone);
        return ok;
      }
      return keep(CD_KEY, rows.filter(function (r) { return r.slot || String(r.text).trim(); }).map(function (r) {
        if (!String(r.text).trim()) return { id: r.id, slot: 1, m: 0, d: 0, vi: '', en: '', ja: '', c: r.c, k: r.k };
        var o = { id: r.id, m: r.m, d: r.d, c: r.c || '#D9CCF0', k: r.k || '#5B3E96', vi: r.vi || r.text.trim(), en: r.en || r.text.trim() };
        if (r.ja) o.ja = r.ja;
        if (lg === 'vi') o.vi = r.text.trim(); else if (lg === 'ja') o.ja = r.text.trim(); else o.en = r.text.trim();
        return o;
      }));
    }
    function sortRows() { rows.sort(function (a, b) { return ((a.m || 99) * 100 + a.d) - ((b.m || 99) * 100 + b.d); }); }
    function draw() {
      sortRows();
      ed.innerHTML = '<div class="grab"></div><h2>' + (isBd ? T('Sinh nhật bạn bè, người thân', 'Friends & family birthdays', '友人・家族の誕生日') : T('Chỉnh sửa ngày đặc biệt', 'Edit special days', '記念日を編集')) + '</h2>' +
        (isBd ? '<div class="bdseg">' + BD_G.map(function (g) { var n = rows.filter(function (r) { return r.g === g.id; }).length; return '<button data-g="' + g.id + '" class="' + (g.id === tab ? 'on' : '') + '">' + BDGI[g.id] + '<span>' + T(g.vi, g.en, g.ja) + (n ? ' <small>' + n + '</small>' : '') + '</span></button>'; }).join('') + '</div><div class="bdal"></div>' : '') +
        '<div class="cols' + (isBd ? ' g' : '') + '"><span>' + T('Ngày', 'Date', '日付') + '</span><span>' + (isBd ? T('Tên', 'Name', '名前') : T('Sự kiện', 'Event', '行事')) + '</span>' + (isBd ? '<span>' + T('Nhóm', 'Group', '区分') + '</span>' : '') + '<span></span></div>' +
        '<div class="edrows">' + rows.map(function (r, i) {
          if (isBd && r.g !== tab) return '';
          return '<div class="ln' + (isBd ? ' g' : '') + '" data-i="' + i + '"><button class="dt" data-a="date">' + (r.m ? p2(r.d) + '/' + p2(r.m) : '– / –') + '</button><input class="nm" value="' + esc(r.text) + '" placeholder="' + (isBd ? 'Mr.' : '') + '">' + (isBd ? '<label class="bdg"><i>' + BDGI[r.g] + '</i><select aria-label="' + T('Nhóm', 'Group', 'グループ') + '">' + BD_G.map(function (g) { return '<option value="' + g.id + '"' + (g.id === r.g ? ' selected' : '') + '>' + T(g.vi, g.en, g.ja) + '</option>'; }).join('') + '</select></label>' : '') + '<button class="tr" data-a="del" aria-label="' + T('Xóa', 'Delete', '削除') + '">' + TRASH + '</button></div>';
        }).join('') + '</div>' +
        '<div class="edadd' + (isBd ? ' two' : '') + '"><button class="addrow" id="edAdd">' + (isBd ? T('+ Thêm người', '+ Add person', '＋ 人を追加') : T('+ Thêm ngày riêng', '+ Add day', '＋ 行事を追加')) + '</button>' +
        (isBd ? '<button class="addrow" id="edPaste">' + T('Dán danh sách', 'Paste a list', 'リストを貼り付け') + '</button>' : '') + '</div>' +
        (isBd ? '<button class="gear-row" id="edGg" role="switch" aria-checked="' + set.gg + '"><span>📅</span><div>' + T('Báo qua Google Calendar', 'Remind via Google Calendar', 'Googleカレンダーで通知') + '</div><i class="gsw' + (set.gg ? ' on' : '') + '"></i></button>' : '') +
        (isBd ? '' : '<p class="edn">' + T('Ngày nghỉ quốc gia giữ cố định, không sửa ở đây.', 'National holidays are fixed and cannot be edited here.', '国民の祝日は固定です。ここでは編集できません。') + '</p>') +
        '<button class="save" id="edSave">' + T('Lưu', 'Save', '保存') + '</button>';
      ed.querySelectorAll('.ln').forEach(function (ln) {
        var i = +ln.dataset.i;
        ln.querySelector('.nm').addEventListener('input', function (e) { rows[i].text = e.target.value; if (isBd) persist(); });
        var sel = ln.querySelector('.bdg select'); if (sel) sel.onchange = function () { rows[i].g = sel.value; persist(); draw(); };
        ln.querySelector('.dt').onclick = function () { pickDate(ed, rows[i].m || new Date().getMonth() + 1, rows[i].d || new Date().getDate(), function (m, d) { rows[i].m = m; rows[i].d = d; if (isBd) persist(); draw(); }); };
        ln.querySelector('.tr').onclick = function () {
          if (isBd && rows[i].text.trim() && !confirm(T('Xóa sinh nhật của ' + rows[i].text.trim() + '?', 'Delete ' + rows[i].text.trim() + '’s birthday?', rows[i].text.trim() + 'の誕生日を削除しますか？'))) return;
          rows.splice(i, 1); if (isBd) persist(); draw();
        };
      });
      ed.querySelector('#edAdd').onclick = function () { var t = new Date(); rows.push({ id: uid(), g: isBd ? tab : '', m: t.getMonth() + 1, d: t.getDate(), text: '', c: '#D9CCF0', k: '#5B3E96' }); draw(); var ins = Array.prototype.filter.call(ed.querySelectorAll('.nm'), function (x) { return !x.value; }); ins[ins.length - 1].focus(); };
      if (isBd) ed.querySelector('#edPaste').onclick = function () {
        pasteList(ed, function (list) {
          list.forEach(function (n) { if (!rows.some(function (r) { return r.m === n.m && r.d === n.d && r.text === n.name; })) rows.push({ id: uid(), g: tab, m: n.m, d: n.d, text: n.name, old: n.name }); });
          var ok = persist();
          if (!state.layers.bd) { var ly = Object.assign({}, state.layers); ly.bd = true; writeLayers(ly); }
          render(); draw();
          if (ok) window.SalesHub.toast(T('Đã lưu ' + birthdays().length + ' sinh nhật', birthdays().length + ' birthdays saved', birthdays().length + '件の誕生日を保存しました'));
        });
      };
      if (isBd) {
        ed.querySelectorAll('.bdseg button').forEach(function (b) { b.onclick = function () { tab = b.dataset.g; draw(); }; });
        ed.querySelector('#edGg').onclick = function () { set.gg = !set.gg; persist(); draw(); };
        // Cùng ô "Báo trước" với sự kiện: chọn một mức thì bật luôn Google Calendar
        window.SalesHub.meet.alarmRow(ed.querySelector('.bdal'), set[tab], function (v) { set[tab] = v; if (v >= 0) set.gg = true; persist(); draw(); }, true);
      }
      ed.querySelector('#edSave').onclick = function () {
        if (rows.some(function (r) { return !r.m && String(r.text).trim(); })) return window.SalesHub.toast(T('Chọn ngày', 'Choose a date', '日付を選んでください'));
        sortRows();
        if (persist(true)) { closeEd(); render(); if (isBd) syncBd(true); }
      };
    }
    draw();
  }
  // "Tên: ngày/tháng" mỗi dòng; chỉ lưu trên máy
  function parseBirthdays(txt) {
    var out = [];
    String(txt).replace(/&amp;/g, '&').split(/\r?\n/).forEach(function (ln) {
      var m = ln.match(/^\s*(.*?)\s*[:：]\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*$/); if (!m) return;
      var d = +m[2], mo = +m[3]; if (mo < 1 || mo > 12 || d < 1 || d > DAYS[mo - 1] || !m[1]) return;
      out.push({ name: m[1], m: mo, d: d });
    });
    return out;
  }
  function pasteList(host, cb) {
    var w = document.createElement('div'); w.className = 'wheelbox fx';
    w.innerHTML = '<div class="dim"></div><div class="wheel"><b>' + T('Dán danh sách sinh nhật', 'Paste birthday list', '誕生日リストを貼り付け') + '</b>' +
      '<textarea class="pta" id="pTx" placeholder="Mr. A: 5/1"></textarea><div class="pcnt" id="pCnt"></div>' +
      '<div class="acts"><button class="save ghost" id="wX">' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button class="save" id="wOk">' + T('Nhập', 'Import', '取り込み') + '</button></div></div>';
    host.appendChild(w);
    var tx = w.querySelector('#pTx'), cnt = w.querySelector('#pCnt');
    tx.addEventListener('input', function () { var n = parseBirthdays(tx.value).length; cnt.textContent = n ? T('Nhận được ' + n + ' người', n + ' people found', n + '人') : ''; });
    w.querySelector('#wX').onclick = function () { w.remove(); };
    w.querySelector('#wOk').onclick = function () { var l = parseBirthdays(tx.value); w.remove(); if (l.length) cb(l); };
  }
  // cửa sổ kéo chọn tháng và ngày (số nằm giữa khung tô màu)
  function pickDate(host, m0, d0, cb) {
    var w = document.createElement('div'); w.className = 'wheelbox';
    var mi = m0 - 1, di = d0 - 1;
    w.innerHTML = '<div class="dim"></div><div class="wheel"><b>' + T('Chọn ngày', 'Pick a date', '日付を選択') + '</b><div class="lbs"><span>' + T('Tháng', 'Month', '月') + '</span><span>' + T('Ngày', 'Day', '日') + '</span></div>' +
      '<div class="wh"><div class="band"></div><div class="wc" id="wcm"></div><div class="wc" id="wcd"></div></div>' +
      '<div class="acts"><button class="save ghost" id="wX">' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button class="save" id="wOk">' + T('Xong', 'Done', '完了') + '</button></div></div>';
    host.appendChild(w);
    var cm = w.querySelector('#wcm'), cd = w.querySelector('#wcd');
    function fill(col, n, sel) {
      col.innerHTML = Array.apply(null, Array(n)).map(function (_, i) { return '<div class="' + (i === sel ? 'c' : '') + '">' + p2(i + 1) + '</div>'; }).join('');
      col.scrollTop = sel * 36;
    }
    fill(cm, 12, mi); fill(cd, DAYS[mi], Math.min(di, DAYS[mi] - 1));
    function idx(col) { return Math.max(0, Math.min(col.children.length - 1, Math.round(col.scrollTop / 36))); }
    function mark(col) { var k = idx(col); Array.prototype.forEach.call(col.children, function (c, i) { c.classList.toggle('c', i === k); }); return k; }
    var t1, t2;
    cm.addEventListener('scroll', function () {
      var k = mark(cm); clearTimeout(t1);
      t1 = setTimeout(function () { var cur = idx(cd); mi = k; if (cd.children.length !== DAYS[mi]) fill(cd, DAYS[mi], Math.min(cur, DAYS[mi] - 1)); }, 120);
    });
    cd.addEventListener('scroll', function () { mark(cd); });
    w.querySelector('#wX').onclick = function () { w.remove(); };
    w.querySelector('#wOk').onclick = function () { var m = idx(cm) + 1, d = Math.min(idx(cd) + 1, DAYS[m - 1]); w.remove(); cb(m, d); };
  }

  // chạm ô tháng: kéo chọn tháng và năm để nhảy nhanh
  function pickMonth() {
    var lg = LG(), w = document.createElement('div'); w.className = 'wheelbox fx';
    var y0 = new Date().getFullYear(), Y = []; for (var y = y0 - 6; y <= y0 + 6; y++) Y.push(y);
    var MN = lg === 'ja' ? null : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function ml(i) { return lg === 'ja' ? (i + 1) + '月' : lg === 'en' ? MN[i] : T('Tháng ', '', '') + (i + 1); }
    w.innerHTML = '<div class="dim"></div><div class="wheel"><b>' + T('Chọn tháng và năm', 'Pick month and year', '年月を選択') + '</b><div class="lbs"><span>' + T('Tháng', 'Month', '月') + '</span><span>' + T('Năm', 'Year', '年') + '</span></div>' +
      '<div class="wh"><div class="band"></div><div class="wc" id="wcm"></div><div class="wc" id="wcy"></div></div>' +
      '<div class="acts"><button class="save ghost" id="wX">' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button class="save" id="wOk">' + T('Chọn', 'Go', '移動') + '</button></div></div>';
    document.getElementById('calRoot').appendChild(w);
    var cm = w.querySelector('#wcm'), cy = w.querySelector('#wcy');
    cm.innerHTML = Array.apply(null, Array(12)).map(function (_, i) { return '<div class="' + (i === state.m ? 'c' : '') + '">' + ml(i) + '</div>'; }).join('');
    cy.innerHTML = Y.map(function (y) { return '<div class="' + (y === state.y ? 'c' : '') + '">' + y + '</div>'; }).join('');
    cm.scrollTop = state.m * 36; cy.scrollTop = Math.max(0, Y.indexOf(state.y)) * 36;
    function idx(col) { return Math.max(0, Math.min(col.children.length - 1, Math.round(col.scrollTop / 36))); }
    function mark(col) { var k = idx(col); Array.prototype.forEach.call(col.children, function (c, i) { c.classList.toggle('c', i === k); }); }
    cm.addEventListener('scroll', function () { mark(cm); }); cy.addEventListener('scroll', function () { mark(cy); });
    w.querySelector('.dim').onclick = w.querySelector('#wX').onclick = function () { w.remove(); };
    w.querySelector('#wOk').onclick = function () { state.m = idx(cm); state.y = Y[idx(cy)]; state.yr = false; w.remove(); render(); };
  }
  var swipedAt = 0;
  var wired = false;
  function mount(host) {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
    if (!host.querySelector("#calRoot")) host.innerHTML = MARKUP;
    ensureHeader();
    if (!wired) { wire(); wired = true; healLists(); }
    render();
  }
  function wire() {
    var ft = document.getElementById('formTrip');
    if (ft && !document.getElementById('tripManual')) {
      var bx = document.createElement('div'); bx.className = 'trip-btns';
      bx.innerHTML = '<button class="save" id="tripAI">📷 Tạo chuyến từ ảnh</button><button class="save ghost" id="tripManual">Tạo chuyến thủ công</button>';
      ft.appendChild(bx);
      document.getElementById('tripManual').onclick = function () { saveForm(); };
      document.getElementById('tripAI').onclick = function () {
        var m = window.SalesHub && window.SalesHub.trips;
        closeDlg();
        if (m && m.openCreate) m.openCreate(); else alert(T('Tạo chuyến từ ảnh sẽ có sau khi module Công tác được tải.', 'Creating a trip from a photo will work once the Trips module has loaded.', '出張モジュールの読み込み後に写真から作成できます。'));
      };
    }
    if (!document.getElementById('info')) {
      var inf = document.createElement('div'); inf.id = 'info'; inf.className = 'dlg'; inf.hidden = true;
      document.getElementById('calRoot').appendChild(inf);
    }
  document.getElementById('prev').onclick = function () { if (state.yr) { state.y--; return render(); } state.m--; if (state.m < 0) { state.m = 11; state.y--; } window.__flip = -1; render(); };
  document.getElementById('next').onclick = function () { if (state.yr) { state.y++; return render(); } state.m++; if (state.m > 11) { state.m = 0; state.y++; } window.__flip = 1; render(); };
  document.getElementById('today').onclick = function () { var t = new Date(); state.y = t.getFullYear(); state.m = t.getMonth(); render(); };
  document.getElementById('monthLabel').onclick = pickMonth;
  document.getElementById('yrBtn').onclick = function () { state.yr = !state.yr; render(); };
  document.getElementById('yearGrid').addEventListener('click', function (e) { var b = e.target.closest('.ym'); if (b && Date.now() - swipedAt > 400) zoomMonth(b); });
  [document.querySelector('#calRoot .cal'), document.getElementById('yearGrid')].forEach(function (calEl) {
  var sx = 0, sy = 0, st0 = 0;
  calEl.addEventListener('touchstart', function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; st0 = Date.now(); }, { passive: true });
  calEl.addEventListener('touchend', function (e) {
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - st0 < 700) { swipedAt = Date.now(); document.getElementById(dx < 0 ? 'next' : 'prev').click(); }
  }, { passive: true });
  });
  document.getElementById('ov').onclick = closeDlg;
  document.getElementById('save').onclick = saveForm;
  document.getElementById('calTabs').addEventListener('click', function (e) { if (e.target.dataset.tab) setTab(e.target.dataset.tab); });
  seg('leaveType', 'leaveType'); seg('leavePart', 'leavePart');
  document.getElementById('grid').addEventListener('click', function (e) {
    var d = e.target.closest('.d'); if (d && !longFired && Date.now() - swipedAt > 400) openInfo(d.dataset.s);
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
  function goTo(s) { var p = s.split('-'); state.y = +p[0]; state.m = +p[1] - 1; state.yr = false; render(); openInfo(s); }
  // Tìm kiếm trong Lịch: ngày nghỉ, sự kiện, ngày nghỉ công ty, lễ Nhật, chuyến công tác
  function search(q) {
    var SH = window.SalesHub, out = [], hol = [], today = ymd(new Date());
    function nextOn(m, d) { var k = iso(+today.slice(0, 4), m - 1, d); return k >= today ? k : iso(+today.slice(0, 4) + 1, m - 1, d); }
    state.data.events.forEach(function (e) { if (SH.match(q, [e.title, e.loc, e.note, e.mom, SH.meet.names(e)])) out.push({ ic: SH.meet.icon(e), title: e.title, sub: [fmtD(e.date), e.start, e.loc].filter(Boolean).join(' · '), d: e.date, t: e.start || '' }); });
    state.data.leaves.forEach(function (l) { var t = l.type === 'paid' ? T('Nghỉ có phép', 'Paid leave', '有給休暇') : T('Nghỉ không phép', 'Unpaid leave', '無給休暇'); if (SH.match(q, [t, l.note, 'nghi', 'leave', '休暇'])) out.push({ ic: '🌿', title: t + (l.note ? ' · ' + l.note : ''), sub: fmtD(l.date), d: l.date }); });
    birthdays().forEach(function (b) { if (b.m && b.d && SH.match(q, [b.name, 'sinh nhat', 'birthday', '誕生日'])) { var k = nextOn(b.m, b.d); out.push({ ic: '🎂', title: b.name, sub: fmtD(k), d: k }); } });
    allTrips().forEach(function (t) { if (SH.match(q, [t.name])) out.push({ ic: '✈️', title: t.name, sub: fmtD(t.start) + ' – ' + fmtD(t.end), d: t.start, e: t.end }); });
    // Ngày lễ xếp cuối; kỳ nghỉ nhiều ngày liền nhau gộp thành một dòng
    Object.keys(COMPANY).sort().forEach(function (k) {
      if (!SH.match(q, [COMPANY[k], coName(k)])) return;
      var l = hol[hol.length - 1];
      if (l && l.n === COMPANY[k] && Math.round((dayOf(k) - dayOf(l.e)) / 864e5) === 1) l.e = k; else hol.push({ ic: '🏢', title: coName(k), n: COMPANY[k], d: k, e: k });
    });
    Object.keys(JP).forEach(function (k) { if (SH.match(q, [JP[k], 'nhat', 'japan'])) hol.push({ ic: '🇯🇵', title: JP[k], d: k, e: k }); });
    companyDays().forEach(function (x) { if (!x.m || !x.d) return; var k = nextOn(x.m, x.d), n = special(k); if (n && SH.match(q, [x.vi, x.en, x.ja, n.t])) hol.push({ ic: '⭐', title: n.t, d: k, e: k }); });
    hol.forEach(function (h) {
      var c = Math.round((dayOf(h.e) - dayOf(h.d)) / 864e5) + 1;
      h.sub = c > 1 ? (h.d.slice(0, 4) === h.e.slice(0, 4) && LG() !== 'ja' ? fmtDM(h.d) : fmtD(h.d)) + ' – ' + fmtD(h.e) + ' · ' + c + T(' ngày', ' days', '日間') : fmtD(h.d);
    });
    function split(l) {
      var key = function (r) { return r.d + (r.t || ''); }, up = l.filter(function (r) { return (r.e || r.d) >= today; }), old = l.filter(function (r) { return (r.e || r.d) < today; });
      up.sort(function (a, b) { return key(a) < key(b) ? -1 : 1; }); old.sort(function (a, b) { return key(a) > key(b) ? -1 : 1; });
      return [up, old];
    }
    var a = split(out), h = split(hol);
    a[0].forEach(function (r) { r.grp = T('Sắp tới', 'Upcoming', '今後'); }); a[1].forEach(function (r) { r.grp = T('Đã qua', 'Past', '過去'); });
    h = h[0].concat(h[1]); h.forEach(function (r) { r.grp = T('Ngày lễ', 'Holidays', '祝日・休日'); });
    return a[0].concat(a[1], h).map(function (r) { r.go = function () { goTo(r.d); }; return r; });
  }
  function fmtD(s) { var p = s.split('-'), l = LG(); return l === 'ja' ? p[0] + '/' + +p[1] + '/' + +p[2] : l === 'en' ? +p[2] + ' ' + MN_EN[p[1] - 1] + ' ' + p[0] : p[2] + '/' + p[1] + '/' + p[0]; }
  function fmtDM(s) { var p = s.split('-'), l = LG(); return l === 'ja' ? +p[1] + '/' + +p[2] : l === 'en' ? +p[2] + ' ' + MN_EN[p[1] - 1] : p[2] + '/' + p[1]; }
  window.SalesHub = window.SalesHub || {};
  window.SalesHub.search = window.SalesHub.search || {};
  window.SalesHub.search.calendar = search;
  window.SalesHub.calendar = window.SalesHubCalendar = { mount: mount, state: state, save: save, render: render, openDlg: openDlg, goTo: goTo,
    // Dùng cho bản máy tính: cùng dữ liệu và quy tắc, chỉ khác cách vẽ
    kit: { refresh: function () { loadCompany(); readLayers(); }, company: function (s) { return COMPANY[s] ? coName(s) : ''; }, jp: function (s) { return JP[s] || ''; }, special: special, birthdays: bdOn, allBirthdays: birthdays, nextBirthday: bdNext, leave: leaveOn, leaveBg: lvBg,
      lunar: lunarOf, rokuyo: function (dt) { return RK[jpInfo(dt).rk]; }, sekki: function (dt) { var j = jpInfo(dt); return j.sek >= 0 ? SEK_JA[j.sek] : j.set ? '節分' : j.hig ? '彼岸' : ''; }, sunFirst: sunFirst, colOf: colOf, chips: CHIPS, label: chipLabel, toggle: toggleChip, trips: allTrips, items: tripItems, google: function (s) { return gcOn() ? gcEvents(s) : []; }, gcal: { on: gcOn, set: setGc, ready: function () { return !!gcToken(); }, error: function () { return gc.err; } }, dayNotes: dayNotes, noteLine: noteLine, addLeave: addLeave, gear: openGear, info: openInfo, stats: renderStats, work: openWork, COLOR: COLOR } };
})();
