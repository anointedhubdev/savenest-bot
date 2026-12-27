const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = Number(process.env.ADMIN_ID || 6477524671);

// keep login state in memory - do the steps quickly without long gap
global._login = global._login || null;

async function tg(method, body) {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json();
}
const send = (chat_id, text) => tg("sendMessage", { chat_id, text });

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("SaveNest alive");
  const msg = req.body?.message;
  if (!msg) return res.status(200).json({ ok: true });

  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const text = (msg.text || "").trim();

  if (userId !== ADMIN_ID) {
    await send(chatId, "🔒 Private bot. Coming soon.");
    return res.status(200).json({ ok: true });
  }

  try {
    if (text === "/start" || text === "/gensession") {
      global._login = { step: "api_id" };
      await send(chatId, "𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 Session Generator\n\nSend your API_ID now:");
      return res.status(200).json({ ok: true });
    }

    if (!global._login) {
      await send(chatId, "Send /gensession to start.");
      return res.status(200).json({ ok: true });
    }

    const s = global._login;

    if (s.step === "api_id") {
      s.apiId = Number(text);
      s.step = "api_hash";
      await send(chatId, "Got it. Now send your API_HASH:");
    } 
    else if (s.step === "api_hash") {
      s.apiHash = text;
      s.step = "phone";
      await send(chatId, "Now send phone number of the second account.\nFormat: +2348012345678");
    }
    else if (s.step === "phone") {
      s.phone = text;
      s.client = new TelegramClient(new StringSession(""), s.apiId, s.apiHash, { connectionRetries: 5 });
      await s.client.connect();
      const result = await s.client.sendCode({ apiId: s.apiId, apiHash: s.apiHash }, s.phone);
      s.phoneCodeHash = result.phoneCodeHash;
      s.step = "otp";
      await send(chatId, "OTP sent to that Telegram account.\nSend the code here now. Do it fast:");
    }
    else if (s.step === "otp") {
      s.otp = text;
      try {
        await s.client.invoke(new Api.auth.SignIn({
          phoneNumber: s.phone,
          phoneCodeHash: s.phoneCodeHash,
          phoneCode: s.otp,
        }));
        const session = s.client.session.save();
        await send(chatId, "✅ SESSION GENERATED\n\nCopy everything below and save it. Then delete this message:\n\n" + session);
        await s.client.disconnect();
        global._login = null;
      } catch (e) {
        if (String(e.message).includes("SESSION_PASSWORD_NEEDED")) {
          s.step = "password";
          await send(chatId, "That account has 2FA password.\nSend the password now:");
        } else throw e;
      }
    }
    else if (s.step === "password") {
      await s.client.signInWithPassword(
        { apiId: s.apiId, apiHash: s.apiHash },
        { password: async () => text, onError: (e) => { throw e; } }
      );
      const session = s.client.session.save();
      await send(chatId, "✅ SESSION GENERATED\n\nCopy everything below and save it. Then delete this message:\n\n" + session);
      await s.client.disconnect();
      global._login = null;
    }
  } catch (e) {
    console.error(e);
    await send(chatId, "❌ Error: " + e.message + "\n\nSend /gensession to try again.");
    global._login = null;
  }

  return res.status(200).json({ ok: true });
};
