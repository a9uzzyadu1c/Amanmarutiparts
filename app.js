(() => {
  const params = new URLSearchParams(location.search);
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const categories = ['Engine', 'Wheels', 'Lighting', 'Interior', 'Brakes', 'Accessories'];
  let products = [];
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
  function card(item) {
    const stock = Number(item.stock) > 0 ? String(item.stock) + ' in stock' : 'Out of stock';
    const href = 'product.html?id=' + encodeURIComponent(item.id);
    const photos = photosFor(item);
    const picture = photos.length ? '<img class="product-photo" src="' + esc(photos[0]) + '" alt="' + esc(item.name) + '" loading="lazy">' : '<span class="product-emoji">' + esc(item.icon || '⚙️') + '</span>';
    return '<article class="product-card"><a class="product-picture" style="--product-bg:' + esc(item.color || '#eef1e9') + '" href="' + href + '" aria-label="View details for ' + esc(item.name) + '"><span class="condition">' + esc(item.condition) + '</span>' + picture + '</a><div class="product-info"><div class="product-meta"><span class="shop-label">Maruti Auto Parts</span><span>' + stock + '</span></div><h3><a href="' + href + '">' + esc(item.name) + '</a></h3><p class="fitment">' + esc(item.fit) + '</p><div class="product-bottom"><strong>' + money.format(item.price) + '</strong><a class="part-enquiry" href="' + href + '">View details&nbsp; →</a></div></div></article>';
  }
  function renderDetail() {
    const target = document.querySelector('[data-product-detail]');
    if (!target) return;
    const item = products.find(product => product.id === params.get('id'));
    if (!item) { target.innerHTML = '<div class="empty-state">This part is unavailable. <a href="parts.html">Browse all parts</a></div>'; return; }
    const photos = photosFor(item);
    const available = Number(item.stock) > 0;
    const stock = available ? String(item.stock) + ' in stock' : 'Out of stock';
    const whatsappText = encodeURIComponent('Namaste, I want to ask about ' + item.name + ' (' + item.fit + ').');
    const mainPhoto = photos.length ? '<img id="detail-main-photo" class="product-detail-photo" src="' + esc(photos[0]) + '" alt="' + esc(item.name) + '">' : '<span class="product-detail-icon">' + esc(item.icon || '⚙️') + '</span>';
    const thumbnails = photos.length > 1 ? '<div class="product-thumbnails" aria-label="More product photos">' + photos.map((photo, index) => '<button type="button" class="product-thumbnail' + (index === 0 ? ' is-active' : '') + '" data-gallery-index="' + index + '" aria-label="Show product photo ' + (index + 1) + '" aria-pressed="' + (index === 0) + '"><img src="' + esc(photo) + '" alt=""></button>').join('') + '</div>' : '';
    const order = available ? '<a class="btn btn-dark" href="https://wa.me/919149059908?text=' + whatsappText + '" target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a>' : '<span class="btn btn-dark is-disabled" aria-disabled="true">Out of stock</span>';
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
      products = await response.json(); render();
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
