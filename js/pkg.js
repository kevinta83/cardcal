/* CardCal — gói dữ liệu .cardcal (xuất / nhập).
 * Chạy được trên trình duyệt (window.CardCalPkg) và Node (module.exports).
 * Gói không chứa Gemini key, PIN hay passkey. Có thể đặt mật khẩu (AES-GCM + PBKDF2). */
(function () {
  'use strict';
  var FORMAT = 'cardcal';
  var VERSION = 1;
  var ITER = 250000;
  var SECRET_KEYS = ['geminiKey', 'pin', 'pinHash', 'passkey', 'passkeyId', 'googleToken', 'accessToken', 'refreshToken'];
  var LISTS = ['contacts', 'cards', 'events', 'leaves', 'trips', 'tripItems', 'expenses'];
  var subtle = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null;
  var rnd = function (n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
  var b64 = function (u8) {
    var s = ''; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  };
  var unb64 = function (s) { var bin = atob(s), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; };

  function fail(msg) { var e = new Error(msg); e.code = 'CARDCAL_PKG'; throw e; }

  function stripSecrets(obj) {
    var out = {};
    Object.keys(obj || {}).forEach(function (k) { if (SECRET_KEYS.indexOf(k) < 0) out[k] = obj[k]; });
    return out;
  }

  // data: {contacts:[], cards:[], events:[], leaves:[], trips:[], expenses:[], settings:{}}
  // files: {"img/<id>.jpg": "<base64>"} — ảnh danh thiếp / hóa đơn
  function buildPlain(data, files) {
    var counts = {}, body = {};
    LISTS.forEach(function (k) { var arr = (data && data[k]) || []; body[k] = arr; counts[k] = arr.length; });
    body.settings = stripSecrets(data && data.settings);
    counts.files = Object.keys(files || {}).length;
    return { format: FORMAT, version: VERSION, createdAt: new Date().toISOString(), counts: counts, data: body, files: files || {} };
  }

  async function deriveKey(password, salt, iter) {
    var base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  // Trả về chuỗi JSON. Nếu có password thì bọc trong vỏ mã hóa.
  async function pack(data, files, password) {
    var plain = JSON.stringify(buildPlain(data, files));
    if (!password) return plain;
    if (!subtle) fail('Trình duyệt không hỗ trợ mã hóa');
    var salt = rnd(16), iv = rnd(12);
    var key = await deriveKey(password, salt, ITER);
    var ct = await subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(plain));
    return JSON.stringify({ format: FORMAT, version: VERSION, encrypted: true, kdf: { name: 'PBKDF2', iter: ITER, salt: b64(salt) },
      iv: b64(iv), payload: b64(new Uint8Array(ct)) });
  }

  // Trả về {data, files, counts, createdAt}. Ném lỗi có thông điệp rõ nếu file sai / hỏng / sai mật khẩu.
  async function unpack(text, password) {
    var env;
    try { env = JSON.parse(text); } catch (e) { fail('File không phải gói SalesHub hợp lệ'); }
    if (!env || env.format !== FORMAT) fail('File không phải gói SalesHub');
    if (typeof env.version !== 'number' || env.version > VERSION) fail('Gói tạo bởi phiên bản mới hơn, hãy cập nhật app');
    var obj = env;
    if (env.encrypted) {
      if (!password) fail('Gói có mật khẩu, hãy nhập mật khẩu');
      if (!subtle) fail('Trình duyệt không hỗ trợ giải mã');
      var key;
      try { key = await deriveKey(password, unb64(env.kdf.salt), env.kdf.iter); } catch (e) { fail('Không đọc được mật khẩu'); }
      var pt;
      try { pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.payload)); }
      catch (e) { fail('Sai mật khẩu hoặc file bị hỏng'); }
      try { obj = JSON.parse(new TextDecoder().decode(pt)); } catch (e) { fail('File bị hỏng'); }
    }
    if (!obj.data || typeof obj.data !== 'object') fail('Gói thiếu dữ liệu');
    var data = obj.data, files = obj.files || {}, counts = obj.counts || {};
    LISTS.forEach(function (k) {
      if (!Array.isArray(data[k])) data[k] = [];
      if (counts[k] !== undefined && counts[k] !== data[k].length) fail('Số lượng "' + k + '" không khớp, file có thể bị hỏng');
      // Dòng trùng id (hoặc thiếu id) chỉ bỏ riêng dòng đó, không chặn cả gói
      var seen = {};
      data[k] = data[k].filter(function (r) {
        if (!r || r.id === undefined || seen[r.id]) return false;
        return (seen[r.id] = true);
      });
    });
    data.settings = stripSecrets(data.settings || {});
    // Ảnh được nhắc tới mà không có trong gói (đã mất từ trước khi sao lưu): bỏ riêng ảnh đó, vẫn khôi phục phần còn lại
    var missing = 0;
    LISTS.forEach(function (k) {
      data[k].forEach(function (r) {
        ['images', 'attachments'].forEach(function (f) {
          if (!Array.isArray(r[f])) return;
          r[f] = r[f].filter(function (p) {
            var ok = typeof p !== 'string' || p.indexOf('img/') !== 0 || p in files;
            if (!ok) missing++;
            return ok;
          });
        });
      });
    });
    return { data: data, files: files, counts: counts, missing: missing, createdAt: obj.createdAt || null };
  }

  // Tên file gói khi xuất, ví dụ SalesHub_2026-12-21.cardcal
  function suggestedFileName(date) {
    var d = date || new Date();
    var z = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'SalesHub_' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + '.cardcal';
  }

  var api = { suggestedFileName: suggestedFileName, FORMAT: FORMAT, VERSION: VERSION, pack: pack, unpack: unpack, buildPlain: buildPlain, stripSecrets: stripSecrets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.CardCalPkg = api;
})();
