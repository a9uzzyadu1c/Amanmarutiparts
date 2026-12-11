const encoder = new TextEncoder();
const decoder = new TextDecoder();
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const CLOUDINARY_FOLDER = 'maruti-auto-parts/parts';
const CLOUD_DATA_FOLDER = 'maruti-auto-parts/data';
const CLOUD_DATA_PUBLIC_ID = 'shop-data.json';
const NO_CHANGE = Symbol('no-change');
const VALID_CATEGORIES = new Set(['Engine', 'Wheels', 'Lighting', 'Interior', 'Brakes', 'Accessories']);
const STATIC_PATHS = new Set(['/', '/index.html', '/parts.html', '/product.html', '/about.html', '/contact.html', '/admin.html', '/styles.css', '/app.js', '/admin.js', '/products.js', '/maruti-auto-parts-logo.png']);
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
const limits = new Map();
let storageQueue = Promise.resolve();

const json = (data, status = 200, extraHeaders = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    ...extraHeaders
  }
});

function clean(value, max = 180) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function constantTimeEqual(left, right) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) difference |= (a[i] || 0) ^ (b[i] || 0);
  return difference === 0;
}

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function hmac(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

async function sessionFrom(request, env) {
  const token = (request.headers.get('Cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith('maruti_session='))?.slice('maruti_session='.length);
  if (!token || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;
  try {
    const expected = toBase64Url(await hmac(env.SESSION_SECRET, payload));
    if (!constantTimeEqual(signature, expected)) return null;
    const value = JSON.parse(decoder.decode(fromBase64Url(payload)));
    if (!Number.isFinite(value.expires) || value.expires < Date.now() || typeof value.csrf !== 'string') return null;
    return value;
  } catch {
    return null;
  }
}

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

async function requestBody(request) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY_BYTES) return { error: 'Request is too large. Product photos must be 2 MB or smaller.' };
  const text = await request.text();
  if (encoder.encode(text).byteLength > MAX_BODY_BYTES) return { error: 'Request is too large. Product photos must be 2 MB or smaller.' };
  try {
    const value = JSON.parse(text || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return { error: 'Invalid JSON.' };
    return value;
  } catch { return { error: 'Invalid JSON.' }; }
}

function limit(request, key, max, windowMs) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const slot = `${key}:${ip}`;
  const item = limits.get(slot) || { start: now, count: 0 };
  if (now - item.start > windowMs) { item.start = now; item.count = 0; }
  item.count++;
  limits.set(slot, item);
  if (limits.size > 5000) for (const [storedKey, stored] of limits) if (now - stored.start > windowMs) limits.delete(storedKey);
  return item.count > max;
}

function cloudStorageEnabled(env) {
  return Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

async function storageKey(env) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(env.CLOUDINARY_API_SECRET), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:encoder.encode(env.CLOUDINARY_CLOUD_NAME),info:encoder.encode('maruti-auto-parts-cloud-data-v1')}, material, {name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
}

async function encryptShopData(data, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128}, await storageKey(env), encoder.encode(JSON.stringify(data))));
  const splitAt = encrypted.length - 16;
  return JSON.stringify({version:1,iv:toBase64(iv),tag:toBase64(encrypted.slice(splitAt)),data:toBase64(encrypted.slice(0,splitAt))});
}

async function decryptShopData(payload, env) {
  const envelope = JSON.parse(payload);
  if (envelope.version !== 1 || !envelope.iv || !envelope.tag || !envelope.data) throw new Error('Cloudinary shop data has an unknown format.');
  const ciphertext = fromBase64(envelope.data);
  const tag = fromBase64(envelope.tag);
  const combined = new Uint8Array(ciphertext.length + tag.length);
  combined.set(ciphertext);
  combined.set(tag, ciphertext.length);
  const plaintext = await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(envelope.iv),tagLength:128}, await storageKey(env), combined);
  return JSON.parse(decoder.decode(plaintext));
}

