/* Cloud adapter: enabled only after project setup. Uses Supabase SDK shipped from same origin. */
(function(g){
"use strict";
const C={enabled:false,client:null,user:null,admin:false,publicWords:[],revision:0,dirty:false,conflict:false,status:"off",error:"",recovery:false};
g.HZCloud=C;
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const set=(k,v)=>{localStorage.setItem(k,v)};
const parse=(v,f)=>{try{return JSON.parse(v)||f}catch(e){return f}};
const fail=e=>{C.error=e?.message||String(e);C.status="error";throw e};
const assert=r=>{if(r.error)throw r.error;return r.data};
const root=()=>location.origin+location.pathname;
const stateKey=()=>C.user?"hanziLab.cloud."+C.user.id:null;
const metaKey=()=>stateKey()+".meta";
function valid(s){return s&&typeof s==="object"&&!Array.isArray(s)&&s.settings&&typeof s.settings==="object"&&s.words&&typeof s.words==="object"}
function mark(){set(metaKey(),JSON.stringify({revision:C.revision,dirty:C.dirty,conflict:C.conflict}))}
async function remote(){return assert(await C.client.from("hanzi_progress").select("state,revision").eq("user_id",C.user.id).maybeSingle())}
C.init=async()=>{
 try{
  const res=await fetch("assets/cloud-config.json",{cache:"no-cache"});if(!res.ok)return;
  const cfg=await res.json();C.config=cfg;if(!cfg.enabled)return;
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(cfg.url)||!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(cfg.publishableKey))throw Error("Cấu hình cloud chưa hợp lệ.");
  const {createClient}=await import("./supabase-sdk.js");C.client=createClient(cfg.url,cfg.publishableKey,{auth:{flowType:"pkce",persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:"hanziLab.cloud.auth"}});
  C.enabled=true;
  const url=new URL(location.href);C.recovery=url.searchParams.get("cloud")==="recovery";
  const session=assert(await C.client.auth.getSession()).session;
  if(session){const auth=await C.client.auth.getUser();if(auth.error)throw auth.error;C.user=auth.data.user}
  // Sign-out or user change in another tab must not leave the old workspace visible.
  C.client.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"&&C.user||event==="SIGNED_IN"&&session?.user?.id&&C.user&&session.user.id!==C.user.id)setTimeout(()=>location.reload(),0)});
  if(C.user){
   const row=await remote(),m=parse(get(metaKey()),{}),local=parse(get(stateKey()),null);
   C.revision=Number(row?.revision||0);C.dirty=!!m.dirty&&valid(local);
   if(C.dirty){C.conflict=Number(m.revision||0)!==C.revision;C.revision=Number(m.revision||0);}
   else if(row&&valid(row.state))set(stateKey(),JSON.stringify(row.state));
   else if(!row&&valid(local)){C.dirty=true;C.conflict=true;}
   mark();C.status=C.conflict?"conflict":C.dirty?"pending":"synced";
   const a=await C.client.from("hanzi_admins").select("user_id").eq("user_id",C.user.id).maybeSingle();C.admin=!a.error&&!!a.data;
  }
  const all=[];for(let start=0;start<10000;start+=500){const p=await C.client.from("hanzi_public_words").select("payload").eq("published",true).order("id").range(start,start+499);if(p.error){console.warn("Cloud library unavailable",p.error);break}all.push(...p.data.map(x=>x.payload));if(p.data.length<500)break}C.publicWords=all;
 }catch(e){C.error=e.message||String(e);C.status="error";if(C.user){C.user=null;C.admin=false}console.warn("Cloud init failed",e)}
};
let timer=null,chain=Promise.resolve();
C.queue=state=>{if(!C.user||!valid(state)||C.recovery)return;C.dirty=true;C.status=C.conflict?"conflict":"pending";try{set(stateKey(),JSON.stringify(state));mark()}catch(e){C.error=e.message;C.status="error";return}clearTimeout(timer);if(!C.conflict)timer=setTimeout(()=>C.flush().catch(()=>{}),700)};
C.flush=()=>{clearTimeout(timer);chain=chain.catch(()=>{}).then(async()=>{
 if(!C.user||!C.dirty||C.recovery)return;
 if(C.conflict)throw Error("Có xung đột dữ liệu giữa hai thiết bị.");
 const state=parse(get(stateKey()),null);if(!valid(state))throw Error("Dữ liệu cục bộ không hợp lệ.");
 const before=JSON.stringify(state);C.status="syncing";
 try{const data=assert(await C.client.rpc("hanzi_save_progress",{p_state:state,p_expected:C.revision}));C.revision=Number(data);C.dirty=get(stateKey())!==before;C.status=C.dirty?"pending":"synced";C.error="";mark();}
 catch(e){C.conflict=e.code==="40001"||String(e.message).includes("HANZI_CONFLICT");C.status=C.conflict?"conflict":"error";C.error=e.message;mark();throw e}
 });return chain};
C.pull=async()=>{if(!C.user)throw Error("Chưa đăng nhập.");const row=await remote();if(C.dirty)set(stateKey()+".backup",get(stateKey())||"{}");if(row&&valid(row.state))set(stateKey(),JSON.stringify(row.state));else localStorage.removeItem(stateKey());C.revision=Number(row?.revision||0);C.dirty=false;C.conflict=false;mark();location.href=root()+"#dashboard";location.reload()};
C.keepLocal=async()=>{const row=await remote();C.revision=Number(row?.revision||0);C.conflict=false;C.dirty=true;mark();await C.flush()};
C.login=async(email,password)=>{assert(await C.client.auth.signInWithPassword({email,password}));location.href=root()+"#dashboard";location.reload()};
C.signup=async(email,password)=>{const d=assert(await C.client.auth.signUp({email,password,options:{emailRedirectTo:root()}}));if(d.session){location.href=root()+"#dashboard";location.reload()}return !!d.session};
C.google=async()=>assert(await C.client.auth.signInWithOAuth({provider:"google",options:{redirectTo:root()}}));
C.reset=async email=>assert(await C.client.auth.resetPasswordForEmail(email,{redirectTo:root()+"?cloud=recovery"}));
C.updatePassword=async password=>{assert(await C.client.auth.updateUser({password}));C.recovery=false;location.href=root()+"#cloud";location.reload()};
C.logout=async()=>{clearTimeout(timer);if(C.dirty&&!C.conflict)await C.flush();if(C.dirty)throw Error("Còn dữ liệu chưa đồng bộ. Giải quyết xung đột hoặc xuất bản sao lưu trước.");assert(await C.client.auth.signOut({scope:"local"}));localStorage.removeItem(stateKey());localStorage.removeItem(metaKey());location.href=root()+"#cloud";location.reload()};
C.listAdmin=async()=>assert(await C.client.from("hanzi_public_words").select("id,hanzi,pinyin,payload,published").order("id",{ascending:false}).limit(100));
C.saveWord=async(raw,published)=>{if(!C.admin)throw Error("Không có quyền quản trị.");const n=g.HZV2.normalize(raw,g.HZCatalog.known);const payload={w:n.w,py:n.py,vi:n.meaningVi,en:n.en,lv:n.lv,pos:n.pos,topic:n.topic,trad:n.trad,rad:n.rad,example:raw.example||"",exvi:n.exvi};return assert(await C.client.from("hanzi_public_words").upsert({hanzi:n.w,pinyin:n.py,payload,published:!!published,updated_at:new Date().toISOString()},{onConflict:"hanzi,pinyin"}).select("id").single())};
C.unpublish=async id=>{if(!C.admin)throw Error("Không có quyền quản trị.");assert(await C.client.from("hanzi_public_words").update({published:false,updated_at:new Date().toISOString()}).eq("id",id))};
})(window);
