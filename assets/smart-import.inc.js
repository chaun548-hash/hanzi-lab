
// HANZI LAB 2 — Smart Vocabulary Import, scoped to current learner profile.
const V2=window.HZV2, CAT=window.HZCatalog, BASE=DB.words.slice();
const BASEKEY=new Map(BASE.map(w=>[V2.key(w.w,w.py),w]));
const CUSTOMKEY=()=>S.customVocabulary && Array.isArray(S.customVocabulary)?S.customVocabulary:[];
let lastCustom=null;
function refreshVocabulary(force=false){
 const rows=CUSTOMKEY();const signature=JSON.stringify(rows);
 if(!force&&signature===lastCustom)return;lastCustom=signature;
 const extra=[],overrides=new Map();
 for(const raw of rows){try{
   const n=V2.normalize({...raw,personal:true},CAT.known),k=V2.key(n.w,n.py),old=BASEKEY.get(k);
   if(old){overrides.set(old.id,{...old,...(raw.vi?{vi:n.meaningVi,meaningVi:n.meaningVi}:{}),...(raw.topic?{topic:n.topic}:{}),...(raw.example?{ex:n.ex,exvi:n.exvi}:{}),personal:true});}
   else if(!extra.some(w=>w.id===n.id)){n.hskLevels=n.verified?[n.lv]:[];extra.push(n)}
 }catch(e){console.warn("Skipped invalid personal word",e)}}
 const all=BASE.map(w=>overrides.get(w.id)||w).concat(extra);
 DB.words.splice(0,DB.words.length,...all);
 for(const k of Object.keys(W))delete W[k];for(const k of Object.keys(WBYHZ))delete WBYHZ[k];
 for(const rec of Object.values(C))rec.words=(rec.words||[]).filter(id=>BASE.some(w=>w.id===id));
 for(const w of all){W[w.id]=w;(WBYHZ[w.w]||(WBYHZ[w.w]=[])).push(w);if(w.personal)for(const c of Array.from(w.w)){const rec=CAT.ensure(c);if(rec&&!rec.words.includes(w.id))rec.words.push(w.id)}}
}
const refLabel=w=>w.hskLevels&&w.hskLevels.length?w.hskLevels.map(n=>"HSK "+n).join(" / "):w.lv?"HSK "+w.lv+" (tự chọn)":"Chưa phân cấp";
const levelMatch=(w,lv)=>w.hskLevels&&w.hskLevels.length?w.hskLevels.includes(+lv):w.lv==+lv;
const topicNames=["Học tập","Kinh tế & công việc","Ăn uống","Gia đình","Du lịch & di chuyển","Thời gian","Sức khỏe","Cảm xúc","Mua sắm","Chưa phân chủ đề"];
function smartLookup(hz){
 const existing=WBYHZ[hz]||[],refs=CAT.known.get(hz)||[];
 const by=new Map();
 for(const r of refs)for(const f of r.forms)by.set(V2.key(hz,f.py),{w:hz,py:f.py,en:f.en,lv:r.lv,pos:r.pos,trad:f.trad,rad:r.rad});
 for(const w of existing){const k=V2.key(hz,w.py),r=by.get(k)||{};by.set(k,{...r,w:hz,py:w.py,vi:w.meaningVi||(!w.vi.startsWith("EN: ")?w.vi:""),en:w.en||r.en||"",lv:r.lv||w.lv,pos:w.pos||r.pos||"",topic:w.topic,existingId:w.id})}
 return [...by.values()];
}
function persistVocabulary(raw,review){
 const normalized=V2.normalize({...raw,personal:true},CAT.known);
 const k=V2.key(normalized.w,normalized.py);
 const rows=CUSTOMKEY().filter(x=>{try{return V2.key(x.w,x.py)!==k}catch(e){return true}});
 rows.push({w:normalized.w,py:normalized.py,vi:normalized.meaningVi,en:normalized.en,lv:normalized.lv,pos:normalized.pos,topic:normalized.topic,trad:normalized.trad,rad:normalized.rad,example:raw.example||"",exvi:normalized.exvi});
 S.customVocabulary=rows;refreshVocabulary(true);
 const id=(BASEKEY.get(k)||normalized).id;if(review)introduce(id);
 S.updated=Date.now();if(!lsSet(KEY,JSON.stringify(S)))throw Error("Không lưu được vào trình duyệt; hãy xuất bản sao lưu.");save();return id;
}
function getPersonal(w,py){return CUSTOMKEY().find(x=>{try{return V2.key(x.w,x.py)===V2.key(w,py)}catch(e){return false}})}
function removePersonal(w,py){S.customVocabulary=CUSTOMKEY().filter(x=>V2.key(x.w,x.py)!==V2.key(w,py));refreshVocabulary(true);S.updated=Date.now();lsSet(KEY,JSON.stringify(S));save()}
ROUTES.manage=(el,p)=>{
 crumb([["Từ vựng","explore"],["Smart Vocabulary Import",null]]);
 el.innerHTML='<section class="hero card" style="grid-template-columns:1fr"><div><span class="chip">HANZI LAB 2.0</span><h1>Smart <span class="accent">Vocabulary Import</span></h1><p class="muted">Tra cứu HSK 1–6, thêm từ riêng và tự gợi ý chủ đề. Dữ liệu lưu trong hồ sơ học của bạn, không thay đổi kho công khai.</p><a class="btn pri" href="#explore">Mở kho từ vựng</a></div></section>'+
 '<div class="grid g3" style="margin:16px 0"><div class="card stat"><b>'+CAT.referenceRows.length.toLocaleString("vi-VN")+'</b><span>Mục tham chiếu HSK</span></div><div class="card stat"><b>'+CAT.baseCount+'</b><span>Từ gốc đã biên soạn</span></div><div class="card stat"><b>'+CUSTOMKEY().length+'</b><span>Từ đã lưu cá nhân</span></div></div>'+
 '<div class="card"><h2>1. Tra cứu chữ Hán</h2><div class="row"><input id="mword" type="text" placeholder="Ví dụ: 经济" maxlength="16" style="flex:1"><button class="btn pri" id="mlookup">Tra cứu</button></div><p id="mstatus" class="small muted" role="status"></p><div id="mchoices" class="row"></div>'+
 '<h2 style="margin-top:20px">2. Xác nhận thông tin</h2><form id="mform"><div class="grid g2"><div><label class="lbl" for="mpy">Pinyin (có dấu)</label><input type="text" id="mpy" maxlength="120" required></div><div><label class="lbl" for="mlv">Cấp HSK 2.0</label><select id="mlv"><option value="0">Chưa phân loại</option>'+[1,2,3,4,5,6].map(n=>'<option value="'+n+'">HSK '+n+'</option>').join("")+'</select></div><div><label class="lbl" for="mvi">Nghĩa tiếng Việt (nếu có)</label><textarea id="mvi" maxlength="1000"></textarea></div><div><label class="lbl" for="men">Nghĩa tiếng Anh tham chiếu</label><textarea id="men" maxlength="2000"></textarea></div><div><label class="lbl" for="mpos">Từ loại</label><input type="text" id="mpos" maxlength="100"></div><div><label class="lbl" for="mtopic">Chủ đề (gợi ý, sửa được)</label><input type="text" id="mtopic" list="mtopics" maxlength="100"><datalist id="mtopics">'+topicNames.map(t=>'<option value="'+esc(t)+'"></option>').join("")+'</datalist></div><div><label class="lbl" for="mex">Câu ví dụ</label><input type="text" id="mex" maxlength="300"></div><div><label class="lbl" for="mexvi">Dịch câu ví dụ</label><input type="text" id="mexvi" maxlength="500"></div></div><div class="row" style="margin-top:16px"><label class="row small"><input type="checkbox" id="msrs" checked> Thêm vào lịch ôn ngay</label><span class="sp"></span><button type="submit" class="btn pri">Lưu vào kho cá nhân</button></div></form></div>'+
 '<div class="card" style="margin-top:18px"><h2>Nhập hàng loạt</h2><p class="small muted">Dán mỗi dòng một từ, hoặc CSV/TSV có cột hanzi, pinyin, nghia, cap, tu_loai, chu_de. Excel: lưu thành CSV UTF-8 trước khi nhập. Từ nhiều cách đọc cần chọn thủ công.</p><input type="file" id="mfile" accept=".csv,.tsv,.txt,.json"><textarea id="mbulk" placeholder="经济&#10;管理&#10;分析" style="margin-top:10px"></textarea><div class="row"><button class="btn" id="mbcheck">Kiểm tra danh sách</button><button class="btn pri" id="mbsave" disabled>Lưu các mục hợp lệ</button></div><div id="mbresult" class="small" style="margin-top:12px"></div></div>'+
 '<div class="card" style="margin-top:18px"><div class="row"><h2>Kho cá nhân</h2><span class="sp"></span><button class="btn sm" id="mexport">Xuất JSON</button><a class="btn sm" href="#flash/personal%7Crecog">Flashcard cá nhân</a></div><div id="mpersonal"></div><p class="tiny muted">Từ cá nhân nằm trong bản sao lưu tiến độ. Đồng bộ Gist sử dụng chức năng Tài khoản & đồng bộ đã có; không tự công khai từ cá nhân.</p></div>'+
 '<div class="note small" style="margin-top:16px">Nguồn: <a href="data/DATA-NOTICES.md">giấy phép & dữ liệu</a>. HSK theo bộ 2.0; từ ngoài danh sách không tự gán cấp. Chủ đề chỉ là gợi ý từ khóa; nghĩa EN và cấu tạo chưa dịch được ghi rõ.</div>';
 let selected=null, pending=[];
 const val=id=>$(id).value.trim(), put=(id,v)=>{$(id).value=v??""};
 const fill=r=>{selected=r;put("#mpy",r.py);put("#mlv",r.lv||0);put("#mvi",r.vi);put("#men",r.en);put("#mpos",r.pos);put("#mtopic",r.topic||V2.topic((r.vi||"")+" "+(r.en||"")));const personal=getPersonal(r.w,r.py);put("#mex",personal?.example||"");put("#mexvi",personal?.exvi||"");if(personal){put("#mtopic",personal.topic);put("#mvi",personal.vi||r.vi);put("#men",personal.en||r.en)}$("#mstatus").textContent=(r.existingId?"Từ đã có trong kho. Lưu sẽ thêm vào kho cá nhân, không tạo trùng. ":"")+(r.lv?"Đối chiếu HSK "+r.lv:"Chưa xác định cấp HSK")};
 const lookup=()=>{const h=val("#mword");$("#mchoices").innerHTML="";selected=null;if(!V2.hz(h)){$("#mstatus").textContent="Hãy nhập chữ Hán hợp lệ.";return}const choices=smartLookup(h);if(!choices.length){fill({w:h,lv:0});$("#mstatus").textContent="Không có trong nguồn HSK. Hãy nhập pinyin và nghĩa; cấp để chưa phân loại.";return}choices.forEach((r,i)=>{const b=document.createElement("button");b.className="btn sm";b.textContent=r.py+" · "+(r.lv?"HSK "+r.lv:"mở rộng");b.onclick=()=>fill(r);$("#mchoices").appendChild(b)});fill(choices[0]);if(choices.length>1)$("#mstatus").textContent+=" Có nhiều cách đọc; chọn đúng cách đọc ở trên."};
 $("#mlookup").onclick=lookup;$("#mword").onchange=()=>{selected=null;lookup()};$("#mword").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();lookup()}};
 const suggest=()=>put("#mtopic",V2.topic(val("#mvi")+" "+val("#men")));$("#mvi").onchange=suggest;$("#men").onchange=suggest;
 $("#mform").onsubmit=e=>{e.preventDefault();try{const h=val("#mword"),py=val("#mpy");const data=selected&&selected.w===h&&V2.key(h,selected.py||"")===V2.key(h,py)?selected:{};const id=persistVocabulary({...data,w:h,py,lv:+val("#mlv"),vi:val("#mvi"),en:val("#men"),pos:val("#mpos"),topic:val("#mtopic"),example:val("#mex"),exvi:val("#mexvi")},$("#msrs").checked);toast("Đã lưu từ vựng");go("word",id)}catch(e){$("#mstatus").textContent=e.message}};
 function list(){const rows=CUSTOMKEY();$("#mpersonal").innerHTML=rows.length?'<div class="scroll"><table><thead><tr><th>Từ</th><th>Chủ đề</th><th></th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><td><b class="hz" style="font-size:24px">'+esc(r.w)+'</b> <span class="py">'+esc(r.py)+'</span><br>'+esc(r.vi||r.en)+'</td><td>'+esc(r.topic||"")+'</td><td><button class="btn sm" data-edit="'+i+'">Sửa</button> <button class="btn sm" data-remove="'+i+'">Bỏ khỏi kho</button></td></tr>').join("")+'</tbody></table></div>':'<div class="empty">Chưa lưu từ cá nhân nào.</div>'}
 $("#mpersonal").onclick=async e=>{const b=e.target.closest("button");if(!b)return;const r=CUSTOMKEY()[+(b.dataset.edit??b.dataset.remove)];if(!r)return;if(b.dataset.edit!==undefined){put("#mword",r.w);fill(r);window.scrollTo(0,0)}else if(await confirmBox("Bỏ từ khỏi kho cá nhân? Tiến độ ôn vẫn được giữ để phục hồi khi thêm lại.","Bỏ")){removePersonal(r.w,r.py);list();toast("Đã bỏ từ khỏi kho cá nhân")}};
 $("#mexport").onclick=()=>fileOut("hanzi-lab-custom.json",JSON.stringify(CUSTOMKEY(),null,2),"application/json");
 $("#mfile").onchange=async e=>{const f=e.target.files[0];if(f){if(f.size>2e6){toast("Tệp lớn hơn 2 MB.");return}put("#mbulk",await f.text());$("#mbsave").disabled=true}};
 $("#mbulk").oninput=()=>{$("#mbsave").disabled=true};
 $("#mbcheck").onclick=()=>{pending=[];let errors=[];const seen=new Set();try{
  const input=val("#mbulk").replace(/^\uFEFF/,"");if(!input)throw Error("Chưa có nội dung.");let rows;
  if(input.startsWith("[")){rows=JSON.parse(input);if(!Array.isArray(rows))throw Error("JSON cần là mảng.");}
  else{const parsed=V2.parseCSV(input);const header=parsed[0].map(v=>v.trim().toLowerCase());const has=header.some(v=>["hanzi","w","chữ hán"].includes(v));if(has){rows=parsed.slice(1).map(a=>{const o=Object.fromEntries(header.map((k,i)=>[k,a[i]||""]));return {w:o.hanzi||o.w||o["chữ hán"],py:o.pinyin||o.py,vi:o.nghia||o.vi,en:o.en,lv:Number(String(o.cap||o.lv||"").replace(/hsk\s*/i,"")),pos:o.tu_loai||o.pos,topic:o.chu_de||o.topic}})}else rows=parsed.map(a=>({w:a[0]?.trim(),py:a[1],vi:a[2],lv:Number(a[3])||0,pos:a[4],topic:a[5]}))}
  if(rows.length>500)throw Error("Tối đa 500 từ mỗi lần nhập.");
  rows.forEach((r,i)=>{try{const h=(r.w||"").trim(),options=smartLookup(h);let chosen=r.py?options.find(x=>V2.key(h,x.py)===V2.key(h,r.py)):options.length===1?options[0]:null;if(!r.py&&!chosen)throw Error(options.length>1?"nhiều cách đọc":"chưa có pinyin");const combined={...chosen,...Object.fromEntries(Object.entries(r).filter(([k,v])=>v!==""&&v!=null&&!(k==="lv"&&!v))),w:h};const n=V2.normalize({...combined,personal:true},CAT.known);const k=V2.key(n.w,n.py);if(seen.has(k))throw Error("trùng trong danh sách");seen.add(k);pending.push(combined)}catch(e){errors.push("Dòng "+(i+1)+": "+(r.w||"")+" — "+e.message)}});
 }catch(e){errors.push(e.message)}
 $("#mbresult").innerHTML="<b>"+pending.length+" mục hợp lệ · "+errors.length+" mục cần sửa</b>"+(errors.length?"<p>"+errors.slice(0,30).map(esc).join("<br>")+"</p>":"");$("#mbsave").disabled=!pending.length};
 $("#mbsave").onclick=()=>{let n=0;try{for(const r of pending){persistVocabulary(r,false);n++}pending=[];$("#mbsave").disabled=true;$("#mbresult").textContent="Đã lưu "+n+" mục. Có thể mở Flashcard cá nhân để học.";list();toast("Đã nhập danh sách")}catch(e){$("#mbresult").textContent="Đã lưu "+n+" mục; "+e.message}};
 list();if(p){put("#mword",p);lookup()}
};
