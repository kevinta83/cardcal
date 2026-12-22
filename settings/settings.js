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
  }

  window.renderSettings = render;
})();
