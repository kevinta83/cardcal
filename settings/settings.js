// Màn Cài đặt: đăng nhập Google + dán khóa Gemini. Không có khóa hay dữ liệu cá nhân trong file này.
(function(){
  const CLIENT_ID = '1018332426359-c38vsknch0hc3ps224uf0c4rfhe30kl7.apps.googleusercontent.com';
  const SCOPES = 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar.events';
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
        <div class="row"><span class="hint" id="kStat">${key ? 'Đã lưu trên máy này' : 'Chưa có khóa'}</span><button class="pill" id="kSave">Lưu khóa</button></div>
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
            let email='Đã đăng nhập';
            try{
              const u=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+r.access_token}}).then(x=>x.json());
              if(u.email) email=u.email;
            }catch(e){}
            sessionStorage.setItem('saleshub.token', r.access_token);
            localStorage.setItem(ACCT_STORE, email);
            render(root);
          }
        });
        tc.requestAccessToken({prompt:'consent'});
      }catch(e){ alert('Không tải được màn đăng nhập Google. Kiểm tra mạng rồi thử lại.'); }
    };

    root.querySelector('#kSave').onclick = ()=>{
      // Bỏ mọi khoảng trắng và ký tự ẩn khi dán (hay gặp khi copy từ trình duyệt)
      const v=root.querySelector('#gk').value.replace(/[^\x21-\x7E]/g,'');
      const stat=root.querySelector('#kStat');
      if(!v){ localStorage.removeItem(KEY_STORE); stat.textContent='Đã xóa khóa'; return; }
      if(v.length<20){ stat.textContent='Khóa quá ngắn, anh kiểm tra lại đã copy đủ chưa'; return; }
      localStorage.setItem(KEY_STORE, v);
      root.querySelector('#gk').value=v;
      stat.textContent='Đã lưu trên máy này ('+v.length+' ký tự)';
    };
  }

  window.renderSettings = render;
})();
