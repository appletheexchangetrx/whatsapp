export function normalizeInboundMessage(message: any): any {
  const m = message || {};
  const out: any = { kind: m.type || "unknown", interactive_type: null, response_id: null, response_title: null, text_body: m.text?.body || null, flow_response_json: null, reaction: null, order: null, context_wamid: m.context?.id || null };
  if (m.type === "interactive") {
    const i = m.interactive || {};
    out.interactive_type = i.type || "unknown";
    if (i.button_reply) { out.response_id=i.button_reply.id||null; out.response_title=i.button_reply.title||null; out.text_body=i.button_reply.title||out.text_body; }
    else if (i.list_reply) { out.response_id=i.list_reply.id||null; out.response_title=i.list_reply.title||null; out.text_body=i.list_reply.title||out.text_body; }
    else if (i.nfm_reply) {
      out.response_title=i.nfm_reply.name||null;
      const raw=i.nfm_reply.response_json;
      if(typeof raw==="string"){try{out.flow_response_json=JSON.parse(raw)}catch{out.flow_response_json={raw}}}
      else out.flow_response_json=raw||null;
      out.text_body=i.nfm_reply.body||out.text_body;
    } else if(i.button){out.response_title=i.button.text||null;out.text_body=i.button.text||out.text_body;}
  }
  if(m.type==="button"&&m.button){
    out.interactive_type="template_quick_reply";
    out.response_id=m.button.payload||null;
    out.response_title=m.button.text||null;
    out.text_body=m.button.text||out.text_body;
  }
  if(m.type==="reaction")out.reaction=m.reaction||null;
  if(m.type==="order")out.order=m.order||null;
  return out;
}
