/* MeishiDesk — tab Danh bạ: danh sách (A–Z hoặc theo công ty), chi tiết, sửa, tìm kiếm, lưu vào iPhone. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var esc = function (s) { return SH.esc(s); };
  var T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var mode = 'az';
  var LG = ['en', 'ja', 'vi'];

  function first(o) { return o ? (o.en || o.vi || o.ja || '') : ''; }
  function others(o) { var f = first(o); return LG.map(function (l) { return o && o[l]; }).filter(function (v) { return v && v !== f; }); }
  // Thông tin rút gọn theo ngôn ngữ app: app tiếng Nhật thì ưu tiên tiếng Nhật, còn lại ưu tiên tiếng Anh (thiếu thì lấy ngôn ngữ khác)
  function pick(o) { if (!o) return ''; return SH.lang() === 'ja' ? (o.ja || o.en || o.vi || '') : (o.en || o.vi || o.ja || ''); }
  // Khách đã có phiên âm カタカナ thì hiện theo tên tiếng Nhật (Kevin 25/12)
  function jaName(c) { return c.kana && c.name && c.name.ja ? c.name.ja : ''; }
  function listName(c) { return jaName(c) || pick(c.name) || pick(c.company) || T('(Chưa có tên)', '(No name)', '(名前なし)'); }
  function mapUrl(q) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q); }
  var IC = {
    call: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    mail: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    pin: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>'
  };
  // Phòng ban + chức vụ (thẻ lưu từ bản cũ: cả hai nằm chung trong title)
  function role(c) { return [pick(c.dept), pick(c.title)].filter(Boolean).join(' · ').replace(/\s*\n\s*/g, ' · '); }
  // Ngày nhận danh thiếp = ngày lưu lần đầu; thẻ cũ thiếu createdAt thì đọc từ mã thẻ
  function addedAt(c) {
    if (c.createdAt) return +c.createdAt;
    var m = /^c([a-z0-9]{8})[a-z0-9]{4}$/.exec(c.id || ''), t = m ? parseInt(m[1], 36) : 0;
    return t > 1.5e12 && t < 4e12 ? t : +c.updatedAt || 0;
  }
  function dayText(t) {
    var d = new Date(t), n = new Date();
    if (d.toDateString() === n.toDateString()) return T('Hôm nay', 'Today', '今日');
    return SH.dm(d, d.getFullYear() !== n.getFullYear());
  }

  /* ---------- xếp あかさたな khi app tiếng Nhật ----------
   * Lấy カナ đã nhập; chưa có thì đoán từ họ viết chữ Latin (chỉ để xếp, không hiện ra màn hình). */
  var ROWS = [['あ', 'アイウエオヴ'], ['か', 'カキクケコ'], ['さ', 'サシスセソ'], ['た', 'タチツテト'], ['な', 'ナニヌネノ'], ['は', 'ハヒフヘホ'], ['ま', 'マミムメモ'], ['や', 'ヤユヨ'], ['ら', 'ラリルレロ'], ['わ', 'ワヰヱヲン']];
  function toKata(v) { return String(v || '').normalize('NFKC').replace(/[\u3041-\u3096]/g, function (x) { return String.fromCharCode(x.charCodeAt(0) + 96); }); }
  function kanaBase(v) {
    return toKata(v).normalize('NFD').replace(/[\u3099\u309a]/g, '').normalize('NFC')
      .replace(/[ァィゥェォッャュョヮ]/g, function (x) { return { 'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ' }[x]; });
  }
  var ROMA = { '': 'アイウエオ', k: 'カキクケコ', s: 'サシスセソ', t: 'タチツテト', n: 'ナニヌネノ', h: 'ハヒフヘホ', m: 'マミムメモ', y: 'ヤイユエヨ', r: 'ラリルレロ', w: 'ワイウエヲ', g: 'カキクケコ', z: 'サシスセソ', j: 'サシスセソ', d: 'タチツテト', b: 'ハヒフヘホ', p: 'ハヒフヘホ', f: 'ハヒフヘホ' };
  function romaKana(w) {
    var o = '', x = w.toLowerCase().replace(/[^a-z]/g, '').replace(/tsu/g, 'tu').replace(/shi/g, 'si').replace(/chi/g, 'ti').replace(/sh/g, 'sy').replace(/ch/g, 'ty').replace(/([kstpgdbz])\1/g, 'q$1').replace(/m(?=[bp])/g, 'n'), m;
    while (x) {
      if (x[0] === 'q') { o += 'ツ'; x = x.slice(1); }
      else if ((m = /^([kstnhmrgzjdbpf]?)(y?)([aiueo])/.exec(x)) || (m = /^([yw])()([aiueo])/.exec(x))) {
        if (m[2] && m[1]) o += ROMA[m[1]][1] + { a: 'ヤ', i: 'イ', u: 'ユ', e: 'エ', o: 'ヨ' }[m[3]];
        else o += ROMA[m[1] || (m[2] ? 'y' : '')]['aiueo'.indexOf(m[3])];
        x = x.slice(m[0].length);
      } else if (x[0] === 'n') { o += 'ン'; x = x.slice(1); }
      else return '';
    }
    return o;
  }
  function jaKey(c) {
    var nm = c.name || {};
    if (c.kana) return kanaBase(c.kana);
    if (!nm.ja) return '';
    var k = toKata(nm.ja); if (/^[\u30a0-\u30ff]/.test(k)) return kanaBase(k);
    var w = String(nm.en || '').replace(/^(mr|ms|mrs|dr)\.?\s+/i, '').split(/[\s,]+/).filter(Boolean); if (!w.length) return '';
    var cap = w.filter(function (x) { return x.length > 1 && x === x.toUpperCase(); }), fam = cap.length && cap.length < w.length ? cap[0] : w[w.length - 1];
    var a = romaKana(fam); return a ? a + ' ' + w.filter(function (x) { return x !== fam; }).map(romaKana).join('') : '';
  }
  // Nhóm của một liên hệ trong app tiếng Nhật: hàng kana, rồi chữ Latin, cuối cùng là chữ Hán chưa rõ cách đọc
  function jaGroup(c) {
    var k = jaKey(c), i, l;
    for (i = 0; k && i < ROWS.length; i++) if (ROWS[i][1].indexOf(k.charAt(0)) >= 0) return { g: ROWS[i][0], s: '0' + i, k: k };
    l = SH.norm(listName(c)).charAt(0).toUpperCase();
    return /^[A-Z]$/.test(l) ? { g: l, s: '1' + l, k: SH.norm(listName(c)) } : { g: '#', s: '2', k: listName(c) };
  }

  function dispName(c) { return jaName(c) || first(c.name) || first(c.company) || T('(Chưa có tên)', '(No name)', '(名前なし)'); }
  SH.contactName = dispName;

  // Cấp bậc theo chức danh: số càng nhỏ càng cao
  function rank(c) {
    var t = SH.norm([c.title && c.title.en, c.title && c.title.vi].join(' ')) + ' ' + ((c.title && c.title.ja) || '');
    if (/chairman|president|ceo|chu tich|tong giam doc|会長|社長|代表/.test(t) && !/vice|pho |副/.test(t)) return 0;
    if (/vice|pho tong|副社長|chief|c[fot]o\b|general director|専務|常務|取締役/.test(t)) return 1;
    if (/director|general manager|giam doc|本部長|部長|所長|支店長|工場長/.test(t) && !/pho |deputy|副|次/.test(t)) return 2;
    if (/deputy|pho giam|次長|副部長|副/.test(t)) return 3;
    if (/manager|truong phong|quan ly|課長|マネージャー/.test(t)) return 4;
    if (/leader|supervisor|senior|chief|truong nhom|係長|主任|主査/.test(t)) return 5;
    return 6;
  }

  // Ảnh thẻ to ở đầu màn chi tiết (ảnh đầu tiên); chạm để xem tất cả ảnh
  function bigCard(c, el) {
    if (!c.images || !c.images[0]) { el.hidden = true; return; }
    var idx = 0, img = new Image(); img.alt = '';
    el.appendChild(img);
    function show(n) {
      SH.cardFiles.get(c.images[n]).then(function (b) {
        if (!b) { if (!n) el.hidden = true; return; }
        el.hidden = false;
        var u = URL.createObjectURL(b);
        img.onload = function () { URL.revokeObjectURL(u); el.classList.toggle('tall', img.naturalHeight > img.naturalWidth); };
        img.src = u;
      }).catch(function () { if (!n) el.hidden = true; });
    }
    show(0);
    // Thẻ có 2 mặt trở lên: mũi tên bên phải để xem mặt kế tiếp
    if (c.images.length > 1) {
      var nx = document.createElement('button');
      nx.type = 'button'; nx.className = 'ct-next';
      nx.setAttribute('aria-label', T('Ảnh kế tiếp', 'Next photo', '次の画像'));
      nx.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
      nx.addEventListener('click', function (e) { e.stopPropagation(); idx = (idx + 1) % c.images.length; show(idx); });
      el.appendChild(nx);
    }
  }
  function zoomImgs(c) {
    if (!c.images || !c.images.length) return;
    var s = SH.sheet('<div class="ct-top"><button type="button" class="ct-x" data-close aria-label="' + T('Đóng', 'Close', '閉じる') + '">✕</button></div><div class="ct-imgs"></div>', { full: true }), box = s.querySelector('.ct-imgs');
    c.images.forEach(function (k) {
      var img = new Image(); img.alt = ''; box.appendChild(img);
      SH.cardFiles.get(k).then(function (b) { if (b) img.src = URL.createObjectURL(b); });
    });
  }
  function thumb(c, el) {
    if (!c.images || !c.images[0]) return;
    SH.cardFiles.get(c.images[0]).then(function (b) {
      if (!b) return;
      var u = URL.createObjectURL(b), i = new Image();
      i.onload = function () { URL.revokeObjectURL(u); }; i.src = u; i.alt = '';
      el.textContent = ''; el.appendChild(i);
    }).catch(function () { });
  }
  function row(c, subs, when) {
    var b = document.createElement('button'); var on = !!(selSet && selSet.has(c.id));
    b.className = 'ct-row' + (on ? ' sel' : '');
    b.innerHTML = (selSet ? '<span class="ct-cb' + (on ? ' on' : '') + '">' + (on ? '✓' : '') + '</span>' : '') + '<span class="ct-th">' + esc((SH.lang() === 'ja' ? listName(c) : dispName(c)).charAt(0)) + '</span><span class="ct-tx">' + (when ? '<em class="ct-when">' + esc(when) + '</em>' : '') + (SH.lang() === 'ja' && c.kana && c.name && c.name.ja ? '<small class="ct-kana">' + esc(c.kana) + '</small>' : '') + '<b>' + esc(SH.capWords ? SH.capWords(listName(c)) : listName(c)) + '</b>' + (subs || []).filter(Boolean).map(function (x) { return '<small>' + esc(x) + '</small>'; }).join('') + '</span>';
    var timer = 0, long = false;
    b.onpointerdown = function () { long = false; timer = setTimeout(function () { long = true; if (!selSet) selSet = new Set(); selSet.add(c.id); render(curView); }, 500); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = function () { clearTimeout(timer); };
    b.onclick = function () {
      if (long) { long = false; return; }
      if (selSet) { if (selSet.has(c.id)) selSet.delete(c.id); else selSet.add(c.id); render(curView); }
      else detail(c.id);
    };
    thumb(c, b.querySelector('.ct-th'));
    // Vuốt từ phải sang trái để hiện nút Xoá
    var wrap = document.createElement('div'); wrap.className = 'ct-wrap';
    var del = document.createElement('button'); del.className = 'ct-del'; del.textContent = T('Xóa', 'Delete', '削除');
    wrap.appendChild(del); wrap.appendChild(b); del.style.visibility = 'hidden';
    var sx = 0, sy = 0, dx = 0, base = 0, shut = true, moved = false;
    function place(x, anim) { b.style.transition = anim ? 'transform .2s' : 'none'; b.style.transform = 'translateX(' + x + 'px)'; del.style.visibility = x < 0 ? 'visible' : 'hidden'; }
    b.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; moved = false; base = shut ? 0 : -88; }, { passive: true });
    b.addEventListener('touchmove', function (e) {
      dx = e.touches[0].clientX - sx;
      if (!moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.touches[0].clientY - sy)) { moved = true; clearTimeout(timer); }
      if (moved) place(Math.max(-88, Math.min(0, base + dx)), false);
    }, { passive: true });
    b.addEventListener('touchend', function () { if (!moved) return; shut = !(base + dx < -44); place(shut ? 0 : -88, true); });
    // Nút Xoá phản hồi ngay ở lần chạm đầu tiên (touchend), click chỉ là dự phòng; chống mở hai lần
    var askBusy = false;
    function askDel(e) {
      if (e && e.cancelable) e.preventDefault();
      if (askBusy) return; askBusy = true; setTimeout(function () { askBusy = false; }, 600);
      confirmDel(c, function () { SH.contactStore.remove(c.id); render(curView); });
    }
    del.addEventListener('touchend', askDel, { passive: false });
    del.onclick = askDel;
    var tap = b.onclick;
    b.onclick = function () {
      if (moved) { moved = false; return; }
      if (!shut) { shut = true; place(0, true); return; }
      tap();
    };
    return wrap;
  }
  // Danh sách: tên, công ty (in hoa), số di động/cá nhân (ưu tiên). Không email, không nhãn, không địa chỉ (Kevin 23/12)
  function isMobile(p) {
    var d = String(p).replace(/\D/g, '');
    if (/^84/.test(d)) return /^0?(3|5|7|8|9)/.test(d.slice(2));   // VN: 03x, 05x, 07x, 08x, 09x
    if (/^81/.test(d)) return /^0?(70|80|90)/.test(d.slice(2));    // JP: 070, 080, 090
    return /^0(3|5|7|8|9)/.test(d);
  }
  // Loại số: tự đoán theo đầu số, người dùng đổi thì ghi vào c.telKind (khóa = các chữ số)
  function telKind(c, p) { return (c.telKind && c.telKind[String(p).replace(/\D/g, '')]) || (isMobile(p) || !/\d/.test(p) ? 'm' : 'o'); }
  function telLabel(k) { return k === 'm' ? T('Di động', 'Mobile', '携帯') : T('Văn phòng', 'Office', '会社'); }
  SH.telKind = telKind; SH.telLabel = telLabel;
  function listLines(c) {
    var co = (c.company && (c.company.en || c.company.vi)) || '';
    var ph = (c.phones || []).filter(Boolean);
    var mob = ph.filter(function (p) { return telKind(c, p) === 'm'; });
    if (SH.lang() === 'ja') co = (c.company && c.company.ja) || co;
    return [co.toLocaleUpperCase('vi'), mob[0] || ph[0]];
  }
  // Rút gọn: ưu tiên Hà Nội > HCM > nước ngoài (quy định Kevin 23/12)
  function addrRank(a) {
    var t = (pick(a) + ' ' + (a.label || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
    if (/\b(ha noi|hanoi)\b/.test(t)) return 0;
    if (/\b(ho chi minh|hcm|hcmc|tphcm|sai gon|saigon)\b/.test(t)) return 1;
    return 2;
  }
  function prefAddr(c) {
    var l = (c.addresses || []).filter(function (x) { return pick(x); });
    return l.map(function (a, i) { return { a: a, i: i, r: addrRank(a) }; }).sort(function (x, y) { return x.r - y.r || x.i - y.i; })[0];
  }
  // Thanh chữ cái A-Z bên phải: gần như trong suốt, chạm vào thì trượt ra và hiện rõ cùng bong bóng chữ
  var idxFit = null;
  function alphaIndex(view) {
    // Mọi ngôn ngữ: A-Z, rồi hàng カナ ngay dưới, cuối là #. Tiêu đề tiếng Nhật (あ か さ…) đổi sang hàng カナ tương ứng
    var letters = ('ABCDEFGHIJKLMNOPQRSTUVWXYZ' + KROWS + '#').split('');
    var heads = {}, hs = view.querySelectorAll('.ct-h > span:first-child');
    Array.prototype.forEach.call(hs, function (sp) {
      if (sp.parentNode.dataset.g === '__none') return;   // nhóm chưa rõ công ty không tính theo chữ cái
      var jk = sp.parentNode.dataset.k; if (jk) { if (!heads[jk]) heads[jk] = sp.parentNode; return; }
      var t = SH.norm((sp.textContent || '').trim()).charAt(0).toUpperCase(), hi = 'あかさたなはまやらわ'.indexOf(t), k = /^[A-Z]$/.test(t) ? t : hi >= 0 ? KROWS[hi] : KROWS.indexOf(t) >= 0 ? t : '#';
      if (!heads[k]) heads[k] = sp.parentNode;
    });
    var rows = mode === 'co' ? kanaRows(SH.contactStore.all()) : {};
    var el = document.createElement('div'); el.className = mode === 'co' ? 'ct-idx co' : 'ct-idx';
    el.innerHTML = '<div class="ct-ipill">' + letters.map(function (l) { return '<i' + (heads[l] || rows[l] ? ' class="has"' : '') + '>' + l + '</i>'; }).join('') + '</div><b class="ct-ibub" hidden></b>';
    view.appendChild(el);
    var pill = el.firstChild, bub = el.lastChild, cur = '', pick = '';
    // Nằm gọn dưới nút lọc (Tên khách hàng / Theo công ty) và trên thanh menu đáy
    function pinned() { var sg = view.querySelector('.ct-seg'); return sg && getComputedStyle(sg).position === 'sticky' ? sg : null; }
    function fit() {
      var sg = view.querySelector('.ct-seg'), tb = document.getElementById('tabs'), pin = pinned();
      var top = !sg ? 190 : pin ? sg.getBoundingClientRect().bottom + 12 : sg.getBoundingClientRect().bottom + window.pageYOffset + 10;
      var tbTop = tb ? tb.getBoundingClientRect().top : window.innerHeight - 90;
      el.style.top = Math.max(60, top) + 'px';
      el.style.bottom = Math.max(8, window.innerHeight - tbTop + 8) + 'px';
    }
    fit();
    // Danh bạ vẽ lại nhiều lần: gỡ bộ nghe của lần vẽ trước
    if (idxFit) { window.removeEventListener('resize', idxFit); document.removeEventListener('sh:rotate', idxFit); }
    idxFit = fit; window.addEventListener('resize', fit); document.addEventListener('sh:rotate', fit);
    function go(y) {
      var r = pill.getBoundingClientRect(), i = 0, best = 1e9;   // lấy đúng chữ gần ngón tay nhất (màn ngang chữ rất sát nhau)
      Array.prototype.forEach.call(pill.children, function (it, n) { var q = it.getBoundingClientRect(), d = Math.abs(y - (q.top + q.height / 2)); if (d < best) { best = d; i = n; } });
      var l = letters[i], tgt = null, j;
      pick = mode === 'co' && KROWS.indexOf(l) >= 0 ? l : '';
      if (pick || kanaPick) { bub.textContent = l; bub.style.top = Math.max(0, Math.min(r.height - 56, y - r.top - 28)) + 'px'; bub.hidden = false; if (!pick) pick = 'latin:' + l; return; }
      for (j = i; j < letters.length && !tgt; j++) tgt = heads[letters[j]];
      for (j = i - 1; j >= 0 && !tgt; j--) tgt = heads[letters[j]];
      if (tgt && !tgt.offsetParent && tgt.nextElementSibling) tgt = tgt.nextElementSibling;   // màn ngang ẩn tiêu đề chữ cái
      bub.textContent = l; bub.style.top = Math.max(0, Math.min(r.height - 56, y - r.top - 28)) + 'px'; bub.hidden = false;
      if (tgt && l !== cur) { cur = l; var pg = pinned(); window.scrollTo(0, Math.max(0, tgt.getBoundingClientRect().top + window.pageYOffset - (pg ? pg.getBoundingClientRect().bottom + 6 : 10))); }
    }
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); cur = ''; go(e.clientY); });
    el.addEventListener('pointermove', function (e) { if (el.classList.contains('on')) go(e.clientY); });
    var end = function () { el.classList.remove('on'); bub.hidden = true; cur = ''; };
    el.addEventListener('pointerup', function () {
      end(); var p = pick; pick = ''; if (!p) return;
      if (p.indexOf('latin:') === 0) {   // đang lọc theo カナ mà chạm chữ Latin: trở về danh sách đầy đủ rồi nhảy tới chữ đó
        kanaPick = ''; render(curView); var l = p.slice(6), t = [].slice.call(curView.querySelectorAll('.ct-h')).filter(function (h) { return SH.norm(h.textContent).charAt(0).toUpperCase() === l; })[0];
        window.scrollTo(0, t ? Math.max(0, (t.offsetParent ? t : t.nextElementSibling).getBoundingClientRect().top + window.pageYOffset - 200) : 0);
      } else if (rows[p]) { kanaPick = p; render(curView); window.scrollTo(0, 0); }
    });
    el.addEventListener('pointercancel', function () { pick = ''; end(); });
  }
  function head(t, n) { var d = document.createElement('div'); d.className = 'ct-h'; d.innerHTML = '<span>' + esc(t) + '</span>' + (n ? '<em>' + n + '</em>' : ''); return d; }

  function hdrVar() { var h = document.querySelector('.hero'); if (h) document.documentElement.style.setProperty('--ct-hh', h.offsetHeight + 'px'); }
  if (window.ResizeObserver) { var ro = new ResizeObserver(hdrVar); document.addEventListener('DOMContentLoaded', function () { var h = document.querySelector('.hero'); if (h) ro.observe(h); }); if (document.readyState !== 'loading') { var hh = document.querySelector('.hero'); if (hh) ro.observe(hh); } }
  // Còn thẻ quét duyệt dở: nhắc ở đầu danh bạ
  function draftBar(view) {
    if (!SH.scan || !SH.scan.draftInfo) return;
    SH.scan.draftInfo().then(function (d) {
      var old = view.querySelector('.sc-draft'); if (old) old.remove();
      if (!d) return;
      var b = document.createElement('div'); b.className = 'sc-draft';
      b.innerHTML = '<span>⚠️ ' + T('Còn ' + d.left + '/' + d.total + ' thẻ chưa duyệt', d.left + '/' + d.total + ' cards not reviewed', '未確認 ' + d.left + '/' + d.total + '枚') + '</span><button class="go">' + T('Duyệt tiếp', 'Continue', '続ける') + '</button><button class="no" aria-label="' + T('Bỏ', 'Discard', '破棄') + '">✕</button>';
      b.querySelector('.go').onclick = function () { SH.scan.resume(); };
      b.querySelector('.no').onclick = function () {
        var s = SH.sheet('<h2>' + T('Bỏ ' + d.left + ' thẻ chưa duyệt?', 'Discard ' + d.left + ' pending cards?', '未確認の' + d.left + '枚を破棄しますか？') + '</h2><div class="sc-ft in"><button class="btnp" data-a="yes">' + T('Bỏ', 'Discard', '破棄') + '</button><button class="sc-ghost" data-a="no">' + T('Giữ lại', 'Keep', '残す') + '</button></div>');
        s.querySelector('[data-a=yes]').onclick = function () { s.close(); SH.scan.dropDraft(); b.remove(); };
        s.querySelector('[data-a=no]').onclick = function () { s.close(); };
      };
      view.insertBefore(b, view.firstChild);
    });
  }
  /* Hàng ア カ サ… trên thanh trượt, dưới A-Z: chạm vào thì danh sách chỉ còn hàng đó, xếp theo カナ, trình bày như cũ */
  var KROWS = 'アカサタナハマヤラワ', kanaPick = '';
  function kanaRow(k) { var i = k ? ROWS.findIndex(function (r) { return r[1].indexOf(kanaBase(k).charAt(0)) >= 0; }) : -1; return i < 0 ? '' : KROWS[i]; }
  function coKana(members) {
    var co = members[0].company || {}, ja = String(co.ja || '').replace(/株式会社|有限会社|合同会社|[(（]株[)）]|㈱/g, '').trim();
    if (!ja) return '';
    if (/^[\u3041-\u30fa]/.test(ja)) return SH.kana.toKata(ja);
    return SH.kana.roma(String(co.en || '').split(/[\s,.]+/)[0] || '');
  }
  function companyRows(members) { return members.some(function (c) { return c.company && c.company.ja; }) ? kanaRow(coKana(members.filter(function (c) { return c.company && c.company.ja; }))) : ''; }
  function kanaRows(list) {
    var out = {};
    if (mode === 'co') { var al = aliases(list), g = {}; list.forEach(function (c) { var n = groupName(c, al); if (n) (g[coKey(n)] = g[coKey(n)] || []).push(c); }); Object.keys(g).forEach(function (k) { var r = companyRows(g[k]); if (r) out[r] = 1; }); }
    return out;
  }
  // Danh sách rút gọn theo một hàng カナ
  function kanaList(view, list) {
    var h = head(kanaPick); h.dataset.k = kanaPick; h.classList.add('ct-kpick');
    var x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', T('Đóng', 'Close', '閉じる'));
    x.onclick = function () { kanaPick = ''; render(view); }; h.appendChild(x); view.appendChild(h);
    var byKana = function (a, b) { return kanaBase(a.k).localeCompare(kanaBase(b.k), 'ja'); };
    var al = aliases(list), g = {};
    list.forEach(function (c) { var n = groupName(c, al); if (n) (g[coKey(n)] = g[coKey(n)] || { n: n, l: [] }).l.push(c); });
    Object.keys(g).map(function (k) { var v = g[k], ja = v.l.filter(function (c) { return c.company && c.company.ja; }); v.k = ja.length ? coKana(ja) : ''; return v; })
      .filter(function (v) { return kanaRow(v.k) === kanaPick; }).sort(byKana).forEach(function (v) {
        view.appendChild(head(v.n.toLocaleUpperCase('vi'), v.l.length));
        v.l.forEach(function (c) { view.appendChild(row(c, listLines(c))); });
      });
    alphaIndex(view);
  }
  function fillKana(list) {   // liên hệ đã lưu trước đây: điền một lần, anh sửa hay xoá thì giữ nguyên ý anh
    list.forEach(function (c) {
      if (c.kanaAuto || !SH.kana) return;
      var k = c.kana ? SH.kana.fixOrder(c.kana, c) : SH.kana.fromName(c); if (!k) return;
      c.kana = k; c.kanaAuto = 1; SH.contactStore.save(c);
    });
  }
  function render(view) {
    draftBar(view);
    hdrVar();
    curView = view; setTimeout(function () { selBar(view); }, 0);
    fillKana(SH.contactStore.all());
    var list = SH.contactStore.all();
    if (!list.length) {
      view.innerHTML = '<div class="empty"><b>' + T('Chưa có danh thiếp nào', 'No business cards yet', 'まだ名刺がありません') + '</b><p>' +
        T('Bấm nút máy ảnh ở giữa thanh dưới để quét danh thiếp đầu tiên.', 'Tap the camera button to scan your first card.', '下の中央のカメラボタンで名刺をスキャンします。') +
        '</p><button class="btnp" id="emptyScan">' + SH.t('scan') + '</button></div>';
      view.querySelector('#emptyScan').onclick = function () { SH.scan.open(); };
      return;
    }
    view.innerHTML = '<div class="ct-seg"><button data-m="az">' + T('Tên', 'By name', '名前順') + '</button><button data-m="co">' + T('Theo công ty', 'By company', '会社別') + '</button><button data-m="new">' + T('Mới nhất', 'Newest', '新着順') + '</button></div>';
    view.querySelectorAll('.ct-seg button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.m === mode);
      b.onclick = function () { mode = b.dataset.m; kanaPick = ''; render(view); };
    });
    var cmp = function (a, b) { return a.localeCompare(b, 'vi'); };
    if (kanaPick && mode === 'co') { kanaList(view, list); return; }
    if (mode === 'new') {
      list.slice().sort(function (a, b) { return addedAt(b) - addedAt(a); }).forEach(function (c) { var t = addedAt(c); view.appendChild(row(c, listLines(c), t ? dayText(t) : '')); });
    } else if (mode === 'az' && SH.lang() === 'ja') {
      var lg = '';
      list.map(function (c) { return { c: c, j: jaGroup(c) }; }).sort(function (a, b) { return a.j.s < b.j.s ? -1 : a.j.s > b.j.s ? 1 : a.j.k.localeCompare(b.j.k, 'ja'); }).forEach(function (x) {
        if (x.j.g !== lg) { view.appendChild(head(x.j.g)); lg = x.j.g; }
        view.appendChild(row(x.c, listLines(x.c)));
      });
      alphaIndex(view);
    } else if (mode === 'az') {
      var last = '', inKana = function (c) { return !!(jaName(c) && kanaRow(c.kana)); };
      list.filter(function (c) { return !inKana(c); }).sort(function (a, b) { return cmp(listName(a), listName(b)); }).forEach(function (c) {
        var k = SH.norm(listName(c)).charAt(0).toUpperCase();
        if (k !== last) { view.appendChild(head(k)); last = k; }
        view.appendChild(row(c, listLines(c)));
      });
      var lr = '';
      list.filter(inKana).sort(function (a, b) { return kanaBase(a.kana).localeCompare(kanaBase(b.kana), 'ja'); }).forEach(function (c) {
        var r = kanaRow(c.kana); if (r !== lr) { var h = head(r); h.dataset.k = r; view.appendChild(h); lr = r; }
        view.appendChild(row(c, listLines(c)));
      });
      alphaIndex(view);
    } else {
      var g = {}, al = aliases(list);
      list.forEach(function (c) { var nm = groupName(c, al), none = !nm, n = none ? T('Chưa rõ công ty', 'No company', '会社不明') : nm; var k = none ? '__none' : coKey(n); (g[k] = g[k] || { n: n, l: [] }).l.push(c); });
      Object.keys(g).sort(function (a, b) { if (a === '__none') return -1; if (b === '__none') return 1; return cmp(g[a].n, g[b].n); }).forEach(function (k) {
        var h = head(g[k].n.toLocaleUpperCase('vi'), g[k].l.length), ids = g[k].l.map(function (c) { return c.id; });
        var tied = g[k].l.some(function (c) { return grouped(c, al); });
        h.dataset.g = k; h.dataset.gn = g[k].n;
        if (k !== '__none' && !selSet) h.appendChild(grip(function () { return { ids: ids, label: g[k].n, tied: tied }; }));
        view.appendChild(h);
        g[k].l.sort(function (a, b) { return rank(a) - rank(b) || cmp(dispName(a), dispName(b)); }).forEach(function (c) {
          var w = row(c, listLines(c)); w.dataset.g = k; w.dataset.gn = g[k].n;
          if (!selSet) { w.classList.add('ct-grp'); w.appendChild(grip(function () { return { ids: sameCompany(c).map(function (x) { return x.id; }), label: first(c.company) || listName(c), tied: grouped(c, al) }; })); }
          view.appendChild(w);
        });
      });
      alphaIndex(view);
    }
  }

  /* ---------- Nhóm công ty mẹ: kéo nút ⠿ của thẻ hoặc tên công ty thả vào nhóm khác (Kevin 24/12) ----------
   * c.group = tên công ty mẹ. Tên công ty in trên thẻ giữ nguyên; thẻ mới của cùng công ty tự vào đúng nhóm. */
  function coKey(n) { return SH.norm(n || '').replace(/[^a-z0-9\u3040-\u9fff]/g, ''); }
  function aliases(list) { var m = {}; list.forEach(function (c) { if (c.group && first(c.company)) m[coKey(first(c.company))] = c.group; }); return m; }
  function groupName(c, al) { return c.group || al[coKey(first(c.company))] || first(c.company); }
  function grouped(c, al) { return !!(c.group || al[coKey(first(c.company))]); }
  function sameCompany(c) {
    var k = coKey(first(c.company));
    return k ? SH.contactStore.all().filter(function (x) { return coKey(first(x.company)) === k; }) : [c];
  }
  function setGroup(ids, name) {
    SH.contactStore.all().forEach(function (c) {
      if (ids.indexOf(c.id) < 0) return;
      if (name && coKey(name) !== coKey(first(c.company))) c.group = name; else delete c.group;
      c.updatedAt = Date.now(); SH.contactStore.save(c);
    });
    refresh();   // vẽ lại cả số công ty trên khung đỏ
  }
  function askGroup(d, name) {
    var s = SH.sheet('<h2>' + T('Gộp vào nhóm công ty?', 'Move into this company group?', 'この会社グループにまとめますか？') + '</h2><p class="ct-cd"><b>' + esc(d.label) + '</b> (' + d.ids.length + T(' thẻ', ' cards', '枚') + ')<br>→ <b>' + esc(name) + '</b></p>' +
      '<div class="ct-two"><button type="button" class="ct-ghost" data-close>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button type="button" class="ct-ghost ct-danger" data-yes>' + T('Gộp', 'Move', 'まとめる') + '</button></div>');
    s.querySelector('[data-yes]').onclick = function () { s.close(); setGroup(d.ids, name); };
  }
  function grip(get) {
    var h = document.createElement('span'); h.className = 'ct-grip'; h.setAttribute('aria-label', T('Kéo vào nhóm khác', 'Drag to another group', '別のグループへドラッグ'));
    h.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';
    h.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    h.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var d = get(), y = e.clientY, x = e.clientX, over = null;
      var tag = document.createElement('div'); tag.className = 'ct-dragtag'; tag.textContent = d.label + (d.ids.length > 1 ? ' · ' + d.ids.length : ''); document.body.appendChild(tag);
      var out = null; if (d.tied) { out = document.createElement('div'); out.className = 'ct-ungroup'; out.textContent = T('Thả vào đây để tách khỏi nhóm', 'Drop here to remove from group', 'ここにドロップしてグループ解除'); document.body.appendChild(out); }
      function mark() {
        tag.style.left = Math.max(8, Math.min(innerWidth - tag.offsetWidth - 8, x - tag.offsetWidth / 2)) + 'px'; tag.style.top = (y - 52) + 'px';
        var el = document.elementFromPoint(x, y), t = el && el.closest('[data-g]');
        over = el && el.closest('.ct-ungroup') ? '__out' : t && t.dataset.g !== '__none' ? { g: t.dataset.g, n: t.dataset.gn } : null;
        if (over && over !== '__out' && SH.contactStore.all().filter(function (c) { return d.ids.indexOf(c.id) >= 0; }).every(function (c) { return coKey(groupName(c, aliases(SH.contactStore.all()))) === over.g; })) over = null;
        curView.querySelectorAll('[data-g]').forEach(function (n) { n.classList.toggle('ct-drop', !!(over && over !== '__out' && n.dataset.g === over.g)); });
        if (out) out.classList.toggle('on', over === '__out');
      }
      var scroll = setInterval(function () { var v = y < 230 ? -14 : y > innerHeight - 140 && over !== '__out' ? 14 : 0; if (v) { window.scrollBy(0, v); mark(); } }, 30);
      function move(ev) { x = ev.clientX; y = ev.clientY; mark(); }
      function end(ev) {
        clearInterval(scroll); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
        var t = over; tag.remove(); if (out) out.remove(); curView.querySelectorAll('.ct-drop').forEach(function (n) { n.classList.remove('ct-drop'); });
        if (ev.type !== 'pointerup' || !t) return;
        if (t === '__out') setGroup(d.ids, ''); else askGroup(d, t.n);
      }
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
      mark();
    });
    return h;
  }

  function copy(v) {
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { SH.toast(T('Đã sao chép', 'Copied', 'コピーしました')); })
      .catch(function () { SH.toast(T('Không sao chép được', 'Couldn’t copy', 'コピーできませんでした')); });
  }
  function field(label, value, extra) {
    if (!value) return '';
    return '<div class="ct-f"><div><small>' + esc(label) + '</small><div>' + esc(value) + '</div></div><span class="ct-acts">' + (extra || '') +
      '<button class="ct-ic" data-copy="' + esc(value) + '" aria-label="' + T('Chép', 'Copy', 'コピー') + '">' + IC.copy + '</button></span></div>';
  }
  // Trường nhiều ngôn ngữ: mỗi dòng có nút sao chép; địa chỉ có thêm đinh ghim mở Google Maps
  function multi(label, o, isAddr) {
    var v = LG.filter(function (l) { return o && o[l]; }).map(function (l) {
      return '<div class="ct-ml"><span><i class="ct-lg">' + l.toUpperCase() + '</i>' + esc(o[l]) + '</span><span class="ct-acts">' +
        (isAddr ? '<a class="ct-ic" href="' + esc(mapUrl(o[l])) + '" target="_blank" rel="noopener" aria-label="Google Maps">' + IC.pin + '</a>' : '') +
        '<button class="ct-ic" data-copy="' + esc(o[l]) + '" aria-label="' + T('Chép', 'Copy', 'コピー') + '">' + IC.copy + '</button></span></div>';
    }).join('');
    return v ? '<div class="ct-f ct-fm"><div><small>' + esc(label) + '</small>' + v + '</div></div>' : '';
  }

  function vEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1'); }
  // Tên trong danh bạ iPhone: có tiếng Nhật thì Nhật là chính, Anh (hoặc Việt) là phụ đề; không có Nhật thì Việt là chính, Anh là phụ đề
  function vnames(c) {
    var nm = c.name || {}, p, sub = '';
    if (nm.ja) { p = nm.ja; sub = nm.en || nm.vi || ''; }
    else if (nm.vi) { p = nm.vi; sub = nm.en || ''; }
    else p = nm.en || first(c.company) || T('(Chưa có tên)', '(No name)', '(名前なし)');
    return { p: p, s: sub, rest: LG.map(function (l) { return nm[l]; }).filter(function (v) { return v && v !== p && v !== sub; }) };
  }
  // short: bản gọn cho mã QR, bỏ ghi chú phụ để mã thưa và dễ quét
  function vcard(c, short) {
    var vn = vnames(c), n = vn.p, jp = c.name && c.name.ja === n, sp = jp ? n.split(/[\s\u3000]+/) : [];
    var L = ['BEGIN:VCARD', 'VERSION:3.0', (sp.length === 2 ? 'N:' + vEsc(sp[0]) + ';' + vEsc(sp[1]) + ';;;' : 'N:;' + vEsc(n) + ';;;'), 'FN:' + vEsc(n)];
    if (vn.s) { L.push('NICKNAME:' + vEsc(vn.s)); if (!(jp && c.kana)) L.push('X-PHONETIC-FIRST-NAME:' + vEsc(vn.s)); }  // phụ đề dưới tên
    if (jp && c.kana) {
      var kn = String(c.kana).trim().split(/[\s\u3000]+/);
      if (kn.length > 1) { L.push('X-PHONETIC-LAST-NAME:' + vEsc(kn[0])); L.push('X-PHONETIC-FIRST-NAME:' + vEsc(kn.slice(1).join(' '))); } else L.push('X-PHONETIC-LAST-NAME:' + vEsc(kn[0]));
    }
    if (first(c.company)) L.push('ORG:' + vEsc(first(c.company)) + (first(c.dept) ? ';' + vEsc(first(c.dept).replace(/\s*\n\s*/g, ' ')) : ''));
    if (first(c.title)) L.push('TITLE:' + vEsc(first(c.title).replace(/\s*\n\s*/g, ' ')));
    (c.phones || []).forEach(function (p) { if (p) L.push('TEL;TYPE=' + (telKind(c, p) === 'm' ? 'CELL' : 'WORK') + ':' + vEsc(p)); });
    (c.emails || []).filter(Boolean).forEach(function (e) { L.push('EMAIL;TYPE=WORK:' + vEsc(e)); });
    (c.addresses || []).forEach(function (a) { var v = first(a); if (v) L.push('ADR;TYPE=WORK:;;' + vEsc(v) + ';;;;'); if (a.tel) L.push('TEL;TYPE=WORK,VOICE:' + vEsc(a.tel)); });
    if (c.website) L.push('URL:' + vEsc(c.website));
    var extra = vn.rest.concat(others(c.company)).concat(others(c.dept)).concat(others(c.title)).concat(LG.map(function (l) { return c.cert && c.cert[l]; }).filter(Boolean));
    (c.addresses || []).forEach(function (a) { extra = extra.concat(others(a)); });
    if (c.tax) extra.push('MST ' + c.tax);
    if (extra.length && !short) L.push('NOTE:' + vEsc(extra.join('\n')));   // ghi chú riêng KHÔNG đưa vào
    L.push('END:VCARD');
    return L.join('\r\n');
  }
  /* iPhone: Safari mở file vCard thành màn liên hệ điền sẵn, còn app trên màn hình chính thì không (tải file trong app có thể làm kẹt màn hình).
   * Vì vậy app chuyển sang Safari, trang contacts/new.html, dữ liệu nằm sau dấu #. Nếu lần trước Safari không mở được thì dùng bảng chia sẻ. */
  var iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1), noSafari = false;
  function toSafari(c) {
    var bin = ''; new TextEncoder().encode(vcard(c)).forEach(function (b) { bin += String.fromCharCode(b); });
    var u = new URL('contacts/new.html', document.baseURI).href + '#' + SH.lang() + '.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    var a = document.createElement('a'); a.href = navigator.standalone ? 'x-safari-' + u : u;
    noSafari = true; // rời app được thì xóa cờ này
    document.addEventListener('visibilitychange', function () { if (document.hidden) noSafari = false; }, { once: true });
    document.body.appendChild(a); a.click(); a.remove();
  }
  function toPhone(c) {
    if (iOS && !noSafari) return toSafari(c);
    noSafari = false;
    var name = vnames(c).p.normalize('NFC').replace(/[^\w\u00C0-\u024F\u1E00-\u1EFF\u3040-\u9fff]+/g, '_') + '.vcf';
    var file = new File([vcard(c)], name, { type: 'text/vcard' });
    var dl = function () { var u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 30000); };
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(function (e) { if (e.name !== 'AbortError' && !navigator.standalone) dl(); });
    else dl();
  }

  function detail(id) {
    var c = SH.contactStore.byId(id); if (!c) return;
    var ph = (c.phones || [])[0];
    var X_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
      PEN_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/><path d="M14.5 6.5l3 3"/></svg>',
      DOWN_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
      PHONE_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M11 18.5h2"/></svg>',
      UP_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
      BIN_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>';
    var em = (c.emails || []).filter(Boolean)[0], ad = (prefAddr(c) || {}).a;
    var qb = function (href, ic, lab, ext) { return '<a class="ct-qb" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + lab + '">' + ic + '</a>'; };
    var h = '<div class="ct-top"><button type="button" class="ct-x" data-close aria-label="' + T('Đóng', 'Close', '閉じる') + '">' + X_SVG + '</button></div>' +
      '<div class="ct-card" data-a="zoom"></div>' +
      '<div class="ct-metal"><div class="ct-qs">' + (em ? qb('mailto:' + em, IC.mail, T('Soạn email', 'Email', 'メール作成')) : '<span class="ct-qb off">' + IC.mail + '</span>') +
      (ph ? qb('tel:' + ph.replace(/[^\d+]/g, ''), IC.call, T('Gọi', 'Call', '電話')) : '<span class="ct-qb off">' + IC.call + '</span>') +
      (ad ? qb(mapUrl(pick(ad)), IC.pin, 'Google Maps', true) : '<span class="ct-qb off">' + IC.pin + '</span>') + '</div>' +
      '<div class="ct-id">' + (c.kana && c.name && c.name.ja && SH.lang() === 'ja' ? '<small class="ct-kana">' + esc(c.kana) + '</small>' : '') + '<b class="ct-mn">' + esc(listName(c)) + '</b></div>' +
      (role(c) ? '<div class="ct-ln ct-role">' + esc(role(c)) + '</div>' : '') +
      (pick(c.name) && pick(c.company) ? '<div class="ct-ln ct-role co">' + esc(pick(c.company).toLocaleUpperCase('vi')) + '</div>' : '') +
      (ph ? '<div class="ct-ln ct-qp">' + esc(ph) + ' <i class="ct-tk">' + telLabel(telKind(c, ph)) + '</i></div>' : '') +
      (em ? '<div class="ct-ln">' + esc(em) + '</div>' : '') +
      (ad ? '<div class="ct-ln ct-ad">' + esc(pick(ad)) + '</div>' : '') +
      (addedAt(c) ? '<div class="ct-ln ct-got">' + ((c.images || []).length ? T('Nhận danh thiếp', 'Card received', '名刺受領日') : T('Ngày thêm', 'Added', '登録日')) + ': ' + SH.dm(new Date(addedAt(c)), true) + '</div>' : '') +
      '<button type="button" class="ct-tab" data-a="more" aria-label="' + T('Mở rộng', 'Expand', '展開') + '">' + DOWN_SVG + '</button></div>' +
      '<div class="ct-more" hidden>' +
      multi(T('Tên', 'Name', '氏名'), c.name) + field(T('Tên カナ', 'Name in kana', 'フリガナ'), c.kana) + multi(T('Phòng ban', 'Department', '部署'), c.dept || {}) + multi(T('Chức vụ', 'Position', '役職'), c.title) + multi(T('Chứng chỉ', 'Qualification', '資格'), c.cert || {}) + multi(T('Công ty', 'Company', '会社'), c.company) +
      (c.phones || []).map(function (p) { return field(telLabel(telKind(c, p)), p, '<a class="ct-ic" href="tel:' + esc(p.replace(/[^\d+]/g, '')) + '">📞</a>'); }).join('') +
      (c.emails || []).map(function (e) { return field(T('Email', 'Email', 'メール'), e, '<a class="ct-ic" href="mailto:' + esc(e) + '">✉️</a>'); }).join('') +
      (c.addresses || []).map(function (a) {
        return multi(a.label || T('Địa chỉ', 'Address', '住所'), a, true) +
          (a.tel ? field((a.label ? a.label + ' · ' : '') + T('Điện thoại', 'Phone', '電話'), a.tel, '<a class="ct-ic" href="tel:' + esc(a.tel.replace(/[^\d+]/g, '')) + '">📞</a>') : '');
      }).join('') +
      field(T('Mã số thuế', 'Tax code', '税コード'), c.tax) + field(T('Website', 'Website', 'ウェブサイト'), c.website) + '</div>' +
      '<div class="ct-note"><b>📝 ' + T('Ghi chú chung', 'Private note', '自分用メモ') + '</b><textarea id="ctNote" rows="3" aria-label="' + T('Ghi chú chung', 'Private note', '自分用メモ') + '">' + esc(c.note || '') + '</textarea></div>' +
      '<div class="ct-meet"></div>' +
      '<div class="ct-evs"><button type="button" class="btnp" data-a="newev">＋ ' + T('Hẹn gặp', 'New meeting', '面談を追加') + '</button><button type="button" class="ct-ghost" data-a="addev">' + T('Gắn sự kiện có sẵn', 'Link an event', '予定に紐付け') + '</button></div>' +
      '<div class="ct-dock">' + [['edit', PEN_SVG, T('Sửa', 'Edit', '編集'), ''], ['vcf', PHONE_SVG, T('Lưu iPhone', 'To iPhone', 'iPhoneへ'), ''], ['share', UP_SVG, T('Chia sẻ', 'Share', '共有'), ''], ['del', BIN_SVG, T('Xóa', 'Delete', '削除'), ' del']].map(function (b) {
        return '<div class="ct-it"><button type="button" class="ct-round' + b[3] + '" data-a="' + b[0] + '" aria-label="' + b[2] + '">' + b[1] + '</button><em>' + b[2] + '</em></div>';
      }).join('') + '</div>';
    var s = SH.sheet(h, { full: true, onClose: function () { document.removeEventListener('sh:meet', meets); refresh(); } });
    bigCard(c, s.querySelector('.ct-card'));
    function meets() {
      var l = SH.meet.forContact(id), el = s.querySelector('.ct-meet'); el.hidden = !l.length;
      el.innerHTML = '<div class="mt-hd"><b>🤝 ' + T('Buổi gặp', 'Meetings', '面談') + '</b><em>' + l.length + '</em></div>' + l.map(function (e) { return SH.meet.rowHTML(e, { cid: id }); }).join('');
    }
    meets(); document.addEventListener('sh:meet', meets);
    s.querySelector('#ctNote').addEventListener('input', function (e) { var cur = SH.contactStore.byId(id); if (cur) { cur.note = e.target.value; SH.contactStore.save(cur); } });
    s.addEventListener('click', function (e) {
      var cp = e.target.closest('[data-copy]'); if (cp) return copy(cp.dataset.copy);
      var ev = e.target.closest('[data-ev]'); if (ev) return SH.meet.open(ev.dataset.ev);
      var a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'more') { var m = s.querySelector('.ct-more'); m.hidden = !m.hidden; a.classList.toggle('open', !m.hidden); }
      if (a.dataset.a === 'zoom') zoomImgs(c);
      if (a.dataset.a === 'addev') linkExisting(id);
      if (a.dataset.a === 'newev') meetNew(SH.contactStore.byId(id));
      if (a.dataset.a === 'vcf') toPhone(SH.contactStore.byId(id));
      if (a.dataset.a === 'share') shareSheet([SH.contactStore.byId(id)]);
      if (a.dataset.a === 'edit') { s.close(); SH.scan.edit(id); }
      if (a.dataset.a === 'del') confirmDel(c, function () { SH.contactStore.remove(id); s.close(); });
    });
  }
  // Hẹn gặp: mở form sự kiện, điền sẵn khách và địa chỉ của khách
  function meetNew(c) {
    var n = new Date(), z = function (x) { return (x < 10 ? '0' : '') + x; }, ad = (prefAddr(c) || {}).a;
    SH.meet.edit({ date: n.getFullYear() + '-' + z(n.getMonth() + 1) + '-' + z(n.getDate()), title: T('Gặp ' + listName(c), 'Meeting with ' + listName(c), listName(c) + '様 面談'), loc: ad ? pick(ad).replace(/\s*\n\s*/g, ' ') : '', contactIds: [c.id] });
  }
  // Gắn khách này vào một sự kiện đã tạo: chạm vào sự kiện là gắn ngay
  function linkExisting(id) {
    var has = SH.meet.forContact(id).map(function (e) { return e.id; }), l = SH.meet.nearest().filter(function (e) { return has.indexOf(e.id) < 0; });
    var s = SH.sheet('<h2>' + T('Gắn vào sự kiện', 'Link to an event', '予定に紐付ける') + '</h2>' + (l.length ? '<div class="mt-list">' + l.map(function (e) {
      return '<button type="button" class="mt-row" data-ev="' + esc(e.id) + '">' + SH.meet.dateBox(e.date) + '<span class="mt-tx"><b>' + esc(e.title) + '</b><small>' + esc([e.start, e.loc].filter(Boolean).join(' · ')) + '</small></span></button>';
    }).join('') + '</div>' : '<div class="mt-none">' + T('Chưa có sự kiện nào để gắn', 'No events to link', '紐付ける予定がありません') + '</div>'));
    s.addEventListener('click', function (e) {
      var r = e.target.closest('[data-ev]'); if (!r) return;
      SH.meet.attach(r.dataset.ev, id, false); s.close(); SH.toast(T('Đã gắn vào sự kiện', 'Linked to the event', '予定に紐付けました'));
    });
  }
  function confirmDel(c, ok) {
    var s = SH.sheet('<h2>' + T('Xóa liên hệ này?', 'Delete this contact?', 'この連絡先を削除しますか？') + '</h2><p class="ct-cd">' + esc(dispName(c)) + '</p>' +
      '<div class="ct-two"><button type="button" class="ct-ghost" data-close>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button type="button" class="ct-ghost ct-danger" data-yes>' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-yes]').onclick = function () { s.close(); ok(); };
  }
  // Gửi ảnh danh thiếp (JPG) qua bảng chia sẻ của iOS; trong app trên màn hình chính không tải file (Kevin 23/12)
  function shareImages(list) {
    var keys = []; list.forEach(function (c) { (c.images || []).forEach(function (k) { keys.push(k); }); });
    if (!keys.length) return SH.toast(T('Không có ảnh danh thiếp để chia sẻ', 'No card photos to share', '共有する名刺画像がありません'), 3000);
    var base = list.length === 1 ? String(first(list[0].name) || listName(list[0])).replace(/[^\w.-]+/g, '_') || 'MeishiDesk' : 'MeishiDesk';
    Promise.all(keys.map(function (k) { return SH.cardFiles.get(k); })).then(function (blobs) {
      var files = [];
      blobs.forEach(function (b, i) { if (b) files.push(new File([b], base + '-' + (i + 1) + '.jpg', { type: b.type || 'image/jpeg' })); });
      if (!files.length) return SH.toast(T('Không đọc được ảnh danh thiếp', 'Can’t read card photos', '名刺画像を読み込めません'), 3000);
      if (navigator.canShare && navigator.canShare({ files: files })) return navigator.share({ files: files }).catch(function (e) { if (e.name !== 'AbortError') SH.toast(e.message || String(e), 4000); });
      if (navigator.standalone) return SH.toast(T('iPhone này chưa mở được bảng chia sẻ ảnh', 'This iPhone cannot open the share sheet for photos', 'このiPhoneでは共有シートを開けません'), 4000);
      files.forEach(function (f) { dlBlob(f, f.name); });
    });
  }
  // Chia sẻ: Mã QR (một liên hệ, không kèm ảnh), File Data (.cardcal, có ảnh thẻ) hoặc ảnh danh thiếp (JPG)
  function shareSheet(list) {
    list = list.filter(Boolean); if (!list.length) return;
    var opt = function (k, ic, t, sub) { return '<button type="button" class="ct-opt" data-s="' + k + '"><i>' + ic + '</i><span><b>' + t + '</b><small>' + sub + '</small></span></button>'; };
    var s = SH.sheet('<h2 class="ct-sht">' + T('Chia sẻ liên hệ', 'Share contact', '連絡先を共有') + '</h2>' +
      (list.length === 1 ? opt('qr', '▦', T('Mã QR', 'QR code', 'QRコード'), T('Nhanh, không kèm ảnh thẻ', 'Quick, no card photo', '名刺画像なし')) : '') +
      (list.some(function (c) { return c.images && c.images.length; }) ? opt('img', '▣', T('Ảnh danh thiếp (JPG)', 'Card photos (JPG)', '名刺画像（JPG）'), T('Gửi ảnh thẻ qua bảng chia sẻ', 'Send card photos via share sheet', '名刺画像を共有')) : '') +
      opt('pkg', '⇪', T('File Data (.cardcal)', 'Data file (.cardcal)', 'データファイル（.cardcal）'), T('Đủ thông tin và ảnh thẻ', 'All details and card photos', '全情報と名刺画像')));
    s.addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]'); if (!b) return;
      s.close(); if (b.dataset.s === 'qr') qrSheet(list); else if (b.dataset.s === 'img') shareImages(list); else packSel(list);
    });
  }
  function confirmMany(list, ok) {
    var s = SH.sheet('<h2>' + T('Xóa ' + list.length + ' liên hệ?', 'Delete ' + list.length + ' contacts?', list.length + '件を削除しますか？') + '</h2><p class="ct-cd">' + esc(list.map(listName).join(', ')) + '</p>' +
      '<div class="ct-two"><button type="button" class="ct-ghost" data-close>' + T('Hủy', 'Cancel', 'キャンセル') + '</button><button type="button" class="ct-ghost ct-danger" data-yes>' + T('Xóa', 'Delete', '削除') + '</button></div>');
    s.querySelector('[data-yes]').onclick = function () { s.close(); ok(); };
  }
  // Nhiều liên hệ vào iPhone: một file .vcf gộp qua bảng chia sẻ của iOS (không tải file trong app ở Màn hình chính)
  function manyToPhone(list) {
    if (list.length === 1) return toPhone(list[0]);
    var file = new File([list.map(vcard).join('\r\n')], 'MeishiDesk-' + list.length + '.vcf', { type: 'text/vcard' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).catch(function (e) { if (e.name !== 'AbortError') SH.toast(e.message || String(e), 4000); });
    if (navigator.standalone) return SH.toast(T('iPhone này chưa mở được bảng chia sẻ cho file danh bạ', 'This iPhone cannot share the contacts file', '連絡先ファイルを共有できません'), 4000);
    dlBlob(file, file.name);
  }
  function refresh() { if (SH.currentView && SH.currentView() === 'contacts') SH.show('contacts', { keepScroll: true }); }

  SH.loadQr = loadQr;
  SH.contacts = { render: render, open: detail, pack: packFile, kit: { role: role, addr: prefAddr, pick: pick, map: mapUrl, name: listName, added: addedAt, qr: qrSheet, share: shareSheet, vcf: manyToPhone, search: function (q) { return SH.contactStore.all().filter(function (c) { return SH.match(q, [JSON.stringify([c.name, c.kana, c.company, c.phones, c.emails, c.dept, c.title])]); }); } }, toggleSel: toggleSel, importFile: function (f) { importPkg(f); } };
  SH.search = SH.search || {};
  SH.search.contacts = function (q) {
    var all = SH.contactStore.all(), al = aliases(all), out = [], seen = {};
    // Kết quả theo công ty (hoặc nhóm công ty mẹ): chạm vào sẽ mở danh sách mọi người trong nhóm
    all.forEach(function (c) {
      var nm = groupName(c, al); if (!nm) return;
      var k = coKey(nm); if (seen[k]) return; seen[k] = 1;
      var names = [nm].concat(all.filter(function (x) { return groupName(x, al) && coKey(groupName(x, al)) === k; }).map(function (x) { return first(x.company); }));
      if (!SH.match(q, names)) return;
      var mem = all.filter(function (x) { return groupName(x, al) && coKey(groupName(x, al)) === k; });
      out.push({ ic: '🏢', title: nm.toLocaleUpperCase('vi'), sub: T(mem.length + ' người', mem.length + ' people', mem.length + '人'), go: function () { companySheet(nm, mem); } });
    });
    // Gõ romaji, hiragana hay katakana đều tìm được qua ô カナ: "igu" và "イグ" ra 井口
    var k = SH.kana.toKata(q).replace(/[\s\u3000・]/g, ''), kr = '', lat = q.trim().toLowerCase();
    if (/^[a-z]{2,}$/.test(lat)) for (var n = lat.length; n > 1 && !kr; n--) if (n >= lat.length - 2) kr = SH.kana.roma(lat.slice(0, n));
    function kanaHit(c) {
      var v = c.kana || (c.kanaAuto ? '' : SH.kana.fromName(c)); if (!v) return false;
      if (/^[\u30a1-\u30faー]+$/.test(k) && v.replace(/[\s・]/g, '').indexOf(k) >= 0) return true;
      return !!kr && v.split(/[\s・]+/).some(function (w) { return w.indexOf(kr) === 0; });
    }
    SH.contactStore.all().forEach(function (c) {
      var f = [c.note, c.tax, c.website, c.kana].concat(c.phones || [], c.emails || []);
      [c.name, c.company, c.dept, c.title].concat(c.addresses || []).forEach(function (o) { if (o) LG.forEach(function (l) { f.push(o[l]); }); });
      if (c.name && c.name.ja) f.push(c.name.ja.replace(/[\s\u3000]/g, ''));
      if (!SH.match(q, f) && !kanaHit(c)) return;
      var alt = jaName(c) ? first(c.name) : c.name && c.name.ja;   // tên còn lại, để nhận ra người
      out.push({ ic: '👤', title: dispName(c), sub: [alt && alt !== dispName(c) ? alt : '', first(c.company), role(c)].filter(Boolean).join(' · '), go: function () { detail(c.id); } });
    });
    return out;
  };
  // Danh sách mọi người trong một công ty / nhóm công ty mẹ
  function companySheet(nm, mem) {
    var s = SH.sheet('<h2>' + esc(nm.toLocaleUpperCase('vi')) + '</h2><p class="ct-cd">' + mem.length + T(' người', ' people', '人') + '</p><div class="ct-cosheet"></div>', { full: true });
    var box = s.querySelector('.ct-cosheet');
    mem.slice().sort(function (a, b) { return rank(a) - rank(b) || cmp2(dispName(a), dispName(b)); }).forEach(function (c) {
      var r = row(c, listLines(c));
      r.addEventListener('click', function () { s.close(); detail(c.id); }, true);
      box.appendChild(r);
    });
  }

  /* ---------- Chọn nhiều liên hệ: Mã QR, gói dữ liệu, chọn cho chuyến đi ---------- */
  var selSet = null, curView = null, qrLib = null;
  var cmp2 = function (a, b) { return a.localeCompare(b, 'vi'); };
  function clean(c) { var o = JSON.parse(JSON.stringify(c)); delete o.note; return o; }   // ghi chú riêng không đi kèm khi chia sẻ
  function selList() { return SH.contactStore.all().filter(function (c) { return selSet && selSet.has(c.id); }); }
  function dlBlob(b, name) {
    var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function syncHdr() {
    var b = document.getElementById('hSel'), c = document.getElementById('hSelCnt'); if (!b) return;
    b.classList.toggle('on', !!selSet); b.setAttribute('aria-pressed', selSet ? 'true' : 'false');
    if (c) { c.hidden = !selSet; if (selSet) c.textContent = T('Đã chọn ' + selSet.size, selSet.size + ' selected', selSet.size + '件選択'); }
  }
  function toggleSel() { selSet = selSet ? null : new Set(); render(curView || document.getElementById('view')); }
  function selBar(view) {
    syncHdr();
    var bar = document.getElementById('ctSelBar');
    if (!selSet) { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'ctSelBar'; bar.className = 'ct-selbar'; document.body.appendChild(bar); }
    var n = selSet.size, dis = n ? '' : ' disabled';
    var it = function (k, ic, t, cls) { return '<div class="ct-it"><button type="button" class="ct-round' + (cls || '') + '" data-x="' + k + '"' + dis + ' aria-label="' + t + '">' + ic + '</button><em>' + t + '</em></div>'; };
    var PH = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M11 18.5h2"/></svg>',
      UP = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
      BIN = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg>';
    bar.innerHTML = '<div class="ct-sel3">' + it('vcf', PH, T('Lưu iPhone', 'To iPhone', 'iPhoneへ')) + it('share', UP, T('Chia sẻ', 'Share', '共有')) + it('del', BIN, T('Xóa', 'Delete', '削除'), ' del') + '</div>';
    bar.querySelector('[data-x=vcf]').onclick = function () { manyToPhone(selList()); };
    bar.querySelector('[data-x=share]').onclick = function () { shareSheet(selList()); };
    bar.querySelector('[data-x=del]').onclick = function () { var l = selList(); confirmMany(l, function () { l.forEach(function (c) { SH.contactStore.remove(c.id); }); selSet = null; render(curView || view); if (SH.setTiles) SH.setTiles(); }); };
  }
  function loadQr() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    if (!qrLib) qrLib = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = new URL('lib/qr-1/qrcode.js', document.baseURI).href; s.async = true;
      s.onload = function () { window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8']; res(window.qrcode); };
      s.onerror = function () { qrLib = null; rej(new Error(T('Không tải được mã QR, kiểm tra mạng', 'Couldn’t load the QR code. Check your connection.', 'QRコードを読み込めません。通信環境を確認してください'))); };
      document.head.appendChild(s);
    });
    return qrLib;
  }
  function qrSheet(list) {
    // Danh thiếp chuẩn vCard: Camera của iPhone/Android đọc được ngay và hiện nút thêm liên hệ
    var payload = vcard(list[0], true);
    if (new TextEncoder().encode(payload).length > 2300) return SH.toast(T('Liên hệ này quá dài cho mã QR. Hãy dùng File Data.', 'This contact is too long for a QR code. Use the data file.', '情報が多くQRコードにできません。データファイルを使ってください。'), 4500);
    var ov = document.createElement('div'); ov.className = 'ct-qrov';
    ov.innerHTML = '<div class="ct-qrsheet"><div class="ct-grab"></div><h3>' + T('Mã QR ' + list.length + ' liên hệ', 'QR for ' + list.length + (list.length === 1 ? ' contact' : ' contacts'), 'QR ' + list.length + ' 件') + '</h3><div class="ct-qrbox"></div>' +
      '<p class="ct-qrnote">' + T('Người nhận quét bằng camera iPhone để nhập liên hệ.', 'The receiver scans it with the iPhone camera.', '受け取る人がiPhoneのカメラで読み取ります。') + '</p>' +
      '<button class="ct-b pri" data-q="album">' + T('Lưu ảnh QR vào Thư viện ảnh', 'Save QR to Photos', 'QRを写真に保存') + '</button>' +
      '<button class="ct-b sec" data-q="close">' + T('Đóng', 'Close', '閉じる') + '</button></div>';
    document.body.appendChild(ov);
    var png = null;
    loadQr().then(function (qrcode) {
      var q = qrcode(0, 'L'); q.addData(payload); q.make();
      var n = q.getModuleCount(), S = 8, M = 4, size = (n + 2 * M) * S;
      var cv = document.createElement('canvas'); cv.width = size; cv.height = size;
      var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#111';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + M) * S, (r + M) * S, S, S);
      cv.style.width = '220px'; cv.style.height = '220px';
      var box = ov.querySelector('.ct-qrbox'); if (box) box.appendChild(cv);
      cv.toBlob(function (b) { png = b; }, 'image/png');
    }).catch(function (e) { SH.toast(e.message || String(e), 4000); });
    ov.querySelector('[data-q=close]').onclick = function () { ov.remove(); };
    ov.querySelector('[data-q=album]').onclick = function () {
      if (!png) return SH.toast(T('Mã QR chưa sẵn sàng', 'QR is not ready yet', 'QRの準備中です'));
      var f = new File([png], 'MeishiDesk-QR.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(function (e) { if (e.name !== 'AbortError') dlBlob(png, f.name); });
      else dlBlob(png, f.name);
    };
  }
  function blobB64(b) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1]); }; r.onerror = rej; r.readAsDataURL(b); }); }
  function packFile(list) {
    var files = {}, keys = [];
    list.forEach(function (c) { (c.images || []).forEach(function (k) { keys.push(k); }); });
    return Promise.all(keys.map(function (k) {
      return SH.cardFiles.get(k).then(function (b) { if (b) return blobB64(b).then(function (s) { files[k] = s; }); });
    })).then(function () {
      var contacts = list.map(function (c) { return clean(c); });
      return CardCalPkg.pack({ contacts: contacts }, files, null);
    }).then(function (text) {
      var name = list.length === 1 ? dispName(list[0]).normalize('NFC').replace(/[^\w\u00C0-\u024F\u1E00-\u1EFF\u3040-\u9fff]+/g, '_') + '.cardcal' : 'MeishiDesk-' + list.length + '-lien-he.cardcal';
      return new File([text], name, { type: 'application/json' });
    });
  }
  function packSel(list) {
    if (!list.length || !window.CardCalPkg) return;
    packFile(list).then(function (f) {
      var name = f.name;
      if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).catch(function (e) { if (e.name !== 'AbortError') dlBlob(f, name); });
      dlBlob(f, name);
    }).catch(function (e) { SH.toast(e.message || String(e), 4000); });
  }
  // Chọn liên hệ cho chuyến đi (hoặc chỗ khác): trả về mảng id, hoặc null nếu hủy
  SH.contacts.pick = function (opts) {
    return (function (opts) {
      opts = opts || {};
      return new Promise(function (resolve) {
        var pre = new Set(opts.selected || []), ov = document.createElement('div'); ov.className = 'ct-qrov';
        function draw() {
          var list = SH.contactStore.all().slice().sort(function (a, b) { return cmp2(dispName(a), dispName(b)); });
          ov.innerHTML = '<div class="ct-qrsheet ct-pick"><div class="ct-grab"></div><h3>' + esc(opts.title || T('Chọn liên hệ', 'Choose contacts', '連絡先を選択')) + '</h3><div class="ct-pl">' +
            list.map(function (c) {
              var on = pre.has(c.id);
              return '<button class="ct-prow' + (on ? ' on' : '') + '" data-id="' + esc(c.id) + '"><span class="ct-cb' + (on ? ' on' : '') + '">' + (on ? '✓' : '') + '</span><span class="ct-tx"><b>' + esc(dispName(c)) + '</b><small>' + esc([first(c.company), first(c.title)].filter(Boolean).join(' · ')) + '</small></span></button>';
            }).join('') + '</div>' +
            '<button class="ct-b pri" data-p="ok">' + T('Xong (' + pre.size + ')', 'Done (' + pre.size + ')', '完了 (' + pre.size + ')') + '</button>' +
            '<button class="ct-b sec" data-p="cancel">' + T('Hủy', 'Cancel', 'キャンセル') + '</button></div>';
          ov.querySelectorAll('[data-id]').forEach(function (b) { b.onclick = function () { var id = b.dataset.id; if (pre.has(id)) pre.delete(id); else pre.add(id); draw(); }; });
          ov.querySelector('[data-p=ok]').onclick = function () { ov.remove(); resolve(Array.from(pre)); };
          ov.querySelector('[data-p=cancel]').onclick = function () { ov.remove(); resolve(null); };
        }
        document.body.appendChild(ov); draw();
      });
    })(opts);
  };

  /* ---------- Nhận gói .cardcal: thêm liên hệ (bỏ qua liên hệ đã có cùng mã) ---------- */
  function b64Blob(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: 'image/jpeg' }); }
  function importPkg(file) {
    if (!window.CardCalPkg) return SH.toast(T('App chưa tải đủ, hãy tải lại trang', 'App not fully loaded. Reload the page.', 'アプリの読み込みが完了していません。再読み込みしてください'));
    file.text().then(function (text) {
      return CardCalPkg.unpack(text, null).catch(function (e) {
        if (!/mật khẩu/i.test(e.message || '')) throw e;
        var pw = window.prompt(T('Gói có mật khẩu. Nhập mật khẩu:', 'This file is password-protected. Password:', 'パスワード付きのファイルです。パスワード：'));
        if (!pw) throw e;
        return CardCalPkg.unpack(text, pw);
      });
    }).then(function (r) {
      var have = {}; SH.contactStore.all().forEach(function (c) { have[c.id] = 1; });
      var list = ((r.data && r.data.contacts) || []).filter(function (c) { return c && c.id; });
      var fresh = list.filter(function (c) { return !have[c.id]; });
      var map = {}; Object.keys(r.files || {}).forEach(function (k) { if (k.indexOf('img/') === 0) { var f = r.files[k]; map[k] = b64Blob(typeof f === 'string' ? f : f.d); } }); // gói sao lưu đầy đủ ghi ảnh dạng {t, d}
      return (Object.keys(map).length ? SH.cardFiles.put(map) : Promise.resolve()).then(function () {
        var all = SH.contactStore.all();
        fresh.forEach(function (c) { all.push(c); });
        SH.jset('saleshub.contacts', all);
        SH.toast(T('Đã nhận ' + fresh.length + ' liên hệ' + (list.length - fresh.length ? ', bỏ qua ' + (list.length - fresh.length) + ' đã có' : ''), 'Received ' + fresh.length + (fresh.length === 1 ? ' contact' : ' contacts') + (list.length - fresh.length ? ', skipped ' + (list.length - fresh.length) + ' already saved' : ''), fresh.length + '件を受け取りました' + (list.length - fresh.length ? '（登録済み' + (list.length - fresh.length) + '件はスキップ）' : '')), 4000);
        refresh();
      });
    }).catch(function (e) { SH.toast(e.message || String(e), 5000); });
  }
})();
