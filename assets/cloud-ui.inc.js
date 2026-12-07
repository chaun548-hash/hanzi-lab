
// Cloud workspace UI; auth session is verified by Supabase before selecting its storage key.
const CLOUD=window.HZCloud;
const cloudStatus=()=>({off:"Chưa kết nối",synced:"Đã đồng bộ",pending:"Đang chờ đồng bộ",syncing:"Đang đồng bộ",conflict:"Có xung đột giữa thiết bị",error:"Lỗi đồng bộ"})[CLOUD.status]||CLOUD.status;
ROUTES.cloud=el=>{
 crumb([["Tài khoản đám mây",null]]);
 el.innerHTML='<section class="hero card" style="grid-template-columns:1fr"><div><span class="chip">HANZI LAB 3.0</span><h1>Tài khoản <span class="accent">đám mây</span></h1><p class="muted">Kho riêng, tiến độ, lịch ôn và từ vựng cá nhân trên nhiều thiết bị.</p></div></section>';
 if(!CLOUD.enabled){el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px"><h2>Chưa kích hoạt máy chủ</h2><p>Hệ thống vẫn hỗ trợ hồ sơ cục bộ. Đăng nhập đám mây sẽ khả dụng khi quản trị viên cấu hình Supabase.</p><a class="btn pri" href="#welcome">Hồ sơ trên máy</a></div>');return}
 const report=e=>{const x=$("#cloudmsg");if(x)x.textContent=e?.message||String(e)};
 if(CLOUD.user&&CLOUD.recovery){
  el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px"><h2>Đặt mật khẩu mới</h2><form id="recover"><label class="lbl">Mật khẩu mới (ít nhất 8 ký tự)</label><input id="cloudpass" type="password" minlength="8" required autocomplete="new-password"><button class="btn pri" style="margin-top:12px">Lưu mật khẩu</button></form><p id="cloudmsg" role="status"></p></div>');
  $("#recover").onsubmit=async e=>{e.preventDefault();try{await CLOUD.updatePassword($("#cloudpass").value)}catch(e){report(e)}};return;
 }
 if(!CLOUD.user){
  el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px;max-width:620px"><h2>Đăng nhập / Đăng ký</h2><form id="cloudlogin"><label class="lbl" for="cloudemail">Email</label><input id="cloudemail" type="email" required autocomplete="email"><label class="lbl" for="cloudpass" style="margin-top:12px">Mật khẩu</label><input id="cloudpass" type="password" minlength="8" required autocomplete="current-password"><div class="row" style="margin-top:16px"><button class="btn pri" type="submit">Đăng nhập</button><button class="btn" type="button" id="cloudregister">Đăng ký</button></div></form><div class="row" style="margin-top:12px">'+(CLOUD.config.google?'<button class="btn" id="cloudgoogle">Đăng nhập Google</button>':'')+'<button class="btn sm ghost" id="cloudreset">Quên mật khẩu</button><a class="btn sm ghost" href="#welcome">Học cục bộ</a></div><p id="cloudmsg" role="status" class="small">'+esc(CLOUD.error)+'</p></div>');
  const run=async f=>{try{await f()}catch(e){report(e)}};
  $("#cloudlogin").onsubmit=e=>{e.preventDefault();run(()=>CLOUD.login($("#cloudemail").value.trim(),$("#cloudpass").value))};
  $("#cloudregister").onclick=()=>{if(!$("#cloudlogin").reportValidity())return;run(async()=>{const active=await CLOUD.signup($("#cloudemail").value.trim(),$("#cloudpass").value);if(!active)report("Hãy xác nhận email rồi đăng nhập.")})};
  $("#cloudreset").onclick=()=>{if(!$("#cloudemail").reportValidity())return;run(async()=>{await CLOUD.reset($("#cloudemail").value.trim());report("Nếu email đã đăng ký, hãy kiểm tra thư khôi phục.")})};
  if($("#cloudgoogle"))$("#cloudgoogle").onclick=()=>run(()=>CLOUD.google());return;
 }
 el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px"><h2>'+esc(CLOUD.user.email||"Tài khoản của bạn")+'</h2><p class="small">Dữ liệu của tài khoản riêng biệt với hồ sơ cục bộ. Trạng thái: <b id="cloudst">'+esc(cloudStatus())+'</b></p><p id="cloudmsg" role="status" class="small">'+esc(CLOUD.error)+'</p><div class="row"><button class="btn pri" id="cloudsync">Đồng bộ ngay</button><button class="btn" id="cloudpull">Tải bản đám mây</button><button class="btn" id="cloudkeep">Giữ bản trên máy</button><button class="btn" id="cloudexport">Xuất sao lưu</button><button class="btn terra" id="cloudlogout">Đăng xuất</button></div><p class="tiny muted">Khi có xung đột, chọn bản muốn giữ; xuất sao lưu trước khi thay thế. Không tự trộn hai bản tiến độ.</p>'+(CLOUD.admin?'<a class="btn sm pri" href="#admin">Admin Studio</a>':'')+'</div><div class="card" style="margin-top:16px"><h2>Chuyển tiến độ cục bộ</h2><p>Xuất JSON từ hồ sơ cục bộ trong Cài đặt, rồi nhập vào tài khoản này qua mục Cài đặt. Dữ liệu hiện có sẽ được sao lưu trước khi thay thế.</p><a class="btn" href="#settings">Cài đặt & sao lưu</a></div>');
 const run=async f=>{try{await f();if($("#cloudst"))$("#cloudst").textContent=cloudStatus();report("Đã thực hiện.")}catch(e){report(e);if($("#cloudst"))$("#cloudst").textContent=cloudStatus()}};
 $("#cloudsync").onclick=()=>run(async()=>{CLOUD.queue(S);await CLOUD.flush()});
 $("#cloudpull").onclick=()=>run(async()=>{if(await confirmBox("Tải bản đám mây và thay thế bản trên máy?","Tải"))await CLOUD.pull()});
 $("#cloudkeep").onclick=()=>run(async()=>{if(await confirmBox("Thay thế bản đám mây bằng bản trên máy?","Giữ bản máy")){CLOUD.queue(S);await CLOUD.keepLocal()}});
 $("#cloudexport").onclick=()=>fileOut("hanzi-cloud-backup.json",JSON.stringify(S,null,2),"application/json");
 $("#cloudlogout").onclick=()=>run(async()=>{CLOUD.queue(S);await CLOUD.logout()});
};
ROUTES.admin=el=>{
 crumb([["Admin Studio",null]]);
 if(!CLOUD.user||!CLOUD.admin){el.innerHTML='<div class="empty">Bạn không có quyền quản trị.</div>';return}
 el.innerHTML='<section class="hero card" style="grid-template-columns:1fr"><div><h1>Admin <span class="accent">Studio</span></h1><p class="muted">Quản lý từ bổ sung công khai. Từ đã xuất bản sẽ được tải khi người học mở lại website.</p></div></section><div class="card" style="margin-top:16px"><form id="adminform"><div class="grid g2"><div><label class="lbl">Chữ Hán</label><input type="text" id="aw" required maxlength="16"></div><div><label class="lbl">Pinyin</label><input type="text" id="apy" required maxlength="120"></div><div><label class="lbl">Nghĩa Việt</label><textarea id="avi" maxlength="1000"></textarea></div><div><label class="lbl">Nghĩa Anh (nếu có)</label><textarea id="aen" maxlength="2000"></textarea></div><div><label class="lbl">Cấp HSK</label><select id="alv"><option value="0">Chưa phân loại</option>'+[1,2,3,4,5,6].map(n=>'<option value="'+n+'">HSK '+n+'</option>').join("")+'</select></div><div><label class="lbl">Từ loại</label><input type="text" id="apos" maxlength="100"></div></div><label class="row small" style="margin-top:12px"><input id="apub" type="checkbox"> Xuất bản công khai</label><button class="btn pri" style="margin-top:12px">Lưu từ</button></form><p id="amsg" role="status"></p></div><div class="card" style="margin-top:16px"><h2>Từ bổ sung gần đây</h2><div id="alist"></div></div>';
 let items=[];
 const status=e=>{if($("#amsg"))$("#amsg").textContent=e?.message||String(e)};
 const refresh=async()=>{try{items=await CLOUD.listAdmin();if(!$("#alist"))return;$("#alist").innerHTML=items.map((x,i)=>'<div class="row" style="padding:10px;border-bottom:1px solid var(--border)"><span class="hz" style="font-size:24px">'+esc(x.hanzi)+'</span><span>'+esc(x.pinyin)+'</span><span class="chip">'+(x.published?"Công khai":"Nháp")+'</span><span class="sp"></span><button class="btn sm" data-edit="'+i+'">Sửa</button><button class="btn sm" data-unpublish="'+i+'">Ẩn</button></div>').join("")||"Chưa có từ bổ sung."}catch(e){status(e)}};
 const val=id=>$(id).value.trim();
 $("#adminform").onsubmit=async e=>{e.preventDefault();try{const raw={w:val("#aw"),py:val("#apy"),vi:val("#avi"),en:val("#aen"),lv:+val("#alv"),pos:val("#apos")};const k=V2.key(raw.w,raw.py);if(BASEKEY.has(k)&&!items.some(x=>V2.key(x.hanzi,x.pinyin)===k))throw Error("Từ đã có trong kho gốc. Admin Studio hiện chỉ bổ sung từ mới.");await CLOUD.saveWord(raw,$("#apub").checked);status("Đã lưu.");await refresh()}catch(e){status(e)}};
 $("#alist").onclick=async e=>{const b=e.target.closest("button");if(!b)return;const x=items[+(b.dataset.edit??b.dataset.unpublish)];if(!x)return;if(b.dataset.edit!==undefined){const r=x.payload;for(const [id,v] of Object.entries({aw:r.w,apy:r.py,avi:r.vi,aen:r.en,alv:r.lv,apos:r.pos}))$("#"+id).value=v??"";$("#apub").checked=x.published;window.scrollTo(0,0)}else if(await confirmBox("Ẩn từ này khỏi kho công khai?","Ẩn")){try{await CLOUD.unpublish(x.id);await refresh()}catch(e){status(e)}}};
 refresh();
};
const localAccount=ROUTES.account;
ROUTES.account=(el,p)=>CLOUD.user?ROUTES.cloud(el,p):localAccount(el,p);
const localWelcome=ROUTES.welcome;
ROUTES.welcome=(el,p)=>{if(CLOUD.user){ROUTES.cloud(el,p);return}localWelcome(el,p);el.insertAdjacentHTML("afterbegin",'<div class="row" style="margin-bottom:12px"><a class="btn pri" href="#cloud">Tài khoản đám mây</a></div>')};
