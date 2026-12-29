const RATES=[0.05,0.03,0.01,0.005,0.001,0.00005];
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Content-Type':'application/json'};
const out=(o)=>new Response(JSON.stringify(o),{headers:cors});
let ready=false;
async function ensure(env){
 if(ready)return;ready=true;
 for(const c of ['state TEXT','stateTime INTEGER DEFAULT 0','name TEXT','username TEXT','wallet TEXT']){
  try{await env.DB.prepare('ALTER TABLE users ADD COLUMN '+c).run();}catch(e){}
 }
}
async function join(env,id,inv,name,username){
 await ensure(env);
 const old=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
 if(old){
  inv=String(inv||'').replace('ref_','');
  if(!old.inviter&&inv&&inv!==id){
   const iu=await env.DB.prepare('SELECT id FROM users WHERE id=?').bind(inv).first();
   if(iu){await env.DB.prepare('UPDATE users SET inviter=? WHERE id=?').bind(inv,id).run();
   await env.DB.prepare('UPDATE users SET points=points+5000 WHERE id=?').bind(inv).run();old.inviter=inv;}
  }
  if(name||username)await env.DB.prepare('UPDATE users SET name=COALESCE(?,name),username=COALESCE(?,username) WHERE id=?').bind(name||null,username||null,id).run();
  return old;
 }
 inv=String(inv||'').replace('ref_','');
 if(inv===id)inv='';
 if(inv){
  const invUser=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(inv).first();
  if(!invUser)await env.DB.prepare('INSERT INTO users (id,inviter,points,created) VALUES (?,?,?,?)').bind(inv,null,5000,Date.now()).run();
 }
 await env.DB.prepare('INSERT INTO users (id,inviter,points,created,name,username) VALUES (?,?,?,?,?,?)').bind(id,inv||null,5000,Date.now(),name||null,username||null).run();
 if(inv)await env.DB.prepare('UPDATE users SET points=points+5000 WHERE id=?').bind(inv).run();
 return {id,inviter:inv||null,points:5000};
}
export default{async fetch(req,env){
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 const url=new URL(req.url);
 await ensure(env);
 if(url.pathname==='/bot'){
  const up=await req.json().catch(()=>({}));
  const msg=up.message;
  if(msg&&msg.from){
   const txt=msg.text||'';
   if((txt.startsWith('/stats')||txt.startsWith('/admin'))&&String(msg.from.id)==='6791612737'){
    const t=await env.DB.prepare('SELECT COUNT(*) c,COALESCE(SUM(points),0) p FROM users').first();
    const d=await env.DB.prepare('SELECT COUNT(*) c FROM users WHERE created>?').bind(Date.now()-86400000).first();
    const top=await env.DB.prepare('SELECT id,points,name,username FROM users ORDER BY points DESC LIMIT 10').all();
    let text='📊 VEXORA Tap stats\nTotal users: '+t.c+'\nJoined last 24h: '+d.c+'\nTotal points: '+Math.floor(t.p).toLocaleString()+'\n\nTop players:\n';
    top.results.forEach((u,i)=>{text+=(i+1)+'. '+(u.username?'@'+u.username:(u.name||u.id))+' — '+Math.floor(u.points).toLocaleString()+'\n';});
    await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:msg.chat.id,text:text})});
    return out({ok:true});
   }
   const m=txt.match(/ref_(\d+)/);
   const joined=await join(env,String(msg.from.id),m?m[1]:'',msg.from.first_name||'',msg.from.username||'');
   await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({chat_id:msg.chat.id,
     text:'Welcome to VEXORA Tap 👆\nYou got 5,000 points for joining!'+(joined.inviter?'\n✅ You joined through an invite link.':'')+'\nTap the coin, earn points, invite friends and earn 5% commission on their taps!',
     reply_markup:{inline_keyboard:[[{text:'🎮 Play VEXORA Tap',web_app:{url:'https://vexorachain.com/tap.html?v=3'}}]]}})
   });
  }
  return out({ok:true});
 }
 if(url.pathname==='/me'){
  const id=url.searchParams.get('id');
  const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  const f=await env.DB.prepare('SELECT COUNT(*) c FROM users WHERE inviter=?').bind(id).first();
  return out({points:u?u.points:0,friends:f.c,name:u?u.name:null,username:u?u.username:null,wallet:u?u.wallet:null});
 }
 if(url.pathname==='/leaderboard'){
  const r=await env.DB.prepare('SELECT id,points,name,username FROM users ORDER BY points DESC LIMIT 100').all();
  return out(r.results);
 }
 if(url.pathname==='/tree'){
  let ids=[url.searchParams.get('id')];
  const levels=[];
  for(let i=0;i<6;i++){
   if(!ids.length){levels.push([]);continue;}
   const q='SELECT id,points,name,username FROM users WHERE inviter IN ('+ids.map(()=>'?').join(',')+') ORDER BY points DESC LIMIT 100';
   const r=await env.DB.prepare(q).bind(...ids).all();
   levels.push(r.results);
   ids=r.results.map(u=>u.id);
  }
  return out({levels:levels});
 }
 const b=await req.json().catch(()=>({}));
 const id=String(b.id||'');
 if(!id)return out({error:'no id'});
 if(url.pathname==='/join')return out(await join(env,id,b.inviter,b.name,b.username));
 if(url.pathname==='/wallet'){
  await env.DB.prepare('UPDATE users SET wallet=? WHERE id=?').bind(String(b.wallet||'').slice(0,100),id).run();
  return out({ok:true});
 }
 if(url.pathname==='/sync'){
  const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  if(!u)return out({error:'join first'});
  let best;
  if(b.first){best=u.points;}
  else{const d=Math.min(Math.max(Number(b.delta)||0,-100000),100000);best=Math.max(u.points+d,0);}
  let state=u.state,stateTime=u.stateTime||0;
  if(b.state&&(Number(b.stateTime)||0)>stateTime){
   state=String(b.state).slice(0,2000);stateTime=Number(b.stateTime)||0;
   await env.DB.prepare('UPDATE users SET points=?,state=?,stateTime=? WHERE id=?').bind(best,state,stateTime,id).run();
  }else{
   await env.DB.prepare('UPDATE users SET points=? WHERE id=?').bind(best,id).run();
  }
  const f=await env.DB.prepare('SELECT COUNT(*) c FROM users WHERE inviter=?').bind(id).first();
  return out({points:best,friends:f.c,state:state,stateTime:stateTime,wallet:u.wallet||null});
 }
 if(url.pathname==='/tap'){
  let amt=Math.min(Math.max(Number(b.amount)||0,0),5000);
  const u=await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first();
  if(!u)return out({error:'join first'});
  let cur=u.inviter;
  for(const r of RATES){
   if(!cur)break;
   await env.DB.prepare('UPDATE users SET points=points+? WHERE id=?').bind(amt*r,cur).run();
   const p=await env.DB.prepare('SELECT inviter FROM users WHERE id=?').bind(cur).first();
   cur=p?p.inviter:null;
  }
  return out({ok:true,added:amt});
 }
 return out({ok:true,service:'vexora-ref'});
}};
