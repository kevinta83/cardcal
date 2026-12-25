/* SalesHub — kho danh bạ: thông tin trong localStorage 'saleshub.contacts', ảnh thẻ trong IndexedDB 'sh-cards'.
 * Không chứa khóa hay dữ liệu cá nhân. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  var KEY = 'saleshub.contacts';
  function db() {
    return new Promise(function (res, rej) {
      // phiên bản 2: chức năng sao lưu có thể đã tạo kho rỗng phiên bản 1 (chưa có bảng 'f')
      var q = indexedDB.open('sh-cards', 2);
      q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains('f')) q.result.createObjectStore('f'); };
      q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); };
    });
  }
  function run(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('f', mode), out = fn(tx.objectStore('f'));
        tx.oncomplete = function () { d.close(); res(out && out.result); };
        tx.onerror = tx.onabort = function () { d.close(); rej(tx.error); };
      });
    });
  }
  SH.cardFiles = {
    put: function (map) { return run('readwrite', function (s) { Object.keys(map).forEach(function (k) { s.put(map[k], k); }); }); },
    get: function (k) { return run('readonly', function (s) { return s.get(k); }); },
    del: function (keys) { return run('readwrite', function (s) { keys.forEach(function (k) { s.delete(k); }); }); }
  };
  SH.contactStore = {
    all: function () { return SH.jget(KEY, []); },
    byId: function (id) { return this.all().filter(function (c) { return c.id === id; })[0]; },
    save: function (c) {
      var list = this.all(), i = list.findIndex(function (x) { return x.id === c.id; });
      if (i >= 0) list[i] = c; else list.push(c);
      SH.jset(KEY, list);
    },
    remove: function (id) {
      var c = this.byId(id);
      SH.jset(KEY, this.all().filter(function (x) { return x.id !== id; }));
      if (c && c.images && c.images.length) SH.cardFiles.del(c.images).catch(function () { });
    }
  };
})();

/* ---------- フリガナ: tự điền カタカナ từ tên chữ Latin trên thẻ Nhật (Kevin 25/12) ----------
 * Chữ Latin trên thẻ thường bỏ âm dài (Sato = サトウ), nên dùng thêm chữ Hán để bù. Không chắc thì để trống. */
