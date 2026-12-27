const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const bigInt = require("big-integer");

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = Number(process.env.ADMIN_ID || 6477524671);
const API_ID = Number(process.env.API_ID);
const API_HASH = process.env.API_HASH;
const SESSION_STRING = process.env.SESSION_STRING;

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json();
}
const send = (chat_id, text) => tg("sendMessage", { chat_id, text });

async function sendFile(chatId, buffer, filename, caption, kind) {
  const method = kind === "photo" ? "sendPhoto" : kind === "video" ? "sendVideo" : kind === "audio" ? "sendAudio" : kind === "voice" ? "sendVoice" : "sendDocument";
  const field = kind === "photo" ? "photo" : kind === "video" ? "video" : kind === "audio" ? "audio" : kind === "voice" ? "voice" : "document";
  const form = new FormData();
  form.append("chat_id", String(chatId));
  if (caption) form.append("caption", caption.slice(0, 1024));
  form.append(field, new Blob([buffer]), filename);
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { method: "POST", body: form });
  const j = await r.json();
  if (!j.ok) throw new Error(j.description || "Send failed");
  return j;
}

function parseLink(text) {
  // private: t.me/c/1234567890/456
  let m = text.match(/t\.me\/c\/(\d+)\/(\d+)/);
  if (m) return { type: "private", channelId: m[1], msgId: Number(m[2]) };
  // public: t.me/username/456
  m = text.match(/t\.me\/([A-Za-z0-9_]{4,})\/(\d+)/);
  if (m) return { type: "public", username: m[1], msgId: Number(m[2]) };
  return null;
}

async function deliver(client, chatId, msg) {
  const caption = msg.message || "";
  if (!msg.media) {
    if (caption) await send(chatId, caption);
    return;
  }
  const buffer = await client.downloadMedia(msg, {});
  if (!buffer || !buffer.length) throw new Error("Could not download media");
  if (buffer.length > 49 * 1024 * 1024) throw new Error("File bigger than 49MB. Vercel/Bot cannot send it.");

  let kind = "document", filename = "file";
  if (msg.photo) { kind = "photo"; filename = "photo.jpg"; }
  else if (msg.video) { kind = "video"; filename = "video.mp4"; }
  else if (msg.voice) { kind = "voice"; filename = "voice.ogg"; }
  else if (msg.audio) { kind = "audio"; filename = "audio.mp3"; }
  else if (msg.document) {
    const attr = msg.document.attributes?.find(a => a.fileName);
    filename = attr?.fileName || "document";
    const mime = msg.document.mimeType || "";
    if (mime.startsWith("video/")) kind = "video";
    else if (mime.startsWith("image/")) kind = "photo";
    else if (mime.startsWith("audio/")) kind = "audio";
  }
  await sendFile(chatId, buffer, filename, caption, kind);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("SaveNest alive");
  const msg = req.body?.message;
  if (!msg) return res.status(200).json({ ok: true });

  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const text = (msg.text || "").trim();

  if (userId !== ADMIN_ID) {
    await send(chatId, "🔒 𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 is in private test. Launching soon.");
    return res.status(200).json({ ok: true });
  }

  if (text === "/start") {
    await send(chatId, "𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁\n\nSend me a post link from any locked channel your second account is inside.\n\nExample:\nhttps://t.me/channelname/123\nhttps://t.me/c/1234567890/456");
    return res.status(200).json({ ok: true });
  }

  const link = parseLink(text);
  if (!link) {
    await send(chatId, "Send a valid Telegram post link.");
    return res.status(200).json({ ok: true });
  }

  let client;
  try {
    await send(chatId, "⏳ Fetching post...");
    client = new TelegramClient(new StringSession(SESSION_STRING), API_ID, API_HASH, { connectionRetries: 3 });
    await client.connect();

    let entity;
    if (link.type === "public") {
      entity = await client.getEntity(link.username);
      try { await client.invoke(new Api.channels.JoinChannel({ channel: entity })); } catch(e) {}
    } else {
      entity = await client.getEntity(new Api.PeerChannel({ channelId: bigInt(link.channelId) }));
    }

    const messages = await client.getMessages(entity, { ids: [link.msgId] });
    const target = messages?.[0];
    if (!target || target.className === "MessageEmpty") throw new Error("Post not found. Your second account may not be in that channel, or post was deleted.");

    // album support
    if (target.groupedId) {
      const ids = [];
      for (let i = link.msgId - 10; i <= link.msgId + 10; i++) if (i > 0) ids.push(i);
      const around = await client.getMessages(entity, { ids });
      const album = around.filter(m => m && m.groupedId && String(m.groupedId) === String(target.groupedId));
      album.sort((a,b) => a.id - b.id);
      for (const item of album) await deliver(client, chatId, item);
    } else {
      await deliver(client, chatId, target);
    }

    await send(chatId, "✅ Done");
  } catch (e) {
    console.error(e);
    await send(chatId, "❌ " + e.message);
  } finally {
    try { if (client) await client.disconnect(); } catch(e) {}
  }

  return res.status(200).json({ ok: true });
};
