const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const crypto = require("crypto");

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = Number(process.env.ADMIN_ID || 6477524671);
const API_ID = Number(process.env.API_ID);
const API_HASH = process.env.API_HASH;
const SAVER_SESSION = process.env.SESSION_STRING;
const DB_CHANNEL_ID = String(process.env.DB_CHANNEL_ID || "").replace("-100", "");
const FREE_UNTIL = new Date(process.env.FREE_UNTIL || "2027-01-03T23:59:59Z").getTime();
const SUPPORT_URL = "https://t.me/anointedhubbot?start=_tgr_af17IfAxOTk0";

// FORCE JOIN CHANNELS
const FORCE_CHANNELS = [
  { name: "Anointed Hub Bots", username: "anointedhubbots", url: "https://t.me/anointedhubbots" },
  { name: "Home of Social Backup", username: "homeofsocialbackup", url: "https://t.me/homeofsocialbackup" },
  { name: "Home of Social Exclusive Tools", username: "Homeofsocialexclusivetools", url: "https://t.me/Homeofsocialexclusivetools" },
];

// OPAY DETAILS
const BANK = "OPay";
const ACCOUNT_NAME = "ANOINTED IFECHIDERE ACHILEFU";
const ACCOUNT_NUMBER = "6495685019";
const MASKED_NUMBER = "649****019";
const PREMIUM_PRICE = "₦3,000";
const LINE = "━━━━━━━━━━━━━━━━";
const MAX_SIZE = 49 * 1024 * 1024;

let cachedDbEntity = null;
let cachedSaverClient = null;
const dbCache = new Map();

const KEY = crypto.createHash("sha256").update(process.env.ENCRYPTION_KEY || "change-me").digest();
function encrypt(t) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", KEY, iv);
  const e = Buffer.concat([c.update(t, "utf8"), c.final()]);
  return iv.toString("base64") + ":" + c.getAuthTag().toString("base64") + ":" + e.toString("base64");
}
function decrypt(d) {
  const [iv, tag, enc] = d.split(":").map(x => Buffer.from(x, "base64"));
  const dc = crypto.createDecipheriv("aes-256-gcm", KEY, iv);
  dc.setAuthTag(tag);
  return Buffer.concat([dc.update(enc), dc.final()]).toString("utf8");
}

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return r.json();
}
const send = (chat_id, text, extra = {}) =>
  tg("sendMessage", { chat_id, text, parse_mode: "HTML", ...extra });

const edit = (chat_id, message_id, text, extra = {}) =>
  tg("editMessageText", { chat_id, message_id, text, parse_mode: "HTML", ...extra });

async function adminError(where, e) {
  try {
    await send(ADMIN_ID, `⚠️ <b>SaveNest Error</b>\n${LINE}\nWhere: ${where}\n${String(e.message || e).slice(0, 800)}`);
  } catch (_) {}
}

// COLORED BUTTONS: style: primary (blue), success (green), danger (red)
const forceJoinKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [{ text: "📢 Channel 1", url: FORCE_CHANNELS[0].url, style: "primary" }],
      [{ text: "📢 Channel 2", url: FORCE_CHANNELS[1].url, style: "primary" }],
      [{ text: "📢 Channel 3", url: FORCE_CHANNELS[2].url, style: "primary" }],
      [{ text: "✅ I Have Joined", callback_data: "check_join", style: "success" }],
    ]
  }
};

const mainKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [
        { text: "📥 Save Media", callback_data: "help", style: "primary" },
        { text: "💎 Premium", callback_data: "premium", style: "success" }
      ],
      [
        { text: "🔐 Connect", callback_data: "connect", style: "primary" },
        { text: "📜 Terms", callback_data: "terms", style: "primary" }
      ],
      [{ text: "🆘 Support", url: SUPPORT_URL, style: "danger" }],
    ]
  }
};

const backKeyboard = {
  reply_markup: {
    inline_keyboard: [[{ text: "⬅️ Back", callback_data: "back", style: "primary" }]]
  }
};

const termsKeyboard = {
  reply_markup: {
    inline_keyboard: [[
      { text: "✅ I Agree", callback_data: "agree", style: "success" },
      { text: "❌ No", callback_data: "disagree", style: "danger" }
    ]]
  }
};

