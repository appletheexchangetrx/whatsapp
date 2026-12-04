const $ = (id) => document.getElementById(id);

const app = $("wa-app");
const chatList = $("wa-chat-list");
const messageList = $("whatsapp-message-list");
const realtimeStatus = $("whatsapp-realtime-status");
const sendForm = $("whatsapp-send-form");
const recipientInput = $("whatsapp-recipient");
const messageInput = $("whatsapp-message");
const sendButton = $("whatsapp-send-button");
const sendStatus = $("whatsapp-send-status");
const searchInput = $("wa-search");
const newChatForm = $("wa-new-chat-form");
const newChatNumber = $("wa-new-chat-number");

const WHATSAPP_SEND_ENDPOINT =
  "https://axednjikcambzbkxyqpp.supabase.co/functions/v1/whatsapp-send-messages";

let messages = [];
let contacts = [];
let conversations = [];
let selectedWaId = null;
let searchTerm = "";
let reloadTimer = null;

function peerNumber(message) {
  return message.direction === "outbound"
    ? (message.to_wa_id || message.from_wa_id || "")
    : (message.from_wa_id || message.to_wa_id || "");
}

function messageDate(message) {
  return new Date(message.sent_at || message.created_at || Date.now());
}

function formatTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatListTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  return date.toDateString() === now.toDateString()
    ? formatTime(date)
    : date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function initials(value) {
  const name = String(value || "").trim();
  if (!/^\+?\d[\d\s-]*$/.test(name)) {
    return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
  }
  return name.replace(/\D/g, "").slice(-2) || "?";
}

function displayName(contact) {
  return contact?.profile_name || contact?.phone_number || contact?.wa_id || "Kontak WhatsApp";
}

