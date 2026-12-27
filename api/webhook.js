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
const BANK = "【entity-OPay¦canonical_name=OPay】";
const ACCOUNT_NAME = "ANOINTED IFECHIDERE ACHILEFU";
const ACCOUNT_NUMBER = "6495685019";
const MASKED_NUMBER = "649****019";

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
async function animate(chatId, frames){
  const first=await send(chatId,frames[0]);
  const id=first.result?.message_id;
  for(let i=1;i<frames.length;i++){
    await sleep(380);
    if(id) await tg("editMessageText",{chat_id:chatId,message_id:id,text:frames[i],parse_mode:"HTML"});
  }
  return id;
}

const mainKeyboard={reply_markup:{inline_keyboard:[
  [{text:"📥 Save Media",callback_data:"help"},{text:"💎 Premium",callback_data:"premium"}],
  [{text:"🔐 Connect",callback_data:"connect"},{text:"📜 Terms",callback_data:"terms"}],
  [{text:"🆘 Support",url:SUPPORT_URL}],
]}};

const TERMS = `𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 𝗧𝗲𝗿𝗺𝘀 𝗮𝗻𝗱 𝗣𝗼𝗹𝗶𝗰𝗶𝗲𝘀
━━━━━━━━━━━━━━━━━━
Welcome to SaveNest, a smart Telegram media saver. By using this service, you agree to these terms.

<b>1. Service</b>
SaveNest helps you save media from Telegram post links you provide and have access to. We do not guarantee every link will work. Posts may fail if deleted, restricted, too large, or unavailable.

<b>2. User Responsibility</b>
You are responsible for links you submit and how you use saved media. Only save content for lawful personal use and respect copyright and owner rights. Do not use this service for fraud, spam, harassment, resale of another person's content, or any illegal activity.

<b>3. Connected Account</b>
Connecting your Telegram account is optional and only used to process your requests. Your session is encrypted before storage. Never share your OTP or password with any person. Support will never ask for your OTP. You may disconnect anytime with /disconnect, which deletes your stored session.

Telegram may limit accounts that act unusually or excessively. You accept this risk when connecting an account. Use the service responsibly.

<b>4. Free Access and Premium</b>
Free access is available until 3 January 2027 unless changed due to abuse, cost, or technical reasons. After that, premium is required. Premium is ₦1,000 for 1 week and ₦2,000 for 1 month. Premium starts after admin confirmation and is for one user only. Sharing or reselling premium may lead to removal.

<b>5. Payments and Refunds</b>
Always confirm account name before transfer. Once premium is activated and used, payment is non-refundable. If payment was made and premium was not activated due to our error, contact support with proof. Fake payment claims will lead to a ban.

<b>6. Privacy</b>
We store only your user ID, premium expiry, agreement status, and encrypted session if you connect. We do not sell user data. Your session is not shown to other users.

<b>7. Limits and Availability</b>
Files above 49MB cannot be sent by bot. Service may pause for maintenance, updates, hosting, or Telegram changes. Features, prices, and terms may be updated. Continued use means acceptance of updates.

<b>8. Abuse</b>
Flooding the bot, using many accounts to abuse free access, attempting to hack the service, or violating these terms may lead to permanent ban without refund.

<b>9. Support</b>
Contact support with your user ID and screenshot of issue. Do not send OTP, password, or session to support.
━━━━━━━━━━━━━━━━━━
Tap I Agree to continue.`;

