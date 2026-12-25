/* MeishiDesk — tạo file Excel (.xlsx) ngay trên máy, không cần thư viện: SalesHub.xlsx.build({ name, cols, rows, merges }) → Uint8Array.
 * Ô: null | { v: chữ hoặc số, s: kiểu, f: công thức }. Số có f thì v là kết quả tính sẵn (để xem trước trên iPhone vẫn thấy số). */
(function () {
  'use strict';
  var SH = window.SalesHub = window.SalesHub || {};
  // Kiểu ô: thứ tự này khớp với cellXfs trong styles.xml bên dưới
  var ST = { txt: 0, title: 1, sub: 2, head: 3, cell: 4, center: 5, date: 6, vnd: 7, usd: 8, totl: 9, totv: 10, totu: 11, wrap: 12, totc: 13, coT: 14, coH: 15, meT: 16, meH: 17 };
  function esc(s) { return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function col(i) { var s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
  // 'YYYY-MM-DD' → số ngày của Excel
  function serial(d) { return Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5) + 25569; }

  var CRC = null;
  function crc(b) {
    if (!CRC) { CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var r = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) r = CRC[(r ^ b[i]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    var te = new TextEncoder(), parts = [], dir = [], at = 0;
    function le(a) { var o = []; a.forEach(function (x) { for (var i = 0; i < x[1]; i++) o.push((x[0] >>> (8 * i)) & 255); }); return new Uint8Array(o); }
    files.forEach(function (f) {
      var nm = te.encode(f[0]), b = te.encode(f[1]), c = crc(b);
      var meta = [[20, 2], [0, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [b.length, 4], [b.length, 4], [nm.length, 2], [0, 2]];
      var h = le([[0x04034b50, 4]].concat(meta));
      parts.push(h, nm, b);
      dir.push(le([[0x02014b50, 4], [20, 2]].concat(meta, [[0, 2], [0, 2], [0, 2], [0, 4], [at, 4]])), nm);
      at += h.length + nm.length + b.length;
    });
    var ds = dir.reduce(function (a, x) { return a + x.length; }, 0);
    var all = parts.concat(dir, [le([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [ds, 4], [at, 4], [0, 2]])]);
    var out = new Uint8Array(at + ds + 22), p = 0; all.forEach(function (x) { out.set(x, p); p += x.length; });
    return out;
  }

  var HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', M = NS + 'spreadsheetml/2006/main', R = NS + 'officeDocument/2006/relationships';
  function styles() {
    var f = function (x) { return '<font>' + x + '<name val="Arial"/><family val="2"/></font>'; };
    var xf = function (num, font, fill, brd, al) { return '<xf numFmtId="' + num + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + brd + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"' + (al || '') + '/></xf>'; };
    var C = ' horizontal="center"', I = ' horizontal="left" indent="1"', RI = ' horizontal="right" indent="1"', side = function (n) { return '<' + n + ' style="thin"><color rgb="FFD0C8C8"/></' + n + '>'; };
    return HEAD + '<styleSheet xmlns="' + M + '"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>' +
      '<fonts count="6">' + f('<sz val="11"/>') + f('<b/><sz val="16"/><color rgb="FFB3161A"/>') + f('<b/><sz val="11"/><color rgb="FFFFFFFF"/>') + f('<b/><sz val="11"/>') + f('<b/><sz val="13"/><color rgb="FF1F4E9E"/>') + f('<b/><sz val="13"/><color rgb="FF9A5B00"/>') + '</fonts>' +
      '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDA251D"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3EFEF"/><bgColor indexed="64"/></patternFill></fill>' + ['FF2F5DA8', 'FFB36B00'].map(function (c) { return '<fill><patternFill patternType="solid"><fgColor rgb="' + c + '"/><bgColor indexed="64"/></patternFill></fill>'; }).join('') + '</fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + ['left', 'right', 'top', 'bottom'].map(side).join('') + '<diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="18">' +
      [xf(0, 0, 0, 0), xf(0, 1, 0, 0), xf(0, 0, 0, 0), xf(0, 2, 2, 1, C + ' wrapText="1"'), xf(0, 0, 0, 1, I), xf(0, 0, 0, 1, C), xf(164, 0, 0, 1, C), xf(3, 0, 0, 1, RI), xf(165, 0, 0, 1, RI), xf(0, 3, 3, 1, I), xf(3, 3, 3, 1, RI), xf(165, 3, 3, 1, RI), xf(0, 0, 0, 1, I + ' wrapText="1"'), xf(0, 3, 3, 1, C), xf(0, 4, 0, 0), xf(0, 2, 4, 1, C + ' wrapText="1"'), xf(0, 5, 0, 0), xf(0, 2, 5, 1, C + ' wrapText="1"')].join('') +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  }
  function build(o) {
    var rows = o.rows.map(function (r, y) {
      return '<row r="' + (y + 1) + '"' + (r.h ? ' ht="' + r.h + '" customHeight="1"' : '') + '>' + (r.c || r).map(function (c, x) {
        if (!c) return '';
        var at = '<c r="' + col(x) + (y + 1) + '" s="' + (ST[c.s] || 0) + '"', v = c.v;
        if (v === '' || v == null) return at + '/>';
        if (typeof v === 'number') return at + '>' + (c.f ? '<f>' + esc(c.f) + '</f>' : '') + '<v>' + v + '</v></c>';
        return at + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    var name = String(o.name).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31), fz = o.freeze || 0;
    var sheet = HEAD + '<worksheet xmlns="' + M + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0">' + (fz ? '<pane ySplit="' + fz + '" topLeftCell="A' + (fz + 1) + '" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>' +
      o.cols.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + rows + '</sheetData>' +
      (o.merges && o.merges.length ? '<mergeCells count="' + o.merges.length + '">' + o.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>' : '') +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
    var ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip([
      ['[Content_Types].xml', HEAD + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + ct + 'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + ct + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + ct + 'styles+xml"/></Types>'],
      ['_rels/.rels', HEAD + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', HEAD + '<workbook xmlns="' + M + '" xmlns:r="' + R + '"><sheets><sheet name="' + esc(name) + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', HEAD + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' + R + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', sheet], ['xl/styles.xml', styles()]
    ]);
  }
  SH.xlsx = { build: build, serial: serial, TYPE: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
})();