function previewText(message) {
  if (!message) return "Belum ada pesan";
  return message.text_body || ({
    image: "Foto", video: "Video", audio: "Pesan suara",
    document: "Dokumen", sticker: "Stiker", location: "Lokasi",
    interactive: "Pesan interaktif", unsupported: "Pesan tidak didukung"
  }[message.message_type] || "Pesan");
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function buildChatRows() {
  const contactMap = new Map(contacts.map((contact) => [contact.id, contact]));
  const rows = conversations.map((conversation) => {
    const contact = contactMap.get(conversation.contact_id) || {};
    return {
      waId: contact.wa_id || contact.phone_number || "",
      contact,
      conversation,
      latest: null
    };
  }).filter((row) => row.waId);

  const byWaId = new Map(rows.map((row) => [row.waId, row]));
  for (const message of messages) {
    const number = peerNumber(message);
    if (!number) continue;
    let row = byWaId.get(number);
    if (!row && message.contact_id) {
      const contact = contactMap.get(message.contact_id);
      if (contact) {
        row = { waId: contact.wa_id || contact.phone_number, contact, conversation: null, latest: null };
        rows.push(row);
        byWaId.set(row.waId, row);
      }
    }
    if (!row) {
      row = { waId: number, contact: null, conversation: null, latest: null };
      rows.push(row);
      byWaId.set(number, row);
    }
    if (!row.latest || messageDate(message) > messageDate(row.latest)) row.latest = message;
  }

  return rows.map((row) => {
    if (!row.latest && row.conversation?.last_message_at) {
      row.latest = { created_at: row.conversation.last_message_at, text_body: "" };
    }
    return row;
  }).sort((a, b) => {
    const at = a.latest ? messageDate(a.latest).getTime() : 0;
    const bt = b.latest ? messageDate(b.latest).getTime() : 0;
    return bt - at;
  });
}

function renderChatList() {
  chatList.replaceChildren();
  const chats = buildChatRows().filter(({ waId, contact }) =>
    (displayName(contact) + " " + waId).toLowerCase().includes(searchTerm)
  );
  $("wa-chat-count").textContent = String(chats.length);

  if (!chats.length) {
    chatList.append(makeElement("div", "wa-empty-list",
      searchTerm ? "Chat tidak ditemukan." : "Belum ada percakapan. Mulai chat baru."));
    return;
  }

  for (const chat of chats) {
    const button = makeElement("button", "wa-chat-item" +
      (chat.waId === selectedWaId ? " is-active" : ""));
    button.type = "button";
    button.addEventListener("click", () => selectChat(chat.waId));

    const avatar = makeElement("span", "wa-avatar", initials(displayName(chat.contact)));
    const details = makeElement("span", "wa-chat-details");
    const top = makeElement("span", "wa-chat-row");
    top.append(
      makeElement("strong", "wa-contact-name", displayName(chat.contact)),
      makeElement("time", "wa-chat-time", chat.latest ? formatListTime(messageDate(chat.latest)) : "")
    );
    const bottom = makeElement("span", "wa-chat-row");
    bottom.append(makeElement("span", "wa-chat-preview", previewText(chat.latest)));
    if (chat.latest?.direction === "outbound") {
      bottom.append(makeElement("span", "wa-list-check", "✓✓"));
    }
    if (chat.conversation?.unread_count > 0) {
      bottom.append(makeElement("span", "wa-unread-count", String(chat.conversation.unread_count)));
    }
    details.append(top, bottom);
    button.append(avatar, details);
    chatList.append(button);
  }
}

function renderMessages() {
  messageList.replaceChildren();
  const current = messages
    .filter((message) => peerNumber(message) === selectedWaId)
    .sort((a, b) => messageDate(a) - messageDate(b));

  $("wa-chat-empty").hidden = Boolean(selectedWaId);
  if (!selectedWaId) return;

  if (!current.length) {
    messageList.append(makeElement("li", "wa-no-messages", "Belum ada pesan. Kirim pesan pertama."));
    return;
  }

  let lastDay = "";
  for (const message of current) {
    const date = messageDate(message);
    const day = date.toLocaleDateString("id-ID", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
    if (day !== lastDay) {
      messageList.append(makeElement("li", "wa-day-divider", day));
      lastDay = day;
    }

    const outgoing = message.direction === "outbound";
    const bubble = makeElement("li", "wa-message " + (outgoing ? "wa-outgoing" : "wa-incoming"));
    const body = makeElement("p", "wa-message-body",
      message.text_body || ({
        image: "📷 Foto", video: "🎥 Video", audio: "🎤 Pesan suara",
        document: "📄 Dokumen", sticker: "Stiker", location: "📍 Lokasi",
        unsupported: "Pesan tidak didukung"
      }[message.message_type] || "[Pesan]"));
    const meta = makeElement("span", "wa-message-meta");
    meta.append(makeElement("time", "", formatTime(date)));
    if (outgoing) {
      const status = message.message_status;
      meta.append(makeElement("span", "wa-message-check " +
        (status === "read" ? "is-read" : ""), status === "failed" ? "!" : "✓✓"));
    }
    bubble.append(body, meta);
    messageList.append(bubble);
  }

  const background = document.querySelector(".wa-chat-background");
  background.scrollTop = background.scrollHeight;
}

function selectChat(number) {
  selectedWaId = number;
  const chat = buildChatRows().find((row) => row.waId === number);
  recipientInput.value = number;
  messageInput.disabled = false;
  sendButton.disabled = false;
  $("wa-chat-name").textContent = displayName(chat?.contact);
  $("wa-chat-subtitle").textContent = number;
  $("wa-chat-avatar").textContent = initials(displayName(chat?.contact));
  app.classList.add("chat-open");
  renderChatList();
  renderMessages();
  messageInput.focus();
}

function addMessage(message) {
  if (!message) return;
  const index = messages.findIndex((item) =>
    (message.id && item.id === message.id) ||
    (message.wamid && item.wamid === message.wamid)
  );
  if (index >= 0) messages[index] = { ...messages[index], ...message };
  else messages.push(message);
  renderChatList();
  renderMessages();
}

async function loadAll() {
  const [contactResult, conversationResult, messageResult] = await Promise.all([
    window.whatsappSupabase.from("whatsapp_contacts")
      .select("id,wa_id,phone_number,profile_name,profile,metadata"),
    window.whatsappSupabase.from("whatsapp_conversations")
      .select("id,contact_id,phone_number_id,status,last_message_at,last_inbound_at,last_outbound_at,customer_service_window_expires_at,unread_count,metadata")
      .order("last_message_at", { ascending: false, nullsFirst: false }),
    window.whatsappSupabase.from("whatsapp_messages")
      .select("id,wamid,conversation_id,contact_id,phone_number_id,from_wa_id,to_wa_id,direction,message_type,message_status,text_body,payload,errors,sent_at,created_at,delivered_at,read_at,failed_at")
      .order("created_at", { ascending: false })
      .limit(1000)
  ]);

  const firstError = contactResult.error || conversationResult.error || messageResult.error;
  if (firstError) throw firstError;
  contacts = contactResult.data || [];
  conversations = conversationResult.data || [];
  messages = (messageResult.data || []).reverse();
  renderChatList();
  renderMessages();
}

function scheduleReload() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    loadAll().catch((error) => {
      realtimeStatus.textContent = "Gagal sinkron";
      console.error("[WhatsApp] Realtime refresh:", error);
    });
  }, 180);
}

