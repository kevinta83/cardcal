/* MeishiDesk — hình 3D của Chat: robot ló đầu trên bong bóng tin nhắn. Vẽ bằng SVG nên nét ở mọi cỡ. */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {}, n = 0;
  SH.chatArt = function () {
    var i = 'ca' + (++n); function u(k) { return 'url(#' + i + k + ')'; } // mỗi hình một bộ màu riêng: hình này bị ẩn thì hình kia vẫn đủ màu
    var BK = '#23242B';
    function ear(x, y, rx, ry) {
      return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + u('o') + '"/>' +
        '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (rx * .55) + '" ry="' + (ry * .62) + '" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/>';
    }
    function eye(x, y, r, ring) {
      return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + ring + '"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="' + (r * .76) + '" fill="#12131A"/>' +
        '<circle cx="' + (x - r * .25) + '" cy="' + (y - r * .28) + '" r="' + (r * .25) + '" fill="#fff"/>' +
        '<circle cx="' + (x + r * .28) + '" cy="' + (y + r * .3) + '" r="' + (r * .11) + '" fill="#fff" opacity=".8"/>';
    }
    var head = '<g transform="translate(48 33)">' + ear(-29, 3, 9.5, 13) + ear(29, 3, 9.5, 13) +
      '<circle r="30" fill="' + u('k') + '"/>' +
      '<path d="M-28.5 3C-28.5-9-16-12-8-7.5Q0-3 8-7.5C16-12 28.5-9 28.5 3 28 20 15 30 0 30S-28 20-28.5 3z" fill="' + u('w') + '"/>' +
      '<path d="M-13-28.5C-5-31.5 5-31.5 13-28.5L10.5-9C7-5-7-5-10.5-9z" fill="' + u('cap') + '"/>' +
      '<circle cy="-18" r="5.8" fill="#C9CDD8"/><circle cy="-18" r="4.2" fill="#1B1D27"/><circle cx="-1.3" cy="-19.3" r="1.3" fill="#7DB9F2"/>' +
      '<ellipse cx="-15" cy="-20" rx="8" ry="4" transform="rotate(-35 -15 -20)" fill="#fff" opacity=".2"/>' +
      eye(-12.5, 5, 9.2, '#35D07F') + eye(12.5, 5, 9.2, '#35D07F') +
      '<path d="M-4.5 19q4.5 4.5 9 0" fill="none" stroke="' + BK + '" stroke-width="2.2" stroke-linecap="round"/></g>';
    return '<svg class="ca" viewBox="0 0 96 96" aria-hidden="true"><defs>' +
      '<linearGradient id="' + i + 'o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB93C"/><stop offset="1" stop-color="#EE8D00"/></linearGradient>' +
      '<linearGradient id="' + i + 'cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9AA0AE"/><stop offset="1" stop-color="#4B505D"/></linearGradient>' +
      '<linearGradient id="' + i + 'w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E6E9F0"/></linearGradient>' +
      '<linearGradient id="' + i + 'k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A4C57"/><stop offset="1" stop-color="#17181E"/></linearGradient>' +
      '<linearGradient id="' + i + 'r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF6A55"/><stop offset="1" stop-color="#B9140C"/></linearGradient>' +
      '<radialGradient id="' + i + 's"><stop offset="0" stop-color="#1a1020" stop-opacity=".3"/><stop offset="1" stop-color="#1a1020" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="48" cy="89" rx="32" ry="5.5" fill="' + u('s') + '"/>' +
      head +
      '<path d="M24 50h48c10 0 18 7 18 16s-8 16-18 16H44L27 92c-1.8 1-3.5-.6-2.8-2.4L27 81.5C15 80.5 6 74.5 6 66c0-9 8-16 18-16z" fill="' + u('r') + '"/>' +
      '<ellipse cx="32" cy="58" rx="17" ry="4" fill="#fff" opacity=".22"/>' +
      '<circle cx="34" cy="68" r="4.6" fill="#fff"/><circle cx="48" cy="68" r="4.6" fill="#fff"/><circle cx="62" cy="68" r="4.6" fill="#fff"/>' +
      '<g fill="' + u('w') + '" stroke="#C9CEDA" stroke-width="1"><rect x="17" y="43.5" width="17" height="12" rx="6"/><rect x="62" y="43.5" width="17" height="12" rx="6"/></g>' +
      '</svg>';
  };
})();
