import { validateInteractivePayload } from "./interactive.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST,PUT,OPTIONS"};
const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const env=k=>Deno.env.get(k);
const cfg=()=>({token:env("WHATSAPP_ACCESS_TOKEN"),version:env("WHATSAPP_API_VERSION"),phone:env("WHATSAPP_PHONE_NUMBER_ID")});
const admin=()=>{const u=env("SUPABASE_URL");let k=env("SUPABASE_SERVICE_ROLE_KEY");if(!k){try{k=JSON.parse(env("SUPABASE_SECRET_KEYS")||"{}").default}catch{}}if(!u||!k)throw new Error("Supabase server credentials are unavailable");return {u,k};};
const db=async(table,method,body,query="",prefer="resolution=merge-duplicates,return=minimal")=>{const {u,k}=admin();const r=await fetch(u+"/rest/v1/"+table+query,{method,headers:{"apikey":k,"Authorization":"Bearer "+k,"Content-Type":"application/json","Prefer":prefer},body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw new Error("Database request failed: "+r.status+" "+(await r.text()));return r;};
const graph=async(path,init={})=>{const c=cfg();if(!c.token||!c.version)throw new Error("Missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_API_VERSION");const h=new Headers(init.headers||{});h.set("Authorization","Bearer "+c.token);return fetch("https://graph.facebook.com/"+c.version+"/"+path.replace(/^\//,""),{...init,headers:h});};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(!["POST","PUT"].includes(req.method))return json({error:"Use POST to send messages or PUT to mark as read"},405);
 let b;try{b=await req.json()}catch{return json({error:"Invalid JSON"},400);}
 const c=cfg(),phone=b.phone_number_id||c.phone;if(!phone)return json({error:"phone_number_id or WHATSAPP_PHONE_NUMBER_ID is required"},400);
 if(req.method==="PUT"){
   if(b.status!=="read"||!b.message_id)return json({error:"PUT requires status=read and message_id"},400);
 } else {
   if(!b.to||!b.type)return json({error:"POST requires to and type"},400);
   if(b.type==="interactive"||b.type==="template"){
     const errors=validateInteractivePayload(b);
     if(errors.length)return json({error:"Invalid WhatsApp interactive/template payload",validation_errors:errors},422);
   }
 }
 const body=req.method==="PUT"?{messaging_product:"whatsapp",status:"read",message_id:b.message_id}:{...b,messaging_product:"whatsapp"};
 delete body.phone_number_id;
 let r,data;
 try{r=await graph(phone+"/messages",{method:req.method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});data=await r.json();}
 catch(e){return json({error:"Meta Graph API request failed",details:String(e)},502);}
 if(!r.ok)return json({error:"Meta Graph API request failed",details:data},r.status);
 let persistence_warning=null;
 if(req.method==="POST"&&data.messages?.[0]?.id){
   try{await db("whatsapp_messages","POST",{wamid:data.messages[0].id,phone_number_id:phone,to_wa_id:b.to,direction:"outbound",message_type:b.type,payload:body,message_status:"accepted",context_wamid:b.context?.message_id||null,interactive_type:b.interactive?.type||null,text_body:b.text?.body||b.interactive?.body?.text||null},"?on_conflict=wamid");}
   catch(e){persistence_warning=String(e);}
 }
 return json(persistence_warning?{...data,persistence_warning}:data,r.status);
});
