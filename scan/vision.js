/* MeishiDesk — hai mô hình nhỏ chạy ngay trên máy (ảnh không gửi đi đâu):
 *  - corners: khoanh vùng tấm thẻ (scanic 2.0.0 + scanic-ml 0.3.0, giấy phép MIT)
 *  - turn: thẻ đang quay 0/90/180/270° (PaddleClas text image orientation, Apache-2.0; chạy bằng onnxruntime-web 1.31.1, MIT)
 * Tệp nằm trong lib/vision-1/, sw.js lưu lại sau lần tải đầu. Đổi tệp thì đổi tên thư mục và MODELS trong sw.js. */
(function () {
  var SH = window.SalesHub = window.SalesHub || {};
  var DIR = new URL('lib/vision-1/', document.baseURI).href;
  var cornerP = null, turnP = null, scanic = null, session = null;
  function script(src) {
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { s.remove(); rej(new Error('load ' + src)); }; document.head.appendChild(s); });
  }
  function bytes(name) { return fetch(DIR + name).then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.arrayBuffer(); }); }
  function rawCorners(c) {
    return scanic.scanDocument(c, { mode: 'detect', detector: 'ml', ml: { assetBaseUrl: DIR, numThreads: 1 } }).then(function (r) {
      var k = r && r.corners; if (!k || !(r.score >= 0.5)) return null;
      return [k.topLeft, k.topRight, k.bottomRight, k.bottomLeft].map(function (p) { return [p.x, p.y]; });
    });
  }
  function loadCorners() {
    if (!cornerP) cornerP = import(DIR + 'scanic.js').then(function (m) {
      scanic = m; var c = document.createElement('canvas'); c.width = c.height = 224; c.getContext('2d').fillRect(0, 0, 224, 224);
      return rawCorners(c);                               // chạy nháp một lần để nạp trọng số
    }).then(function () { V.cornersReady = true; }).catch(function (e) { cornerP = null; throw e; });
    return cornerP;
  }
  function loadTurn() {
    if (!turnP) turnP = script(DIR + 'ort.wasm.min.js').then(function () {
      var o = window.ort; o.env.wasm.numThreads = 1; o.env.wasm.wasmPaths = DIR;
      return bytes('orientation.onnx').then(function (b) { return o.InferenceSession.create(new Uint8Array(b)); });
    }).then(function (s) { session = s; V.turnReady = true; }).catch(function (e) { turnP = null; throw e; });
    return turnP;
  }
  var MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], S = 224;
  function rawTurn(c) {
    var o = document.createElement('canvas'); o.width = o.height = S;
    var g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, S, S);
    var d = g.getImageData(0, 0, S, S).data, n = S * S, x = new Float32Array(3 * n);
    for (var i = 0; i < n; i++) for (var k = 0; k < 3; k++) x[k * n + i] = (d[i * 4 + k] / 255 - MEAN[k]) / STD[k];
    var feed = {}; feed[session.inputNames[0]] = new window.ort.Tensor('float32', x, [1, 3, S, S]);
    return session.run(feed).then(function (r) {
      var v = Array.from(r[session.outputNames[0]].data), b = v.indexOf(Math.max.apply(null, v));
      return { k: (4 - b) % 4, sure: v[b] >= 0.6 };       // k = số lần quay 90° theo chiều kim đồng hồ để thẻ đứng thẳng
    });
  }
  function within(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms); })]); }
  var none = function () { return null; };
  var V = SH.vision = {
    cornersReady: false, turnReady: false,
    preload: function () { loadCorners().catch(none); loadTurn().catch(none); },
    // Trả null khi mô hình chưa sẵn sàng hoặc lỗi: màn quét dùng cách dò cũ
    corners: function (c, ms) { return within(loadCorners(), ms || 1).then(function () { return rawCorners(c); }).catch(none); },
    turn: function (c, ms) { return within(loadTurn(), ms || 1).then(function () { return rawTurn(c); }).catch(none); }
  };
})();
