import { validateFlowTemplateDefinition } from "./interactive.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS"};
const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const env=k=>Deno.env.get(k);
const cfg=()=>({token:env("WHATSAPP_ACCESS_TOKEN"),version:env("WHATSAPP_API_VERSION"),waba:env("WHATSAPP_WABA_ID")});
const graph=async(path,init={})=>{const c=cfg();if(!c.token||!c.version)throw new Error("Missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_API_VERSION");const h=new Headers(init.headers||{});h.set("Authorization","Bearer "+c.token);return fetch("https://graph.facebook.com/"+c.version+"/"+path.replace(/^\//,""),{...init,headers:h});};
const admin=()=>{const u=env("SUPABASE_URL");let k=env("SUPABASE_SERVICE_ROLE_KEY");if(!k){try{k=JSON.parse(env("SUPABASE_SECRET_KEYS")||"{}").default}catch{}}if(!u||!k)throw new Error("Supabase server credentials are unavailable");return {u,k};};
const db=async(table,method,body,query="")=>{const {u,k}=admin();const r=await fetch(u+"/rest/v1/"+table+query,{method,headers:{"apikey":k,"Authorization":"Bearer "+k,"Content-Type":"application/json","Prefer":"resolution=merge-duplicates,return=minimal"},body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw new Error("Database write failed: "+r.status+" "+(await r.text()));return r;};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(!["GET","POST","DELETE"].includes(req.method))return json({error:"Method not allowed"},405);
 const c=cfg(),u=new URL(req.url),waba=u.searchParams.get("waba_id")||c.waba;if(!waba)return json({error:"waba_id or WHATSAPP_WABA_ID is required"},400);
 const id=u.searchParams.get("template_id"),path=id?id:waba+"/message_templates";
 try{
   let body;
   if(req.method==="POST"){
     try{body=await req.json()}catch{return json({error:"Invalid JSON"},400);}
     const errors=validateFlowTemplateDefinition(body);
     if(errors.length)return json({error:"Invalid WhatsApp template definition",validation_errors:errors},422);
   }
   const r=await graph(path+(id&&req.method==="DELETE"?"":u.search),{method:req.method,headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});
   const data=await r.json();
   let persistence_warning=null;
   if(r.ok&&req.method==="POST"&&body?.name){try{await db("whatsapp_templates","POST",{waba_id:waba,name:body.name,language:body.language||"en_US",category:body.category||null,components:body.components||[],raw_payload:data},"?on_conflict=waba_id,name,language");}catch(e){persistence_warning=String(e);}}
   if(r.ok&&data.data&&Array.isArray(data.data)){for(const x of data.data){if(x.name){try{await db("whatsapp_templates","POST",{template_id:x.id||null,waba_id:waba,name:x.name,language:x.language||"en_US",category:x.category||null,status:x.status||null,components:x.components||[],quality_score:x.quality_score?.score||null,raw_payload:x,synced_at:new Date().toISOString()},"?on_conflict=waba_id,name,language");}catch(e){persistence_warning=String(e);}}}}
   return json(persistence_warning?{...data,persistence_warning}:data,r.status);
 }catch(e){return json({error:String(e)},500);}
});
