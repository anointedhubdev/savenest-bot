const { TelegramClient, Api } = require("telegram");
const { StringSession } = require("telegram/sessions");
const crypto = require("crypto");

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = Number(process.env.ADMIN_ID || 6477524671);
const API_ID = Number(process.env.API_ID);
const API_HASH = process.env.API_HASH;
const SAVER_SESSION = process.env.SESSION_STRING;
const DB_CHANNEL_ID = String(process.env.DB_CHANNEL_ID || "").replace("-100","");
const FREE_UNTIL = new Date(process.env.FREE_UNTIL || "2027-01-03T23:59:59Z").getTime();
const SUPPORT_URL = "https://t.me/anointedhubbot?start=_tgr_af17IfAxOTk0";
const BANK = " OPay";
const ACCOUNT_NAME = "ANOINTED IFECHIDERE ACHILEFU";
const ACCOUNT_NUMBER = "6495685019";
const MASKED_NUMBER = "649****019";
const LINE = "━━━━━━━━━━";

const KEY = crypto.createHash("sha256").update(process.env.ENCRYPTION_KEY || "change-me").digest();
function encrypt(t){const iv=crypto.randomBytes(12);const c=crypto.createCipheriv("aes-256-gcm",KEY,iv);const e=Buffer.concat([c.update(t,"utf8"),c.final()]);return iv.toString("base64")+":"+c.getAuthTag().toString("base64")+":"+e.toString("base64");}
function decrypt(d){const [iv,tag,enc]=d.split(":").map(x=>Buffer.from(x,"base64"));const dc=crypto.createDecipheriv("aes-256-gcm",KEY,iv);dc.setAuthTag(tag);return Buffer.concat([dc.update(enc),dc.final()]).toString("utf8");}
const sleep = ms => new Promise(r=>setTimeout(r,ms));

async function tg(method, body){
  const r=await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  return r.json();
}
const send=(chat_id,text,extra={})=>tg("sendMessage",{chat_id,text,parse_mode:"HTML",...extra});
const typing=(chat_id,action="typing")=>tg("sendChatAction",{chat_id,action});
async function adminError(where,e){
  try{await send(ADMIN_ID,`⚠️ <b>SaveNest Error</b>\n${LINE}\nWhere: ${where}\n${String(e.message||e).slice(0,800)}`);}catch(_){}
}
async function animate(chatId, frames){
  const first=await send(chatId,frames[0]);
  const id=first.result?.message_id;
  for(let i=1;i<frames.length;i++){
    await sleep(380);
    if(id) await tg("editMessageText",{chat_id:chatId,message_id:id,text:frames[i],parse_mode:"HTML"});
  }
  return id;
}

// Buttons only where needed
const mainKeyboard={reply_markup:{inline_keyboard:[
  [{text:"📥 Save Media",callback_data:"help"},{text:"💎 Premium",callback_data:"premium"}],
  [{text:"🔐 Connect",callback_data:"connect"},{text:"📜 Terms",callback_data:"terms"}],
  [{text:"🆘 Support",url:SUPPORT_URL}],
]}};
const backKeyboard={reply_markup:{inline_keyboard:[[{text:"⬅️ Back",callback_data:"back"}]]}};
const termsKeyboard={reply_markup:{inline_keyboard:[[{text:"✅ I Agree",callback_data:"agree"},{text:"❌ No",callback_data:"disagree"}]]}};

const TERMS = `𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 𝗧𝗲𝗿𝗺𝘀
${LINE}
Smart Telegram media saver.
By using this service,
you agree to these terms.

<b>1. Service</b>
Save media from post links
you provide and can access.
Some links may fail if post
is deleted or too large.

<b>2. Your Responsibility</b>
Only save content for lawful
personal use. Respect copyright
and owner rights. No fraud,
spam, resale, or illegal use.

<b>3. Connected Account</b>
Connecting is optional.
Session is encrypted.
Never share OTP with anybody.
Support will never ask OTP.
Disconnect anytime: /disconnect

Telegram may limit accounts
that act excessively.
You accept this risk.

<b>4. Free and Premium</b>
Free until 3 Jan 2027.
Premium: ₦1,000 / week
Premium: ₦2,000 / month
One user only. No sharing.

<b>5. Payment</b>
Confirm account name first.
Premium starts after approval.
Used premium is non-refundable.
Fake payment claim = ban.

<b>6. Privacy</b>
We store user ID, premium date,
and encrypted session if connected.
We do not sell user data.

<b>7. Limits</b>
Files above 49MB cannot send.
Service may pause for updates
or Telegram changes.

<b>8. Abuse</b>
Flooding, many accounts,
or hacking attempt may lead
to permanent ban.

<b>9. Support</b>
Send user ID and screenshot.
Do not send OTP or password.
${LINE}
Tap I Agree to continue.`;

