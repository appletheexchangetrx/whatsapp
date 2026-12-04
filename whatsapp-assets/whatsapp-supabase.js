/* Isi dengan URL project dan publishable/anon key Supabase. */
const whatsappSupabaseUrl = "https://YOUR_PROJECT.supabase.co";
const whatsappSupabaseKey = "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY";

window.whatsappSupabase = null;

if (
  window.supabase &&
  whatsappSupabaseUrl.startsWith("https://") &&
  !whatsappSupabaseUrl.includes("YOUR_PROJECT") &&
  whatsappSupabaseKey !== "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
) {
  window.whatsappSupabase = window.supabase.createClient(
    whatsappSupabaseUrl,
    whatsappSupabaseKey
  );
}