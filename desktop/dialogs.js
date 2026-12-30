/* MeishiDesk bản máy tính — các cửa sổ nhập liệu dùng chung với bản điện thoại được sắp lại cho máy tính:
 * nút đóng ở góc phải, hàng nút Hủy / Lưu ở dưới bên phải, biểu mẫu chia hai cột. Phần xử lý dữ liệu vẫn ở module gốc. */
(function () {
  'use strict';
  if (/[?&]popup\b/.test(location.search)) return; // cửa sổ Popup nhỏ giữ kiểu một cột
  var SH = window.SalesHub, T = function (vi, en, ja) { return SH.t('', vi, en, ja); };
  var OV = '.sh-ov,.tr-ov,.sx-ov,.ct-qrov', SHEET = '.sh-sheet,.tr-sh,.sx-sheet,.ct-qrsheet';
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }
  function shut(ov) { var b = ov.querySelector('[data-q=close]'); (b || ov).click(); }
  function cross(host, fn) {
    if (host.querySelector(':scope>.pcx')) return;
    var b = el('<button type="button" class="pcx" aria-label="' + T('Đóng', 'Close', '閉じる') + '"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>');
    b.onclick = function (e) { e.stopPropagation(); fn(); }; host.appendChild(b);
  }
  function foot(host, main, del, fn) {
    if (!main || host.querySelector(':scope>.pcf')) return;
    var f = el('<div class="pcf"><span></span><button type="button" class="pcc">' + T('Hủy', 'Cancel', 'キャンセル') + '</button></div>');
    f.lastChild.onclick = function (e) { e.stopPropagation(); fn(); };
    if (del) f.insertBefore(del, f.firstChild);
    f.appendChild(main); host.appendChild(f);
  }
  // Chia hai cột: phần tử khớp sel sang cột phải
  function split(host, sel, keep) {
    var g = el('<div class="pc2"><div></div><div></div></div>'), at = null;
    [].slice.call(host.children).forEach(function (c) { if (c.matches(keep)) return; if (!at) { at = c; host.insertBefore(g, c); } g.children[c.matches(sel) ? 1 : 0].appendChild(c); });
  }
  function dress(ov) {
    var s = ov.querySelector(SHEET); if (!s || s.querySelector('.tn-card,.xv-hero,.vn-x')) return;
    var x = function () { shut(ov); };
    if (s.querySelector('#it_t') && !s.querySelector('.pc2')) { split(s, '#it_al,#it_x', '.grab,h2,.tr-seg,.tr-save,.tr-del'); s.classList.add('pc-w'); }
    if (s.querySelector('.mt-form>.mt-when')) s.classList.add('pc-w');
    if (s.querySelector(':scope>h2')) cross(s, x);
    if (s.matches('.tr-sh')) foot(s, s.querySelector(':scope>.tr-save'), s.querySelector(':scope>.tr-del'), x);
    else foot(s, s.querySelector(':scope>.mt-save'), null, x);
  }
  function watch(ov) { if (ov._pc) return; ov._pc = 1; dress(ov); var s = ov.querySelector(SHEET); if (s) new MutationObserver(function () { dress(ov); }).observe(s, { childList: true }); }
  // Đang gom ảnh danh thiếp hoặc trang tài liệu: thả thêm ảnh vào giữa cửa sổ
  function drops(ov) {
    if (ov._zo || ov.matches('.dc-list,.pt-ov,.nt-ed,.wl-ov')) return;
    SH.add.zone(ov, function () {
      if (ov.querySelector('.sc-gs')) return { accept: 'img', done: SH.scan.more };
      if (ov.matches('.dc-gd2') || ov.querySelector('.dc-grid')) return { accept: 'img', done: SH.docscan.more };
      return null;
    });
  }
  new MutationObserver(function (l) { l.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType !== 1) return; if (n.matches(OV)) watch(n); else if (n.matches('.sc-ov')) drops(n); }); }); }).observe(document.body, { childList: true });
  // Cửa sổ thêm sự kiện, công tác, ngày nghỉ của Lịch dựng một lần khi mở Lịch; cửa sổ cài đặt lịch dựng mỗi lần mở
  function off(id) { return function () { document.getElementById(id).click(); }; }
  function cal() {
    var d = document.getElementById('dlg'), e = document.getElementById('ed');
    if (d && document.getElementById('save')) { cross(d, off('ov')); foot(d, document.getElementById('save'), null, off('ov')); var c = d.querySelector('.pcc'); if (c && c.textContent !== T('Hủy', 'Cancel', 'キャンセル')) c.textContent = T('Hủy', 'Cancel', 'キャンセル'); }
    if (e && e.querySelector(':scope>h2')) cross(e, off('edOv'));
  }
  var root = document.getElementById('calHost') || document.getElementById('calRoot'); if (root) new MutationObserver(cal).observe(root, { childList: true, subtree: true }); cal();
})();
