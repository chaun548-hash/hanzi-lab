/* HANZI LAB 2: local JSON datasets; no external executable scripts. */
(function(g){
"use strict";
const V=g.HZV2;
function idsTree(s){
 const a=Array.from(s||"");let i=0;
 function read(){if(i>=a.length)throw Error("IDS");const c=a[i++];const n="⿲⿳".includes(c)?3:"⿰⿱⿴⿵⿶⿷⿸⿹⿺⿻".includes(c)?2:0;return n?{op:c,k:Array.from({length:n},read)}:c}
 try{const t=read();return i===a.length&&typeof t==="object"?t:undefined}catch(e){return undefined}
}
function assemble(course,original,order,characters,strokeParts,references,characterParts,custom){
 const words=original.flat();const byId=new Map(words.map(w=>[w.id,w]));
 if(order.length!==394||new Set(order).size!==394||order.some(id=>!byId.has(id)))throw Error("Không khớp ID từ gốc");
 const base=order.map(id=>byId.get(id));const ref=references.flatMap(x=>x.entries);const known=V.references(ref);
 const added=V.refWords(ref,base,known);const keys=new Set(base.concat(added).map(w=>V.key(w.w,w.py)));
 for(const w of custom||[]){try{const n=V.normalize(w,known);const k=V.key(n.w,n.py);if(!keys.has(k)){keys.add(k);added.push(n)}}catch(e){console.warn("Invalid shared custom word",e)}}
 const list=base.concat(added);for(const w of list){const rows=known.get(w.w)||[];w.hskLevels=[...new Set(rows.filter(r=>r.forms.some(f=>V.key(w.w,f.py)===V.key(w.w,w.py))).map(r=>r.lv))];if(!w.hskLevels.length&&w.occ)w.hskLevels=w.occ.map(o=>o.lv).filter(Boolean);w.topic=w.topic||V.topic(w.vi||"")}
 const charMap=new Map(characterParts.flat().map(x=>[x.c,x]));
 const strokes=Object.assign({},...strokeParts);const chars=characters.chars,comps=characters.comps;
 function ensure(c){if(chars[c])return chars[c];const x=charMap.get(c);if(!x)return null;const e=x.ety||{};return chars[c]={c,def:x.def,pyList:x.pyList,dec:x.dec,rad:x.rad,tree:idsTree(x.dec),matches:x.matches,sc:x.matches.length||null,struct:idsTree(x.dec)?idsTree(x.dec).op:"Chưa xác định",ety:{type:e.type,typeVi:({ideographic:"Hội ý",pictographic:"Tượng hình",pictophonetic:"Hình thanh"})[e.type]||"",sem:e.semantic||null,pho:e.phonetic||null,hint:e.hint||""},words:[],pyUsed:[],source:"Make Me a Hanzi"}}
 for(const w of list)for(const c of Array.from(w.w)){const rec=ensure(c);if(rec&&!rec.words.includes(w.id))rec.words.push(w.id)}
 return {db:{...course,words:list,chars,comps,compVi:characters.compVi},strokes,known,referenceRows:ref,ensure,baseCount:base.length,characterCount:charMap.size}
}
g.HZAssemble=assemble;
if(typeof module!=="undefined"){module.exports={assemble,idsTree};return}
async function boot(){
 const get=async p=>{const r=await fetch("data/"+p+".json");if(!r.ok)throw Error(p+": HTTP "+r.status);return r.json()};
 const seq=(prefix,n)=>Promise.all(Array.from({length:n},(_,i)=>get(prefix+(i+1))));
 const [course,original,order,chars,strokes,refs,charRefs,custom]=await Promise.all([get("course"),seq("hsk",6),get("original-order"),get("characters"),seq("strokes-",4),seq("reference-hsk",6),seq("character-reference-",3),get("custom")]);
 await g.HZCloud.init();
 const result=assemble(course,original,order,chars,strokes,refs,charRefs,[...custom,...g.HZCloud.publicWords]);g.HZ_DATA=result.db;g.HZ_STROKES=result.strokes;g.HZCatalog=result;
 const script=document.createElement("script");script.src="assets/app.js";script.onerror=()=>fail(Error("Không tải được ứng dụng"));document.body.appendChild(script);
}
function fail(e){console.error(e);const view=document.querySelector("#view");view.textContent="Không tải được dữ liệu HANZI LAB: "+e.message+" — hãy tải lại trang.";const b=document.createElement("button");b.className="btn pri";b.textContent="Tải lại";b.onclick=()=>location.reload();view.appendChild(b)}
document.querySelector("#view").textContent="Đang tải kho từ vựng HSK 1–6…";boot().catch(fail);
})(typeof window!=="undefined"?window:globalThis);