const FORCE_JOIN_TEXT = `🔐 <b>Join Channels to Continue</b>
${LINE}
To use SaveNest, you must join
all 3 channels below first:

1. ${FORCE_CHANNELS[0].name}
2. ${FORCE_CHANNELS[1].name}
3. ${FORCE_CHANNELS[2].name}

Join all channels, then tap
<b>✅ I Have Joined</b>.
${LINE}`;

const TERMS = `𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 𝗧𝗲𝗿𝗺𝘀 𝗮𝗻𝗱 𝗣𝗼𝗹𝗶𝗰𝗶𝗲𝘀
${LINE}
Smart Telegram media saver service.
By using this service, you agree
to these terms and policies.

<b>1. Service</b>
Save media from post links you
provide and have access to.
Some links may fail if post is
deleted, restricted, or too large.

<b>2. Your Responsibility</b>
Only save content for lawful
personal use. Respect copyright
and owner rights. No fraud, spam,
resale, or illegal use.

<b>3. Connected Account</b>
Connecting your account is optional.
Your session is encrypted before
storage. Never share your OTP
with anybody. Support will never
ask for your OTP or password.
Disconnect anytime: /disconnect

Telegram may limit accounts that
act excessively. You accept
this risk when you connect.

<b>4. Free and Premium</b>
Free access until 3 January 2027.
Premium: ₦3,000 for 1 week.
Premium is for one user only.
Sharing premium may lead to ban.

<b>5. Payment and Refund</b>
Confirm account name before transfer.
Premium starts after admin approval.
Used premium is non-refundable.
Fake payment claim will lead to ban.

<b>6. Privacy</b>
We store your user ID, premium
expiry date, and encrypted session
if you connect your account.
We do not sell user data.

<b>7. Limits</b>
Files above 49MB cannot be sent.
Service may pause for maintenance,
updates, or Telegram changes.

<b>8. Abuse</b>
Flooding the bot, using many
accounts, or attempting to hack
the service may lead to ban.

<b>9. Support</b>
Contact support with your user ID
and screenshot of the issue.
Do not send OTP or password.
${LINE}
Tap I Agree to continue.`;

async function openClient(session) {
  const c = new TelegramClient(new StringSession(session), API_ID, API_HASH, {
    connectionRetries: 2,
    useWSS: false,
    autoReconnect: false,
    maxConcurrentRequests: 10
  });
  await c.connect();
  return c;
}

async function getSaverClient() {
  if (cachedSaverClient && cachedSaverClient.connected) return cachedSaverClient;
  cachedSaverClient = await openClient(SAVER_SESSION);
  return cachedSaverClient;
}

async function getDbEntity(client) {
  if (cachedDbEntity) return cachedDbEntity;
  const dialogs = await client.getDialogs({ limit: 100 });
  const found = dialogs.find(d =>
    String(d.id) === "-100" + DB_CHANNEL_ID ||
    String(d.id).replace("-100", "") === DB_CHANNEL_ID ||
    String(d.entity?.id) === DB_CHANNEL_ID ||
    String(d.entity?.id).replace("-100", "") === DB_CHANNEL_ID
  );
  if (!found) throw new Error("DB channel not found. DB_CHANNEL_ID=" + DB_CHANNEL_ID);
  cachedDbEntity = found.entity;
  return cachedDbEntity;
}

async function dbGet(key) {
  if (dbCache.has(key)) return dbCache.get(key);
  const client = await getSaverClient();
  const entity = await getDbEntity(client);
  const msgs = await client.getMessages(entity, { limit: 150 });
  const sorted = [...msgs].sort((a, b) => b.id - a.id);
  for (const m of sorted) {
    if (m?.message?.startsWith("KEY:" + key + "\n")) {
      const val = m.message.slice(("KEY:" + key + "\n").length);
      const result = val === "DELETED" ? null : val;
      if (result) dbCache.set(key, result);
      return result;
    }
  }
  return null;
}

async function dbSet(key, value) {
  dbCache.set(key, value === "DELETED" ? null : value);
  const client = await getSaverClient();
  const entity = await getDbEntity(client);
  await client.sendMessage(entity, { message: "KEY:" + key + "\n" + value });
  return true;
}

const dbDel = (key) => dbSet(key, "DELETED");

