import {getStore} from '@netlify/blobs';
import {createHmac,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
const db=()=>getStore({name:'edesign',consistency:'strong'});
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const get=async(k,d)=>(await db().get(k,{type:'json'}))??d, put=(k,v)=>db().setJSON(k,v);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const txt=(s,n)=>String(s??'').replace(/[\u0000-\u0008\u000b-\u001f]/g,'').trim().slice(0,n);
const mail=s=>/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(s);
const eq=(a,b)=>{const h=x=>createHash('sha256').update(String(x)).digest();return timingSafeEqual(h(a),h(b))};
const L=l=>l=='es'?'es':'en';
let sec;const secret=async()=>{if(sec)return sec;let s=await get('secret');if(!s){await put('secret',randomBytes(32).toString('hex'));s=await get('secret')}return sec=s};
const sign=async t=>createHmac('sha256',await secret()+(t[0]=='t'?process.env.PANEL_PASSWORD:'')).update(t).digest('hex');
const SET={sender:'',name:'Eyre Design',notify:'',address:'',instagram:'',facebook:'',welcome:true,
 w:{en:{s:'You’re on the private list',b:'Hi {name},\n\nYou’re in. When the first Eyre Design pieces are finished, you’ll see them before anyone else, with their prices and release dates.\n\nThere’s nothing to pay now.\n\nEyre Design'},
    es:{s:'Ya estás en la lista privada',b:'Hola, {name}:\n\nYa estás dentro. Cuando las primeras piezas de Eyre Design estén terminadas, las verás antes que nadie, con su precio y su fecha de salida.\n\nNo tienes que pagar nada ahora.\n\nEyre Design'}}};
const settings=async()=>({...SET,...await get('settings',{})});
const people=async()=>{const {blobs}=await db().list({prefix:'p/'});const o=[];for(let i=0;i<blobs.length;i+=25)o.push(...await Promise.all(blobs.slice(i,i+25).map(b=>get(b.key))));return o.filter(Boolean).sort((a,b)=>b.at-a.at)};
async function send(S,to,subject,body,lang,unsub,base,reply){
 const key=process.env.BREVO_API_KEY;if(!key)throw Error('Falta BREVO_API_KEY en Netlify');if(!mail(S.sender))throw Error('Falta el correo que envía, en Ajustes');
 const es=lang=='es',html=`<div style="background:#0d0b09;padding:32px 12px;font-family:Arial,sans-serif;color:#241a12"><div style="max-width:560px;margin:auto;background:#fff;border:1px solid #c08f35;padding:36px 28px"><img src="${esc(base)}/img/logo.png" alt="Eyre Design" width="150" style="display:block;margin:0 auto 8px"><p style="font:28px Georgia,serif;text-align:center;margin:0 0 28px">${esc(S.name)}</p>${esc(body).split(/\n{2,}/).map(p=>`<p style="font-size:17px;line-height:1.6;margin:0 0 18px">${p.replace(/\n/g,'<br>')}</p>`).join('')}</div>${unsub?`<p style="max-width:560px;margin:18px auto 0;font-size:13px;line-height:1.5;text-align:center;color:#fff">${esc(S.name)}${S.address?', '+esc(S.address):''}<br><a style="color:#e6bd68" href="${esc(unsub)}">${es?'Salir de la lista':'Leave the list'}</a></p>`:''}</div>`;
 const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':key,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({sender:{email:S.sender,name:S.name},to:[{email:to}],...(reply?{replyTo:{email:reply}}:{}),subject,htmlContent:html,textContent:body+(unsub?`\n\n${S.name} ${S.address}\n${unsub}`:''),...(unsub?{headers:{'List-Unsubscribe':`<${unsub}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}}:{})})});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw Error('Brevo: '+(e.message||r.status))}
}
const fill=(s,p)=>String(s).replaceAll('{name}',p.name);
const unsub=async(p,base)=>`${base}/api/unsubscribe?id=${p.id}&k=${await sign('u'+p.id)}`;
const page=(t,b='',s=200)=>new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>Eyre Design</title><body style="margin:0;background:#fbeee1;color:#241a12;font:19px/1.6 Arial;text-align:center;padding:12vh 20px"><img src="/img/logo.png" width=180 alt="Eyre Design"><p>${t}</p>${b}`,{status:s,headers:{'content-type':'text/html;charset=utf-8'}});

export default async req=>{
 const u=new URL(req.url),path=u.pathname.replace(/^\/api\//,''),base=u.origin,post=req.method=='POST';
 try{
 if(path=='content'){const [t,f,S,products]=await Promise.all([get('texts',{}),get('photos',{}),settings(),get('products',null)]);return J({texts:t,photos:f,products,social:{Instagram:S.instagram,Facebook:S.facebook}})}
 if(path.startsWith('photo/')){const n=path.slice(6);if(!/^[a-z0-9]{1,14}$/.test(n))return J({},404);const f=await db().get('photo/'+n,{type:'arrayBuffer'});return f?new Response(f,{headers:{'content-type':'image/jpeg','x-content-type-options':'nosniff','cache-control':'public,max-age=31536000,immutable'}}):J({},404)}
 if(path=='unsubscribe'){const id=u.searchParams.get('id')||'',k=u.searchParams.get('k')||'';if(!/^[a-f0-9]{24}$/.test(id)||!eq(k,await sign('u'+id)))return page('This link is not valid. / Este enlace no es válido.','',400);
  const p=await get('p/'+id),es=p?.lang=='es';if(post){if(p)await put('p/'+id,{...p,out:Date.now()});return page(es?'Listo. Saliste de la lista.':'Done. You’ve left the list.')}
  return page(es?'¿Quieres salir de la lista de Eyre Design?':'Do you want to leave the Eyre Design list?',`<form method=post><button style="font:600 18px Arial;padding:16px 32px;background:#241a12;color:#fff;border:0">${es?'Salir de la lista':'Leave the list'}</button></form>`)}
 if(!post&&path!='admin/all')return J({error:'No existe'},404);
 if(post&&!/unsubscribe/.test(path)&&!(req.headers.get('content-type')||'').includes('application/json'))return J({error:'Formato'},415);
 const d=post?await req.json().catch(()=>({})):{};
 if(path=='join'){
  if(d.web)return J({ok:1});const name=txt(d.name,80).replace(/[\r\n]/g,' '),email=txt(d.email,160).toLowerCase(),phone=txt(d.phone,30),via=['Email','Text','WhatsApp'].includes(d.via)?d.via:'Email',lang=L(d.lang);
  if(!name||!mail(email)||(via!='Email'&&phone.replace(/\D/g,'').length<7))return J({error:'datos'},400);
  const id=createHash('sha256').update(email).digest('hex').slice(0,24),old=await get('p/'+id);if(old&&!old.out)return J({ok:1});
  const p={id,name,email,phone,via,lang,at:Date.now(),st:'Nueva',mail:''};await put('p/'+id,p);const S=await settings();
  if(S.welcome)try{const w=S.w[lang];await send(S,email,fill(w.s,p),fill(w.b,p),lang,await unsub(p,base),base,S.notify);p.mail='Enviado'}catch(e){p.mail='No salió: '+e.message}
  if(p.mail)await put('p/'+id,p);
  if(mail(S.notify))try{await send(S,S.notify,'Nueva persona en la lista: '+name,`${name}\n${email}\n${phone}\nPrefiere: ${via}\nIdioma: ${lang}`,'es','',base,email)}catch{}
  return J({ok:1})}
 const PW=process.env.PANEL_PASSWORD||'';
 if(path=='login'){if(PW.length<12)return J({error:'En Netlify falta PANEL_PASSWORD, con 12 caracteres o más.'},503);if(!eq(d.password||'',PW)){await new Promise(r=>setTimeout(r,900));return J({error:'Esa contraseña no es.'},401)}const t='t'+(Date.now()+12*36e5);return J({token:t+'.'+await sign(t)})}
 if(!path.startsWith('admin/'))return J({error:'No existe'},404);
 const [t,k]=(req.headers.get('authorization')||'').replace('Bearer ','').split('.');
 if(PW.length<12||!/^t\d+$/.test(t||'')||+t.slice(1)<Date.now()||!eq(k||'',await sign(t)))return J({error:'Entra otra vez.'},401);
 const a=path.slice(6);
 if(a=='all'){const [P,S,T,F,C,products]=await Promise.all([people(),settings(),get('texts',{}),get('photos',{}),get('campaigns',[]),get('products',null)]);return J({products,people:P,settings:S,texts:T,photos:F,campaigns:C,brevo:!!process.env.BREVO_API_KEY})}
 if(a=='settings'){const S=await settings(),n={};for(const f of['sender','name','notify','address','instagram','facebook'])n[f]=txt(d[f]??S[f],250);
  for(const f of['sender','notify'])if(n[f]&&!mail(n[f]))return J({error:'Revisa el correo: '+n[f]},400);for(const f of['instagram','facebook'])if(n[f]&&!/^https:\/\//.test(n[f]))return J({error:'El link debe empezar con https://'},400);
  n.welcome=d.welcome??S.welcome;n.w=d.w?Object.fromEntries(['en','es'].map(l=>[l,{s:txt(d.w[l]?.s,150),b:txt(d.w[l]?.b,5000)}])):S.w;await put('settings',n);return J({ok:1,settings:n})}
 if(a=='texts'){const o={en:{},es:{}};for(const l of['en','es'])for(const [k,v] of Object.entries(d[l]||{}))if(/^[a-z0-9]{1,6}$/.test(k)&&txt(v,1200))o[l][k]=txt(v,1200);await put('texts',o);return J({ok:1})}
 if(a=='products'){const ok=x=>/^(img\/[\w-]+\.webp|p[a-f0-9]{10})$/.test(x),N=(Array.isArray(d.products)?d.products:[]).slice(0,300).map(p=>({id:/^[a-z0-9]{2,20}$/.test(p.id)?p.id:randomBytes(5).toString('hex'),cat:p.cat=='handbags'?'handbags':'shoes',st:['list','soon','sale'].includes(p.st)?p.st:'list',price:txt(p.price,30),pay:txt(p.pay,400),photos:(p.photos||[]).filter(ok).slice(0,8),en:{n:txt(p.en?.n,80),d:txt(p.en?.d,800)},es:{n:txt(p.es?.n,80),d:txt(p.es?.d,800)}}));
  for(const p of N){if(!p.en.n&&!p.es.n)return J({error:'Falta el nombre del producto.'},400);if(!p.photos.length)return J({error:'Falta la foto de '+(p.es.n||p.en.n)+'.'},400);if(p.st=='sale'&&(!p.price||!/^https:\/\//.test(p.pay)))return J({error:'Para vender '+(p.es.n||p.en.n)+' faltan el precio y el link de pago, que empieza con https://'},400)}
  const old=(await get('products',[]))||[],use=new Set(N.flatMap(p=>p.photos));await put('products',N);await Promise.all(old.flatMap(p=>p.photos).filter(x=>x[0]=='p'&&!use.has(x)).map(x=>db().delete('photo/'+x)));return J({ok:1,products:N})}
 if(a=='photo'){const F=await get('photos',{});if(d.slot=='new'){const b=Buffer.from(String(d.data||''),'base64');if(b.length>4e6||b[0]!=0xff||b[1]!=0xd8)return J({error:'Esa foto no se pudo usar.'},400);const id='p'+randomBytes(5).toString('hex');await db().set('photo/'+id,b.buffer.slice(b.byteOffset,b.byteOffset+b.length));return J({ok:1,id})}if(!['hero','tshoes','tbags','bag'].includes(d.slot))return J({error:'Foto'},400);if(!d.data){delete F[d.slot];await db().delete('photo/'+d.slot)}else{const b=Buffer.from(String(d.data),'base64');if(b.length>4e6||b[0]!=0xff||b[1]!=0xd8)return J({error:'Esa foto no se pudo usar.'},400);await db().set('photo/'+d.slot,b.buffer.slice(b.byteOffset,b.byteOffset+b.length));F[d.slot]=Date.now()}await put('photos',F);return J({ok:1,photos:F})}
 if(a=='person'){const p=/^[a-f0-9]{24}$/.test(d.id)&&await get('p/'+d.id);if(!p)return J({error:'No está'},404);if(d.del)await db().delete('p/'+d.id);else await put('p/'+d.id,{...p,st:['Nueva','Contactada','Compró'].includes(d.st)?d.st:p.st,note:txt(d.note??p.note,500)});return J({ok:1})}
 const S=await settings(),msg=x=>Object.fromEntries(['en','es'].map(l=>[l,{s:txt(x?.[l]?.s,150),b:txt(x?.[l]?.b,8000)}]));
 if(a=='test'){if(!mail(S.notify))return J({error:'Pon primero tu correo en Ajustes.'},400);const m=msg(d.m),l=L(d.lang);if(!m[l].s||!m[l].b)return J({error:'Falta el asunto o el mensaje.'},400);await send(S,S.notify,'[Prueba] '+fill(m[l].s,{name:'Ana'}),fill(m[l].b,{name:'Ana'}),l,'',base);return J({ok:1})}
 if(a=='campaign'){if(!S.address)return J({error:'Pon en Ajustes la dirección postal: la ley la exige en correos de promoción.'},400);const m=msg(d.m),P=(await people()).filter(p=>!p.out);if(!P.length)return J({error:'Todavía no hay nadie en la lista.'},400);
  for(const l of['en','es'])if(P.some(p=>p.lang==l)&&(!m[l].s||!m[l].b))return J({error:`Falta el mensaje en ${l=='es'?'español':'inglés'}: hay personas en ese idioma.`},400);
  const id=randomBytes(8).toString('hex');await put('c/'+id,m);const C=await get('campaigns',[]);C.unshift({id,at:Date.now(),s:m.es.s||m.en.s,n:P.length});await put('campaigns',C.slice(0,50));return J({id,ids:P.map(p=>p.id)})}
 if(a=='send'){const m=/^[a-f0-9]{16}$/.test(d.id)&&await get('c/'+d.id);if(!m)return J({error:'No está'},404);
  const R=await Promise.all((d.ids||[]).filter(i=>/^[a-f0-9]{24}$/.test(i)).slice(0,10).map(async i=>{const p=await get('p/'+i),mk=`s/${d.id}/${i}`;if(!p||p.out||await get(mk))return{i,ok:1};try{await send(S,p.email,fill(m[p.lang].s,p),fill(m[p.lang].b,p),p.lang,await unsub(p,base),base,S.notify);await put(mk,1);return{i,ok:1}}catch(e){return{i,ok:0,e:e.message}}}));return J({r:R})}
 return J({error:'No existe'},404)
 }catch(e){return J({error:e.message?.startsWith('Brevo')||e.message?.startsWith('Falta')?e.message:'Algo falló. Inténtalo otra vez.'},500)}
};
export const config={path:'/api/*',rateLimit:{windowLimit:120,windowSize:60,aggregateBy:['ip','domain']}};
