const whatsappStatus = document.getElementById("whatsapp-status");

if (window.whatsappSupabase) {
  whatsappStatus.textContent = "Supabase SDK terhubung.";
} else {
  whatsappStatus.textContent = "WhatsApp siap digunakan. Konfigurasi Supabase belum diisi.";
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./whatsapp-service-worker.js")
      .catch((error) => console.error("WhatsApp service worker:", error));
  });
}