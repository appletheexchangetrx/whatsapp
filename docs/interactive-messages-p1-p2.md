# Interactive Messages P1–P2

This implementation follows the interactive message examples in `docs/whatsapp.postman_collection.json`.

## Outbound payload validation
- Reply buttons: 1–3 reply buttons, required IDs/titles.
- Lists: 1–10 sections and at most 10 rows total.
- CTA URL: HTTPS URL and display text.
- Single product: catalog ID and retailer ID.
- Product list: catalog ID and retailer IDs (up to 30 items).
- Catalog message: catalog action and thumbnail retailer ID.
- Flow messages: action, version, token, CTA, flow ID/name, and navigate screen.
- Template messages: name, language code, component shape.

The function returns HTTP 422 with `validation_errors` before calling Meta for invalid interactive/template payloads. Valid payloads are passed to Graph API without rewriting the nested interactive structure.

## Inbound parser
Webhook message payloads remain available in `whatsapp_messages.payload`. The parser adds a backward-compatible `_normalized` object and maps button replies, list replies, Flow `nfm_reply`, reactions, and orders. Existing 12 tables are reused; no table is added or removed.

## Tests
Run:
```sh
deno test --allow-env supabase/functions/tests/interactive-test.ts
```

## Deployment note
The webhook continues to use Meta HMAC signature verification and the existing webhook verify token. Message function continues to require the existing JWT gateway setting. No secrets are changed by this feature.

### Flow template definitions
The `whatsapp-templates` function validates Flow template creation payloads, including FLOW button text, Flow reference (name, ID, or JSON), navigation screen, and action. It returns HTTP 422 before calling Meta when invalid.
