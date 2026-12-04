const whatsappStatus = document.getElementById("whatsapp-status");
const whatsappRealtimeStatus = document.getElementById("whatsapp-realtime-status");
const whatsappRealtimeNote = document.getElementById("whatsapp-realtime-note");
const whatsappMessageList = document.getElementById("whatsapp-message-list");
const whatsappSendForm = document.getElementById("whatsapp-send-form");
const whatsappRecipient = document.getElementById("whatsapp-recipient");
const whatsappMessage = document.getElementById("whatsapp-message");
const whatsappSendButton = document.getElementById("whatsapp-send-button");
const whatsappSendStatus = document.getElementById("whatsapp-send-status");

const WHATSAPP_SEND_ENDPOINT =
  "https://axednjikcambzbkxyqpp.supabase.co/functions/v1/whatsapp-send-messages";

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

if (whatsappSendForm) {
  whatsappSendForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const to = whatsappRecipient.value.trim();
    const message = whatsappMessage.value.trim();

    if (!to || !message) {
      whatsappSendStatus.textContent = "Nomor tujuan dan pesan wajib diisi.";
      return;
    }

    whatsappSendButton.disabled = true;
    whatsappSendButton.textContent = "Mengirim…";
    whatsappSendStatus.textContent = "Mengirim melalui WhatsApp Edge Function…";

    try {
      const response = await fetch(WHATSAPP_SEND_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, message })
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || result.success !== true) {
        throw new Error(result.error || result.message || "Pengiriman gagal (HTTP " + response.status + ").");
      }

      whatsappMessage.value = "";
      whatsappSendStatus.textContent =
        "Pesan diterima Meta. ID: " + (result.message_id || "tersedia") +
        (result.saved === false ? " · Peringatan: pesan belum tersimpan di database." : "");
    } catch (error) {
      whatsappSendStatus.textContent =
        "Gagal mengirim: " + (error?.message || "Periksa koneksi dan konfigurasi Edge Function.");
    } finally {
      whatsappSendButton.disabled = false;
      whatsappSendButton.textContent = "Kirim pesan";
    }
  });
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
