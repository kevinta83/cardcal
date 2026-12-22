// Màn Cài đặt: đăng nhập Google + dán khóa Gemini. Không có khóa hay dữ liệu cá nhân trong file này.
(function(){
  const CLIENT_ID = '1018332426359-c38vsknch0hc3ps224uf0c4rfhe30kl7.apps.googleusercontent.com';
  const SCOPES = 'openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar.events';
  const KEY_STORE = 'saleshub.geminiKey';
  const ACCT_STORE = 'saleshub.account';

  function loadGIS(){
    return new Promise((res,rej)=>{
      if(window.google && google.accounts) return res();
      const s=document.createElement('script');
      s.src='https://accounts.google.com/gsi/client'; s.async=true;
      s.onload=()=>res(); s.onerror=()=>rej(new Error('gis'));
      document.head.appendChild(s);
    });
  }

  function esc(t){return String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

  // Cài đặt phụ (Face ID, tự khóa, PIN băm) — chỉ lưu trên máy, PIN và key không vào gói dữ liệu
  const SET_KEY='salesHub.settings', SEC_KEY='salesHub.secrets';
  const SET_DEF={faceId:false,lockSec:60,calLayers:[{id:'co',on:true},{id:'lv',on:true},{id:'tr',on:true},{id:'ev',on:true},{id:'jp',on:false},{id:'lu',on:false}]};
  function sget(){ try{ return Object.assign({},SET_DEF,JSON.parse(localStorage.getItem(SET_KEY)||'{}')); }catch(e){ return Object.assign({},SET_DEF); } }
  function sset(o){ localStorage.setItem(SET_KEY, JSON.stringify(o)); }
  function sec(){ try{ return JSON.parse(localStorage.getItem(SEC_KEY)||'{}'); }catch(e){ return {}; } }
  function secSet(o){ localStorage.setItem(SEC_KEY, JSON.stringify(o)); }

  function render(root){
    const key = localStorage.getItem(KEY_STORE) || '';
    const acct = localStorage.getItem(ACCT_STORE) || '';
    root.innerHTML = `
    <section class="st">
      <h3 class="sth">Liên kết dữ liệu và AI</h3>
      <div class="sc">
        <div class="row">
          <div><b>Tài khoản Google</b><div class="hint" id="acctTxt">${acct ? esc(acct) : 'Chưa đăng nhập'}</div></div>
          <button class="pill" id="gBtn">${acct ? 'Đăng xuất' : 'Đăng nhập Google'}</button>
        </div>
        <div class="hint">Dữ liệu lưu trong Google Sheet và Drive của chính anh.</div>
      </div>
      <div class="sc">
        <label class="lbl" for="gk">Khóa Gemini (AI đọc chữ tiếng Nhật)</label>
        <input id="gk" class="inp" type="password" autocomplete="off" placeholder="Dán khóa vào đây" value="${esc(key)}">
        <div class="row"><span class="hint" id="kStat">${key ? 'Đã lưu trên máy này' : 'Chưa có khóa'}</span><button class="pill" id="kSave"${key ? ' disabled' : ''}>${key ? 'Đã lưu' : 'Lưu khóa'}</button></div>
        <div class="hint">Khóa chỉ lưu trên điện thoại này, không gửi đi đâu ngoài Google.</div>
      </div>
      <h3 class="sth">Bảo mật</h3>
      <div class="sc">
        <div class="row"><div><b>Face ID</b></div><button class="tg" id="faceTg" role="switch" aria-checked="${sget().faceId?'true':'false'}" aria-label="Face ID"></button></div>
        <div class="row"><div><b>Mã PIN</b></div><button class="pill" id="pinBtn">${sec().pin?'Đã đặt':'Chưa đặt'}</button></div>
        <div class="row"><div><b>Tự khóa sau</b></div><select id="lockSel" class="inp" style="height:36px;width:auto;padding:0 8px"><option value="0">Ngay</option><option value="60">1 phút</option><option value="300">5 phút</option><option value="900">15 phút</option></select></div>
      </div>
      <h3 class="sth">Hiển thị</h3>
      <div class="sc">
        <div class="row"><div><b>Hiển thị lịch</b></div><span class="hint">${sget().calLayers.filter(l=>l.on).length}/6 lớp</span></div>
      </div>
      <h3 class="sth">Chuyển đổi thiết bị</h3>
      <div class="sc">
        <div class="row"><div><b>Xuất gói dữ liệu</b><div class="hint">Một file .cardcal, lưu vào Tệp hoặc AirDrop</div></div><button class="pill" id="expBtn">Xuất</button></div>
        <div class="row"><div><b>Nhập gói dữ liệu</b><div class="hint">Chọn file .cardcal đã xuất</div></div><button class="pill" id="impBtn">Nhập</button></div>
        <div id="pkgBox" hidden style="padding:0 14px 12px">
          <input type="password" id="expPass" placeholder="Mật khẩu cho gói (không bắt buộc)" class="inp" style="width:100%;margin-bottom:8px">
          <button class="pill" id="expGo" style="width:100%">Tạo gói & chia sẻ</button>
          <input type="file" id="impFile" accept=".cardcal,application/json" style="margin:10px 0 6px;width:100%">
          <input type="password" id="impPass" placeholder="Mật khẩu (nếu gói có)" class="inp" style="width:100%;margin-bottom:8px">
          <button class="pill" id="impGo" style="width:100%">Khôi phục tất cả</button>
        </div>
        <div class="hint" id="pkgMsg" style="padding:0 14px 12px"></div>
      </div>
      <div class="hint" style="text-align:center;margin-top:14px">Phiên bản ${esc(window.APP_VERSION||'?')}</div>
    </section>`;

    const gBtn=root.querySelector('#gBtn');
    gBtn.onclick = async ()=>{
      if(localStorage.getItem(ACCT_STORE)){
        localStorage.removeItem(ACCT_STORE); return render(root);
      }
      try{
        await loadGIS();
        const tc = google.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID, scope: SCOPES,
          callback: async (r)=>{
            if(r.error){ alert('Đăng nhập chưa xong: '+r.error); return; }
            let email='';
            try{
              const u=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+r.access_token}}).then(x=>x.json());
              if(u.email) email=u.email;
            }catch(e){}
            sessionStorage.setItem('saleshub.token', r.access_token);
            localStorage.setItem(ACCT_STORE, email || 'Đã đăng nhập (chưa lấy được email, thử đăng nhập lại)');
            render(root);
          }
        });
        tc.requestAccessToken({prompt:'consent'});
      }catch(e){ alert('Không tải được màn đăng nhập Google. Kiểm tra mạng rồi thử lại.'); }
    };

    const kBtn=root.querySelector('#kSave');
    const gkIn=root.querySelector('#gk');
    let savedVal=localStorage.getItem(KEY_STORE)||'';
    gkIn.addEventListener('input', ()=>{
      const same=gkIn.value.replace(/[^\x21-\x7E]/g,'')===savedVal;
      kBtn.disabled=same;
      kBtn.textContent=same?'Đã lưu':'Lưu khóa';
    });
    root.querySelector('#kSave').onclick = async ()=>{
      // Bỏ mọi khoảng trắng và ký tự ẩn khi dán (hay gặp khi copy từ trình duyệt)
      const v=root.querySelector('#gk').value.replace(/[^\x21-\x7E]/g,'');
      const stat=root.querySelector('#kStat');
      if(!v){ localStorage.removeItem(KEY_STORE); savedVal=''; stat.textContent='Đã xóa khóa'; kBtn.disabled=false; kBtn.textContent='Lưu khóa'; return; }
      if(v.length<10){ stat.textContent='Khóa quá ngắn, anh kiểm tra lại đã copy đủ chưa'; return; }
      root.querySelector('#gk').value=v;
      stat.textContent='Đang kiểm tra khóa…';
      try{
        // Gọi thử một lần, khóa gửi qua header, không ghi ra log. Chấp nhận mọi dạng (AIza… hoặc AQ.…).
        const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',{headers:{'x-goog-api-key':v}});
        if(r.ok){ localStorage.setItem(KEY_STORE, v); stat.textContent='Khóa hợp lệ, đã lưu trên máy này ('+v.length+' ký tự)'; kBtn.disabled=true; kBtn.textContent='Đã lưu'; savedVal=v; }
        else if(r.status===400||r.status===401||r.status===403){ stat.textContent='Khóa không hợp lệ hoặc chưa bật Gemini API (mã '+r.status+')'; }
        else { stat.textContent='Chưa kiểm tra được (mã '+r.status+'), thử lại sau'; }
      }catch(e){
        stat.textContent='Không kết nối được để kiểm tra khóa. Kiểm tra mạng rồi thử lại.';
      }
    };

    // ---- Bảo mật ----
    const faceTg=root.querySelector('#faceTg');
    faceTg.addEventListener('click', ()=>{ const o=sget(); o.faceId=!o.faceId; sset(o); faceTg.setAttribute('aria-checked', String(o.faceId)); });
    const lockSel=root.querySelector('#lockSel'); lockSel.value=String(sget().lockSec);
    lockSel.addEventListener('change', ()=>{ const o=sget(); o.lockSec=Number(lockSel.value); sset(o); });
    root.querySelector('#pinBtn').addEventListener('click', async ()=>{
      const a=prompt('Mã PIN mới (4–6 chữ số). Để trống để tắt PIN:');
      if(a===null) return;
      if(a===''){ const x=sec(); delete x.pin; secSet(x); render(root); return; }
      if(!/^\d{4,6}$/.test(a)){ alert('PIN phải gồm 4 đến 6 chữ số'); return; }
      const salt='salesHub:'+Date.now();
      const base=await crypto.subtle.importKey('raw', new TextEncoder().encode(a), 'PBKDF2', false, ['deriveBits']);
      const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:200000,hash:'SHA-256'}, base, 256);
      const hash=Array.from(new Uint8Array(bits)).map(b=>('0'+b.toString(16)).slice(-2)).join('');
      const x=sec(); x.pin={salt,hash}; secSet(x); render(root);
    });

    // ---- Xuất / nhập gói ----
    const pkgBox=root.querySelector('#pkgBox'), pkgMsg=root.querySelector('#pkgMsg');
    root.querySelector('#expBtn').onclick=()=>{ pkgBox.hidden=!pkgBox.hidden; };
    root.querySelector('#impBtn').onclick=()=>{ pkgBox.hidden=!pkgBox.hidden; };
    function gatherPkg(){
      const d={contacts:[],cards:[],events:[],leaves:[],trips:[],expenses:[]};
      try{ Object.assign(d, JSON.parse(localStorage.getItem('salesHub.data')||'{}')); }catch(e){}
      d.settings=Object.assign({}, sget());
      return {data:d, files:{}};
    }
    root.querySelector('#expGo').onclick=async ()=>{
      if(!window.CardCalPkg){ pkgMsg.textContent='Chưa tải được bộ xuất gói, thử tải lại trang'; return; }
      try{
        const g=gatherPkg();
        const text=await CardCalPkg.pack(g.data, g.files, root.querySelector('#expPass').value||null);
        const name=CardCalPkg.suggestedFileName();
        const file=new File([text], name, {type:'application/json'});
        if(navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file], title:name}); }
        else { const a=document.createElement('a'); a.href=URL.createObjectURL(file); a.download=name; a.click(); }
        pkgMsg.textContent='Đã tạo gói '+name;
      }catch(e){ if(!e||e.name!=='AbortError') pkgMsg.textContent='Lỗi: '+e.message; }
    };
    root.querySelector('#impGo').onclick=async ()=>{
      const f=root.querySelector('#impFile').files[0];
      if(!f){ pkgMsg.textContent='Chưa chọn file'; return; }
      if(!window.CardCalPkg){ pkgMsg.textContent='Chưa tải được bộ nhập gói'; return; }
      try{
        const r=await CardCalPkg.unpack(await f.text(), root.querySelector('#impPass').value||null);
        localStorage.setItem('salesHub.data', JSON.stringify({contacts:r.data.contacts,cards:r.data.cards,events:r.data.events,leaves:r.data.leaves,trips:r.data.trips,expenses:r.data.expenses}));
        const o=Object.assign({}, SET_DEF, r.data.settings); sset(o);
        pkgMsg.textContent='Đã khôi phục';
      }catch(e){ pkgMsg.textContent='Lỗi: '+e.message; }
    };
  }

  window.renderSettings = render;
})();