(function () {
  var SH = window.SalesHub = window.SalesHub || {};
  var T = {}, V = 'aiueo';
  function row(c, k) { k.split(' ').forEach(function (x, i) { if (x !== '-') T[c + V[i]] = x; }); }
  row('', 'ア イ ウ エ オ'); row('k', 'カ キ ク ケ コ'); row('g', 'ガ ギ グ ゲ ゴ'); row('s', 'サ シ ス セ ソ'); row('z', 'ザ ジ ズ ゼ ゾ');
  row('t', 'タ チ ツ テ ト'); row('d', 'ダ ヂ ヅ デ ド'); row('n', 'ナ ニ ヌ ネ ノ'); row('h', 'ハ ヒ フ ヘ ホ'); row('b', 'バ ビ ブ ベ ボ');
  row('p', 'パ ピ プ ペ ポ'); row('m', 'マ ミ ム メ モ'); row('y', 'ヤ - ユ - ヨ'); row('r', 'ラ リ ル レ ロ'); row('w', 'ワ - - - ヲ');
  ['k キ', 'g ギ', 'n ニ', 'h ヒ', 'b ビ', 'p ピ', 'm ミ', 'r リ'].forEach(function (x) { var p = x.split(' '); T[p[0] + 'ya'] = p[1] + 'ャ'; T[p[0] + 'yu'] = p[1] + 'ュ'; T[p[0] + 'yo'] = p[1] + 'ョ'; });
  [['sh', 'シ'], ['ch', 'チ'], ['j', 'ジ']].forEach(function (p) { T[p[0] + 'i'] = p[1]; T[p[0] + 'a'] = p[1] + 'ャ'; T[p[0] + 'u'] = p[1] + 'ュ'; T[p[0] + 'o'] = p[1] + 'ョ'; T[p[0] + 'e'] = p[1] + 'ェ'; });
  T.tsu = 'ツ'; T.fu = 'フ'; T.ji = 'ジ';
  function roma(w) {
    var x = w.toLowerCase().replace(/[ōô]/g, 'ou').replace(/[ūû]/g, 'uu').replace(/-/g, ''), o = '', i = 0, m;
    if (!/^[a-z']+$/.test(x)) return '';
    x = x.replace(/^oh(?![aiueoy])/, 'oo').replace(/oh(?![aiueoy])/g, 'ou');
    while (i < x.length) {
      var hit = '';
      for (m = 3; m > 0 && !hit; m--) if (T[x.substr(i, m)]) hit = x.substr(i, m);
      if (hit) { o += T[hit]; i += hit.length; continue; }
      var c = x[i], n = x[i + 1] || '';
      if (c === 'n' || (c === 'm' && /[bp]/.test(n))) { o += 'ン'; i += n === "'" ? 2 : 1; }
      else if ((c === n && /[kstpgdbzj]/.test(c)) || (c === 't' && n === 'c')) { o += 'ッ'; i++; }
      else return '';
    }
    return o;
  }
  // Họ hay gặp mà chữ Latin làm mất âm dài
  var FAM = { '佐藤': 'サトウ', '伊藤': 'イトウ', '加藤': 'カトウ', '斎藤': 'サイトウ', '斉藤': 'サイトウ', '齋藤': 'サイトウ', '齊藤': 'サイトウ', '後藤': 'ゴトウ', '近藤': 'コンドウ', '遠藤': 'エンドウ', '安藤': 'アンドウ', '河野': 'コウノ', '大野': 'オオノ', '太田': 'オオタ', '神戸': 'カンベ', '服部': 'ハットリ' };
  // Chữ Hán đọc âm dài: [chữ, vị trí trong tên, âm Latin, kana đúng]
  var LONG = [['大', 0, 'o', 'オオ'], ['藤', 1, 'to', 'トウ'], ['藤', 1, 'do', 'ドウ'], ['郎朗', 1, 'ro', 'ロウ'], ['東', 0, 'to', 'トウ'],
    ['浩宏弘孝幸康航光晃耕', 0, 'ko', 'コウ'], ['高', 0, 'ko', 'コウ'], ['翔祥章彰正昭勝尚庄', 0, 'sho', 'ショウ'], ['洋陽遥容', 0, 'yo', 'ヨウ'], ['裕優祐悠勇雄佑友有', 0, 'yu', 'ユウ'],
    ['龍隆竜', 0, 'ryu', 'リュウ'], ['良亮涼遼諒', 0, 'ryo', 'リョウ'], ['修周秀舟', 0, 'shu', 'シュウ'], ['恭京響', 0, 'kyo', 'キョウ']];
  function word(rm, kj) {
    var k = roma(rm), x = rm.toLowerCase(); if (!k) return '';
    if (/一$/.test(kj) && /nichi$/.test(x)) k = k.replace(/ニチ$/, 'ンイチ');   // 健一 Kenichi = ケンイチ
    LONG.forEach(function (r) {
      var src = kj.charAt(r[1] ? kj.length - 1 : 0); if (!src || r[0].indexOf(src) < 0) return;
      var plain = roma(r[2]), full = r[3];
      if (r[1] ? x.slice(-r[2].length) === r[2] && k.slice(-plain.length) === plain : x.indexOf(r[2]) === 0 && !/^.{0}(oo|ou)/.test(x.slice(r[2].length - 1)) && !/^[uo]/.test(x.slice(r[2].length)) && k.indexOf(plain) === 0)
        k = r[1] ? k.slice(0, -plain.length) + full : full + k.slice(plain.length);
    });
    return k;
  }
  function toKata(v) { return String(v || '').normalize('NFKC').replace(/[\u3041-\u3096]/g, function (x) { return String.fromCharCode(x.charCodeAt(0) + 96); }); }
  // Chỉ tên người Nhật: thẻ có hiragana/katakana ở đâu đó hoặc có số +81 (tên chữ Hán của người Trung Quốc thì bỏ qua)
  function japanese(c) {
    var t = [c.name, c.company, c.title, c.dept].concat(c.addresses || []).map(function (o) { return (o && o.ja) || ''; }).join(' ');
    return /[\u3041-\u30fa]|株式会社|有限会社|[都道府県]/.test(t) || (c.phones || []).concat((c.addresses || []).map(function (a) { return a && a.tel; })).some(function (p) { return /^\+81/.test(String(p || '').trim()); });
  }
  function fromName(c) {
    var nm = (c && c.name) || {}, ja = String(nm.ja || '').trim();
    if (!ja) return '';
    if (/^[\u3041-\u3096\u30a1-\u30faー\s・]+$/.test(ja)) return toKata(ja).replace(/[\s・]+/g, ' ');
    if (!japanese(c)) return '';
    var w = String(nm.en || '').replace(/^(mr|ms|mrs|dr)\.?\s+/i, '').replace(/,?\s*(ph\.?d\.?|mba)$/i, '').split(/[\s,.]+/).filter(Boolean);
    if (!w.length || w.length > 3) return '';
    var caps = w.filter(function (x) { return x.length > 1 && x === x.toUpperCase(); });
    var fam = caps.length === 1 ? caps[0] : w[w.length - 1], giv = w.filter(function (x) { return x !== fam; });
    var parts = ja.split(/[\s\u3000]+/), kf = parts[0], kg = parts.slice(1).join('');
    if (parts.length === 1 && w.length > 1) { kf = ja.length >= 4 ? ja.slice(0, 2) : ja.slice(0, Math.max(1, ja.length - 2)); kg = ja.slice(kf.length); }
    var f = FAM[kf] || word(fam, kf), g = giv.map(function (x) { return word(x, kg); });
    if (!f || g.some(function (x) { return !x; })) return '';
    return [f].concat(g).join(' ').trim();
  }
  SH.kana = { fromName: fromName, toKata: toKata, roma: roma };
})();