async function openClient(session){
  const c=new TelegramClient(new StringSession(session),API_ID,API_HASH,{connectionRetries:3});
  await c.connect(); return c;
}
async function getDbEntity(client){
  const dialogs=await client.getDialogs({limit:300});
  const found=dialogs.find(d=>String(d.id)==="-100"+DB_CHANNEL_ID||String(d.entity?.id)===DB_CHANNEL_ID);
  if(!found) throw new Error("DB channel not found. DB_CHANNEL_ID="+DB_CHANNEL_ID+" Check ID and saver admin in SaveNest DB.");
  return found.entity;
}
async function dbGet(key){
  const client=await openClient(SAVER_SESSION);
  try{
    const entity=await getDbEntity(client);
    const msgs=await client.getMessages(entity,{search:"KEY:"+key,limit:5});
    for(const m of msgs){
      if(m?.message?.startsWith("KEY:"+key+"\n")){
        const val=m.message.slice(("KEY:"+key+"\n").length);
        return val==="DELETED"?null:val;
      }
    }
    return null;
  }finally{try{await client.disconnect();}catch(e){}}
}
async function dbSet(key,value){
  const client=await openClient(SAVER_SESSION);
  try{
    const entity=await getDbEntity(client);
    await client.sendMessage(entity,{message:"KEY:"+key+"\n"+value});
  }finally{try{await client.disconnect();}catch(e){}}
}
const dbDel=(key)=>dbSet(key,"DELETED");

async function isPremium(userId){
  if(userId===ADMIN_ID||Date.now()<FREE_UNTIL) return true;
  const exp=await dbGet("premium:"+userId);
  return exp&&Number(exp)>Date.now();
}
const freeDaysLeft=()=>Math.max(0,Math.ceil((FREE_UNTIL-Date.now())/86400000));

function parseLink(text){
  let m=text.match(/t\.me\/c\/(\d+)\/(\d+)/);
  if(m) return{type:"private",channelId:m[1],msgId:Number(m[2])};
  m=text.match(/t\.me\/([A-Za-z0-9_]{4,})\/(\d+)/);
  if(m) return{type:"public",username:m[1],msgId:Number(m[2])};
  return null;
}

