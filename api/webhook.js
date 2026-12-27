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
const OPAY_DETAILS = process.env.OPAY_DETAILS || "【entity-OPay¦canonical_name=OPay】 - ANOINTED IFECHIDERE ACHILEFU - 6495685019";

const KEY = crypto.createHash("sha256").update(process.env.ENCRYPTION_KEY || "change-me").digest();
function encrypt(t){const iv=crypto.randomBytes(12);const c=crypto.createCipheriv("aes-256-gcm",KEY,iv);const e=Buffer.concat([c.update(t,"utf8"),c.final()]);return iv.toString("base64")+":"+c.getAuthTag().toString("base64")+":"+e.toString("base64");}
function decrypt(d){const [iv,tag,enc]=d.split(":").map(x=>Buffer.from(x,"base64"));const dc=crypto.createDecipheriv("aes-256-gcm",KEY,iv);dc.setAuthTag(tag);return Buffer.concat([dc.update(enc),dc.final()]).toString("utf8");}

async function tg(method, body){
  const r=await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  return r.json();
}
const send=(chat_id,text,extra={})=>tg("sendMessage",{chat_id,text,parse_mode:"HTML",...extra});
const mainKeyboard={reply_markup:{inline_keyboard:[
  [{text:"📥 How To Download",callback_data:"help"},{text:"💎 Premium",callback_data:"premium"}],
  [{text:"🔐 Connect My Account",callback_data:"connect"},{text:"🚪 Disconnect",callback_data:"disconnect"}],
  [{text:"🆘 Support",url:"https://t.me/anointedhubbot"}],
]}};

