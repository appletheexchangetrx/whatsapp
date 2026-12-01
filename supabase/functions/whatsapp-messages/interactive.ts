export function validateInteractivePayload(payload: any) {
  const errors: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => errors.push({ path, message });
  const isObj = (v: any): v is Record<string, any> => v !== null && typeof v === "object" && !Array.isArray(v);
  const text = (v: any, max: number, path: string, required = true) => {
    if (required && (typeof v !== "string" || !v.trim())) add(path, "must be a non-empty string");
    else if (v != null && (typeof v !== "string" || v.length > max)) add(path, `must be a string no longer than ${max} characters`);
  };
  if (!isObj(payload)) return [{ path: "body", message: "must be a JSON object" }];
  if (!payload.to || typeof payload.to !== "string") add("to", "recipient phone number is required");
  if (payload.type !== "interactive") {
    if (payload.type === "template") {
      const t = payload.template;
      if (!isObj(t)) add("template", "is required for template messages");
      else {
        text(t.name, 512, "template.name");
        if (!isObj(t.language) || !t.language.code) add("template.language.code", "is required");
        if (t.components != null && !Array.isArray(t.components)) add("template.components", "must be an array");
        for (const [i, c] of (t.components || []).entries()) {
          const base = "template.components[" + i + "]";
          if (!isObj(c)) { add(base, "must be an object"); continue; }
          if (c.type === "header" || c.type === "body") {
            if (c.parameters != null && !Array.isArray(c.parameters)) add(base + ".parameters", "must be an array");
            for (const [n, p] of (c.parameters || []).entries()) {
              const allowed = c.type === "body" ? ["text", "currency", "date_time"] : ["text", "image", "video", "document", "location"];
              if (!allowed.includes(p?.type)) add(base + ".parameters[" + n + "].type", "unsupported template parameter type");
              if (p?.type === "text") text(p.text, 1024, base + ".parameters[" + n + "].text");
              if (["image", "video", "document"].includes(p?.type) && !p[p.type]?.id && !p[p.type]?.link) add(base + ".parameters[" + n + "]." + p.type, "must include media id or link");
            }
          } else if (c.type === "button") {
            const p = c.parameters?.[0];
            if (!Array.isArray(c.parameters) || !c.parameters.length) add(base + ".parameters", "button component requires parameters");
            if (c.sub_type === "quick_reply" && (p?.type !== "payload" || typeof p.payload !== "string" || !p.payload)) add(base + ".parameters[0]", "quick_reply requires a payload parameter");
            if (c.sub_type === "flow" && p && p.type !== "action") add(base + ".parameters[0].type", "must be action for Flow buttons");
            if (c.sub_type === "url" && p?.type !== "text") add(base + ".parameters[0].type", "must be text for URL buttons");
            if (c.sub_type === "catalog" && p?.type !== "action") add(base + ".parameters[0].type", "must be action for catalog buttons");
          } else add(base + ".type", "must be header, body, or button");
        }
      }
      return errors;
    }
    return errors;
  }
  const i = payload.interactive;
  if (!isObj(i)) return [{ path: "interactive", message: "is required and must be an object" }];
  const action = i.action || {};
  if (!isObj(action)) add("interactive.action", "must be an object");
  switch (i.type) {
    case "button": {
      text(i.body?.text, 1024, "interactive.body.text");
      if (!Array.isArray(action.buttons) || action.buttons.length < 1 || action.buttons.length > 3) add("interactive.action.buttons", "must contain 1 to 3 reply buttons");
      else action.buttons.forEach((b: any, n: number) => {
        if (b?.type !== "reply") add(`interactive.action.buttons[${n}].type`, "must be reply");
        text(b?.reply?.id, 256, `interactive.action.buttons[${n}].reply.id`);
        text(b?.reply?.title, 20, `interactive.action.buttons[${n}].reply.title`);
      });
      break;
    }
    case "list": {
      text(i.body?.text, 1024, "interactive.body.text");
      text(action.button, 20, "interactive.action.button");
      if (!Array.isArray(action.sections) || action.sections.length < 1 || action.sections.length > 10) add("interactive.action.sections", "must contain 1 to 10 sections");
      else {
        let total = 0;
        action.sections.forEach((s: any, n: number) => {
          text(s?.title, 24, `interactive.action.sections[${n}].title`);
          if (!Array.isArray(s?.rows) || !s.rows.length) add(`interactive.action.sections[${n}].rows`, "must contain at least one row");
          else s.rows.forEach((r: any, k: number) => {
            total++;
            text(r?.id, 200, `interactive.action.sections[${n}].rows[${k}].id`);
            text(r?.title, 24, `interactive.action.sections[${n}].rows[${k}].title`);
            text(r?.description, 72, `interactive.action.sections[${n}].rows[${k}].description`, false);
          });
        });
        if (total > 10) add("interactive.action.sections", "must contain no more than 10 rows in total");
      }
      break;
    }
    case "cta_url": {
      text(i.body?.text, 1024, "interactive.body.text");
      if (action.name !== "cta_url") add("interactive.action.name", "must be cta_url");
      text(action.parameters?.display_text, 20, "interactive.action.parameters.display_text");
      const url = action.parameters?.url;
      try { const parsed = new URL(url); if (parsed.protocol !== "https:") add("interactive.action.parameters.url", "must use HTTPS"); }
      catch { add("interactive.action.parameters.url", "must be a valid HTTPS URL"); }
      break;
    }
    case "product":
      text(action.catalog_id, 128, "interactive.action.catalog_id");
      text(action.product_retailer_id, 128, "interactive.action.product_retailer_id");
      break;
    case "product_list": {
      text(i.body?.text, 1024, "interactive.body.text");
      text(action.catalog_id, 128, "interactive.action.catalog_id");
      if (!Array.isArray(action.sections) || !action.sections.length) add("interactive.action.sections", "must contain at least one section");
      else {
        let total = 0;
        action.sections.forEach((s: any, n: number) => {
          text(s?.title, 24, `interactive.action.sections[${n}].title`);
          if (!Array.isArray(s?.product_items) || !s.product_items.length) add(`interactive.action.sections[${n}].product_items`, "must contain at least one product");
          else s.product_items.forEach((p: any, k: number) => { total++; text(p?.product_retailer_id, 128, `interactive.action.sections[${n}].product_items[${k}].product_retailer_id`); });
        });
        if (total > 30) add("interactive.action.sections", "must contain no more than 30 products");
      }
      break;
    }
    case "catalog_message":
      text(i.body?.text, 1024, "interactive.body.text");
      if (action.name !== "catalog_message") add("interactive.action.name", "must be catalog_message");
      text(action.parameters?.thumbnail_product_retailer_id, 128, "interactive.action.parameters.thumbnail_product_retailer_id");
      break;
    case "flow": {
      if (action.name !== "flow") add("interactive.action.name", "must be flow");
      const p = action.parameters || {};
      text(p.flow_message_version, 8, "interactive.action.parameters.flow_message_version");
      text(p.flow_token, 512, "interactive.action.parameters.flow_token");
      text(p.flow_cta, 20, "interactive.action.parameters.flow_cta");
      if (!p.flow_id && !p.flow_name) add("interactive.action.parameters.flow_id", "flow_id or flow_name is required");
      if (p.flow_action && !["navigate", "data_exchange"].includes(p.flow_action)) add("interactive.action.parameters.flow_action", "must be navigate or data_exchange");
      if (p.mode && !["draft", "published"].includes(p.mode)) add("interactive.action.parameters.mode", "must be draft or published");
      if ((p.flow_action || "navigate") === "navigate" && !p.flow_action_payload?.screen) add("interactive.action.parameters.flow_action_payload.screen", "is required for navigate actions");
      break;
    }
    default:
      add("interactive.type", "unsupported interactive type; supported: button, list, cta_url, product, product_list, catalog_message, flow");
  }
  return errors;
}

