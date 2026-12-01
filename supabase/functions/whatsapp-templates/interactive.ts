export function validateFlowTemplateDefinition(body: any) {
  const errors: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => errors.push({ path, message });
  if (!body || typeof body !== "object" || Array.isArray(body)) return [{ path: "body", message: "must be an object" }];
  if (typeof body.name !== "string" || !body.name.trim()) add("name", "is required");
  if (typeof body.language !== "string" || !body.language.trim()) add("language", "must be a locale string such as en_US");
  if (typeof body.category !== "string" || !body.category.trim()) add("category", "is required");
  if (!Array.isArray(body.components)) add("components", "must be an array");
  else body.components.forEach((component: any, i: number) => {
    if (String(component?.type || "").toUpperCase() !== "BUTTONS") return;
    const base = "components[" + i + "].buttons";
    if (!Array.isArray(component.buttons) || !component.buttons.length) { add(base, "must contain at least one button"); return; }
    component.buttons.forEach((button: any, n: number) => {
      const p = base + "[" + n + "]";
      const type = String(button?.type || "").toUpperCase();
      if (!["FLOW", "URL", "QUICK_REPLY", "PHONE_NUMBER", "COPY_CODE"].includes(type)) add(p + ".type", "unsupported template button type");
      if (typeof button?.text !== "string" || !button.text.trim()) add(p + ".text", "is required");
      if (type === "FLOW") {
        if (!button.flow_name && !button.flow_id && !button.flow_json) add(p, "FLOW button requires flow_name, flow_id, or flow_json");
        if (!button.navigate_screen) add(p + ".navigate_screen", "is required");
        if (button.flow_action && !["navigate", "data_exchange"].includes(button.flow_action)) add(p + ".flow_action", "must be navigate or data_exchange");
      }
      if (type === "URL" && (typeof button.url !== "string" || !button.url.startsWith("https://"))) add(p + ".url", "must be an HTTPS URL");
    });
  });
  return errors;
}