async function checkForceJoin(userId) {
  if (userId === ADMIN_ID) return true;
  for (const ch of FORCE_CHANNELS) {
    try {
      const res = await tg("getChatMember", { chat_id: "@" + ch.username, user_id: userId });
      if (!res.ok) return false;
      const status = res.result?.status;
      if (!["member", "administrator", "creator"].includes(status)) return false;
    } catch (_) {
      return false;
    }
  }
  return true;
}

async function isPremium(userId) {
  if (userId === ADMIN_ID || Date.now() < FREE_UNTIL) return true;
  const exp = await dbGet("premium:" + userId);
  return exp && Number(exp) > Date.now();
}
const freeDaysLeft = () => Math.max(0, Math.ceil((FREE_UNTIL - Date.now()) / 86400000));

function parseLinks(text) {
  const links = [];
  const regex = /t\.me\/(?:c\/(\d+)|([A-Za-z0-9_]{4,}))\/(\d+)/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    if (m[1]) links.push({ type: "private", channelId: m[1], msgId: Number(m[3]) });
    else if (m[2]) links.push({ type: "public", username: m[2], msgId: Number(m[3]) });
  }
  return links;
}

async function sendFile(chatId, buffer, filename, caption, kind) {
  const map = {
    photo: ["sendPhoto", "photo"],
    video: ["sendVideo", "video"],
    audio: ["sendAudio", "audio"],
    voice: ["sendVoice", "voice"],
    document: ["sendDocument", "document"]
  };
  const [method, field] = map[kind] || map.document;
  const form = new FormData();
  form.append("chat_id", String(chatId));
  if (caption) form.append("caption", caption.slice(0, 1024));
  form.append(field, new Blob([buffer]), filename);
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { method: "POST", body: form });
  const j = await r.json();
  if (!j.ok) throw new Error("Could not send file. It may be too big.");
}

function getMediaSize(msg) {
  if (msg.document?.size) return Number(msg.document.size);
  if (msg.video?.size) return Number(msg.video.size);
  if (msg.audio?.size) return Number(msg.audio.size);
  if (msg.voice?.size) return Number(msg.voice.size);
  if (msg.photo?.sizes?.length) {
    const largest = msg.photo.sizes[msg.photo.sizes.length - 1];
    if (largest?.size) return Number(largest.size);
  }
  return 0;
}

async function deliver(client, chatId, msg) {
  const caption = msg.message || "";
  if (!msg.media) {
    if (caption) await send(chatId, caption.replace(/</g, "&lt;"));
    return;
  }

  const preSize = getMediaSize(msg);
  if (preSize > MAX_SIZE) {
    const mb = (preSize / (1024 * 1024)).toFixed(1);
    throw new Error(`File is ${mb}MB — exceeds 49MB limit.`);
  }

  const buffer = await client.downloadMedia(msg, {});
  if (!buffer?.length) throw new Error("Could not download this media.");
  if (buffer.length > MAX_SIZE) {
    const mb = (buffer.length / (1024 * 1024)).toFixed(1);
    throw new Error(`File is ${mb}MB — exceeds 49MB limit.`);
  }

  let kind = "document", filename = "file";
  if (msg.photo) { kind = "photo"; filename = "photo.jpg"; }
  else if (msg.video) { kind = "video"; filename = "video.mp4"; }
  else if (msg.voice) { kind = "voice"; filename = "voice.ogg"; }
  else if (msg.audio) { kind = "audio"; filename = "audio.mp3"; }
  else if (msg.document) {
    filename = msg.document.attributes?.find(a => a.fileName)?.fileName || "document";
    const mime = msg.document.mimeType || "";
    if (mime.startsWith("video/")) kind = "video";
    else if (mime.startsWith("image/")) kind = "photo";
    else if (mime.startsWith("audio/")) kind = "audio";
  }
  await sendFile(chatId, buffer, filename, caption, kind);
}