function cloudDataUrl(cloudName) {
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/raw/upload/${CLOUD_DATA_FOLDER}/${CLOUD_DATA_PUBLIC_ID}?v=${Date.now()}`;
}

async function loadShopData(env) {
  if (!cloudStorageEnabled(env)) return {products:seed,inquiries:[]};
  const response = await fetch(cloudDataUrl(env.CLOUDINARY_CLOUD_NAME), {cache:'no-store'});
  if (response.status === 404) return {products:seed,inquiries:[]};
  if (!response.ok) throw new Error(`Could not load shop data from Cloudinary (${response.status}).`);
  const data = await decryptShopData(await response.text(), env);
  if (!Array.isArray(data.products) || !Array.isArray(data.inquiries)) throw new Error('Cloudinary shop data is incomplete.');
  return data;
}

async function saveShopData(data, env) {
  if (!cloudStorageEnabled(env)) {
    const error = new Error('Cloudinary storage is not configured. Add the three CLOUDINARY secrets in Cloudflare before changing stock.');
    error.status = 503;
    throw error;
  }
  const params = {folder:CLOUD_DATA_FOLDER,invalidate:true,overwrite:true,public_id:CLOUD_DATA_PUBLIC_ID,timestamp:Math.floor(Date.now()/1000)};
  const canonical = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&') + env.CLOUDINARY_API_SECRET;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', encoder.encode(canonical)));
  const signature = [...digest].map(value => value.toString(16).padStart(2, '0')).join('');
  const form = new FormData();
  form.append('file', new Blob([await encryptShopData(data, env)], {type:'application/json'}), CLOUD_DATA_PUBLIC_ID);
  for (const [key,value] of Object.entries(params)) form.append(key, String(value));
  form.append('api_key', env.CLOUDINARY_API_KEY);
  form.append('signature', signature);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/raw/upload`, {method:'POST',body:form,signal:AbortSignal.timeout(30000)});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error?.message || `Could not save shop data to Cloudinary (${response.status}).`);
}

async function updateShopData(env, mutator) {
  const operation = storageQueue.then(async () => {
    const data = await loadShopData(env);
    const result = mutator(data);
    if (result !== NO_CHANGE) await saveShopData(data, env);
    return result;
  });
  storageQueue = operation.catch(() => {});
  return operation;
}

async function getProducts(env) {
  return (await loadShopData(env)).products;
}

async function getInquiries(env) {
  return (await loadShopData(env)).inquiries;
}

function productImageUrls(product) {
  const images = Array.isArray(product.images) && product.images.length ? product.images : (product.image ? [product.image] : []);
  return [...new Set(images.filter(url => typeof url === 'string'))];
}

function cloudinaryPublicId(imageUrl, cloudName) {
  try {
    const parsed = new URL(imageUrl);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com' || parsed.search || parsed.hash) return null;
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments[0] !== cloudName || segments[1] !== 'image' || segments[2] !== 'upload') return null;
    const versionIndex = segments.findIndex((segment, index) => index > 2 && /^v\d+$/.test(segment));
    if (versionIndex < 0 || versionIndex === segments.length - 1) return null;
    const publicIdParts = segments.slice(versionIndex + 1);
    const last = publicIdParts[publicIdParts.length - 1];
    publicIdParts[publicIdParts.length - 1] = last.replace(/\.[a-zA-Z0-9]+$/, '');
    return publicIdParts.every(Boolean) ? publicIdParts.join('/') : null;
  } catch { return null; }
}