async function openClient(session){
  const c=new TelegramClient(new StringSession(session),API_ID,API_HASH,{connectionRetries:3});
  await c.connect(); return c;
}
async function getDbEntity(client){
  const dialogs=await client.getDialogs({limit:300});
  const found=dialogs.find(d=>String(d.id)==="-100"+DB_CHANNEL_ID||String(d.entity?.id)===DB_CHANNEL_ID);
  if(!found) throw new Error("System database unavailable. Contact support.");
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
  if(buffer.length>49*1024*1024) throw new Error("File bigger than 49MB, bot cannot send it yet.");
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

function premiumPage(status){
  return {
    text:`💎 <b>𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 Premium</b>\n━━━━━━━━━━━━━━\nYour plan: <b>${status}</b>\n\n₦1,000 / 1 Week\n₦2,000 / 1 Month\n\nBank: <b>${BANK}</b>\nAccount Name: <b>${ACCOUNT_NAME}</b>\nAccount Number: <b>${MASKED_NUMBER}</b>\n━━━━━━━━━━━━━━\nTap copy button below, confirm name before transfer.`,
    extra:{reply_markup:{inline_keyboard:[
      [{text:"📋 Copy Account Number",copy_text:{text:ACCOUNT_NUMBER}}],
      [{text:"📋 Copy Account Name",copy_text:{text:ACCOUNT_NAME}}],
      [{text:"📋 Copy Bank Name",copy_text:{text:BANK}}],
      [{text:"✅ I Paid ₦1,000 - 1 Week",callback_data:"paid:7"}],
      [{text:"✅ I Paid ₦2,000 - 1 Month",callback_data:"paid:30"}],
      [{text:"🆘 Support",url:SUPPORT_URL}],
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

      if(data.startsWith("approve:")&&userId===ADMIN_ID){
        const[,uid,days]=data.split(":");
        await dbSet("premium:"+uid,String(Date.now()+Number(days)*86400000));
        await send(chatId,`✅ Approved ${uid} for ${days} days`);
        await send(Number(uid),`🎉 <b>Premium Activated</b>\n━━━━━━━━━━━━━━\n${days} days unlimited access.\nPaste a post link to continue.`,mainKeyboard);
      }
      else if(data==="help") await send(chatId,"📥 <b>Save Media</b>\n━━━━━━━━━━━━━━\n1. Open Telegram post\n2. Tap post > Copy Link\n3. Paste link here\n\nSystem will detect photo, video, audio or file automatically.\n━━━━━━━━━━━━━━",mainKeyboard);
      else if(data==="terms") await send(chatId,TERMS,{reply_markup:{inline_keyboard:[[{text:"✅ I Agree",callback_data:"agree"},{text:"❌ I Do Not Agree",callback_data:"disagree"}],[{text:"🆘 Support",url:SUPPORT_URL}]]}});
      else if(data==="agree"){
        await dbSet("agree:"+userId,"yes");
        await send(chatId,"✅ <b>Terms Accepted</b>\n━━━━━━━━━━━━━━\nYou can now connect your account or paste a post link.",mainKeyboard);
      }
      else if(data==="disagree") await send(chatId,"❌ You must agree to terms before connecting an account.",mainKeyboard);
      else if(data==="premium"||data==="buy"){
        const status=userId===ADMIN_ID?"Admin - Unlimited":Date.now()<FREE_UNTIL?`Free Access - ${freeDaysLeft()} day(s) left`:"Premium Required";
        const page=premiumPage(status);
        await send(chatId,page.text,page.extra);
      }
      else if(data.startsWith("paid:")){
        const days=data.split(":")[1];
        await send(ADMIN_ID,`💰 <b>Payment Claim</b>\n━━━━━━━━━━━━━━\n${q.from.first_name||""} @${q.from.username||"no username"}\nID: <code>${userId}</code>\nPlan: ${days} days\n\nCheck OPay before approving.`,{reply_markup:{inline_keyboard:[[{text:"✅ Approve",callback_data:`approve:${userId}:${days}`}]]}});
        await send(chatId,"✅ <b>Sent for confirmation</b>\nYou will receive a message here once approved.");
      }
      else if(data==="connect"){
        const agreed=await dbGet("agree:"+userId);
        if(!agreed){
          await send(chatId,TERMS,{reply_markup:{inline_keyboard:[[{text:"✅ I Agree",callback_data:"agree"},{text:"❌ I Do Not Agree",callback_data:"disagree"}]]}});
        }else{
          await dbSet("login:"+userId,JSON.stringify({step:"phone",t:Date.now()}));
          await animate(chatId,["🔐 <b>Connecting System</b>\n▰▱▱▱▱","🔐 <b>Secure Login</b>\n▰▰▱▱▱\n\nSend your phone number:\n<code>+2348012345678</code>"]);
        }
      }
      else if(data==="disconnect"){
        await dbDel("session:"+userId); await dbDel("login:"+userId);
        await send(chatId,"🚪 <b>Disconnected</b>\nSession deleted successfully.",mainKeyboard);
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
        {command:"help",description:"How to save media"},
        {command:"connect",description:"Connect my account"},
        {command:"disconnect",description:"Disconnect my account"},
        {command:"premium",description:"Check my plan"},
        {command:"buy",description:"Buy premium"},
        {command:"terms",description:"Terms and policies"},
      ]});
      await send(chatId,`𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁\n━━━━━━━━━━━━━━\n● System Online\n● ${Date.now()<FREE_UNTIL?`Free Access: ${freeDaysLeft()} day(s) left`:"Premium System"}\n● Smart Media Saver\n\nPaste a Telegram post link.\nSystem will handle the rest.\n━━━━━━━━━━━━━━`,mainKeyboard);
      return res.status(200).json({ok:true});
    }
    if(text==="/terms"){await send(chatId,TERMS,{reply_markup:{inline_keyboard:[[{text:"✅ I Agree",callback_data:"agree"},{text:"❌ I Do Not Agree",callback_data:"disagree"}],[{text:"🆘 Support",url:SUPPORT_URL}]]}});return res.status(200).json({ok:true});}
    if(text==="/help"){await send(chatId,"📥 <b>Save Media</b>\n━━━━━━━━━━━━━━\nCopy Telegram post link and paste here.\nSystem detects media automatically.\n━━━━━━━━━━━━━━",mainKeyboard);return res.status(200).json({ok:true});}
    if(text==="/disconnect"){await dbDel("session:"+userId);await send(chatId,"🚪 <b>Disconnected</b>\nSession deleted.",mainKeyboard);return res.status(200).json({ok:true});}
    if(text==="/connect"){
      const agreed=await dbGet("agree:"+userId);
      if(!agreed) await send(chatId,TERMS,{reply_markup:{inline_keyboard:[[{text:"✅ I Agree",callback_data:"agree"},{text:"❌ I Do Not Agree",callback_data:"disagree"}]]}});
      else{
        await dbSet("login:"+userId,JSON.stringify({step:"phone",t:Date.now()}));
        await animate(chatId,["🔐 <b>Connecting System</b>\n▰▱▱▱▱","🔐 <b>Secure Login</b>\n▰▰▱▱▱\n\nSend phone number:\n<code>+2348012345678</code>"]);
      }
      return res.status(200).json({ok:true});
    }
    if(text==="/premium"||text==="/buy"){
      const status=userId===ADMIN_ID?"Admin - Unlimited":Date.now()<FREE_UNTIL?`Free Access - ${freeDaysLeft()} day(s) left`:"Premium Required";
      const page=premiumPage(status); await send(chatId,page.text,page.extra);
      return res.status(200).json({ok:true});
    }
    if(text==="/admin"&&userId===ADMIN_ID){
      await send(chatId,"🛠 <b>Admin System</b>\n━━━━━━━━━━━━━━\n● Bot Online\n● Database: Telegram Channel\n● Free Until: 2027-01-03\n● Support: Active\n━━━━━━━━━━━━━━",mainKeyboard);
      return res.status(200).json({ok:true});
    }

    // Only check login for short non-link messages, so normal next message no load
    if(!link && text.length<=40){
      const loginRaw=await dbGet("login:"+userId);
      if(loginRaw){
        const login=JSON.parse(loginRaw);
        if(Date.now()-login.t>600000){await dbDel("login:"+userId);await send(chatId,"⏰ Login expired. Send /connect again.");return res.status(200).json({ok:true});}
        await typing(chatId);
        if(login.step==="phone"){
          const client=await openClient("");
          const result=await client.sendCode({apiId:API_ID,apiHash:API_HASH},text);
          await dbSet("login:"+userId,JSON.stringify({step:"otp",phone:text,phoneCodeHash:result.phoneCodeHash,tempSession:client.session.save(),t:Date.now()}));
          await client.disconnect();
          await animate(chatId,["🔐 <b>Sending OTP</b>\n▰▰▰▱▱","📩 <b>OTP Sent</b>\n▰▰▰▰▱\n\nCheck your Telegram app.\nSend the code here now:"]);
        }else if(login.step==="otp"){
          const client=await openClient(login.tempSession);
          try{
            await client.invoke(new Api.auth.SignIn({phoneNumber:login.phone,phoneCodeHash:login.phoneCodeHash,phoneCode:text}));
            await dbSet("session:"+userId,encrypt(client.session.save()));
            await dbDel("login:"+userId);
            await tg("deleteMessage",{chat_id:chatId,message_id:msg.message_id});
            await animate(chatId,["✅ <b>Verifying</b>\n▰▰▰▰▱","🎉 <b>Account Connected</b>\n▰▰▰▰▰\n━━━━━━━━━━━━━━\nSystem Ready.\nPaste a post link."]);
          }catch(e){
            if(String(e.message).includes("SESSION_PASSWORD_NEEDED")){
              login.step="password";login.tempSession=client.session.save();login.t=Date.now();
              await dbSet("login:"+userId,JSON.stringify(login));
              await send(chatId,"🔑 <b>2FA Required</b>\nSend your 2FA password:");
            }else throw e;
          }finally{try{await client.disconnect();}catch(e){}}
        }else if(login.step==="password"){
          const client=await openClient(login.tempSession);
          await client.signInWithPassword({apiId:API_ID,apiHash:API_HASH},{password:async()=>text,onError:e=>{throw e;}});
          await dbSet("session:"+userId,encrypt(client.session.save()));
          await dbDel("login:"+userId);
          await tg("deleteMessage",{chat_id:chatId,message_id:msg.message_id});
          await animate(chatId,["✅ <b>Verifying</b>\n▰▰▰▰▱","🎉 <b>Account Connected</b>\n▰▰▰▰▰\n━━━━━━━━━━━━━━\nSystem Ready.\nPaste a post link."]);
          await client.disconnect();
        }
        return res.status(200).json({ok:true});
      }
    }

    if(!link){await send(chatId,"Paste a Telegram post link, or tap a button below.\n━━━━━━━━━━━━━━",mainKeyboard);return res.status(200).json({ok:true});}
    if(!(await isPremium(userId))){
      await send(chatId,"🔒 <b>Free access has ended.</b>\n━━━━━━━━━━━━━━\nBuy premium to continue.",{reply_markup:{inline_keyboard:[[{text:"💎 Buy Premium",callback_data:"buy"}],[{text:"🆘 Support",url:SUPPORT_URL}]]}});
      return res.status(200).json({ok:true});
    }

    await typing(chatId);
    const loadingId=await animate(chatId,["⏳ <b>Fetching Media</b>\n▰▱▱▱▱ 20%","📥 <b>Downloading</b>\n▰▰▰▱▱ 60%"]);
    try{
      const userSessionEnc=await dbGet("session:"+userId);
      if(userSessionEnc){
        try{await fetchAndDeliver(decrypt(userSessionEnc),chatId,link);}
        catch(e){if(e.message==="NOT_IN_CHANNEL")await fetchAndDeliver(SAVER_SESSION,chatId,link);else throw e;}
      }else await fetchAndDeliver(SAVER_SESSION,chatId,link);
    }catch(e){
      if(e.message==="NOT_IN_CHANNEL") await send(chatId,"❌ <b>Access Required</b>\n━━━━━━━━━━━━━━\nConnect your account to continue, then send link again.",{reply_markup:{inline_keyboard:[[{text:"🔐 Connect",callback_data:"connect"}],[{text:"🆘 Support",url:SUPPORT_URL}]]}});
      else await send(chatId,"❌ "+e.message,{reply_markup:{inline_keyboard:[[{text:"🆘 Support",url:SUPPORT_URL}]]}});
    }finally{if(loadingId)await tg("deleteMessage",{chat_id:chatId,message_id:loadingId});}
  }catch(e){
    console.error(e);
    try{const chatId=req.body?.message?.chat?.id;if(chatId)await send(chatId,"❌ System busy. Try again in 1 minute.",{reply_markup:{inline_keyboard:[[{text:"🆘 Support",url:SUPPORT_URL}]]}});}catch(_){}
  }
  return res.status(200).json({ok:true});
};