async function fetchAndDeliverWithClient(client, chatId, link) {
  let entity;
  if (link.type === "public") {
    entity = await client.getEntity(link.username);
    try { await client.invoke(new Api.channels.JoinChannel({ channel: entity })); } catch (e) {}
  } else {
    const dialogs = await client.getDialogs({ limit: 100 });
    const found = dialogs.find(d =>
      String(d.id) === "-100" + link.channelId ||
      String(d.id).replace("-100", "") === link.channelId ||
      String(d.entity?.id) === link.channelId ||
      String(d.entity?.id).replace("-100", "") === link.channelId
    );
    if (!found) throw new Error("NOT_IN_CHANNEL");
    entity = found.entity;
  }
  const messages = await client.getMessages(entity, { ids: [link.msgId] });
  const target = messages?.[0];
  if (!target || target.className === "MessageEmpty") throw new Error("Post not found or deleted.");

  if (target.groupedId) {
    const ids = [];
    for (let i = link.msgId - 10; i <= link.msgId + 10; i++) if (i > 0) ids.push(i);
    const around = await client.getMessages(entity, { ids });
    const album = around
      .filter(m => m?.groupedId && String(m.groupedId) === String(target.groupedId))
      .sort((a, b) => a.id - b.id);

    let skipped = 0;
    for (const item of album) {
      try {
        await deliver(client, chatId, item);
      } catch (e) {
        if (String(e.message).includes("exceeds 49MB")) { skipped++; continue; }
        throw e;
      }
    }
    if (skipped > 0) await send(chatId, `⚠️ Skipped ${skipped} file(s) over 49MB.`);
  } else {
    await deliver(client, chatId, target);
  }
}

async function downloadLinksForUser(userId, chatId, links) {
  const loading = await send(chatId, `📥 <b>Downloading ${links.length > 1 ? links.length + " items" : "Media"}</b>\n▰▰▰▱▱`);
  const loadingId = loading.result?.message_id;
  try {
    const userSessionEnc = await dbGet("session:" + userId);
    const hasPrivateLink = links.some(l => l.type === "private");

    if (hasPrivateLink && !userSessionEnc) {
      if (loadingId) await tg("deleteMessage", { chat_id: chatId, message_id: loadingId });
      await dbSet("pending:" + userId, JSON.stringify(links));
      await send(chatId, `🔒 <b>Private Channel Link</b>\n${LINE}\nConnect your account to download.`, {
        reply_markup: { inline_keyboard: [[{ text: "🔐 Connect My Account", callback_data: "connect", style: "primary" }]] }
      });
      return;
    }

    let client;
    if (userSessionEnc) client = await openClient(decrypt(userSessionEnc));
    else client = await getSaverClient();

    try {
      for (const link of links) {
        try {
          await fetchAndDeliverWithClient(client, chatId, link);
        } catch (e) {
          if (e.message === "NOT_IN_CHANNEL" && userSessionEnc) {
            const fallback = await getSaverClient();
            await fetchAndDeliverWithClient(fallback, chatId, link);
          } else {
            throw e;
          }
        }
      }
    } finally {
      if (userSessionEnc) { try { await client.disconnect(); } catch (e) {} }
    }
  } catch (e) {
    if (e.message === "NOT_IN_CHANNEL") {
      await send(chatId, `❌ <b>Access Required</b>\n${LINE}\nConnect your account,\nthen send the link again.`, {
        reply_markup: {
          inline_keyboard: [
            [{ text: "🔐 Connect My Account", callback_data: "connect", style: "primary" }],
            [{ text: "🆘 Contact Support", url: SUPPORT_URL, style: "danger" }]
          ]
        }
      });
    } else {
      await adminError("download user " + userId, e);
      await send(chatId, "❌ " + e.message);
    }
  } finally {
    if (loadingId) await tg("deleteMessage", { chat_id: chatId, message_id: loadingId });
  }
}

function dashboardText() {
  return `𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 𝗦𝘆𝘀𝘁𝗲𝗺
${LINE}
● System Online
● ${Date.now() < FREE_UNTIL ? `Free Access: ${freeDaysLeft()} days left` : "Premium System Active"}
● Smart Media Saver

Paste a Telegram post link below.
System will handle the rest.
${LINE}`;
}

function premiumPage(status) {
  return {
    text: `💎 <b>𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 Premium</b>\n${LINE}\nYour Plan: <b>${status}</b>\n\n${PREMIUM_PRICE} / 1 Week Access\n\nBank: <b>${BANK}</b>\nAccount Name: <b>${ACCOUNT_NAME}</b>\nAccount Number: <b>${MASKED_NUMBER}</b>\n${LINE}\nConfirm account name before transfer.`,
    extra: {
      reply_markup: {
        inline_keyboard: [
          [{ text: "📋 Copy Account Number", copy_text: { text: ACCOUNT_NUMBER }, style: "primary" }],
          [{ text: "📋 Copy Account Name", copy_text: { text: ACCOUNT_NAME }, style: "primary" }],
          [{ text: `✅ I Paid ${PREMIUM_PRICE} - 1 Week`, callback_data: "paid:7", style: "success" }],
        ]
      }
    }
  };
}