async function destroyCloudinaryImage(publicId, env) {
  const params = {invalidate:true,public_id:publicId,timestamp:Math.floor(Date.now()/1000)};
  const canonical = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&') + env.CLOUDINARY_API_SECRET;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', encoder.encode(canonical)));
  const signature = [...digest].map(value => value.toString(16).padStart(2, '0')).join('');
  const form = new FormData();
  for (const [key,value] of Object.entries(params)) form.append(key, String(value));
  form.append('api_key', env.CLOUDINARY_API_KEY);
  form.append('signature', signature);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/image/destroy`, {method:'POST',body:form,signal:AbortSignal.timeout(30000)});
  const result = await response.json().catch(() => ({}));
  if (!response.ok || (result.result && !['ok','not found'].includes(result.result))) throw new Error(result.error?.message || `Cloudinary image deletion failed (${response.status}).`);
}

async function deleteUnusedCloudinaryImages(candidates, env) {
  if (!candidates.length) return [];
  let current;
  try { current = await loadShopData(env); }
  catch (error) {
    console.error('Could not verify Cloudinary photo references before cleanup:', error);
    return [...new Set(candidates)];
  }
  const referenced = new Set(current.products.flatMap(productImageUrls).map(url => cloudinaryPublicId(url, env.CLOUDINARY_CLOUD_NAME)).filter(Boolean));
  const failures = [];
  for (const imageUrl of new Set(candidates)) {
    const publicId = cloudinaryPublicId(imageUrl, env.CLOUDINARY_CLOUD_NAME);
    if (!publicId) { failures.push(imageUrl); continue; }
    if (referenced.has(publicId)) continue;
    try { await destroyCloudinaryImage(publicId, env); }
    catch (error) { console.error('Could not remove unused Cloudinary part photo:', error); failures.push(imageUrl); }
  }
  return failures;
}

function durableWriteRequired(env) {
  if (!cloudStorageEnabled(env)) {
    const error = new Error('Cloudinary storage is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Cloudflare before changing stock.');
    error.status = 503;
    throw error;
  }
}

async function saveProduct(item, env, isNew = false) {
  durableWriteRequired(env);
  let obsoleteImages = [];
  const newImages = new Set(productImageUrls(item));
  const result = await updateShopData(env, data => {
    const at = data.products.findIndex(product => product.id === item.id);
    if (isNew && at >= 0) return NO_CHANGE;
    if (isNew) data.products.unshift(item);
    else if (at >= 0) {
      obsoleteImages = productImageUrls(data.products[at]).filter(url => !newImages.has(url));
      data.products[at] = item;
    }
    else return NO_CHANGE;
    return {conflict:false,missing:false};
  });
  if (result === NO_CHANGE) return isNew ? {conflict:true} : {missing:true};
  const cleanupFailures = await deleteUnusedCloudinaryImages(obsoleteImages, env);
  return {...result,cleanupWarning:cleanupFailures.length ? `${cleanupFailures.length} unused photo(s) could not be removed from Cloudinary.` : ''};
}

async function removeProduct(id, env) {
  durableWriteRequired(env);
  let oldImages = [];
  const result = await updateShopData(env, data => {
    const at = data.products.findIndex(product => product.id === id);
    if (at < 0) return NO_CHANGE;
    oldImages = productImageUrls(data.products[at]);
    data.products.splice(at, 1);
    return true;
  });
  if (result === NO_CHANGE) return {removed:false,cleanupWarning:''};
  const cleanupFailures = await deleteUnusedCloudinaryImages(oldImages, env);
  return {removed:true,cleanupWarning:cleanupFailures.length ? `${cleanupFailures.length} unused photo(s) could not be removed from Cloudinary.` : ''};
}

async function addInquiry(record, env) {
  durableWriteRequired(env);
  await updateShopData(env, data => {
    data.inquiries.unshift(record);
    data.inquiries = data.inquiries.slice(0, 2000);
    return true;
  });
}

async function removeInquiries(ids, env) {
  durableWriteRequired(env);
  const wanted = new Set([...new Set(ids)].filter(id => /^[0-9a-f-]{36}$/i.test(id)));
  if (!wanted.size) return;
  await updateShopData(env, data => {
    data.inquiries = data.inquiries.filter(inquiry => !wanted.has(inquiry.id));
    return true;
  });
}

function validateProduct(input, cloudName, idOverride) {
  const rawImages = Array.isArray(input.images) ? input.images : (input.image ? [input.image] : []);
  if (rawImages.length > 6) return null;
  const images = [];
  for (const image of rawImages) {
    if (typeof image !== 'string') return null;
    try {
      const parsed = new URL(image);
      if (!cloudName || parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com' || parsed.username || parsed.password || parsed.search || parsed.hash || !parsed.pathname.startsWith(`/${cloudName}/image/upload/`)) return null;
      images.push(parsed.href);
    } catch { return null; }
  }
  const item = {
    id: clean(idOverride || input.id, 50), name: clean(input.name, 100), category: clean(input.category, 30),
    price: Number(input.price), fit: clean(input.fit, 180), description: clean(input.description, 1200),
    condition: clean(input.condition, 60), stock: Number(input.stock), icon: clean(input.icon, 8) || '⚙️',
    color: /^#[0-9a-f]{6}$/i.test(input.color || '') ? input.color : '#eef1e9',
    image: images[0] || '', images, featured: Boolean(input.featured)
  };
  if (!/^[a-z0-9-]{2,50}$/.test(item.id) || !item.name || !VALID_CATEGORIES.has(item.category) || !Number.isInteger(item.price) || item.price < 1 || item.price > 10000000 || !item.fit || !item.condition || !Number.isInteger(item.stock) || item.stock < 0 || item.stock > 10000) return null;
  return item;
}

async function cloudinarySignature(env) {
  const timestamp = Math.floor(Date.now() / 1000);
  const canonical = `folder=${CLOUDINARY_FOLDER}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', encoder.encode(canonical)));
  const signature = [...digest].map(x => x.toString(16).padStart(2, '0')).join('');
  return { cloudName: env.CLOUDINARY_CLOUD_NAME, apiKey: env.CLOUDINARY_API_KEY, timestamp, signature, folder: CLOUDINARY_FOLDER };
}

