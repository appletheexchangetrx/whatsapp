const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

function inlineScripts(source) {
  return [...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1].trim())
    .filter(Boolean);
}

test("serves a valid mobile-first HTML entry point", () => {
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<html lang="en">/i);
  assert.match(html, /name="viewport"[^>]*width=device-width/i);
  assert.match(html, /height: 100dvh/);
});

test("contains the Chats and Messages page structure", () => {
  for (const id of ["app", "chatList", "messagesPage", "messageList", "messageForm", "messageInput", "sendButton", "backButton"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /@media\s*\(max-width:\s*767px\)/);
  assert.match(html, /@media\s*\(min-width:\s*768px\)/);
});

test("provides chat selection, back navigation, and message submission", () => {
  assert.match(html, /data-conversation-id/);
  assert.match(html, /openConversation\(item\.dataset\.conversationId\)/);
  assert.match(html, /backButton\.addEventListener/);
  assert.match(html, /messageForm\.addEventListener\("submit"/);
});

test("escapes user-provided content before rendering HTML", () => {
  assert.match(html, /function escapeHTML\(value\)/);
  assert.match(html, /escapeHTML\(message\.text\)/);
  assert.match(html, /escapeHTML\(preview\)/);
});

test("all inline JavaScript parses without syntax errors", () => {
  const scripts = inlineScripts(html);
  assert.ok(scripts.length > 0, "expected at least one inline script");
  for (const script of scripts) new vm.Script(script);
});
