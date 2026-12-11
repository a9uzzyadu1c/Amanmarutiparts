'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const PORT = Number(process.env.PORT || 3000);
const OWNER_EMAIL = (process.env.Admin_EMAIL || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const OWNER_PASSWORD = process.env.Admin_PASSWORD || process.env.ADMIN_PASSWORD || '';
const CLOUDINARY_CLOUD_NAME = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
const CLOUDINARY_API_KEY = (process.env.CLOUDINARY_API_KEY || '').trim();
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET || '';
const CLOUDINARY_FOLDER = 'maruti-auto-parts/parts';
const CLOUD_DATA_FOLDER = 'maruti-auto-parts/data';
const CLOUD_DATA_PUBLIC_ID = 'shop-data.json';
const cloudStorageEnabled = Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
const production = process.env.NODE_ENV === 'production';
const MAX_JSON_BYTES = 3 * 1024 * 1024;
const MIME = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const sessions = new Map();
const limits = new Map();
if (!OWNER_EMAIL || OWNER_PASSWORD.length < 12) {
  console.error('Set Admin_EMAIL and Admin_PASSWORD (at least 12 characters) before starting. No default owner login is created.');
  process.exit(1);
}
fs.mkdirSync(DATA, {recursive:true});
const passwordSalt = crypto.randomBytes(16);
const passwordHash = crypto.scryptSync(OWNER_PASSWORD, passwordSalt, 64);
delete process.env.Admin_PASSWORD;
delete process.env.ADMIN_PASSWORD;

const seed = [
  {id:'wheel-17',name:'OEM Alloy Wheel, 17 inch',category:'Wheels',price:12500,fit:'Fits select Hyundai Creta models',condition:'Like new',stock:2,icon:'🛞',color:'#eef1e9',featured:true},
  {id:'civic-light',name:'LED Headlight Assembly',category:'Lighting',price:4800,fit:'Fits select Honda City models',condition:'Tested',stock:1,icon:'💡',color:'#edf1f4',featured:true},
  {id:'intake-kit',name:'Performance Air Intake Kit',category:'Engine',price:7500,fit:'Fits select Hyundai and Kia models',condition:'Great condition',stock:1,icon:'🔩',color:'#f4eee7',featured:true},
  {id:'shift-knob',name:'Leather Shift Knob',category:'Interior',price:1800,fit:'Universal · 5 speed',condition:'New',stock:4,icon:'🕹️',color:'#f3eef2',featured:true},
  {id:'brake-caliper',name:'Front Brake Caliper Set',category:'Brakes',price:6200,fit:'Fits select Tata Nexon models',condition:'Tested',stock:1,icon:'🔧',color:'#f3eee8'},
  {id:'turbo',name:'Turbocharger Assembly',category:'Engine',price:28500,fit:'Fits select Volkswagen Polo / Skoda Rapid models',condition:'Good condition',stock:1,icon:'🌀',color:'#edf2ec'},
  {id:'floor-mats',name:'All Weather Floor Mats',category:'Interior',price:2400,fit:'Fits 2020–24 Hyundai Creta',condition:'Like new',stock:2,icon:'🧰',color:'#f2f1e9'},
  {id:'roof-bars',name:'Roof Rack Cross Bars',category:'Accessories',price:5900,fit:'Universal · 48 inch',condition:'Ready to go',stock:1,icon:'🚙',color:'#eaf0ed'}
];
function readJson(name, fallback) {
  const file = path.join(DATA, name);
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; writeJson(name, fallback); return fallback; }
}
function writeJson(name, value) {
  const target = path.join(DATA, name);
  const temporary = `${target}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2), {mode:0o600});
  fs.renameSync(temporary, target);
}
function oldFile(name) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
const storageKey = cloudStorageEnabled
  ? crypto.hkdfSync('sha256', Buffer.from(CLOUDINARY_API_SECRET), Buffer.from(CLOUDINARY_CLOUD_NAME), Buffer.from('maruti-auto-parts-cloud-data-v1'), 32)
  : null;
let storageQueue = Promise.resolve();
const NO_CHANGE = Symbol('no-change');
function cloudinarySignature(params) {
  const canonical = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
  return crypto.createHash('sha1').update(canonical + CLOUDINARY_API_SECRET).digest('hex');
}
function encryptShopData(data) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', storageKey, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return JSON.stringify({version:1,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:encrypted.toString('base64')});
}
function decryptShopData(payload) {
  const envelope = JSON.parse(payload);
  if (envelope.version !== 1 || !envelope.iv || !envelope.tag || !envelope.data) throw new Error('Cloudinary shop data has an unknown format.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', storageKey, Buffer.from(envelope.iv,'base64'));
  decipher.setAuthTag(Buffer.from(envelope.tag,'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.data,'base64')),decipher.final()]).toString('utf8'));
}
function localShopData() {
  return {products:oldFile('products.json') || seed, inquiries:oldFile('inquiries.json') || []};
}
function cloudDataUrl(cacheBust=Date.now()) {
  return `https://res.cloudinary.com/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/raw/upload/${CLOUD_DATA_FOLDER}/${CLOUD_DATA_PUBLIC_ID}?v=${cacheBust}`;
}
async function loadShopData() {
  if (!cloudStorageEnabled) return {products:readJson('products.json',seed),inquiries:readJson('inquiries.json',[])};
  const response=await fetch(cloudDataUrl(),{signal:AbortSignal.timeout(15000),cache:'no-store'});
  if(response.status===404)return localShopData();
  if(!response.ok)throw new Error(`Could not load shop data from Cloudinary (${response.status}).`);
  const data=decryptShopData(await response.text());
  if(!Array.isArray(data.products)||!Array.isArray(data.inquiries))throw new Error('Cloudinary shop data is incomplete.');
  return data;
}
async function saveShopData(data) {
  if(!cloudStorageEnabled){writeJson('products.json',data.products);writeJson('inquiries.json',data.inquiries);return;}
  const params={folder:CLOUD_DATA_FOLDER,invalidate:true,overwrite:true,public_id:CLOUD_DATA_PUBLIC_ID,timestamp:Math.floor(Date.now()/1000)};
  const form=new FormData();
  form.append('file',new Blob([encryptShopData(data)],{type:'application/json'}),CLOUD_DATA_PUBLIC_ID);
  for(const [key,value] of Object.entries(params))form.append(key,String(value));
  form.append('api_key',CLOUDINARY_API_KEY);
  form.append('signature',cloudinarySignature(params));
  const response=await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/raw/upload`,{method:'POST',body:form,signal:AbortSignal.timeout(30000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error?.message||`Could not save shop data to Cloudinary (${response.status}).`);
}
async function updateShopData(mutator) {
  const operation=storageQueue.then(async()=>{
    const data=await loadShopData();
    const result=mutator(data);
    if(result!==NO_CHANGE)await saveShopData(data);
    return result;
  });
  storageQueue=operation.catch(()=>{});
  return operation;
}
function durableWriteRequired() {
  if (production && !cloudStorageEnabled) {
    const error = new Error('Cloudinary storage is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Render before changing stock.');
    error.status = 503;
    throw error;
  }
}
async function getProducts() {
  return (await loadShopData()).products;
}
async function saveProduct(item, isNew=false) {
  durableWriteRequired();
  return updateShopData(data=>{
    const at=data.products.findIndex(x=>x.id===item.id);
    if(isNew&&at>=0)return NO_CHANGE;
    if(isNew)data.products.unshift(item);else if(at>=0)data.products[at]=item;else return NO_CHANGE;
    return {item,conflict:false,missing:false};
  }).then(result=>result===NO_CHANGE?(isNew?{conflict:true}:{missing:true}):result);
}
async function removeProduct(id) {
  durableWriteRequired();
  return updateShopData(data=>{const at=data.products.findIndex(x=>x.id===id);if(at<0)return NO_CHANGE;data.products.splice(at,1);return true;}).then(result=>result!==NO_CHANGE);
}
async function getInquiries() {
  return (await loadShopData()).inquiries;
}
async function addInquiry(record) {
  durableWriteRequired();
  await updateShopData(data=>{data.inquiries.unshift(record);data.inquiries=data.inquiries.slice(0,2000);return true;});
}
async function removeInquiries(ids) {
  durableWriteRequired();
  const safeIds=[...new Set(ids)].filter(id=>/^[0-9a-f-]{36}$/i.test(id));
  if(!safeIds.length)return;
  const wanted=new Set(safeIds);
  await updateShopData(data=>{data.inquiries=data.inquiries.filter(x=>!wanted.has(x.id));return true;});
}
function send(res, status, data, extra={}) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()',...(production?{'Strict-Transport-Security':'max-age=31536000; includeSubDomains'}:{}),...extra});
  res.end(JSON.stringify(data));
}
function cookieOptions(token) { return `maruti_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${production?'; Secure':''}`; }
function getSession(req) {
  const value = (req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith('maruti_session='))?.slice(15);
  const session = value && sessions.get(value);
  if (!session || session.expires < Date.now()) { if(value) sessions.delete(value); return null; }
  return {token:value, ...session};
}
function sameOrigin(req) {
  const origin = req.headers.origin;
  return Boolean(origin && new URL(origin).host === req.headers.host);
}
function limited(req, res, key, max, windowMs) {
  const now = Date.now(), ip = req.socket.remoteAddress || 'unknown';
  const slot = `${key}:${ip}`, item = limits.get(slot) || {start:now,count:0};
  if (now-item.start > windowMs) { item.start=now; item.count=0; }
  item.count++; limits.set(slot,item);
  if (limits.size > 5000) for (const [k,v] of limits) if (now-v.start > windowMs) limits.delete(k);
  if (item.count <= max) return false;
  send(res,429,{error:'Too many requests. Please wait and try again.'},{'Retry-After':String(Math.ceil((windowMs-(now-item.start))/1000))}); return true;
}
function body(req, res) {
  return new Promise(resolve => {
    const chunks=[];let size=0,tooLarge=false;
    req.on('data',chunk=>{size+=chunk.length;if(size>MAX_JSON_BYTES){tooLarge=true;return;}chunks.push(chunk);});
    req.on('end',()=>{if(tooLarge){send(res,413,{error:'Request is too large. Product photos must be 2 MB or smaller.'});return resolve(null);}try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}'));}catch{send(res,400,{error:'Invalid JSON.'});resolve(null);}});
  });
}
const clean = (v,n=180) => typeof v === 'string' ? v.trim().slice(0,n) : '';
const validCategories = new Set(['Engine','Wheels','Lighting','Interior','Brakes','Accessories']);
function validateProduct(input) {
  const rawImages=Array.isArray(input.images)?input.images:(input.image?[input.image]:[]);
  if(rawImages.length>6)return null;
  const images=[];
  for(const image of rawImages){
    if(typeof image!=='string')return null;
    try {
      const parsed=new URL(image);
      if(!CLOUDINARY_CLOUD_NAME||parsed.protocol!=='https:'||parsed.hostname!=='res.cloudinary.com'||parsed.username||parsed.password||parsed.search||parsed.hash||!parsed.pathname.startsWith('/'+CLOUDINARY_CLOUD_NAME+'/image/upload/'))return null;
      images.push(parsed.href);
    } catch { return null; }
  }
  const item={id:clean(input.id,50),name:clean(input.name,100),category:clean(input.category,30),price:Number(input.price),fit:clean(input.fit,180),description:clean(input.description,1200),condition:clean(input.condition,60),stock:Number(input.stock),icon:clean(input.icon,8)||'⚙️',color:/^#[0-9a-f]{6}$/i.test(input.color||'')?input.color:'#eef1e9',image:images[0]||'',images,featured:Boolean(input.featured)};
  if (!/^[a-z0-9-]{2,50}$/.test(item.id)||!item.name||!validCategories.has(item.category)||!Number.isInteger(item.price)||item.price<1||item.price>10000000||!item.fit||!item.condition||!Number.isInteger(item.stock)||item.stock<0||item.stock>10000) return null;
  return item;
}
async function route(req,res) {
  const url=new URL(req.url,`http://${req.headers.host||'localhost'}`), pathname=url.pathname;
  if (req.method==='GET'&&pathname==='/api/products') return send(res,200,await getProducts());
  if (req.method==='GET'&&pathname==='/api/session') {const s=getSession(req);return send(res,200,{authenticated:Boolean(s),csrf:s?.csrf||null});}
  if (req.method==='POST'&&pathname==='/api/login') {
    if(!sameOrigin(req)) return send(res,403,{error:'Request origin could not be verified.'});
    if(limited(req,res,'login',8,15*60*1000))return;
    const input=await body(req,res); if(!input)return;
    const email=clean(input.email,254).toLowerCase(), supplied=Buffer.from(clean(input.password,200));
    const candidate=crypto.scryptSync(supplied,passwordSalt,64);
    const valid=crypto.timingSafeEqual(candidate,passwordHash)&&email===OWNER_EMAIL;
    supplied.fill(0);candidate.fill(0);
    if(!valid){await new Promise(r=>setTimeout(r,250));return send(res,401,{error:'Email or password is incorrect.'});}
    const token=crypto.randomBytes(32).toString('base64url'), csrf=crypto.randomBytes(24).toString('base64url');
    sessions.set(token,{csrf,expires:Date.now()+8*60*60*1000});
    return send(res,200,{authenticated:true,csrf},{'Set-Cookie':cookieOptions(token)});
  }
  if(pathname.startsWith('/api/admin/')) {
    const session=getSession(req);
    if(!session)return send(res,401,{error:'Owner login required.'});
    if(req.method!=='GET'&&(!sameOrigin(req)||req.headers['x-csrf-token']!==session.csrf))return send(res,403,{error:'Security token is missing or expired.'});
    if(req.method==='GET'&&pathname==='/api/admin/inquiries')return send(res,200,await getInquiries());
    if(req.method==='POST'&&pathname==='/api/admin/cloudinary-signature'){
      if(limited(req,res,'cloudinary-signature',30,15*60*1000))return;
      if(!CLOUDINARY_CLOUD_NAME||!CLOUDINARY_API_KEY||!CLOUDINARY_API_SECRET)return send(res,503,{error:'Cloudinary is not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Render.'});
      const timestamp=Math.floor(Date.now()/1000),params=`folder=${CLOUDINARY_FOLDER}&timestamp=${timestamp}`;
      const signature=crypto.createHash('sha1').update(params+CLOUDINARY_API_SECRET).digest('hex');
      return send(res,200,{cloudName:CLOUDINARY_CLOUD_NAME,apiKey:CLOUDINARY_API_KEY,timestamp,signature,folder:CLOUDINARY_FOLDER});
    }
    if(req.method==='POST'&&pathname==='/api/admin/products'){
      const input=await body(req,res);if(!input)return;const item=validateProduct(input);if(!item)return send(res,400,{error:'Check the product name, category, price, fitment, condition, and stock.'});
      const result=await saveProduct(item,true);if(result.conflict)return send(res,409,{error:'That product ID already exists.'});return send(res,201,item);
    }
    const match=pathname.match(/^\/api\/admin\/products\/([a-z0-9-]+)$/);
    if(match&&(req.method==='PUT'||req.method==='DELETE')){
      if(req.method==='DELETE'){if(!await removeProduct(match[1]))return send(res,404,{error:'Product not found.'});return send(res,200,{ok:true});}
      const input=await body(req,res);if(!input)return;const item=validateProduct({...input,id:match[1]});if(!item)return send(res,400,{error:'Check the product details and stock.'});const result=await saveProduct(item,false);if(result.missing)return send(res,404,{error:'Product not found.'});return send(res,200,item);
    }
    if(req.method==='DELETE'&&pathname==='/api/admin/inquiries'){
      const input=await body(req,res);if(!input)return;await removeInquiries(Array.isArray(input.ids)?input.ids.map(String):[]);return send(res,200,{ok:true});
    }
    return send(res,404,{error:'Admin endpoint not found.'});
  }
  if(req.method==='POST'&&pathname==='/api/inquiries'){
    if(!sameOrigin(req))return send(res,403,{error:'Request origin could not be verified.'});if(limited(req,res,'inquiry',5,10*60*1000))return;
    const input=await body(req,res);if(!input)return;
    if(clean(input.website,200))return send(res,202,{ok:true});
    const name=clean(input.name,100),phoneDigits=clean(input.phone,30).replace(/\D/g,''),phoneLocal=phoneDigits.length===12&&phoneDigits.startsWith('91')?phoneDigits.slice(2):phoneDigits,vehicle=clean(input.vehicle,120),message=clean(input.message,2000),productId=clean(input.productId,50);
    if(name.length<2||!/^[6-9]\d{9}$/.test(phoneLocal)||message.length<8)return send(res,400,{error:'Enter your name, a valid 10-digit Indian mobile number, and a message of at least 8 characters.'});
    const products=await getProducts(),part=products.find(p=>p.id===productId);
    await addInquiry({id:crypto.randomUUID(),name,phone:'+91'+phoneLocal,vehicle,message,productId:part?.id||'',productName:part?.name||'',createdAt:new Date().toISOString(),status:'New'});return send(res,201,{ok:true,message:'Your question has been sent to the shop.'});
  }
  if(req.method==='POST'&&pathname==='/api/logout'){
    const s=getSession(req);if(!s||!sameOrigin(req)||req.headers['x-csrf-token']!==s.csrf)return send(res,403,{error:'Security token is missing or expired.'});sessions.delete(s.token);return send(res,200,{ok:true},{'Set-Cookie':'maruti_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+(production?'; Secure':'')});
  }
  if(req.method==='GET'){
    const allowed=new Set(['/','/index.html','/parts.html','/about.html','/contact.html','/product.html','/admin.html','/styles.css','/app.js','/admin.js','/maruti-auto-parts-logo.png']);
    if(!allowed.has(pathname))return send(res,404,{error:'Page not found.'});
    const file=pathname==='/'?'index.html':pathname, target=path.join(ROOT,file);
    if(!fs.existsSync(target))return send(res,404,{error:'File not found.'});
    const extension=path.extname(target);
    const cacheControl=['.html','.js','.css'].includes(extension)?'no-cache':'public, max-age=3600';
    res.writeHead(200,{'Content-Type':MIME[extension]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()',...(production?{'Strict-Transport-Security':'max-age=31536000; includeSubDomains'}:{}),'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data: https://res.cloudinary.com; connect-src 'self' https://api.cloudinary.com; form-action 'self'; frame-ancestors 'none'",'Cache-Control':cacheControl});
    return fs.createReadStream(target).pipe(res);
  }
  return send(res,405,{error:'Method not allowed.'});
}
const server=http.createServer((req,res)=>{Promise.resolve(route(req,res)).catch(error=>{console.error(error);if(!res.headersSent)send(res,error.status||500,{error:error.status===503?error.message:'Something went wrong. Please try again.'});else res.destroy();});});
server.listen(PORT,'0.0.0.0',()=>console.log(`Maruti Auto Parts listening on port ${PORT}`));
