import { normalizeInboundMessage } from "./interactive.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-hub-signature-256","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const env=k=>Deno.env.get(k);
const admin=()=>{const u=env("SUPABASE_URL");let k=env("SUPABASE_SERVICE_ROLE_KEY");if(!k){try{k=JSON.parse(env("SUPABASE_SECRET_KEYS")||"{}").default}catch{}}if(!u||!k)throw new Error("Supabase server credentials are unavailable");return {u,k};};
const db=async(table,method,body,query="",prefer="resolution=merge-duplicates,return=minimal")=>{const {u,k}=admin();const r=await fetch(u+"/rest/v1/"+table+query,{method,headers:{"apikey":k,"Authorization":"Bearer "+k,"Content-Type":"application/json","Prefer":prefer},body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw new Error("Database request failed: "+r.status+" "+(await r.text()));return r;};
const hex=buf=>Array.from(new Uint8Array(buf)).map(x=>x.toString(16).padStart(2,"0")).join("");
const digest=async s=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const url=new URL(req.url);
 if(req.method==="GET"){const mode=url.searchParams.get("hub.mode"),token=url.searchParams.get("hub.verify_token"),challenge=url.searchParams.get("hub.challenge");if(mode==="subscribe"&&token&&token===env("WHATSAPP_VERIFY_TOKEN"))return new Response(challenge||"",{status:200});return json({error:"Webhook verification failed"},403);}
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const raw=await req.text(),secret=env("WHATSAPP_APP_SECRET");if(!secret)return json({error:"WHATSAPP_APP_SECRET is not configured"},503);
 const sig=req.headers.get("x-hub-signature-256")||"";
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const expected="sha256="+hex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(raw)));
 if(sig!==expected)return json({error:"Invalid webhook signature"},401);
 let payload;try{payload=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400);}
 const eventKey=await digest(raw);
 try{
   const {u,k}=admin();
   const existingRes=await fetch(u+"/rest/v1/whatsapp_webhook_events?event_key=eq."+eventKey+"&select=processing_status",{headers:{"apikey":k,"Authorization":"Bearer "+k}});
   if(!existingRes.ok)throw new Error("Webhook idempotency lookup failed: "+existingRes.status);
   const existing=await existingRes.json();
   const status=existing[0]?.processing_status;
   if(status==="processed"||status==="processing")return json({received:true,duplicate:true,event_id:eventKey});
   if(existing.length){
     const claimed=await db("whatsapp_webhook_events","PATCH",{processing_status:"processing",processing_error:null},"?event_key=eq."+eventKey+"&processing_status=eq."+encodeURIComponent(status||"received"),"return=representation");
     const claimedRows=await claimed.json();
     if(!claimedRows.length)return json({received:true,duplicate:true,event_id:eventKey});
   } else {
     const inserted=await db("whatsapp_webhook_events","POST",{event_key:eventKey,waba_id:payload.entry?.[0]?.id||null,event_type:payload.object||"unknown",payload,processing_status:"processing"},"","resolution=ignore-duplicates,return=representation");
     const rows=await inserted.json();
     if(!rows.length)return json({received:true,duplicate:true,event_id:eventKey});
   }
 }catch(e){return json({error:String(e)},500);}
 try{
  for(const entry of payload.entry||[])for(const change of entry.changes||[]){
   const value=change.value||{},meta=value.metadata||{},phoneId=meta.phone_number_id||null;
   for(const m of value.messages||[]){
    const wa=m.from,profile=value.contacts?.find(c=>c.wa_id===wa)?.profile?.name||null,normalized=normalizeInboundMessage(m);
    await db("whatsapp_contacts","POST",{wa_id:wa,phone_number:wa,profile_name:profile,profile:{name:profile}},"?on_conflict=wa_id");
    const {u,k}=admin();
    const cr=await fetch(u+"/rest/v1/whatsapp_contacts?wa_id=eq."+encodeURIComponent(wa)+"&select=id",{headers:{"apikey":k,"Authorization":"Bearer "+k}});
    if(!cr.ok)throw new Error("Contact lookup failed: "+cr.status);
    const contacts=await cr.json(),contactId=contacts?.[0]?.id;
    const ts=Number(m.timestamp||Date.now()/1000),iso=new Date(ts*1000).toISOString();
    await db("whatsapp_conversations","POST",{contact_id:contactId,phone_number_id:phoneId,last_message_at:iso,last_inbound_at:iso,customer_service_window_expires_at:new Date((ts+86400)*1000).toISOString(),unread_count:1},"?on_conflict=contact_id,phone_number_id");
    const qr=await fetch(u+"/rest/v1/whatsapp_conversations?contact_id=eq."+contactId+"&phone_number_id=eq."+phoneId+"&select=id",{headers:{"apikey":k,"Authorization":"Bearer "+k}});
    if(!qr.ok)throw new Error("Conversation lookup failed: "+qr.status);
    const conversations=await qr.json();
    await db("whatsapp_messages","POST",{wamid:m.id,conversation_id:conversations?.[0]?.id||null,contact_id:contactId,phone_number_id:phoneId,from_wa_id:wa,to_wa_id:meta.display_phone_number||null,direction:"inbound",message_type:m.type||"unknown",text_body:normalized.text_body,context_wamid:normalized.context_wamid,interactive_type:normalized.interactive_type,payload:{...m,_normalized:normalized},message_status:"received",sent_at:iso},"?on_conflict=wamid");
   }
   for(const st of value.statuses||[]){
    const stTime=st.timestamp?new Date(Number(st.timestamp)*1000).toISOString():null;
    await db("whatsapp_message_statuses","POST",{wamid:st.id,status:st.status,recipient_id:st.recipient_id,timestamp:stTime,conversation:st.conversation||null,pricing:st.pricing||null,errors:st.errors||[],raw_payload:st},"?on_conflict=wamid,status,timestamp");
    await db("whatsapp_messages","PATCH",{message_status:st.status,delivered_at:st.status==="delivered"?stTime:undefined,read_at:st.status==="read"?stTime:undefined,failed_at:st.status==="failed"?stTime:undefined},"?wamid=eq."+encodeURIComponent(st.id));
   }
  }
  await db("whatsapp_webhook_events","PATCH",{processing_status:"processed",processed_at:new Date().toISOString()},"?event_key=eq."+eventKey);
  return json({received:true,event_id:eventKey});
 }catch(e){
   await db("whatsapp_webhook_events","PATCH",{processing_status:"failed",processing_error:String(e)},"?event_key=eq."+eventKey).catch(()=>{});
   return json({error:String(e),event_id:eventKey},500);
 }
});