async function api(request, env) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (request.method === 'GET' && pathname === '/api/health') return json({ ok: true, service: 'Maruti Auto Parts' });
  if (request.method === 'GET' && pathname === '/api/products') return json(await getProducts(env));
  if (request.method === 'GET' && pathname === '/api/session') {
    const session = await sessionFrom(request, env);
    return json({ authenticated: Boolean(session), csrf: session?.csrf || null });
  }

  if (request.method === 'POST' && pathname === '/api/login') {
    if (!sameOrigin(request)) return json({ error: 'Request origin could not be verified.' }, 403);
    if (limit(request, 'login', 8, 15 * 60 * 1000)) return json({ error: 'Too many requests. Please wait and try again.' }, 429, { 'Retry-After': '900' });
    if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return json({ error: 'Owner login is not fully configured in Cloudflare.' }, 503);
    const input = await requestBody(request);
    if (input.error) return json({ error: input.error }, 400);
    const email = clean(input.email, 254).toLowerCase();
    const password = clean(input.password, 200);
    const validEmail = constantTimeEqual(email, env.ADMIN_EMAIL.trim().toLowerCase());
    const validPassword = constantTimeEqual(password, env.ADMIN_PASSWORD);
    if (!validEmail || !validPassword) {
      await new Promise(resolve => setTimeout(resolve, 250));
      return json({ error: 'Email or password is incorrect.' }, 401);
    }
    const value = { expires: Date.now() + 8 * 60 * 60 * 1000, csrf: toBase64Url(crypto.getRandomValues(new Uint8Array(24))), nonce: toBase64Url(crypto.getRandomValues(new Uint8Array(16))) };
    const payload = toBase64Url(encoder.encode(JSON.stringify(value)));
    const signature = toBase64Url(await hmac(env.SESSION_SECRET, payload));
    return json({ authenticated: true, csrf: value.csrf }, 200, { 'Set-Cookie': `maruti_session=${payload}.${signature}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800` });
  }

  if (pathname.startsWith('/api/admin/')) {
    const session = await sessionFrom(request, env);
    if (!session) return json({ error: 'Owner login required.' }, 401);
    if (request.method !== 'GET' && (!sameOrigin(request) || request.headers.get('X-CSRF-Token') !== session.csrf)) return json({ error: 'Security token is missing or expired.' }, 403);
    if (request.method === 'GET' && pathname === '/api/admin/inquiries') {
      return json(await getInquiries(env));
    }
    if (request.method === 'POST' && pathname === '/api/admin/cloudinary-signature') {
      if (limit(request, 'cloudinary-signature', 30, 15 * 60 * 1000)) return json({ error: 'Too many requests. Please wait and try again.' }, 429, { 'Retry-After': '900' });
      if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return json({ error: 'Cloudinary is not configured. Add its credentials as Cloudflare secrets.' }, 503);
      return json(await cloudinarySignature(env));
    }
    if (request.method === 'POST' && pathname === '/api/admin/cloudinary-delete-unused') {
      const input = await requestBody(request);
      if (input.error) return json({ error: input.error }, 400);
      if (typeof input.image !== 'string' || !cloudinaryPublicId(input.image, env.CLOUDINARY_CLOUD_NAME)) return json({ error: 'That Cloudinary photo URL is not valid.' }, 400);
      const failures = await deleteUnusedCloudinaryImages([input.image], env);
      return json({ ok: true,cleanupWarning:failures.length ? 'Photo is no longer in this form, but Cloudinary could not delete it. Try again after saving.' : '' });
    }
    if (request.method === 'POST' && pathname === '/api/admin/products') {
      const input = await requestBody(request);
      if (input.error) return json({ error: input.error }, 400);
      const item = validateProduct(input, env.CLOUDINARY_CLOUD_NAME);
      if (!item) return json({ error: 'Check the product name, category, price, fitment, condition, and stock.' }, 400);
      const result = await saveProduct(item, env, true);
      if (result.conflict) return json({ error: 'That product ID already exists.' }, 409);
      return json(item, 201);
    }
    const match = pathname.match(/^\/api\/admin\/products\/([a-z0-9-]+)$/);
    if (match && request.method === 'PUT') {
      const input = await requestBody(request);
      if (input.error) return json({ error: input.error }, 400);
      const item = validateProduct(input, env.CLOUDINARY_CLOUD_NAME, match[1]);
      if (!item) return json({ error: 'Check the product details and stock.' }, 400);
      const result = await saveProduct(item, env, false);
      if (result.missing) return json({ error: 'Product not found.' }, 404);
      return json({...item,cleanupWarning:result.cleanupWarning});
    }
    if (match && request.method === 'DELETE') {
      const result = await removeProduct(match[1], env);
      if (!result.removed) return json({ error: 'Product not found.' }, 404);
      return json({ ok: true,cleanupWarning:result.cleanupWarning });
    }
    if (request.method === 'DELETE' && pathname === '/api/admin/inquiries') {
      const input = await requestBody(request);
      if (input.error) return json({ error: input.error }, 400);
      await removeInquiries(Array.isArray(input.ids) ? input.ids.map(String) : [], env);
      return json({ ok: true });
    }
    return json({ error: 'Admin endpoint not found.' }, 404);
  }

  if (request.method === 'POST' && pathname === '/api/inquiries') {
    if (!sameOrigin(request)) return json({ error: 'Request origin could not be verified.' }, 403);
    if (limit(request, 'inquiry', 5, 10 * 60 * 1000)) return json({ error: 'Too many requests. Please wait and try again.' }, 429, { 'Retry-After': '600' });
    const input = await requestBody(request);
    if (input.error) return json({ error: input.error }, 400);
    if (clean(input.website, 200)) return json({ ok: true }, 202);
    const name = clean(input.name, 100);
    const digits = clean(input.phone, 30).replace(/\D/g, '');
    const phoneLocal = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    const vehicle = clean(input.vehicle, 120);
    const message = clean(input.message, 2000);
    const productId = clean(input.productId, 50);
    if (name.length < 2 || !/^[6-9]\d{9}$/.test(phoneLocal) || message.length < 8) return json({ error: 'Enter your name, a valid 10-digit Indian mobile number, and a message of at least 8 characters.' }, 400);
    const products = await getProducts(env);
    const part = products.find(product => product.id === productId);
    const record = { id: crypto.randomUUID(), name, phone: '+91' + phoneLocal, vehicle, message, productId: part?.id || '', productName: part?.name || '', createdAt: new Date().toISOString(), status: 'New' };
    await addInquiry(record, env);
    return json({ ok: true, message: 'Your question has been sent to the shop.' }, 201);
  }

  if (request.method === 'POST' && pathname === '/api/logout') {
    const session = await sessionFrom(request, env);
    if (!session || !sameOrigin(request) || request.headers.get('X-CSRF-Token') !== session.csrf) return json({ error: 'Security token is missing or expired.' }, 403);
    return json({ ok: true }, 200, { 'Set-Cookie': 'maruti_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });
  }
  return json({ error: 'Not found.' }, 404);
}

async function handle(request, env) {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return api(request, env);
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, HEAD' });
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!STATIC_PATHS.has(path)) return json({ error: 'Page not found.' }, 404);
  const assetRequest = new Request(new URL(path, url.origin), request);
  const response = await env.ASSETS.fetch(assetRequest);
  if (!response.ok) return response;
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data: https://res.cloudinary.com; connect-src 'self' https://api.cloudinary.com; form-action 'self'; frame-ancestors 'none'");
  headers.set('Cache-Control', ['.html', '.js', '.css'].some(ext => path.endsWith(ext)) ? 'no-cache' : 'public, max-age=3600');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (error) {
      console.error('Worker request failed:', error);
      return json({ error: error.status === 503 ? error.message : 'Something went wrong. Please try again.' }, error.status || 500);
    }
  }
};
