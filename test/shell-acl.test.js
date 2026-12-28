// Quyền của app Windows: Tauri bản phát hành coi trang cùng địa chỉ với frontendDist là trang nội bộ ("local"),
// bản chạy thử coi là trang ngoài ("remote"). Thiếu một trong hai là mọi nút trên Windows bị chặn (lỗi 1.0.0 đến 1.0.7).
const fs = require('fs'), path = require('path'), assert = require('assert');
const N = path.join(__dirname, '..', 'native'), cap = JSON.parse(fs.readFileSync(N + '/capabilities/web.json', 'utf8')), conf = JSON.parse(fs.readFileSync(N + '/tauri.conf.json', 'utf8'));
assert.strictEqual(cap.local, true, 'capabilities/web.json: local phải là true');
const page = fs.readFileSync(N + '/src/main.rs', 'utf8').match(/const PAGE: &str = "([^"]+)"/)[1];
assert.strictEqual(new URL(conf.build.frontendDist).origin, new URL(page).origin);
assert(cap.remote.urls.includes(new URL(page).origin + '/*'), 'mẫu địa chỉ không được có đường dẫn');
const cmds = fs.readFileSync(N + '/src/main.rs', 'utf8').match(/generate_handler!\[([^\]]+)\]/)[1].split(',').map(s => s.trim()).filter(Boolean);
cmds.forEach(c => assert(cap.permissions.includes('allow-' + c.replace(/_/g, '-')), 'thiếu quyền cho lệnh ' + c));
console.log('shell-acl ok, ' + cmds.length + ' lệnh');
