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
let selectedWaId = null;
let searchTerm = "";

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
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  return date.toDateString() === now.toDateString()
    ? formatTime(date)
    : date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function initials(number) {
  return String(number || "?").replace(/\D/g, "").slice(-2) || "?";
}

function previewText(message) {
  if (!message) return "Belum ada pesan";
  return message.text_body || ({
    image: "Foto",
    video: "Video",
    audio: "Pesan suara",
    document: "Dokumen",
    sticker: "Stiker",
    location: "Lokasi",
    interactive: "Pesan interaktif"
  }[message.message_type] || "Pesan");
}

function groupedChats() {
  const groups = new Map();
  for (const message of messages) {
    const number = peerNumber(message);
    if (!number) continue;
    const current = groups.get(number);
    if (!current || messageDate(message) > messageDate(current)) {
      groups.set(number, message);
    }
  }
  return [...groups.entries()]
    .map(([number, latest]) => ({ number, latest }))
    .sort((a, b) => messageDate(b.latest) - messageDate(a.latest));
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderChatList() {
  chatList.replaceChildren();
  const chats = groupedChats().filter(({ number }) =>
    number.toLowerCase().includes(searchTerm)
  );
  $("wa-chat-count").textContent = String(chats.length);

  if (!chats.length) {
    chatList.append(makeElement("div", "wa-empty-list",
      searchTerm ? "Chat tidak ditemukan." : "Belum ada pesan. Mulai chat baru."));
    return;
  }

  for (const chat of chats) {
    const button = makeElement("button", "wa-chat-item" +
      (chat.number === selectedWaId ? " is-active" : ""));
    button.type = "button";
    button.addEventListener("click", () => selectChat(chat.number));

    const avatar = makeElement("span", "wa-avatar", initials(chat.number));
    const details = makeElement("span", "wa-chat-details");
    const top = makeElement("span", "wa-chat-row");
    top.append(
      makeElement("strong", "wa-contact-name", chat.number),
      makeElement("time", "wa-chat-time", formatListTime(messageDate(chat.latest)))
    );
    const bottom = makeElement("span", "wa-chat-row");
    bottom.append(makeElement("span", "wa-chat-preview", previewText(chat.latest)));
    if (chat.latest.direction === "outbound") {
      bottom.append(makeElement("span", "wa-list-check", "✓✓"));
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
      message.text_body || "[" + (message.message_type || "message") + "]");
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
  recipientInput.value = number;
  messageInput.disabled = false;
  sendButton.disabled = false;
  $("wa-chat-name").textContent = number;
  $("wa-chat-subtitle").textContent = "nomor WhatsApp";
  $("wa-chat-avatar").textContent = initials(number);
  app.classList.add("chat-open");
  renderChatList();
  renderMessages();
  messageInput.focus();
}

function addMessage(message) {
  if (!message) return;
  const exists = message.id
    ? messages.some((item) => item.id === message.id)
    : message.wamid && messages.some((item) => item.wamid === message.wamid);
  if (exists) {
    messages = messages.map((item) =>
      (message.id && item.id === message.id) || (message.wamid && item.wamid === message.wamid)
        ? { ...item, ...message } : item
    );
  } else {
    messages.push(message);
  }
  renderChatList();
  renderMessages();
}

async function loadHistory() {
  const { data, error } = await window.whatsappSupabase
    .from("whatsapp_messages")
    .select("id,wamid,from_wa_id,to_wa_id,direction,message_type,message_status,text_body,sent_at,created_at,delivered_at,read_at,failed_at")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw error;
  messages = (data || []).reverse();
  renderChatList();
  renderMessages();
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
    const response = await fetch(WHATSAPP_SEND_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
      addMessage({
        wamid: result.message_id,
        from_wa_id: null,
        to_wa_id: to,
        direction: "outbound",
        message_type: "text",
        message_status: "sent",
        text_body: message,
        sent_at: new Date().toISOString(),
        created_at: new Date().toISOString()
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
  loadHistory()
    .then(() => {
      realtimeStatus.textContent = "Online";
    })
    .catch((error) => {
      realtimeStatus.textContent = "Gagal memuat";
      chatList.replaceChildren(makeElement("div", "wa-empty-list",
        error.message || "Riwayat pesan tidak dapat dimuat."));
    });

  window.whatsappRealtimeChannel = window.whatsappSupabase
    .channel("whatsapp-messages-live")
    .on("postgres_changes", {
      event: "*", schema: "public", table: "whatsapp_messages"
    }, (payload) => {
      if (payload.eventType === "INSERT") addMessage(payload.new);
      if (payload.eventType === "UPDATE") addMessage(payload.new);
    })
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