export function normalizeInboundMessage(message: any): any {
  const m = message || {};
  const normalized: any = { kind: m.type || "unknown", interactive_type: null, response_id: null, response_title: null, text_body: m.text?.body || null, flow_response_json: null, reaction: null, order: null, context_wamid: m.context?.id || null };
  if (m.type === "interactive") {
    const i = m.interactive || {};
    normalized.interactive_type = i.type || "unknown";
    if (i.button_reply) {
      normalized.response_id = i.button_reply.id || null;
      normalized.response_title = i.button_reply.title || null;
      normalized.text_body = i.button_reply.title || normalized.text_body;
    } else if (i.list_reply) {
      normalized.response_id = i.list_reply.id || null;
      normalized.response_title = i.list_reply.title || null;
      normalized.text_body = i.list_reply.title || normalized.text_body;
    } else if (i.nfm_reply) {
      normalized.response_title = i.nfm_reply.name || null;
      const raw = i.nfm_reply.response_json;
      if (typeof raw === "string") { try { normalized.flow_response_json = JSON.parse(raw); } catch { normalized.flow_response_json = { raw }; } }
      else normalized.flow_response_json = raw || null;
      normalized.text_body = i.nfm_reply.body || normalized.text_body;
    } else if (i.button) {
      normalized.response_title = i.button.text || null;
      normalized.text_body = i.button.text || normalized.text_body;
    }
  }
  if (m.type === "reaction") normalized.reaction = m.reaction || null;
  if (m.type === "order") normalized.order = m.order || null;
  return normalized;
}

export function isWithinCustomerServiceWindow(expiresAt: string | number | null | undefined, now = Date.now()): boolean {
  if (expiresAt == null) return false;
  const expiry = typeof expiresAt === "number" ? expiresAt : Date.parse(expiresAt);
  return Number.isFinite(expiry) && expiry > now;
}
