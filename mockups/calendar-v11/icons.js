const ICON={
all2:'<svg viewBox="0 0 30 24" style="width:28px;stroke-width:2.7"><path d="M3 19 7.2 5 11.4 19M4.6 14.2H9.8M15 5v14h4.4M23 5v14h4.4"/></svg>',
all:'<svg viewBox="0 0 30 24" style="width:28px"><path d="M3 19 7.2 5 11.4 19M4.6 14.2H9.8M15 5v14h4.4M23 5v14h4.4"/></svg>',
co:'<svg viewBox="0 0 24 24"><path d="M3 21h18M6 21V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v16M14 9h3a1 1 0 0 1 1 1v11M9 8h2M9 12h2M9 16h2"/></svg>',
jp:'<svg viewBox="0 0 24 24"><text x="12" y="19" text-anchor="middle" font-size="19" font-weight="700" lang="ja" style="font-family:IPAGothic,Hiragino Sans,Yu Gothic,sans-serif;fill:currentColor;stroke:none">和</text></svg>',
mo_A:'<svg viewBox="0 0 24 24"><path d="M19.5 14.2A8.3 8.3 0 1 1 9.8 4.5a6.6 6.6 0 0 0 9.7 9.7z"/><path d="M17 3v3M15.5 4.5h3"/></svg>',
mo_B:'<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
mo_C:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path class="f" d="M12 3a9 9 0 0 0 0 18z"/></svg>',
bd_A:'<svg viewBox="0 0 24 24"><path d="M4 20.5h16M5 20.5v-7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v7M5 16.3c2.3 0 2.3-1.4 3.5-1.4s1.2 1.4 3.5 1.4 2.3-1.4 3.5-1.4 1.2 1.4 3.5 1.4M8 12.5V9.5M12 12.5V9.5M16 12.5V9.5"/><circle class="f" cx="8" cy="7.4" r="1"/><circle class="f" cx="12" cy="7.4" r="1"/><circle class="f" cx="16" cy="7.4" r="1"/></svg>',
bd_B:'<svg viewBox="0 0 24 24"><path d="M6.5 12.5 8 21h8l1.5-8.5M4.8 12.5c0-3.2 3-5.2 7.2-5.2s7.2 2 7.2 5.2z"/><path d="M12 7.3V5"/><circle class="f" cx="12" cy="3.8" r="1.5"/></svg>',
bd_C:'<svg viewBox="0 0 24 24"><path d="M3.5 9h17v4h-17zM5 13h14v8H5zM12 9v12"/><path d="M12 9C11 5 6.5 5 7 7.2 7.4 9 10 9 12 9c1-4 5.500-4 5-1.8C16.600 9 14 9 12 9z"/></svg>',
tr_A:'<svg viewBox="0 0 24 24"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.500 1.500L13 8 4.800 6.200c-.5-.1-.9.1-1.100.5l-.3.5c-.2.5-.1 1 .3 1.300L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.500 5.300c.3.4.8.5 1.300.3l.5-.2c.4-.3.6-.7.5-1.200z"/></svg>',
tr_B:'<svg viewBox="0 0 24 24"><path d="M8 8V5.500A1.500 1.500 0 0 1 9.500 4h5A1.500 1.500 0 0 1 16 5.500V8M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM3 13.500h18M10.500 13v2.500h3V13"/></svg>',
tr_C:'<svg viewBox="0 0 24 24"><circle cx="6" cy="18.500" r="2.500"/><circle cx="18" cy="5.500" r="2.500"/><path d="M8.500 18.500H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6.500"/></svg>',
ev_A:'<svg viewBox="0 0 24 24"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/></svg>',
ev_B:'<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h12.500l-2.500 4 2.500 4H5"/></svg>',
ev_C:'<svg viewBox="0 0 24 24"><path d="m12 3 2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z"/></svg>'};
const chip=(k,on)=>'<div class="chip'+(on?' on':'')+'">'+ICON[k]+'</div>';