searchInput.addEventListener("input", () => {
  searchTerm = searchInput.value.trim().toLowerCase();
  renderChatList();
});

$("wa-new-chat-button").addEventListener("click", () => {
  newChatForm.hidden = !newChatForm.hidden;
  if (!newChatForm.hidden) newChatNumber.focus();
});

newChatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const number = newChatNumber.value.replace(/[^\d]/g, "");
  if (!/^\d{8,15}$/.test(number)) {
    newChatNumber.setCustomValidity("Masukkan nomor internasional 8–15 digit.");
    newChatNumber.reportValidity();
    return;
  }
  newChatNumber.setCustomValidity("");
  newChatNumber.value = "";
  newChatForm.hidden = true;
  selectChat(number);
});

newChatNumber.addEventListener("input", () => newChatNumber.setCustomValidity(""));
$("wa-back-button").addEventListener("click", () => app.classList.remove("chat-open"));
$("wa-chat-menu").addEventListener("click", () => {
  if (selectedWaId) sendStatus.textContent = "Nomor kontak: " + selectedWaId;
});

messageInput.addEventListener("input", () => {
  messageInput.style.height = "auto";
  messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + "px";
});

sendForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const to = recipientInput.value.trim();
  const message = messageInput.value.trim();
  if (!selectedWaId || !to || !message) return;

  sendButton.disabled = true;
  sendStatus.textContent = "Mengirim pesan…";
  try {
    const { data: { session } } = await window.whatsappSupabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error("Edge Function mewajibkan JWT (verify_jwt=true). Sesi Supabase belum tersedia.");
    }
    const response = await fetch(WHATSAPP_SEND_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": window.whatsappSupabaseKey,
        "Authorization": "Bearer " + session.access_token
      },
      body: JSON.stringify({ to, message })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success !== true) {
      throw new Error(result.error || result.message || "Pengiriman gagal (HTTP " + response.status + ").");
    }

    messageInput.value = "";
    messageInput.style.height = "auto";
    sendStatus.textContent = "Pesan diterima Meta.";
    if (result.message_id) {
      const now = new Date().toISOString();
      addMessage({
        wamid: result.message_id, from_wa_id: null, to_wa_id: to,
        direction: "outbound", message_type: "text", message_status: "sent",
        text_body: message, sent_at: now, created_at: now
      });
    }
  } catch (error) {
    sendStatus.textContent = "Gagal mengirim: " + (error?.message || "Periksa koneksi.");
  } finally {
    sendButton.disabled = !selectedWaId;
    messageInput.focus();
  }
});

if (!window.whatsappSupabase) {
  realtimeStatus.textContent = "Offline";
  chatList.replaceChildren(makeElement("div", "wa-empty-list", "Supabase belum terhubung."));
} else {
  loadAll().then(() => {
    realtimeStatus.textContent = "Online";
  }).catch((error) => {
    realtimeStatus.textContent = "Gagal memuat";
    chatList.replaceChildren(makeElement("div", "wa-empty-list",
      error.message || "Riwayat percakapan tidak dapat dimuat."));
  });

  window.whatsappRealtimeChannel = window.whatsappSupabase
    .channel("whatsapp-inbox-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_messages" }, (payload) => {
      if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") addMessage(payload.new);
      if (payload.eventType === "DELETE") scheduleReload();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_contacts" }, scheduleReload)
    .on("postgres_changes", { event: "*", schema: "public", table: "whatsapp_conversations" }, scheduleReload)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") realtimeStatus.textContent = "Online";
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        realtimeStatus.textContent = "Menghubungkan ulang…";
      } else if (status === "CLOSED") realtimeStatus.textContent = "Offline";
    });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./whatsapp-service-worker.js")
      .catch((error) => console.error("WhatsApp service worker:", error));
  });
}