async function sendFile(chatId,buffer,filename,caption,kind){
  await typing(chatId, kind==="video"?"upload_video":kind==="photo"?"upload_photo":"upload_document");
  const map={photo:["sendPhoto","photo"],video:["sendVideo","video"],audio:["sendAudio","audio"],voice:["sendVoice","voice"],document:["sendDocument","document"]};
  const[method,field]=map[kind]||map.document;
  const form=new FormData();
  form.append("chat_id",String(chatId));
  if(caption) form.append("caption",caption.slice(0,1024));
  form.append(field,new Blob([buffer]),filename);
  const r=await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`,{method:"POST",body:form});
  const j=await r.json(); if(!j.ok) throw new Error("Could not send file. It may be too big.");
}
async function deliver(client,chatId,msg){
  const caption=msg.message||"";
  if(!msg.media){if(caption)await send(chatId,caption.replace(/</g,"&lt;"));return;}
  const buffer=await client.downloadMedia(msg,{});
  if(!buffer?.length) throw new Error("Could not download this media.");
  if(buffer.length>49*1024*1024) throw new Error("File bigger than 49MB.");
  let kind="document",filename="file";
  if(msg.photo){kind="photo";filename="photo.jpg";}
  else if(msg.video){kind="video";filename="video.mp4";}
  else if(msg.voice){kind="voice";filename="voice.ogg";}
  else if(msg.audio){kind="audio";filename="audio.mp3";}
  else if(msg.document){
    filename=msg.document.attributes?.find(a=>a.fileName)?.fileName||"document";
    const mime=msg.document.mimeType||"";
    if(mime.startsWith("video/"))kind="video";
    else if(mime.startsWith("image/"))kind="photo";
    else if(mime.startsWith("audio/"))kind="audio";
  }
  await sendFile(chatId,buffer,filename,caption,kind);
}
async function fetchAndDeliver(session,chatId,link){
  const client=await openClient(session);
  try{
    let entity;
    if(link.type==="public"){
      entity=await client.getEntity(link.username);
      try{await client.invoke(new Api.channels.JoinChannel({channel:entity}));}catch(e){}
    }else{
      const dialogs=await client.getDialogs({limit:300});
      const found=dialogs.find(d=>String(d.id)==="-100"+link.channelId||String(d.entity?.id)===link.channelId);
      if(!found) throw new Error("NOT_IN_CHANNEL");
      entity=found.entity;
    }
    const messages=await client.getMessages(entity,{ids:[link.msgId]});
    const target=messages?.[0];
    if(!target||target.className==="MessageEmpty") throw new Error("Post not found or deleted.");
    if(target.groupedId){
      const ids=[];for(let i=link.msgId-10;i<=link.msgId+10;i++)if(i>0)ids.push(i);
      const around=await client.getMessages(entity,{ids});
      const album=around.filter(m=>m?.groupedId&&String(m.groupedId)===String(target.groupedId)).sort((a,b)=>a.id-b.id);
      for(const item of album) await deliver(client,chatId,item);
    }else await deliver(client,chatId,target);
  }finally{try{await client.disconnect();}catch(e){}}
}

function dashboardText(){
  return `𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁\n${LINE}\n● Online\n● ${Date.now()<FREE_UNTIL?`Free: ${freeDaysLeft()} days`:"Premium"}\n● Smart Saver\n\nPaste post link.\n${LINE}`;
}
function premiumPage(status){
  return {
    text:`💎 <b>Premium</b>\n${LINE}\nPlan: <b>${status}</b>\n\n₦1,000 / Week\n₦2,000 / Month\n\nBank: <b>${BANK}</b>\nName: <b>${ACCOUNT_NAME}</b>\nNumber: <b>${MASKED_NUMBER}</b>\n${LINE}\nConfirm name first.`,
    extra:{reply_markup:{inline_keyboard:[
      [{text:"📋 Copy Number",copy_text:{text:ACCOUNT_NUMBER}}],
      [{text:"📋 Copy Name",copy_text:{text:ACCOUNT_NAME}}],
      [{text:"✅ Paid ₦1,000",callback_data:"paid:7"}],
      [{text:"✅ Paid ₦2,000",callback_data:"paid:30"}],
    ]}}
  };
}

module.exports=async(req,res)=>{
  if(req.method!=="POST") return res.status(200).send("SaveNest alive");
  try{
    if(req.body?.callback_query){
      const q=req.body.callback_query,chatId=q.message.chat.id,userId=q.from.id,data=q.data;
      await tg("answerCallbackQuery",{callback_query_id:q.id});
      await typing(chatId);

      if(data==="back") await send(chatId,dashboardText(),mainKeyboard);
      else if(data.startsWith("approve:")&&userId===ADMIN_ID){
        const[,uid,days]=data.split(":");
        await dbSet("premium:"+uid,String(Date.now()+Number(days)*86400000));
        await send(chatId,`✅ Approved ${uid}`);
        await send(Number(uid),`🎉 <b>Premium Active</b>\n${LINE}\n${days} days access.\nPaste post link.`);
      }
      else if(data==="help") await send(chatId,`📥 <b>Save Media</b>\n${LINE}\n1. Open post\n2. Copy link\n3. Paste here\n\nAuto detect media.\n${LINE}`,backKeyboard);
      else if(data==="terms") await send(chatId,TERMS,termsKeyboard);
      else if(data==="agree"){
        await dbSet("agree:"+userId,"yes");
        await send(chatId,`✅ <b>Terms Accepted</b>\n${LINE}\nTap Connect again.`,{reply_markup:{inline_keyboard:[[{text:"🔐 Connect",callback_data:"connect"}]]}});
      }
      else if(data==="disagree") await send(chatId,"❌ Agree first to connect.",backKeyboard);
      else if(data==="premium"||data==="buy"){
        const status=userId===ADMIN_ID?"Admin":Date.now()<FREE_UNTIL?`Free ${freeDaysLeft()} days`:"Premium Required";
        const page=premiumPage(status);
        await send(chatId,page.text,page.extra);
      }
      else if(data.startsWith("paid:")){
        const days=data.split(":")[1];
        await send(ADMIN_ID,`💰 <b>Payment Claim</b>\n${LINE}\n${q.from.first_name||""}\n@${q.from.username||"none"}\nID: <code>${userId}</code>\nPlan: ${days} days`,{reply_markup:{inline_keyboard:[[{text:"✅ Approve",callback_data:`approve:${userId}:${days}`}]]}});
        await send(chatId,"✅ Sent for confirmation.");
      }
      else if(data==="connect"){
        const agreed=await dbGet("agree:"+userId);
        if(!agreed) await send(chatId,TERMS,termsKeyboard);
        else{
          await dbSet("login:"+userId,JSON.stringify({step:"phone",t:Date.now()}));
          await animate(chatId,["🔐 <b>Connecting</b>\n▰▱▱▱▱",`🔐 <b>Secure Login</b>\n▰▰▱▱▱\n${LINE}\nSend phone:\n<code>+2348012345678</code>`]);
        }
      }
      else if(data==="disconnect"){
        await dbDel("session:"+userId); await dbDel("login:"+userId);
        await send(chatId,"🚪 Disconnected.\nSession deleted.");
      }
      return res.status(200).json({ok:true});
    }

    const msg=req.body?.message; if(!msg) return res.status(200).json({ok:true});
    const chatId=msg.chat.id,userId=msg.from.id,text=(msg.text||"").trim();
    const link=parseLink(text);

    if(text==="/start"){
      await typing(chatId);
      await tg("setMyCommands",{commands:[
        {command:"start",description:"Start SaveNest"},
        {command:"help",description:"How to save"},
        {command:"connect",description:"Connect account"},
        {command:"disconnect",description:"Disconnect"},
        {command:"premium",description:"My plan"},
        {command:"buy",description:"Buy premium"},
        {command:"terms",description:"Terms"},
      ]});
      await send(chatId,dashboardText(),mainKeyboard);
      return res.status(200).json({ok:true});
    }
    if(text==="/testdb"&&userId===ADMIN_ID){
      let out=`🛠 <b>System Test</b>\n${LINE}\n`;
      out+=`BOT_TOKEN: ${BOT_TOKEN?"✅":"❌"}\n`;
      out+=`API_ID: ${API_ID?"✅":"❌"}\n`;
      out+=`SESSION: ${SAVER_SESSION?"✅":"❌"}\n`;
      out+=`DB_ID: ${DB_CHANNEL_ID||"❌ empty"}\n`;
      try{
        const client=await openClient(SAVER_SESSION);
        out+=`Saver Login: ✅\n`;
        const me=await client.getMe();
        out+=`Saver: @${me.username||me.id}\n`;
        const entity=await getDbEntity(client);
        out+=`DB Channel: ✅\n`;
        await client.sendMessage(entity,{message:"KEY:test:"+Date.now()+"\nok"});
        out+=`DB Write: ✅\n`;
        await client.disconnect();
      }catch(e){out+=`❌ ${String(e.message).slice(0,300)}\n`;}
      await send(chatId,out);
      return res.status(200).json({ok:true});
    }
    if(text==="/terms"){await send(chatId,TERMS,termsKeyboard);return res.status(200).json({ok:true});}
    if(text==="/help"){await send(chatId,`📥 <b>Save Media</b>\n${LINE}\nCopy post link.\nPaste here.\n${LINE}`,backKeyboard);return res.status(200).json({ok:true});}
    if(text==="/disconnect"){await dbDel("session:"+userId);await send(chatId,"🚪 Disconnected.");return res.status(200).json({ok:true});}
    if(text==="/connect"){
      const agreed=await dbGet("agree:"+userId);
      if(!agreed) await send(chatId,TERMS,termsKeyboard);
      else{
        await dbSet("login:"+userId,JSON.stringify({step:"phone",t:Date.now()}));
        await animate(chatId,["🔐 <b>Connecting</b>\n▰▱▱▱▱",`🔐 <b>Secure Login</b>\n▰▰▱▱▱\n${LINE}\nSend phone:\n<code>+2348012345678</code>`]);
      }
      return res.status(200).json({ok:true});
    }
    if(text==="/premium"||text==="/buy"){
      const status=userId===ADMIN_ID?"Admin":Date.now()<FREE_UNTIL?`Free ${freeDaysLeft()} days`:"Premium Required";
      const page=premiumPage(status); await send(chatId,page.text,page.extra);
      return res.status(200).json({ok:true});
    }

    if(!link && text.length<=40){
      const loginRaw=await dbGet("login:"+userId);
      if(loginRaw){
        const login=JSON.parse(loginRaw);
        if(Date.now()-login.t>600000){await dbDel("login:"+userId);await send(chatId,"⏰ Login expired.\nSend /connect again.");return res.status(200).json({ok:true});}
        await typing(chatId);
        if(login.step==="phone"){
          const client=await openClient("");
          const result=await client.sendCode({apiId:API_ID,apiHash:API_HASH},text);
          await dbSet("login:"+userId,JSON.stringify({step:"otp",phone:text,phoneCodeHash:result.phoneCodeHash,tempSession:client.session.save(),t:Date.now()}));
          await client.disconnect();
          await animate(chatId,["🔐 <b>Sending OTP</b>\n▰▰▰▱▱","📩 <b>OTP Sent</b>\n▰▰▰▰▱\n\nSend code here:"]);
        }else if(login.step==="otp"){
          const client=await openClient(login.tempSession);
          try{
            await client.invoke(new Api.auth.SignIn({phoneNumber:login.phone,phoneCodeHash:login.phoneCodeHash,phoneCode:text}));
            await dbSet("session:"+userId,encrypt(client.session.save()));
            await dbDel("login:"+userId);
            await tg("deleteMessage",{chat_id:chatId,message_id:msg.message_id});
            await animate(chatId,["✅ <b>Verifying</b>\n▰▰▰▰▱",`🎉 <b>Connected</b>\n▰▰▰▰▰\n${LINE}\nPaste post link.`]);
          }catch(e){
            if(String(e.message).includes("SESSION_PASSWORD_NEEDED")){
              login.step="password";login.tempSession=client.session.save();login.t=Date.now();
              await dbSet("login:"+userId,JSON.stringify(login));
              await send(chatId,"🔑 Send 2FA password:");
            }else throw e;
          }finally{try{await client.disconnect();}catch(e){}}
        }else if(login.step==="password"){
          const client=await openClient(login.tempSession);
          await client.signInWithPassword({apiId:API_ID,apiHash:API_HASH},{password:async()=>text,onError:e=>{throw e;}});
          await dbSet("session:"+userId,encrypt(client.session.save()));
          await dbDel("login:"+userId);
          await tg("deleteMessage",{chat_id:chatId,message_id:msg.message_id});
          await animate(chatId,["✅ <b>Verifying</b>\n▰▰▰▰▱",`🎉 <b>Connected</b>\n▰▰▰▰▰\n${LINE}\nPaste post link.`]);
          await client.disconnect();
        }
        return res.status(200).json({ok:true});
      }
    }

    if(!link){await send(chatId,"Paste post link.");return res.status(200).json({ok:true});}
    if(!(await isPremium(userId))){
      await send(chatId,`🔒 <b>Free ended</b>\n${LINE}\nBuy premium.`,{reply_markup:{inline_keyboard:[[{text:"💎 Premium",callback_data:"buy"}]]}});
      return res.status(200).json({ok:true});
    }

    await typing(chatId);
    const loadingId=await animate(chatId,["⏳ <b>Fetching</b>\n▰▱▱▱▱","📥 <b>Downloading</b>\n▰▰▰▱▱"]);
    try{
      const userSessionEnc=await dbGet("session:"+userId);
      if(userSessionEnc){
        try{await fetchAndDeliver(decrypt(userSessionEnc),chatId,link);}
        catch(e){if(e.message==="NOT_IN_CHANNEL")await fetchAndDeliver(SAVER_SESSION,chatId,link);else throw e;}
      }else await fetchAndDeliver(SAVER_SESSION,chatId,link);
    }catch(e){
      await adminError("download user "+userId,e);
      if(e.message==="NOT_IN_CHANNEL") await send(chatId,`❌ <b>Access Required</b>\n${LINE}\nConnect account,\nthen send link again.`,{reply_markup:{inline_keyboard:[[{text:"🔐 Connect",callback_data:"connect"}],[{text:"🆘 Support",url:SUPPORT_URL}]]}});
      else await send(chatId,"❌ "+e.message);
    }finally{if(loadingId)await tg("deleteMessage",{chat_id:chatId,message_id:loadingId});}
  }catch(e){
    console.error(e);
    await adminError("main",e);
    try{const chatId=req.body?.message?.chat?.id;if(chatId&&chatId!==ADMIN_ID)await send(chatId,"❌ System busy.\nTry again in 1 minute.");}catch(_){}
  }
  return res.status(200).json({ok:true});
};
