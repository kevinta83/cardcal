/* Cắt font chỉ còn các ký tự cần (HarfBuzz hb-subset, chạy trên máy). Dùng: SalesHub.hbSubset(wasmBytesPromise) → fn(fontBytes, text) → Uint8Array */
(function (root) {
  function make(wasmBuf) {
    return WebAssembly.instantiate(wasmBuf, {}).then(function (r) {
      var x = r.instance.exports;
      return function (font, text) {
        var mem = function () { return new Uint8Array(x.memory.buffer); };
        var fp = x.malloc(font.byteLength); mem().set(font, fp);
        var blob = x.hb_blob_create(fp, font.byteLength, 2 /* writable */, 0, 0);
        var face = x.hb_face_create(blob, 0); x.hb_blob_destroy(blob);
        var inp = x.hb_subset_input_create_or_fail();
        var us = x.hb_subset_input_unicode_set(inp);
        var seen = {};
        Array.from(text + ' ').forEach(function (ch) { var c = ch.codePointAt(0); if (!seen[c]) { seen[c] = 1; x.hb_set_add(us, c); } });
        // bỏ hinting cho nhẹ
        x.hb_subset_input_set_flags(inp, x.hb_subset_input_get_flags(inp) | 1);
        var sub = x.hb_subset_or_fail(face, inp);
        x.hb_subset_input_destroy(inp);
        if (!sub) { x.hb_face_destroy(face); x.free(fp); throw new Error('subset failed'); }
        var rb = x.hb_face_reference_blob(sub);
        var len = x.hb_blob_get_length(rb), dp = x.hb_blob_get_data(rb, 0);
        var out = mem().slice(dp, dp + len);
        x.hb_blob_destroy(rb); x.hb_face_destroy(sub); x.hb_face_destroy(face); x.free(fp);
        return out;
      };
    });
  }
  root.SalesHub = root.SalesHub || {}; root.SalesHub.hbSubset = make;
})(typeof window !== 'undefined' ? window : globalThis);