async function openClient(session){
  const c=new TelegramClient(new StringSession(session),API_ID,API_HASH,{connectionRetries:3});
  await c.connect(); return c;
}
async function getDbEntity(client){
  const dialogs=await client.getDialogs({limit:300});
  const found=dialogs.find(d=>String(d.id)==="-100"+DB_CHANNEL_ID||String(d.entity?.id)===DB_CHANNEL_ID);
  if(!found) throw new Error("DB channel not found. Check DB_CHANNEL_ID and add saver account as admin in SaveNest DB.");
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
  if(!buffer?.length) throw new Error("Could not download this post.");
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

module.exports=async(req,res)=>{
  if(req.method!=="POST") return res.status(200).send("SaveNest alive");
  try{
    if(req.body?.callback_query){
      const q=req.body.callback_query,chatId=q.message.chat.id,userId=q.from.id,data=q.data;
      await tg("answerCallbackQuery",{callback_query_id:q.id});
      if(data.startsWith("approve:")&&userId===ADMIN_ID){
        const[,uid,days]=data.split(":");
        await dbSet("premium:"+uid,String(Date.now()+Number(days)*86400000));
        await send(chatId,`✅ Approved ${uid} for ${days} days`);
        await send(Number(uid),`🎉 <b>Premium Activated</b>\n\n${days} days unlimited downloads. Send a post link.`,mainKeyboard);
      }
      else if(data==="help") await send(chatId,"<b>How To Download</b>\n\n1. Open locked channel\n2. Tap post > Copy Link\n3. Paste link here\n\nPrivate channel you are inside? Tap <b>Connect My Account</b> first.",mainKeyboard);
      else if(data==="premium"||data==="buy"){
        const status=userId===ADMIN_ID?"Admin - Unlimited":Date.now()<FREE_UNTIL?`Free Week - ${freeDaysLeft()} day(s) left`:"Premium required";
        await send(chatId,`💎 <b>𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁 Premium</b>\n\nYour plan: <b>${status}</b>\n\n₦1,000 / 1 Week\n₦2,000 / 1 Month\n\nPay to:\n<code>${OPAY_DETAILS}</code>`,{reply_markup:{inline_keyboard:[[{text:"✅ I Paid ₦1,000 - 1 Week",callback_data:"paid:7"}],[{text:"✅ I Paid ₦2,000 - 1 Month",callback_data:"paid:30"}]]}});
      }
      else if(data.startsWith("paid:")){
        const days=data.split(":")[1];
        await send(ADMIN_ID,`💰 <b>Payment Claim</b>\n\n${q.from.first_name||""} @${q.from.username||"no username"}\nID: <code>${userId}</code>\nPlan: ${days} days\n\nCheck OPay before approving.`,{reply_markup:{inline_keyboard:[[{text:"✅ Approve",callback_data:`approve:${userId}:${days}`}]]}});
        await send(chatId,"✅ Sent to admin. You will get message here once approved.");
      }
      else if(data==="connect"){
        await dbSet("login:"+userId,JSON.stringify({step:"phone",t:Date.now()}));
        await send(chatId,"🔐 <b>Connect My Account</b>\n\nFor private locked channels you are inside.\nSession is encrypted, disconnect anytime.\n\nSend phone number:\n<code>+2348012345678</code>");
      }
      else if(data==="disconnect"){
        await dbDel("session:"+userId); await dbDel("login:"+userId);
        await send(chatId,"🚪 Account disconnected and session deleted.",mainKeyboard);
      }
      return res.status(200).json({ok:true});
    }

    const msg=req.body?.message; if(!msg) return res.status(200).json({ok:true});
    const chatId=msg.chat.id,userId=msg.from.id,text=(msg.text||"").trim();

    if(text==="/start"){
      await tg("setMyCommands",{commands:[
        {command:"start",description:"Start SaveNest"},
        {command:"help",description:"How to download"},
        {command:"connect",description:"Connect my Telegram account"},
        {command:"disconnect",description:"Disconnect my account"},
        {command:"premium",description:"Check my plan"},
        {command:"buy",description:"Buy premium"},
      ]});
      await send(chatId,`𝗦𝗮𝘃𝗲𝗡𝗲𝘀𝘁\n\nSave posts from locked channels.\nJust paste a post link here.\n\n${Date.now()<FREE_UNTIL?`🎉 <b>Free Week:</b> ${freeDaysLeft()} day(s) left for everybody`:"💎 Premium bot"}`,mainKeyboard);
      return res.status(200).json({ok:true});
    }
    if(text==="/help"){await send(chatId,"<b>How To Download</b>\n\nCopy post link and paste here.\nPrivate channel? Use /connect first.",mainKeyboard);return res.status(200).json({ok:true});}
    if(text==="/disconnect"){await dbDel("session:"+userId);await send(chatId,"🚪 Disconnected and session deleted.",mainKeyboard);return res.status(200).json({ok:true});}
    if(text==="/connect"){await dbSet("login:"+userId,JSON.stringify({step:"phone",t:Date.now()}));await send(chatId,"🔐 Send phone number:\n<code>+2348012345678</code>");return res.status(200).json({ok:true});}
    if(text==="/premium"||text==="/buy"){
      await send(chatId,`💎 <b>Premium</b>\n\n₦1,000 / 1 Week\n₦2,000 / 1 Month\n\nPay to:\n<code>${OPAY_DETAILS}</code>`,{reply_markup:{inline_keyboard:[[{text:"✅ I Paid ₦1,000",callback_data:"paid:7"}],[{text:"✅ I Paid ₦2,000",callback_data:"paid:30"}]]}});
      return res.status(200).json({ok:true});
    }

    const loginRaw=await dbGet("login:"+userId);
    if(loginRaw&&!parseLink(text)){
      const login=JSON.parse(loginRaw);
      if(Date.now()-login.t>600000){await dbDel("login:"+userId);await send(chatId,"⏰ Login expired. Send /connect again.");return res.status(200).json({ok:true});}
      if(login.step==="phone"){
        const client=await openClient("");
        const result=await client.sendCode({apiId:API_ID,apiHash:API_HASH},text);
        await dbSet("login:"+userId,JSON.stringify({step:"otp",phone:text,phoneCodeHash:result.phoneCodeHash,tempSession:client.session.save(),t:Date.now()}));
        await client.disconnect();
        await send(chatId,"📩 OTP sent to your Telegram.\nSend the code here now:");
      }else if(login.step==="otp"){
        const client=await openClient(login.tempSession);
        try{
          await client.invoke(new Api.auth.SignIn({phoneNumber:login.phone,phoneCodeHash:login.phoneCodeHash,phoneCode:text}));
          await dbSet("session:"+userId,encrypt(client.session.save()));
          await dbDel("login:"+userId);
          await tg("deleteMessage",{chat_id:chatId,message_id:msg.message_id});
          await send(chatId,"✅ <b>Account Connected</b>\n\nNow paste a locked channel post link.",mainKeyboard);
        }catch(e){
          if(String(e.message).includes("SESSION_PASSWORD_NEEDED")){
            login.step="password";login.tempSession=client.session.save();login.t=Date.now();
            await dbSet("login:"+userId,JSON.stringify(login));
            await send(chatId,"🔑 Send your 2FA password:");
          }else throw e;
        }finally{try{await client.disconnect();}catch(e){}}
      }else if(login.step==="password"){
        const client=await openClient(login.tempSession);
        await client.signInWithPassword({apiId:API_ID,apiHash:API_HASH},{password:async()=>text,onError:e=>{throw e;}});
        await dbSet("session:"+userId,encrypt(client.session.save()));
        await dbDel("login:"+userId);
        await tg("deleteMessage",{chat_id:chatId,message_id:msg.message_id});
        await send(chatId,"✅ <b>Account Connected</b>\n\nNow paste a locked channel post link.",mainKeyboard);
        await client.disconnect();
      }
      return res.status(200).json({ok:true});
    }

    const link=parseLink(text);
    if(!link){await send(chatId,"Paste a Telegram post link, or tap a button below.",mainKeyboard);return res.status(200).json({ok:true});}
    if(!(await isPremium(userId))){
      await send(chatId,"🔒 <b>Free week has ended.</b>\n\nBuy premium to continue.",{reply_markup:{inline_keyboard:[[{text:"💎 Buy Premium",callback_data:"buy"}]]}});
      return res.status(200).json({ok:true});
    }
    const loading=await send(chatId,"⏳ Fetching post...");
    const loadingId=loading.result?.message_id;
    try{
      const userSessionEnc=await dbGet("session:"+userId);
      if(userSessionEnc){
        try{await fetchAndDeliver(decrypt(userSessionEnc),chatId,link);}
        catch(e){if(e.message==="NOT_IN_CHANNEL")await fetchAndDeliver(SAVER_SESSION,chatId,link);else throw e;}
      }else await fetchAndDeliver(SAVER_SESSION,chatId,link);
    }catch(e){
      if(e.message==="NOT_IN_CHANNEL") await send(chatId,"❌ <b>I am not inside this private channel.</b>\n\nConnect your account if you are inside it, then send link again.",{reply_markup:{inline_keyboard:[[{text:"🔐 Connect My Account",callback_data:"connect"}]]}});
      else await send(chatId,"❌ "+e.message);
    }finally{if(loadingId)await tg("deleteMessage",{chat_id:chatId,message_id:loadingId});}
  }catch(e){
    console.error(e);
    try{const chatId=req.body?.message?.chat?.id;if(chatId)await send(chatId,"❌ Something went wrong. Try again in 1 minute.");}catch(_){}
  }
  return res.status(200).json({ok:true});
};
