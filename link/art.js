/* MeishiDesk — hình 3D của Chat và file: bong bóng thoại biết cười, máy bay giấy chở file. Vẽ bằng SVG nên nét ở mọi cỡ. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, n = 0;
  SH.chatArt = function () {
    var i = 'ca' + (++n); function u(k) { return 'url(#' + i + k + ')'; } // mỗi hình một bộ màu riêng: hình này bị ẩn thì hình kia vẫn đủ màu
    return '<svg class="ca" viewBox="0 0 96 96" aria-hidden="true"><defs>' +
      '<radialGradient id="' + i + 'a" cx=".34" cy=".2" r=".95"><stop offset="0" stop-color="#FFB09F"/><stop offset=".32" stop-color="#FF6F59"/><stop offset=".72" stop-color="#E32F20"/><stop offset="1" stop-color="#A5120C"/></radialGradient>' +
      '<linearGradient id="' + i + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + i + 'c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#CFE3FA"/></linearGradient><linearGradient id="' + i + 'd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7DB9F2"/><stop offset="1" stop-color="#2A6FBE"/></linearGradient>' +
      '<radialGradient id="' + i + 'e"><stop offset="0" stop-color="#28060A" stop-opacity=".42"/><stop offset="1" stop-color="#28060A" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="45" cy="88" rx="31" ry="6.500" fill="' + u('e') + '"/>' +
      // thân bong bóng, đuôi, mép tối phía dưới cho có khối
      '<path d="M43 17c21.500 0 38 13.200 38 31.500S64.500 80 43 80c-4 0-7.800-.4-11.300-1.300-4 4-10.200 7-17 7.300-1.500 0-2-1.700-1-2.700 3-3 4.500-6.600 4.700-10.200C9.800 67.300 5 58.500 5 48.500 5 30.200 21.500 17 43 17z" fill="' + u('a') + '"/>' +
      '<path d="M80.600 45c2 21-15 32.500-37.600 32.500-4.200 0-8-.5-11.600-1.500-3.700 3.600-8.500 6.300-13.600 7.400 5-1.300 9.600-3.900 13.900-7.400C35.200 79.600 39 80 43 80c21.500 0 38-13.200 38-31.500 0-1.200-.1-2.400-.4-3.500z" fill="#7E0906" opacity=".35"/>' +
      '<ellipse cx="33" cy="28.500" rx="18" ry="7.500" transform="rotate(-14 33 28.500)" fill="' + u('b') + '" opacity=".8"/>' +
      // mặt
      '<ellipse cx="31" cy="48" rx="5.200" ry="6.800" fill="#3A0A0C"/><ellipse cx="55" cy="48" rx="5.200" ry="6.800" fill="#3A0A0C"/><circle cx="32.800" cy="45" r="2.100" fill="#fff"/><circle cx="56.800" cy="45" r="2.100" fill="#fff"/><circle cx="29.600" cy="51" r="1" fill="#fff" opacity=".8"/><circle cx="53.600" cy="51" r="1" fill="#fff" opacity=".8"/>' +
      '<path d="M35.500 57.500c1.600 7.600 13.400 7.600 15 0 .2-1-.6-1.600-1.500-1.300-3.800 1.100-8.200 1.100-12 0-.9-.3-1.700.3-1.500 1.300z" fill="#5A0A0C"/><path d="M39 61.500c2.200-1.700 5.800-1.700 8 0-1.800 2.300-6.200 2.300-8 0z" fill="#FF9C94"/><ellipse cx="22.500" cy="57" rx="5" ry="3.200" fill="#FFB3A6" opacity=".75"/><ellipse cx="63.500" cy="57" rx="5" ry="3.200" fill="#FFB3A6" opacity=".75"/>' +
      // máy bay giấy
      '<g transform="translate(3 0)"><path d="M54 21.500 90 4 78.500 38 68 29.500z" fill="' + u('c') + '"/><path d="M90 4 68 29.500l-1.200 11L62 25.200z" fill="' + u('d') + '"/><path d="M66.800 40.500 68 29.500l5.300 4.300z" fill="#1C518F"/><path d="M54 21.500 90 4 62 25.200z" fill="#fff"/></g></svg>';
  };
})();
