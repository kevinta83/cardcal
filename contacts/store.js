/* MeishiDesk — kho danh bạ: thông tin trong localStorage 'saleshub.contacts', ảnh thẻ trong IndexedDB 'sh-cards'.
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
    byId: function (id) { return SH.contactStore.all().filter(function (c) { return c.id === id; })[0]; },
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
    var x = w.toLowerCase().replace(/[ōô]/g, 'ou').replace(/[ūû]/g, 'uu').replace(/-/g, '').replace(/l/g, 'r').replace(/c(?=[auo])/g, 'k'), o = '', i = 0, m;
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
  /* Âm đọc hay gặp của chữ Hán trong tên người: dùng để biết chữ Latin nào là HỌ (tên Nhật luôn viết họ trước) */
  var YOMI = {};
  ('井:i,i 口:guchi,kuchi 理:ri,michi,osamu 沙:sa 田:ta,da 中:naka 山:yama,san 川:kawa,gawa 河:kawa,kou 村:mura 木:ki,gi 林:hayashi,bayashi,rin 森:mori 本:moto,hon 藤:fuji,tou,dou 佐:sa 鈴:suzu,rei 高:taka,kou 橋:hashi,bashi 渡:wata,watari 辺:nabe,be 邊:nabe,be 邉:nabe,be ' +
   '伊:i 加:ka 吉:yoshi,kichi 松:matsu,shou 清:shimizu,kiyo,sei 水:mizu,sui 小:ko,o,shou 大:oo,o,dai,tai 上:ue,kami,jou 下:shita,shimo 内:uchi,nai 外:soto 岡:oka 島:shima,jima,tou 嶋:shima,jima 崎:saki,zaki 﨑:saki,zaki 野:no,ya 原:hara,wara,bara 石:ishi,seki 池:ike,chi 前:mae,zen 後:go,ato,ushi 西:nishi,sai,sei 東:higashi,azuma,tou 南:minami,nan 北:kita,hoku ' +
   '長:naga,cho,osa 谷:tani,ya,dani,gaya 安:an,yasu 阿:a 部:be,bu 坂:saka,zaka 阪:saka,zaka 宮:miya,guu 久:ku,hisa 保:bo,ho,yasu 菊:kiku 地:chi,ji 新:shin,arata,nii 古:furu,ko 今:ima,kon 荒:ara 平:hira,taira,hei,pei 和:wa,kazu 武:take,bu,mu 竹:take,chiku 岩:iwa 金:kane,kana,kin 丸:maru 福:fuku 富:tomi,fu 永:naga,ei 浜:hama 濱:hama 浦:ura 尾:o 関:seki 早:haya,sa 稲:ina 垣:gaki,kaki 塚:tsuka,zuka 越:koshi,goshi,etsu 杉:sugi 桜:sakura 櫻:sakura 梅:ume,bai 柳:yanagi,yagi 津:tsu,zu 瀬:se 沢:sawa,zawa 澤:sawa,zawa 江:e,kou 片:kata 堀:hori 菅:suga,kan 秋:aki,shuu 春:haru,shun 夏:natsu,ka 冬:fuyu,tou ' +
   '白:shira,shiro,haku 黒:kuro 青:ao,sei 赤:aka 三:mi,san 五:go,i 十:juu,to 千:chi,sen 万:man 出:de,ide 根:ne 秀:hide,shuu 増:masu 土:do,tsuchi 屋:ya 矢:ya 市:ichi,shi 服:hat 神:kami,kan,jin 戸:to,do,be 望:mochi,nozomi 月:tsuki,zuki,getsu 星:hoshi,sei 空:sora 海:umi,kai,mi 里:sato,ri 郷:gou,sato 町:machi 寺:tera,dera,ji 倉:kura 蔵:kura,zou 熊:kuma 鳥:tori,dori 鶴:tsuru,zuru 亀:kame 馬:ma,ba,uma 牛:ushi 猪:i,ino 鹿:shika,ka 羽:ha,wa,u 成:nari,naru,sei 田:ta,da 多:ta 喜:ki,yoshi ' +
   '太:ta,oo,futo 郎:ro,rou 朗:ro,rou,aki 一:ichi,kazu,i 二:ji,ni,fu 次:ji,tsugu 治:ji,haru,osamu 之:yuki,no 介:suke 助:suke 輔:suke 也:ya 哉:ya 樹:ki,ju 希:ki,nozomi 紀:ki,nori 貴:ki,taka 基:ki,moto 希:ki 輝:ki,teru 志:shi 史:shi,fumi 司:shi,tsukasa 士:shi,ji 人:to,hito,jin 斗:to 翔:sho,shou,to 大:hiro 健:ken,take,takeshi 剛:go,tsuyoshi,takeshi 浩:ko,hiro 宏:hiro,ko 弘:hiro,ko 博:hiro,haku 裕:yu,hiro 祐:yu,suke 優:yu,masa 悠:yu,haru 雄:o,yu,take 夫:o,fu 男:o 生:o,ki,sei,nari 正:masa,sho,tada 昌:masa 雅:masa,ga 政:masa 昭:aki,sho 明:aki,mei,akira 彰:aki,sho 晃:aki,ko,akira 光:mitsu,ko,hikari 満:mitsu,man 充:mitsu,atsu 隆:taka,ryu 孝:taka,ko 崇:taka,su 敬:kei,taka 啓:kei,hiro 圭:kei,ke 慶:kei,yoshi 恵:e,kei,megu 恵:e,kei 英:hide,ei 栄:ei,sakae 良:yoshi,ryo,ra 義:yoshi,gi 芳:yoshi,ho 佳:yoshi,ka,kei 嘉:yoshi,ka ' +
   '信:nobu,shin 伸:nobu,shin 真:ma,shin,masa 慎:shin 進:susumu,shin 晋:shin 純:jun 淳:jun,atsu 潤:jun 順:jun,nori 準:jun 俊:toshi,shun 敏:toshi,bin 利:toshi,ri 寿:toshi,hisa,ju 直:nao,cho 尚:nao,hisa,sho 奈:na 菜:na 那:na 央:o,hiro 緒:o 美:mi,yoshi,bi 実:mi,minoru 子:ko 香:ka,kao 花:ka,hana 華:ka,hana 佳:ka 加:ka 代:yo 世:yo,se 江:e 枝:e,eda 絵:e 恵:e 衣:i,e 依:i,yori 乃:no 音:ne,oto 愛:ai,a,mana 麻:ma,asa 真:ma 摩:ma 由:yu,yoshi 友:tomo,yu 智:tomo,satoshi,chi 知:tomo,chi 朋:tomo 結:yu,yui 唯:yui,tada 有:yu,ari 亜:a 彩:aya,sa 綾:aya,ryo 文:fumi,aya,bun 早:sa 咲:saki,sa 紗:sa 砂:sa 理:ri 莉:ri 梨:ri,nashi 里:ri 利:ri 璃:ri 奈:na 穂:ho 帆:ho 歩:ho,ayu,aru 陽:yo,haru,hi 洋:yo,hiro 葉:ha,yo 遥:haru 晴:haru,sei 春:haru 凛:rin 蓮:ren 蘭:ran 駿:shun,hayao 竜:ryu,tatsu 龍:ryu,tatsu 達:tatsu,tachi 哲:tetsu,satoshi 鉄:tetsu 徹:toru,tetsu 亮:ryo,akira 涼:ryo,suzu 諒:ryo 修:shu,osamu 周:shu,chika 章:aki,sho 誠:makoto,sei 聡:satoshi,so 聖:sei,masa 勝:katsu,sho 克:katsu 和:kazu,wa 幸:yuki,ko,sachi 行:yuki,ko 雪:yuki 康:yasu,ko 泰:yasu,tai 靖:yasu 守:mori,mamoru 盛:mori,sei 茂:shige,mo 重:shige,e,ju 繁:shige 勇:isamu,yu 功:isao,ko 勲:isao 保:yasu 秀:hide 紘:hiro 航:ko,wataru 翼:tsubasa,yoku 海:kai,mi 空:sora 颯:so,hayate 湊:minato,so 悟:satoru,go 覚:satoru 学:manabu,gaku 薫:kaoru 忍:shinobu 恵:megumi').split(' ').forEach(function (x) {
    var p = x.split(':'); if (p.length === 2) YOMI[p[0]] = (YOMI[p[0]] ? YOMI[p[0]] + ',' : '') + p[1];
  });
  function plain(w) { return String(w || '').toLowerCase().replace(/[ōô]/g, 'o').replace(/[ūû]/g, 'u').replace(/oh(?![aiueoy])|ou|oo/g, 'o').replace(/uu/g, 'u').replace(/l/g, 'r').replace(/[^a-z]/g, ''); }
  // Số chữ Hán trong kj có âm đọc khớp đúng chỗ trong chữ Latin w
  function fit(kj, w) {
    var x = plain(w), n = 0;
    for (var i = 0; i < kj.length; i++) {
      var rs = (YOMI[kj.charAt(i)] || '').split(',').filter(Boolean).map(plain);
      if (rs.some(function (r) {
        var v = [r]; if (i) { var d = { k: 'g', s: 'z', t: 'd', h: 'b', f: 'b' }[r.charAt(0)]; if (d) v.push(d + r.slice(1)); }
        return v.some(function (y) { return kj.length === 1 ? x === y : i === 0 ? x.indexOf(y) === 0 : i === kj.length - 1 ? x.slice(-y.length) === y : x.indexOf(y) > 0; });
      })) n++;
    }
    return n;
  }
  // Chọn chữ Latin nào là họ: (1) âm chữ Hán, (2) một chữ viết HOA toàn bộ, (3) email, (4) chữ đứng cuối
  function family(w, kf, kg, emails) {
    if (w.length === 1) return w[0];
    var score = w.map(function (x) { return fit(kf, x) * 2 + w.filter(function (y) { return y !== x; }).reduce(function (s, y) { return s + fit(kg, y); }, 0) * 2; });
    var best = Math.max.apply(null, score), top = w.filter(function (x, i) { return score[i] === best; });
    if (top.length === 1) return top[0];
    var caps = top.filter(function (x) { return x.length > 1 && x === x.toUpperCase(); });
    if (caps.length === 1) return caps[0];
    var mail = (emails || []).map(function (e) { return plain(String(e).split('@')[0]); });
    var hit = top.filter(function (x) { var f = plain(x); return mail.some(function (m) { return m === f || (m.length === f.length + 1 && m.slice(1) === f); }); });
    if (hit.length === 1) return hit[0];
    return top[top.length - 1];
  }
  /* Từ điển họ tên (lib/names-1): tra chữ Hán trên thẻ ra cách đọc, biết chữ nào là họ, chữ nào là tên,
   * và giữ đúng âm dài mà chữ Latin hay bỏ (佐藤 = サトウ). */
  var DIC = {};
  function readings(kind, kj) {
    var d = DIC[kind];
    if (!d) { d = DIC[kind] = {}; String((window.SH_NAMES || {})[kind] || '').split('\n').forEach(function (l) { var i = l.indexOf('='); if (i > 0) d[l.slice(0, i)] = l.slice(i + 1).split(','); }); }
    return d[kj] || [];
  }
  // Bỏ khác biệt do viết Latin: âm dài (サトウ = Sato), ジ/ヂ, ズ/ヅ; loose thì bỏ cả dấu đục (サメシマ = Samejima)
  function key(k, loose) {
    var x = String(k || '').replace(/ヂ/g, 'ジ').replace(/ヅ/g, 'ズ').replace(/ー/g, '')
      .replace(/([オコソトノホモヨロゴゾドボポョ])[ウオ]/g, '$1').replace(/([ウクスツヌフムユルグズブプュ])ウ/g, '$1');
    return loose ? x.normalize('NFD').replace(/[\u3099\u309a]/g, '') : x;
  }
  // Cách đọc trong từ điển khớp chữ Latin w: {kana, score 2 = khớp hẳn, 1 = khớp khi bỏ dấu đục}
  function lookup(kind, kj, w) {
    var k = roma(w); if (!k || !kj) return null;
    var rs = readings(kind, kj), i;
    for (i = 0; i < rs.length; i++) if (key(rs[i]) === key(k)) return { kana: rs[i], score: 2 };
    for (i = 0; i < rs.length; i++) if (key(rs[i], true) === key(k, true)) return { kana: k, score: 1 };
    return null;
  }
  // Thẻ viết liền họ tên (井口理沙): cắt ở chỗ từ điển nhận ra
  function splitKanji(ja) {
    for (var n = Math.min(ja.length - 1, 4); n > 0; n--) if (readings('s', ja.slice(0, n)).length && readings('g', ja.slice(n)).length) return [ja.slice(0, n), ja.slice(n)];
    for (n = Math.min(ja.length - 1, 4); n > 0; n--) if (readings('s', ja.slice(0, n)).length) return [ja.slice(0, n), ja.slice(n)];
    return null;
  }
  function toKata(v) { return String(v || '').normalize('NFKC').replace(/[\u3041-\u3096]/g, function (x) { return String.fromCharCode(x.charCodeAt(0) + 96); }); }
  // Bỏ qua tên chữ Hán của người Trung, Hàn (khách Nhật làm việc ở Việt Nam thường chỉ có số +84)
  function japanese(c) {
    var t = [c.company].concat(c.addresses || []).map(function (o) { return (o && o.ja) || ''; }).join(' ');
    if (/[\u3041-\u30fa]|株式会社/.test(t)) return true;
    return !/公司|股份|주식/.test(t) && !(c.phones || []).some(function (p) { return /^\+(86|886|852|82)/.test(String(p || '').trim()); });
  }
  function fromName(c) {
    var nm = (c && c.name) || {}, ja = String(nm.ja || '').trim();
    if (!ja) return '';
    if (/^[\u3041-\u3096\u30a1-\u30faー\s・]+$/.test(ja)) return toKata(ja).replace(/[\s・]+/g, ' ');
    if (!japanese(c)) return '';
    var w = String(nm.en || '').replace(/^(mr|ms|mrs|dr)\.?\s+/i, '').replace(/,?\s*(ph\.?d\.?|mba)$/i, '').split(/[\s,.]+/).filter(Boolean);
    if (!w.length || w.length > 3) return '';
    var parts = ja.split(/[\s\u3000]+/);
    if (parts.length === 1) parts = splitKanji(ja) || parts;
    var kf = parts[0], kg = parts.slice(1).join('');
    if (parts.length === 1 && w.length > 1) { kf = ja.length >= 4 ? ja.slice(0, 2) : ja.slice(0, Math.max(1, ja.length - 2)); kg = ja.slice(kf.length); }
    // Từ điển trước: chữ Latin nào đọc khớp họ (hoặc tên) trên thẻ; không tra được thì dùng cách đoán cũ
    var sc = w.map(function (x) { var s = lookup('s', kf, x); return (s ? s.score * 2 : 0) + w.filter(function (y) { return y !== x; }).reduce(function (n, y) { var g = lookup('g', kg, y); return n + (g ? g.score : 0); }, 0); });
    var best = Math.max.apply(null, sc);
    var fam = best > 0 && sc.indexOf(best) === sc.lastIndexOf(best) ? w[sc.indexOf(best)] : family(w, kf, kg, c.emails), giv = w.filter(function (x) { return x !== fam; });
    var hs = lookup('s', kf, fam), f = hs ? hs.kana : FAM[kf] || word(fam, kf);
    var g = giv.map(function (x) { var h = lookup('g', kg, x); return h ? h.kana : word(x, kg); });
    if (!f || g.some(function (x) { return !x; })) return '';
    return [f].concat(g).join(' ').trim();
  }
  // カタカナ có sẵn (thẻ in hoặc AI trả) mà bị đảo tên trước họ thì xếp lại
  function fixOrder(kana, c) {
    var k = String(kana || '').trim(), a = k.split(/[\s\u3000・]+/), b = fromName(c).split(' ');
    var key = function (x) { return String(x || '').replace(/[ウオー]/g, ''); };
    return a.length === 2 && b.length === 2 && key(a[0]) === key(b[1]) && key(a[1]) === key(b[0]) ? a[1] + ' ' + a[0] : k;
  }
  SH.kana = { fixOrder: fixOrder, fromName: fromName, toKata: toKata, roma: roma };
})();