async function sendFreshOTP(chatId, userId, phone) {
  const client = await openClient("");
  const result = await client.sendCode({ apiId: API_ID, apiHash: API_HASH }, phone);
  await dbSet("login:" + userId, JSON.stringify({
    step: "otp",
    phone,
    phoneCodeHash: result.phoneCodeHash,
    tempSession: client.session.save(),
    t: Date.now()
  }));
  await client.disconnect();
  await send(chatId, "📩 <b>New OTP Sent</b>\n▰▰▰▰▱\n\nCheck your Telegram app.\nSend the code here now within 2 minutes:");
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("SaveNest alive");
  try {
    if (req.body?.callback_query) {
      const q = req.body.callback_query, chatId = q.message.chat.id, messageId = q.message.message_id, userId = q.from.id, data = q.data;
      await tg("answerCallbackQuery", { callback_query_id: q.id });

      if (data !== "check_join") {
        const joined = await checkForceJoin(userId);
        if (!joined) {
          await edit(chatId, messageId, FORCE_JOIN_TEXT, forceJoinKeyboard);
          return res.status(200).json({ ok: true });
        }
      }

      if (data === "check_join") {
        const joined = await checkForceJoin(userId);
        if (!joined) await edit(chatId, messageId, `❌ <b>Not Joined Yet</b>\n${LINE}\nPlease join all 3 channels and tap again.`, forceJoinKeyboard);
        else await edit(chatId, messageId, dashboardText(), mainKeyboard);
      }
      else if (data === "back") await edit(chatId, messageId, dashboardText(), mainKeyboard);
      else if (data.startsWith("approve:") && userId === ADMIN_ID) {
        const [, uid, days] = data.split(":");
        await dbSet("premium:" + uid, String(Date.now() + Number(days) * 86400000));
        await send(chatId, `✅ Approved ${uid} for ${days} days`);
        await send(Number(uid), `🎉 <b>Premium Activated</b>\n${LINE}\n${days} days unlimited access.\nPaste a post link to continue.`);
      }
      else if (data === "help") await edit(chatId, messageId, `📥 <b>Save Media Guide</b>\n${LINE}\n1. Open Telegram post\n2. Tap post and copy link\n3. Paste the link here\n\nSystem detects media automatically.\n${LINE}`, backKeyboard);
      else if (data === "terms") await edit(chatId, messageId, TERMS, termsKeyboard);
      else if (data === "agree") {
        await dbSet("agree:" + userId, "yes");
        await dbSet("login:" + userId, JSON.stringify({ step: "phone", t: Date.now() }));
        await edit(chatId, messageId, `✅ <b>Terms Accepted</b>\n▰▰▱▱▱\n${LINE}\nSend your phone number:\n<code>+2348012345678</code>`);
      }
      else if (data === "disagree") await edit(chatId, messageId, "❌ Agree to terms first to connect.", backKeyboard);
      else if (data === "premium" || data === "buy") {
        const status = userId === ADMIN_ID ? "Admin Unlimited" : Date.now() < FREE_UNTIL ? `Free Access ${freeDaysLeft()} days` : "Premium Required";
        const page = premiumPage(status);
        await edit(chatId, messageId, page.text, page.extra);
      }
      else if (data.startsWith("paid:")) {
        const days = data.split(":")[1];
        await send(ADMIN_ID, `💰 <b>Payment Claim</b>\n${LINE}\n${q.from.first_name || ""} @${q.from.username || "none"}\nUser ID: <code>${userId}</code>\nPlan: ${days} days access\n\nCheck OPay before approving.`, {
          reply_markup: { inline_keyboard: [[{ text: "✅ Approve Payment", callback_data: `approve:${userId}:${days}`, style: "success" }]] }
        });
        await edit(chatId, messageId, "✅ Sent for confirmation.\nYou will get a message once approved.");
      }
      else if (data === "connect") {
        const agreed = await dbGet("agree:" + userId);
        if (!agreed) await edit(chatId, messageId, TERMS, termsKeyboard);
        else {
          await dbSet("login:" + userId, JSON.stringify({ step: "phone", t: Date.now() }));
          await edit(chatId, messageId, `🔐 <b>Secure Login System</b>\n▰▰▱▱▱\n${LINE}\nSend your phone number:\n<code>+2348012345678</code>`);
        }
      }
      else if (data === "disconnect") {
        await dbDel("session:" + userId);
        await dbDel("login:" + userId);
        await edit(chatId, messageId, "🚪 Account disconnected.\nSession deleted successfully.");
      }
      return res.status(200).json({ ok: true });
    }

    const msg = req.body?.message;
    if (!msg) return res.status(200).json({ ok: true });
    const chatId = msg.chat.id, userId = msg.from.id, text = (msg.text || "").trim();
    const links = parseLinks(text);
    const hasLink = links.length > 0;

    if (text !== "/start") {
      const joined = await checkForceJoin(userId);
      if (!joined) {
        await send(chatId, FORCE_JOIN_TEXT, forceJoinKeyboard);
        return res.status(200).json({ ok: true });
      }
    }

    if (text === "/start") {
      await tg("setMyCommands", {
        commands: [
          { command: "start", description: "Start SaveNest" },
          { command: "help", description: "How to save media" },
          { command: "connect", description: "Connect my account" },
          { command: "disconnect", description: "Disconnect account" },
          { command: "premium", description: "Check my plan" },
          { command: "buy", description: "Buy premium" },
          { command: "terms", description: "Terms and policies" },
        ]
      });
      const joined = await checkForceJoin(userId);
      if (!joined) await send(chatId, FORCE_JOIN_TEXT, forceJoinKeyboard);
      else await send(chatId, dashboardText(), mainKeyboard);
      return res.status(200).json({ ok: true });
    }

    if (text === "/testdb" && userId === ADMIN_ID) {
      let out = `🛠 <b>System Test</b>\n${LINE}\nBOT_TOKEN: ${BOT_TOKEN ? "✅" : "❌"}\nAPI_ID: ${API_ID ? "✅" : "❌"}\nSESSION: ${SAVER_SESSION ? "✅" : "❌"}\nDB_ID: ${DB_CHANNEL_ID || "❌"}\n`;
      try {
        const client = await getSaverClient();
        out += `Saver Login: ✅\n`;
        const me = await client.getMe();
        out += `Saver: @${me.username || me.id}\n`;
        const entity = await getDbEntity(client);
        out += `DB Channel: ✅\n`;
        await client.sendMessage(entity, { message: "KEY:test:" + Date.now() + "\nok" });
        out += `DB Write: ✅\n`;
      } catch (e) {
        out += `❌ ${String(e.message).slice(0, 300)}\n`;
      }
      await send(chatId, out);
      return res.status(200).json({ ok: true });
    }

    if (text === "/terms") { await send(chatId, TERMS, termsKeyboard); return res.status(200).json({ ok: true }); }
    if (text === "/help") {
      await send(chatId, `📥 <b>Save Media Guide</b>\n${LINE}\nCopy Telegram post link\nand paste it here.\n${LINE}`, backKeyboard);
      return res.status(200).json({ ok: true });
    }
    if (text === "/disconnect") {
      await dbDel("session:" + userId);
      await send(chatId, "🚪 Account disconnected.");
      return res.status(200).json({ ok: true });
    }
    if (text === "/connect") {
      const agreed = await dbGet("agree:" + userId);
      if (!agreed) await send(chatId, TERMS, termsKeyboard);
      else {
        await dbSet("login:" + userId, JSON.stringify({ step: "phone", t: Date.now() }));
        await send(chatId, `🔐 <b>Secure Login System</b>\n▰▰▱▱▱\n${LINE}\nSend your phone number:\n<code>+2348012345678</code>`);
      }
      return res.status(200).json({ ok: true });
    }
    if (text === "/premium" || text === "/buy") {
      const status = userId === ADMIN_ID ? "Admin Unlimited" : Date.now() < FREE_UNTIL ? `Free Access ${freeDaysLeft()} days` : "Premium Required";
      const page = premiumPage(status);
      await send(chatId, page.text, page.extra);
      return res.status(200).json({ ok: true });
    }

    const loginRaw = await dbGet("login:" + userId);
    if (loginRaw && !hasLink) {
      const login = JSON.parse(loginRaw);
      if (Date.now() - login.t > 600000) {
        await dbDel("login:" + userId);
        await send(chatId, "⏰ Login expired. Send /connect again.");
        return res.status(200).json({ ok: true });
      }
      if (login.step === "phone") {
        const cleanPhone = text.replace(/\s+/g, "");
        if (!cleanPhone.startsWith("+") || cleanPhone.replace(/\D/g, "").length < 10) {
          await send(chatId, "❌ Send full phone number like:\n<code>+2348012345678</code>");
          return res.status(200).json({ ok: true });
        }
        await sendFreshOTP(chatId, userId, cleanPhone);
        return res.status(200).json({ ok: true });
      }
      if (login.step === "otp") {
        const client = await openClient(login.tempSession);
        try {
          await client.invoke(new Api.auth.SignIn({
            phoneNumber: login.phone,
            phoneCodeHash: login.phoneCodeHash,
            phoneCode: text.replace(/\D/g, "")
          }));
          await dbSet("session:" + userId, encrypt(client.session.save()));
          await dbDel("login:" + userId);
          await tg("deleteMessage", { chat_id: chatId, message_id: msg.message_id });
          await send(chatId, `🎉 <b>Account Connected</b>\n▰▰▰▰▰\n${LINE}\nSystem Ready. Paste post link.`);
          await client.disconnect();

          const pendingRaw = await dbGet("pending:" + userId);
          if (pendingRaw) {
            await dbDel("pending:" + userId);
            const pendingLinks = JSON.parse(pendingRaw);
            await downloadLinksForUser(userId, chatId, pendingLinks);
          }
        } catch (e) {
          const err = String(e.message || e);
          if (err.includes("SESSION_PASSWORD_NEEDED")) {
            login.step = "password";
            login.tempSession = client.session.save();
            login.t = Date.now();
            await dbSet("login:" + userId, JSON.stringify(login));
            await send(chatId, "🔑 Send 2FA like this:\n<code>/pass yourpassword</code>");
          } else if (err.includes("PHONE_CODE_EXPIRED") || err.includes("PHONE_CODE_INVALID")) {
            await client.disconnect();
            await send(chatId, "⚠️ Code expired or invalid. Sending a fresh code...");
            await sendFreshOTP(chatId, userId, login.phone);
            return res.status(200).json({ ok: true });
          } else {
            await send(chatId, "❌ " + err);
          }
          try { await client.disconnect(); } catch (_) {}
        }
        return res.status(200).json({ ok: true });
      }
      if (login.step === "password") {
        const pass = text.replace("/pass ", "");
        const client = await openClient(login.tempSession);
        try {
          await client.signInWithPassword(
            { apiId: API_ID, apiHash: API_HASH },
            { password: async () => pass, onError: e => { throw e; } }
          );
          await dbSet("session:" + userId, encrypt(client.session.save()));
          await dbDel("login:" + userId);
          await tg("deleteMessage", { chat_id: chatId, message_id: msg.message_id });
          await send(chatId, `🎉 <b>Account Connected</b>\n▰▰▰▰▰\n${LINE}\nSystem Ready. Paste post link.`);
          await client.disconnect();

          const pendingRaw = await dbGet("pending:" + userId);
          if (pendingRaw) {
            await dbDel("pending:" + userId);
            const pendingLinks = JSON.parse(pendingRaw);
            await downloadLinksForUser(userId, chatId, pendingLinks);
          }
        } catch (e) {
          await send(chatId, "❌ " + String(e.message || e));
          try { await client.disconnect(); } catch (_) {}
        }
        return res.status(200).json({ ok: true });
      }
    }

    if (!hasLink) {
      await send(chatId, "Paste a Telegram post link.");
      return res.status(200).json({ ok: true });
    }

    if (!(await isPremium(userId))) {
      await send(chatId, `🔒 <b>Free Access Ended</b>\n${LINE}\nBuy premium to continue.`, {
        reply_markup: { inline_keyboard: [[{ text: "💎 Buy Premium Access", callback_data: "buy", style: "success" }]] }
      });
      return res.status(200).json({ ok: true });
    }

    await downloadLinksForUser(userId, chatId, links);
  } catch (e) {
    console.error(e);
    await adminError("main", e);
    try {
      const chatId = req.body?.message?.chat?.id;
      if (chatId && chatId !== ADMIN_ID) await send(chatId, "❌ System busy. Try again in 1 minute.");
    } catch (_) {}
  }
  return res.status(200).json({ ok: true });
};
