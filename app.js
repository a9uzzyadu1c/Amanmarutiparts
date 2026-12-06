(() => {
  const products = window.PARTSY_PRODUCTS || [];
  const savedKey = 'partsy-saved-v1';
  const themeKey = 'partsy-theme-v1';
  const readSaved = () => { try { return JSON.parse(localStorage.getItem(savedKey) || '[]'); } catch { return []; } };
  const writeSaved = ids => localStorage.setItem(savedKey, JSON.stringify(ids));
  let selected = 'All';
  let searchText = '';

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(themeKey, theme);
    document.querySelectorAll('.theme-toggle').forEach(button => {
      button.textContent = theme === 'dark' ? '☀' : '☾';
      button.setAttribute('aria-label', theme === 'dark' ? 'Switch to bright theme' : 'Switch to dark theme');
      button.title = theme === 'dark' ? 'Switch to bright theme' : 'Switch to dark theme';
    });
  }
  setTheme(localStorage.getItem(themeKey) || 'bright');
  document.querySelectorAll('.theme-toggle').forEach(button => button.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'bright' : 'dark')));
  document.querySelectorAll('[data-year]').forEach(node => node.textContent = new Date().getFullYear());

  function card(part) {
    const saved = readSaved().includes(part.id);
    const stock = Number(part.stock) > 0 ? `${part.stock} in stock` : 'Out of stock';
    return `<article class="product-card"><a class="product-picture" style="--product-bg:${part.color || '#eef1e9'}" href="contact.html?part=${encodeURIComponent(part.id)}" aria-label="Ask about ${part.name}"><span class="condition">${part.condition}</span><span class="product-emoji">${part.icon || '⚙️'}</span></a><div class="product-info"><div class="product-meta"><span class="shop-label">Partsy Auto Parts</span><span>${stock}</span></div><h3>${part.name}</h3><p class="fitment">${part.fit}</p><div class="product-bottom"><strong>$${Number(part.price).toFixed(2)} <small>USD</small></strong><button class="save-part${saved ? ' is-saved' : ''}" data-save="${part.id}" aria-label="${saved ? 'Remove saved part' : 'Save part'}">${saved ? '♥' : '♡'}</button></div></div></article>`;
  }
  function render() {
    const grids = document.querySelectorAll('[data-products]');
    if (!grids.length) return;
    const savedOnly = new URLSearchParams(location.search).get('saved') === '1' || selected === 'Saved';
    let items = [...products].filter(part => (!savedOnly || readSaved().includes(part.id)) && (selected === 'All' || selected === 'Saved' || part.category === selected) && `${part.name} ${part.category} ${part.fit} ${part.condition}`.toLowerCase().includes(searchText));
    const sort = document.getElementById('sort')?.value || 'featured';
    if (sort === 'low') items.sort((a,b) => a.price-b.price);
    if (sort === 'high') items.sort((a,b) => b.price-a.price);
    if (sort === 'name') items.sort((a,b) => a.name.localeCompare(b.name));
    grids.forEach(grid => {
      const shown = grid.dataset.products === 'featured' ? items.filter(item => item.featured).slice(0,4) : items;
      grid.innerHTML = shown.length ? shown.map(card).join('') : '<div class="empty-state">No parts found. Try another search or category.</div>';
    });
    const count = document.getElementById('result-count');
    if (count) count.textContent = `${items.length} ${items.length === 1 ? 'part' : 'parts'} available`;
    const savedCount = document.querySelectorAll('.saved-count');
    savedCount.forEach(node => node.textContent = readSaved().length);
  }
  document.querySelectorAll('.filter').forEach(button => button.addEventListener('click', () => {
    selected = button.dataset.filter;
    document.querySelectorAll('.filter').forEach(item => item.classList.toggle('active', item === button));
    render();
  }));
  document.getElementById('catalog-search')?.addEventListener('input', event => { searchText = event.target.value.trim().toLowerCase(); render(); });
  document.getElementById('sort')?.addEventListener('change', render);
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-save]');
    if (!button) return;
    const ids = readSaved();
    const id = button.dataset.save;
    writeSaved(ids.includes(id) ? ids.filter(savedId => savedId !== id) : [...ids, id]);
    render();
  });

  const params = new URLSearchParams(location.search);
  const category = params.get('category');
  const query = params.get('q');
  if (category) {
    selected = category;
    document.querySelectorAll('.filter').forEach(button => button.classList.toggle('active', button.dataset.filter === category));
  }
  if (query) {
    searchText = query.trim().toLowerCase();
    const input = document.getElementById('catalog-search');
    if (input) input.value = query;
  }
  const contactForm = document.getElementById('contact-form');
  const partId = params.get('part');
  if (contactForm && partId) {
    const part = products.find(item => item.id === partId);
    if (part) contactForm.elements.message.value = `Hi, I have a question about ${part.name} (${part.fit}).`;
  }
  contactForm?.addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(contactForm);
    const subject = encodeURIComponent(`Partsy question from ${form.get('name')}`);
    const body = encodeURIComponent(`Name: ${form.get('name')}\nEmail: ${form.get('email')}\nVehicle: ${form.get('vehicle') || 'Not provided'}\n\n${form.get('message')}`);
    const help = document.getElementById('contact-help');
    if (!window.PARTSY_OWNER_EMAIL) {
      help.textContent = 'The shop email has not been set yet. The site owner can add it in products.js before publishing.';
      return;
    }
    location.href = `mailto:${window.PARTSY_OWNER_EMAIL}?subject=${subject}&body=${body}`;
  });
  render();
})();
