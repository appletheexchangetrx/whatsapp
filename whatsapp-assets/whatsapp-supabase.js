/* Supabase client configuration for WhatsApp PWA. */
/* Publishable key is intended for browser use; never put service_role/secret keys here. */
const whatsappSupabaseUrl = "https://axednjikcambzbkxyqpp.supabase.co";
const whatsappSupabaseKey = "sb_publishable_Vysddy5_b0uZ3iKgnkDTIw_X5O1pBEd";

if (!window.supabase || typeof window.supabase.createClient !== "function") {
  console.error("[WhatsApp] Supabase JS SDK is not loaded.");
  window.whatsappSupabase = null;
} else {
  window.whatsappSupabase = window.supabase.createClient(
    whatsappSupabaseUrl,
    whatsappSupabaseKey
  );
}
