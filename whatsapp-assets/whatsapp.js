const whatsappStatus = document.getElementById("whatsapp-status");
const whatsappRealtimeStatus = document.getElementById("whatsapp-realtime-status");
const whatsappRealtimeNote = document.getElementById("whatsapp-realtime-note");
const whatsappMessageList = document.getElementById("whatsapp-message-list");

function whatsappRenderMessage(message) {
  if (!message || !whatsappMessageList) return;

  const item = document.createElement("li");
  item.className = "whatsapp-message";

  const body = document.createElement("p");
  body.textContent = message.text_body || "[" + (message.message_type || "message") + "]";
  const meta = document.createElement("small");
  const direction = message.direction === "outbound" ? "Keluar" : "Masuk";
  const timestamp = message.sent_at || message.created_at;
  meta.textContent = direction + " · " + (timestamp ? new Date(timestamp).toLocaleString("id-ID") : "baru saja");

  item.append(body, meta);
  whatsappMessageList.prepend(item);
}

if (!window.whatsappSupabase) {
  whatsappStatus.textContent = "Supabase belum terhubung. Periksa konfigurasi SDK.";
  whatsappRealtimeStatus.textContent = "Realtime offline";
} else {
  whatsappStatus.textContent = "Supabase SDK terhubung.";
  whatsappRealtimeNote.textContent =
    "Realtime mendengarkan perubahan whatsapp_messages. Akses baris tetap mengikuti kebijakan RLS tabel.";

  const whatsappChannel = window.whatsappSupabase
    .channel("whatsapp-messages-live")
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "whatsapp_messages"
      },
      (payload) => {
        if (payload.eventType === "INSERT") {
          whatsappRenderMessage(payload.new);
        } else if (payload.eventType === "UPDATE") {
          whatsappStatus.textContent = "Status pesan diperbarui secara realtime.";
        }
      }
    )
    .subscribe((status, error) => {
      if (status === "SUBSCRIBED") {
        whatsappRealtimeStatus.textContent = "Realtime terhubung";
        whatsappStatus.textContent = "Menunggu perubahan pada whatsapp_messages…";
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        whatsappRealtimeStatus.textContent = "Realtime terputus";
        whatsappStatus.textContent = error?.message || "Koneksi realtime gagal.";
      } else if (status === "CLOSED") {
        whatsappRealtimeStatus.textContent = "Realtime ditutup";
      }
    });

  window.whatsappRealtimeChannel = whatsappChannel;
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./whatsapp-service-worker.js")
      .catch((error) => console.error("WhatsApp service worker:", error));
  });
}