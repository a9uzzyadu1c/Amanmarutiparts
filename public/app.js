(() => {
  const params = new URLSearchParams(location.search);
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const categories = ['Engine', 'Wheels', 'Lighting', 'Interior', 'Brakes', 'Accessories'];
  const OWNER_WHATSAPP = '919149059908';
  const cartKey = 'maruti-cart-v1';
  let products = [];
  let cart = [];
  let cartCustomerName = '';
  let cartCustomerPhone = '';
  let cartVehicle = '';
  let selected = params.get('category') || 'All';
  let searchText = (params.get('q') || '').trim().toLowerCase();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  document.querySelectorAll('[data-year]').forEach(node => node.textContent = new Date().getFullYear());

  const themeKey = 'maruti-theme-v1';
  function setTheme(value) {
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem(themeKey, value); } catch {}
    document.querySelectorAll('.theme-toggle').forEach(button => {
      button.textContent = value === 'dark' ? '☀' : '☾';
      button.setAttribute('aria-label', value === 'dark' ? 'Switch to bright theme' : 'Switch to dark theme');
      button.title = value === 'dark' ? 'Switch to bright theme' : 'Switch to dark theme';
    });
  }
  let savedTheme = 'bright';
  try { savedTheme = localStorage.getItem(themeKey) || 'bright'; } catch {}
  setTheme(savedTheme);
  document.querySelectorAll('.theme-toggle').forEach(button => button.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'bright' : 'dark')));
  document.querySelectorAll('.menu-toggle').forEach(button => {
    const menu = document.getElementById(button.getAttribute('aria-controls'));
    const close = () => { menu?.classList.remove('is-open'); button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-label', 'Open navigation menu'); button.classList.remove('is-open'); };
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
      button.classList.toggle('is-open', open); menu?.classList.toggle('is-open', open);
    });
    menu?.querySelectorAll('a').forEach(link => link.addEventListener('click', close));
    document.addEventListener('click', event => { if (!button.contains(event.target) && !menu?.contains(event.target)) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  });

  const photosFor = item => Array.isArray(item.images) && item.images.length ? item.images : (item.image ? [item.image] : []);
  try { const saved = JSON.parse(localStorage.getItem(cartKey) || '[]'); if (Array.isArray(saved)) cart = saved.filter(row => row && typeof row.id === 'string' && Number.isInteger(row.qty) && row.qty > 0); } catch {}
  const cartButton = document.createElement('button');
  cartButton.className = 'cart-toggle floating-cart'; cartButton.type = 'button'; cartButton.setAttribute('aria-label', 'Open shopping cart'); cartButton.setAttribute('aria-expanded','false'); cartButton.innerHTML = '<span aria-hidden="true">🛒</span><span>Cart</span><b data-cart-count>0</b>';
  if (document.querySelector('.admin-page')) document.body.classList.add('admin-portal');
  document.body.classList.toggle('has-floating-call', Boolean(document.querySelector('.floating-call')));
  document.body.append(cartButton);
  const cartLayer = document.createElement('div');
  cartLayer.className = 'cart-layer'; cartLayer.hidden = true;
  cartLayer.innerHTML = '<button class="cart-backdrop" type="button" data-cart-close aria-label="Close cart"></button><section class="cart-panel" role="dialog" aria-modal="true" aria-labelledby="cart-title"><header class="cart-heading"><div><p class="eyebrow dark-eyebrow">Order request</p><h2 id="cart-title">Your cart</h2></div><button class="cart-close" type="button" data-cart-close aria-label="Close cart">×</button></header><div class="cart-items" data-cart-items></div><div class="cart-empty" data-cart-empty>Your cart is empty. Add a part to begin.</div><div class="cart-checkout" data-cart-checkout hidden><label>Your name (optional)<input data-cart-name maxlength="80" placeholder="Name"></label><label>Mobile number<input data-cart-phone type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="+91 98765 43210" required></label><label>Vehicle (optional)<input data-cart-vehicle maxlength="100" placeholder="Year, make, model"></label><div class="cart-total"><span>Estimated total</span><strong data-cart-total></strong></div><p>Shop pickup only · Home delivery is unavailable. Availability and final price are confirmed by the owner.</p><button class="btn btn-dark cart-whatsapp" type="button" data-cart-send>Send cart to owner on WhatsApp&nbsp; ↗</button><small class="cart-status" data-cart-status role="status"></small></div></section>';
  document.body.append(cartLayer);
  const persistCart = () => { try { localStorage.setItem(cartKey, JSON.stringify(cart)); } catch {} };
  function updateCartCount() {
    const count = cart.reduce((sum, row) => sum + row.qty, 0);
    const badge = cartButton.querySelector('[data-cart-count]'); badge.textContent = String(count); badge.hidden = !count;
    cartButton.setAttribute('aria-label', `Open shopping cart, ${count} ${count === 1 ? 'item' : 'items'}`);
  }
  function cartItemMarkup(row) {
    const item = products.find(product => product.id === row.id);
    if (!item) return '';
    const photos = photosFor(item);
    const image = photos.length ? '<img src="' + esc(photos[0]) + '" alt="">' : '<span>' + esc(item.icon || '⚙️') + '</span>';
    return '<article class="cart-item"><div class="cart-item-image">' + image + '</div><div class="cart-item-main"><a href="product.html?id=' + encodeURIComponent(item.id) + '">' + esc(item.name) + '</a><small>' + money.format(item.price) + ' each · ' + (Number(item.stock) > 0 ? item.stock + ' available' : 'Out of stock') + '</small><div class="cart-qty"><button type="button" data-cart-step="-1" data-cart-id="' + esc(item.id) + '" aria-label="Decrease ' + esc(item.name) + ' quantity">−</button><span>' + row.qty + '</span><button type="button" data-cart-step="1" data-cart-id="' + esc(item.id) + '" aria-label="Increase ' + esc(item.name) + ' quantity" ' + (row.qty >= Number(item.stock) ? 'disabled' : '') + '>+</button><button type="button" class="cart-remove" data-cart-remove="' + esc(item.id) + '">Remove</button></div></div><strong class="cart-line-total">' + money.format(item.price * row.qty) + '</strong></article>';
  }
  function renderCart() {
    updateCartCount();
    const rows = cart.map(row => ({...row, product:products.find(item => item.id === row.id)})).filter(row => row.product);
    cart = rows.map(({id,qty}) => ({id,qty})); persistCart();
    cartLayer.querySelector('[data-cart-items]').innerHTML = rows.map(cartItemMarkup).join('');
    const empty = rows.length === 0;
    cartLayer.querySelector('[data-cart-empty]').hidden = !empty;
    cartLayer.querySelector('[data-cart-checkout]').hidden = empty;
    cartLayer.querySelector('[data-cart-total]').textContent = money.format(rows.reduce((sum,row) => sum + row.product.price * row.qty, 0));
    cartLayer.querySelector('[data-cart-name]').value = cartCustomerName;
    cartLayer.querySelector('[data-cart-phone]').value = cartCustomerPhone;
    cartLayer.querySelector('[data-cart-vehicle]').value = cartVehicle;
    cartLayer.querySelector('[data-cart-status]').textContent = '';
    const unavailable = rows.some(row => Number(row.product.stock) < row.qty || Number(row.product.stock) <= 0);
    const send = cartLayer.querySelector('[data-cart-send]'); send.disabled = unavailable;
    if (unavailable) cartLayer.querySelector('[data-cart-status]').textContent = 'Please adjust quantities: some parts are no longer available in that amount.';
  }
  function openCart() { renderCart(); cartLayer.hidden = false; cartButton.setAttribute('aria-expanded','true'); document.body.classList.add('cart-open'); cartLayer.querySelector('[data-cart-close]')?.focus(); }
  function closeCart() { cartLayer.hidden = true; cartButton.setAttribute('aria-expanded','false'); document.body.classList.remove('cart-open'); cartButton.focus(); }
  function addToCart(id) {
    const item = products.find(product => product.id === id); if (!item || Number(item.stock) < 1) return false;
    const existing = cart.find(row => row.id === id);
    if (existing) { if (existing.qty >= Number(item.stock)) { openCart(); cartLayer.querySelector('[data-cart-status]').textContent = 'Only ' + item.stock + ' available.'; return false; } existing.qty += 1; }
    else cart.push({id,qty:1});
    persistCart(); renderCart();
    cartButton.classList.remove('cart-added'); void cartButton.offsetWidth; cartButton.classList.add('cart-added');
    return true;
  }
  cartButton.addEventListener('click', openCart);
  cartLayer.querySelector('[data-cart-name]').addEventListener('input',event=>{cartCustomerName=event.target.value;});
  cartLayer.querySelector('[data-cart-phone]').addEventListener('input',event=>{cartCustomerPhone=event.target.value;});
  cartLayer.querySelector('[data-cart-vehicle]').addEventListener('input',event=>{cartVehicle=event.target.value;});
  cartLayer.addEventListener('click', event => {
    if (event.target.closest('[data-cart-close]')) return closeCart();
    const step = event.target.closest('[data-cart-step]');
    if (step) { const row=cart.find(item=>item.id===step.dataset.cartId), product=products.find(item=>item.id===step.dataset.cartId); if(row&&product){row.qty+=Number(step.dataset.cartStep);if(row.qty<=0)cart=cart.filter(item=>item.id!==step.dataset.cartId);else row.qty=Math.min(row.qty,Number(product.stock));persistCart();renderCart();} return; }
    const remove = event.target.closest('[data-cart-remove]');
    if (remove) { cart=cart.filter(item=>item.id!==remove.dataset.cartRemove);persistCart();renderCart();return; }
    if (event.target.closest('[data-cart-send]')) {
      const rows=cart.map(row=>({...row,product:products.find(item=>item.id===row.id)})).filter(row=>row.product);
      if (!rows.length || rows.some(row=>Number(row.product.stock)<row.qty||Number(row.product.stock)<=0)) return;
      const name=cartCustomerName.trim(),vehicle=cartVehicle.trim(),phoneDigits=cartCustomerPhone.replace(/\D/g,'');
      const phone=phoneDigits.length===12&&phoneDigits.startsWith('91')?phoneDigits.slice(2):phoneDigits;
      if(!/^[6-9]\d{9}$/.test(phone)){cartLayer.querySelector('[data-cart-status]').textContent='Enter a valid 10-digit Indian mobile number.';cartLayer.querySelector('[data-cart-phone]').focus();return;}
      const total=rows.reduce((sum,row)=>sum+row.product.price*row.qty,0);
      const lines=['Namaste, I would like to order these auto parts:','',...rows.map((row,index)=>`${index+1}. ${row.product.name} × ${row.qty} — ${money.format(row.product.price)} each = ${money.format(row.product.price*row.qty)}\n   Category: ${row.product.category}\n   Fitment: ${row.product.fit}\n   Details: ${new URL('product.html?id='+encodeURIComponent(row.product.id),location.href).href}`),'',`Estimated total: ${money.format(total)}`,`Mobile: +91 ${phone.slice(0,5)} ${phone.slice(5)}`,name?`Name: ${name}`:'',vehicle?`Vehicle: ${vehicle}`:'','Pickup from shop; no home delivery. Please confirm availability and final price.'].filter(Boolean);
      window.open('https://wa.me/'+OWNER_WHATSAPP+'?text='+encodeURIComponent(lines.join('\n')),'_blank','noopener,noreferrer');
    }
  });
  document.addEventListener('keydown', event => { if(event.key==='Escape'&&!cartLayer.hidden)closeCart(); });
  document.addEventListener('click', event => { const button=event.target.closest('[data-add-cart]'); if(button){event.preventDefault();if(!addToCart(button.dataset.addCart))return;const label=button.dataset.defaultLabel||button.textContent;button.dataset.defaultLabel=label;button.textContent='Added';setTimeout(()=>{if(button.isConnected)button.textContent=label;},1000);} });
  updateCartCount();
  function card(item) {
    const stock = Number(item.stock) > 0 ? String(item.stock) + ' in stock' : 'Out of stock';
    const href = 'product.html?id=' + encodeURIComponent(item.id);
    const photos = photosFor(item);
    const picture = photos.length ? '<img class="product-photo" src="' + esc(photos[0]) + '" alt="' + esc(item.name) + '" loading="lazy">' : '<span class="product-emoji">' + esc(item.icon || '⚙️') + '</span>';
    return '<article class="product-card"><a class="product-picture" style="--product-bg:' + esc(item.color || '#eef1e9') + '" href="' + href + '" aria-label="View details for ' + esc(item.name) + '"><span class="condition">' + esc(item.condition) + '</span>' + picture + '</a><div class="product-info"><div class="product-meta"><span class="shop-label">Maruti Auto Parts</span><span>' + stock + '</span></div><h3><a href="' + href + '">' + esc(item.name) + '</a></h3><p class="fitment">' + esc(item.fit) + '</p><div class="product-bottom"><strong>' + money.format(item.price) + '</strong><button type="button" class="add-cart-button" data-add-cart="' + esc(item.id) + '" aria-label="Add ' + esc(item.name) + ' to cart" ' + (Number(item.stock) < 1 ? 'disabled' : '') + '>Add</button></div><a class="part-enquiry" href="' + href + '">View details&nbsp; →</a></div></article>';
  }
  function renderDetail() {
    const target = document.querySelector('[data-product-detail]');
    if (!target) return;
    const item = products.find(product => product.id === params.get('id'));
    if (!item) { target.innerHTML = '<div class="empty-state">This part is unavailable. <a href="parts.html">Browse all parts</a></div>'; return; }
    const photos = photosFor(item);
    const available = Number(item.stock) > 0;
    const stock = available ? String(item.stock) + ' in stock' : 'Out of stock';
    const mainPhoto = photos.length ? '<img id="detail-main-photo" class="product-detail-photo" src="' + esc(photos[0]) + '" alt="' + esc(item.name) + '">' : '<span class="product-detail-icon">' + esc(item.icon || '⚙️') + '</span>';
    const thumbnails = photos.length > 1 ? '<div class="product-thumbnails" aria-label="More product photos">' + photos.map((photo, index) => '<button type="button" class="product-thumbnail' + (index === 0 ? ' is-active' : '') + '" data-gallery-index="' + index + '" aria-label="Show product photo ' + (index + 1) + '" aria-pressed="' + (index === 0) + '"><img src="' + esc(photo) + '" alt=""></button>').join('') + '</div>' : '';
    const order = available ? '<button type="button" class="btn btn-dark" data-add-cart="' + esc(item.id) + '">Add to cart</button>' : '<span class="btn btn-dark is-disabled" aria-disabled="true">Out of stock</span>';
    target.innerHTML = '<div class="product-detail-grid"><div class="product-gallery"><div class="product-detail-picture" style="--product-bg:' + esc(item.color || '#eef1e9') + '">' + mainPhoto + '</div>' + thumbnails + '</div><div class="product-detail-info"><p class="product-detail-kicker">' + esc(item.category) + ' · ' + esc(item.condition) + '</p><h1>' + esc(item.name) + '</h1><p class="product-detail-fit">' + esc(item.fit) + '</p><p class="product-detail-stock">' + stock + '</p><p class="product-detail-price">' + money.format(item.price) + '</p><div class="product-description">' + esc(item.description || 'Contact the shop to confirm this part’s condition, inclusions, and fitment.') + '</div><p class="product-detail-note">Shop pickup only; home delivery is unavailable.</p><div class="product-detail-actions">' + order + '<a class="btn btn-outline" href="#product-contact">Ask a question</a></div></div></div>';
    target.querySelectorAll('[data-gallery-index]').forEach(button => button.addEventListener('click', () => {
      const photo = photos[Number(button.dataset.galleryIndex)], main = target.querySelector('#detail-main-photo');
      if (main && photo) main.src = photo;
      target.querySelectorAll('[data-gallery-index]').forEach(thumb => { const active = thumb === button; thumb.classList.toggle('is-active', active); thumb.setAttribute('aria-pressed', String(active)); });
    }));
  }

  function render() {
    const grids = document.querySelectorAll('[data-products]');
    if (grids.length) {
      let items = products.filter(item => (selected === 'All' || item.category === selected) && (item.name + ' ' + item.category + ' ' + item.fit + ' ' + item.condition).toLowerCase().includes(searchText));
      const sort = document.getElementById('sort')?.value || 'featured';
      if (sort === 'low') items.sort((a,b) => a.price - b.price);
      if (sort === 'high') items.sort((a,b) => b.price - a.price);
      if (sort === 'name') items.sort((a,b) => a.name.localeCompare(b.name));
      grids.forEach(grid => { grid.innerHTML = items.length ? items.map(card).join('') : '<div class="empty-state">No parts found. Try another search or category.</div>'; });
      const count = document.getElementById('result-count');
      if (count) count.textContent = String(items.length) + ' ' + (items.length === 1 ? 'part' : 'parts') + ' available';
    }
    const home = document.querySelector('[data-home-inventory]');
    if (home) {
      const shelves = categories.map(category => {
        const items = products.filter(item => item.featured && item.category === category);
        if (!items.length) return '';
        const title = category === 'Wheels' ? 'Wheels & tires' : category;
        return '<section class="home-category"><div class="home-category-heading"><h3>' + esc(title) + '</h3><a href="parts.html?category=' + encodeURIComponent(category) + '">See all&nbsp; →</a></div><div class="home-products" aria-label="' + esc(title) + ' parts">' + items.map(card).join('') + '</div></section>';
      }).join('');
      home.innerHTML = shelves || '<p class="empty-state">No featured parts are listed yet.</p>';
    }
    renderDetail();
  }
  async function load() {
    try {
      const response = await fetch('/api/products');
      if (!response.ok) throw Error();
      products = await response.json(); render(); renderCart();
      const contact = document.getElementById('contact-form'), partId = params.get('part') || params.get('id');
      if (contact && partId) { const item = products.find(product => product.id === partId); if (item) contact.elements.message.value = 'Hi, I have a question about ' + item.name + ' (' + item.fit + ').'; }
    } catch {
      document.querySelectorAll('[data-products]').forEach(grid => grid.innerHTML = '<div class="empty-state">The shop server is unavailable. Start the site server and refresh.</div>');
      const detail = document.querySelector('[data-product-detail]'); if (detail) detail.innerHTML = '<div class="empty-state">The shop server is unavailable. Refresh and try again.</div>';
      const home = document.querySelector('[data-home-inventory]'); if (home) home.innerHTML = '<p class="empty-state">The shop server is unavailable. Refresh and try again.</p>';
    }
  }
  document.querySelectorAll('.filter').forEach(button => button.addEventListener('click', () => { selected = button.dataset.filter; document.querySelectorAll('.filter').forEach(item => item.classList.toggle('active', item === button)); render(); }));
  const search = document.getElementById('catalog-search');
  if (search) { search.value = params.get('q') || ''; search.addEventListener('input', event => { searchText = event.target.value.trim().toLowerCase(); render(); }); }
  if (selected !== 'All') document.querySelectorAll('.filter').forEach(button => button.classList.toggle('active', button.dataset.filter === selected));
  document.getElementById('sort')?.addEventListener('change', render);

  const contact = document.getElementById('contact-form');
  if (contact) {
    const partId = params.get('part') || params.get('id'); contact.elements.productId.value = partId || '';
    contact.addEventListener('submit', async event => {
      event.preventDefault();
      const button = contact.querySelector('[type="submit"]'), status = document.getElementById('contact-help');
      button.disabled = true; status.textContent = 'Sending your question…';
      try {
        const values = Object.fromEntries(new FormData(contact));
        const response = await fetch('/api/inquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
        const result = await response.json(); if (!response.ok) throw Error(result.error || 'Could not send your question.');
        contact.reset(); contact.elements.productId.value = partId || ''; status.textContent = result.message;
      } catch (error) { status.textContent = error.message; }
      finally { button.disabled = false; }
    });
  }
  load();
})();
