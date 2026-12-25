const STORAGE_KEY = 'weekmenu_helper_v6_15_state';
let CATALOG = null;
const defaultState = {
  view: 'menu', catIndex: 2, adults: 2, children: 0, useMetrics: false, heightCm: 175, weightKg: 75,
  budget: 95, postcode: '1234AB', radiusKm: 10, includeIngredients: '',
  appliances: ['Kookplaat/Pan', 'Oven', 'Airfryer', 'Wok', 'Multicooker', 'Zonder koken'],
  filters: [], selectedStores: ['Albert Heijn', 'Jumbo', 'Lidl', 'Aldi', 'Poiesz', 'Picnic'],
  onlyPromoOffers: false,
  cookDark: false, weekPlan: {}, pantryCheckedInPopup: [], shoppingList: [], lastBackup: null
};
let state = loadState();
function loadState() {
  try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? { ...defaultState, ...JSON.parse(raw) } : { ...defaultState }; }
  catch { return { ...defaultState }; }
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function getFamilyFactor() {
  let factor = Math.max(0.5, Number(state.adults || 1) + Number(state.children || 0) * 0.65);
  if (state.useMetrics && state.heightCm && state.weightKg) {
    const bmiFactor = Math.min(1.25, Math.max(0.85, Number(state.weightKg) / Math.pow(Number(state.heightCm) / 100, 2) / 22.5));
    factor = Number((factor * bmiFactor).toFixed(2));
  }
  return factor;
}
function allRecipes() { return CATALOG?.recipes || []; }
function filteredRecipes() {
  const cat = CATALOG.categories[state.catIndex];
  const wanted = state.includeIngredients.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return allRecipes().filter(r => {
    const matchCat = state.view === 'recipes' ? true : r.category === cat.id;
    if (!matchCat) return false;
    if (state.filters.length && !state.filters.every(f => (r.tags || []).includes(f))) return false;
    if (state.appliances.length && !r.appliances.some(a => state.appliances.includes(a))) return false;
    if (wanted.length) {
      const hay = (r.title + ' ' + r.ingredients.map(i => i.label).join(' ')).toLowerCase();
      if (!wanted.some(w => hay.includes(w))) return false;
    }
    return true;
  });
}
function estimateRecipeCost(recipe) {
  const factor = getFamilyFactor() / (recipe.servings || 2);
  let total = 0;
  for (const ing of recipe.ingredients) {
    const offer = CATALOG.offers[ing.key];
    if (offer) total += (ing.qty * factor / (offer.base_qty || 1)) * offer.price;
  }
  return Number(total.toFixed(2));
}
function generateWeekMenu() {
  const pool = allRecipes().filter(r => {
    if (r.category !== 'avondeten') return false;
    if (state.filters.length && !state.filters.every(f => (r.tags || []).includes(f))) return false;
    if (state.appliances.length && !r.appliances.some(a => state.appliances.includes(a))) return false;
    return true;
  });
  const days = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'];
  const source = pool.length ? pool : allRecipes();
  const plan = {};
  days.forEach((d, idx) => { plan[d] = source[idx % source.length].id; });
  state.weekPlan = plan;
  saveState();
  render();
}
function buildIngredientDraft() {
  const map = new Map();
  const days = Object.keys(state.weekPlan);
  const recipes = days.length ? days.map(d => allRecipes().find(r => r.id === state.weekPlan[d])).filter(Boolean) : filteredRecipes().slice(0, 3);
  for (const r of recipes) {
    const factor = getFamilyFactor() / (r.servings || 2);
    for (const ing of r.ingredients) {
      const prev = map.get(ing.key) || { key: ing.key, label: ing.label, qty: 0, unit: ing.unit };
      prev.qty = Number((prev.qty + ing.qty * factor).toFixed(1));
      map.set(ing.key, prev);
    }
  }
  return [...map.values()].map(item => {
    const offer = CATALOG.offers[item.key] || { price: 1.5, promo: null, store: state.selectedStores[0] || 'Lokale winkel', base_qty: 1 };
    const price = Number(((item.qty / (offer.base_qty || 1)) * offer.price).toFixed(2));
    return { ...item, price, promo: offer.promo, store: offer.store };
  });
}
function openStockPopup() {
  const draft = buildIngredientDraft();
  const modal = document.getElementById('stockModal');
  const body = document.getElementById('stockModalBody');
  const totalEl = document.getElementById('stockModalTotal');
  function recalc() {
    let sum = 0;
    body.querySelectorAll('input[type="checkbox"]').forEach(cb => { if (!cb.checked) sum += Number(cb.dataset.price || 0); });
    totalEl.textContent = 'Geschat totaal na voorraad: EUR ' + sum.toFixed(2);
  }
  body.innerHTML = draft.map(item => {
    const checked = state.pantryCheckedInPopup.includes(item.key) ? 'checked' : '';
    return `<label class="chk" style="display:flex;justify-content:space-between;width:100%;border-radius:10px;margin-bottom:6px;">
      <span><input type="checkbox" data-key="${item.key}" data-price="${item.price}" ${checked} /> ${item.label} (${item.qty} ${item.unit}) — <small>${item.store}</small> ${item.promo ? '<span class="badge promo">' + item.promo + '</span>' : ''}</span>
      <strong>EUR ${item.price.toFixed(2)}</strong>
    </label>`;
  }).join('') || '<p>Geen ingredienten gevonden. Genereer eerst een weekmenu.</p>';
  body.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.addEventListener('change', recalc));
  recalc();
  modal.classList.add('open');
}
function confirmStockPopup() {
  const body = document.getElementById('stockModalBody');
  const checkedKeys = [];
  const list = [];
  const draft = buildIngredientDraft();
  body.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    const key = cb.dataset.key;
    if (cb.checked) checkedKeys.push(key);
    else {
      const draftItem = draft.find(d => d.key === key);
      if (draftItem) list.push({ ...draftItem, checked: false });
    }
  });
  state.pantryCheckedInPopup = checkedKeys;
  state.shoppingList = list;
  state.view = 'list';
  saveState();
  document.getElementById('stockModal').classList.remove('open');
  render();
}
function exportJsonBackup() {
  const payload = { exported_at: new Date().toISOString(), version: '6.15', state };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'weekmenu-helper-backup.json'; a.click();
  URL.revokeObjectURL(url);
  state.lastBackup = new Date().toLocaleString('nl-NL'); saveState(); render();
}
function importJsonBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try { const parsed = JSON.parse(reader.result); state = { ...defaultState, ...(parsed.state || parsed) }; saveState(); render(); alert('Back-up hersteld.'); }
    catch { alert('Ongeldig JSON-bestand.'); }
  };
  reader.readAsText(file);
}
function renderChecks(id, items, arr) {
  const el = document.getElementById(id); if (!el) return;
  el.innerHTML = items.map(item => `<label class="chk"><input type="checkbox" value="${item}" ${arr.includes(item) ? 'checked' : ''} /> ${item}</label>`).join('');
  el.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.onchange = () => {
      if (cb.checked && !arr.includes(cb.value)) arr.push(cb.value);
      if (!cb.checked) { const idx = arr.indexOf(cb.value); if (idx >= 0) arr.splice(idx, 1); }
      saveState(); render();
    };
  });
}
function addOfferToShoppingList(key) {
  const offer = CATALOG.offers[key];
  if (!offer) return;
  const existing = state.shoppingList.find(i => i.key === key);
  if (existing) {
    existing.qty = Number((existing.qty + offer.base_qty).toFixed(1));
    existing.price = Number((existing.price + offer.price).toFixed(2));
  } else {
    state.shoppingList.push({
      key,
      label: offer.label,
      qty: offer.base_qty,
      unit: offer.unit,
      store: offer.store,
      promo: offer.promo,
      price: offer.price,
      checked: false
    });
  }
  saveState();
  render();
}
function render() {
  document.body.classList.toggle('cook-dark', Boolean(state.cookDark));
  document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.view === state.view));
  const catsEl = document.getElementById('cats');
  catsEl.innerHTML = CATALOG.categories.map((c, i) => `<button type="button" class="cat-btn ${i === state.catIndex ? 'active' : ''}" data-cat="${i}">${c.name}</button>`).join('');
  catsEl.querySelectorAll('.cat-btn').forEach(b => b.onclick = () => { state.catIndex = Number(b.dataset.cat); saveState(); render(); });
  document.getElementById('subs').innerHTML = CATALOG.categories[state.catIndex].subs.map(s => `<span class="chip">${s}</span>`).join('');
  const main = document.getElementById('mainView');
  const factor = getFamilyFactor();
  if (state.view === 'menu') {
    const days = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'];
    let weekCost = 0;
    const rows = days.map(d => {
      const rec = allRecipes().find(r => r.id === state.weekPlan[d]) || filteredRecipes()[0] || allRecipes()[0];
      const cost = rec ? estimateRecipeCost(rec) : 0; weekCost += cost;
      return `<tr><td><strong>${d}</strong></td><td>${rec ? rec.title : '-'}</td><td>${rec ? rec.minutes + ' min' : '-'}</td><td>EUR ${cost.toFixed(2)}</td></tr>`;
    }).join('');
    const overBudget = state.budget > 0 && weekCost > state.budget;
    main.innerHTML = `<section class="panel"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;"><div><strong>Weekmenu &amp; budgetcheck</strong><p class="sub">Gezinsfactor: ${factor} · Prijspeil: ${CATALOG.price_updated_at} · Winkels: ${state.selectedStores.length} / ${CATALOG.stores.length}</p></div><div class="top-actions"><button type="button" class="primary" id="genBtn">Genereer weekmenu</button><button type="button" class="primary" id="openListBtn">Maak boodschappenlijst</button></div></div>${overBudget ? `<div class="disclaimer"><strong>Budgetmelding:</strong> Geschatte kosten (EUR ${weekCost.toFixed(2)}) liggen EUR ${(weekCost - state.budget).toFixed(2)} boven je budget van EUR ${Number(state.budget).toFixed(2)}.</div>` : `<div class="notice">Geschatte weekkosten: <strong>EUR ${weekCost.toFixed(2)}</strong>${state.budget ? ' / budget EUR ' + Number(state.budget).toFixed(2) : ''}.</div>`}<table><thead><tr><th>Dag</th><th>Recept</th><th>Tijd</th><th>Indicatie</th></tr></thead><tbody>${rows}</tbody></table></section>`;
    document.getElementById('genBtn').onclick = generateWeekMenu;
    document.getElementById('openListBtn').onclick = openStockPopup;
  } else if (state.view === 'recipes') {
    const list = filteredRecipes();
    main.innerHTML = `<section class="panel"><strong>Recepten &amp; filters (${list.length} gevonden)</strong><div class="grid"><div><label class="field-lbl">Wat je erin wilt hebben</label><input id="incInput" type="text" value="${state.includeIngredients}" placeholder="bijv. kip, courgette" /></div><div><label class="field-lbl">Volwassenen</label><input id="adInput" type="number" min="1" value="${state.adults}" /></div><div><label class="field-lbl">Kinderen</label><input id="chInput" type="number" min="0" value="${state.children}" /></div><div><label class="field-lbl">Max. weekbudget (EUR)</label><input id="buInput" type="number" min="0" value="${state.budget}" /></div></div><div class="grid"><div><label class="field-lbl">Apparatuur</label><div class="checks" id="appChecks"></div></div><div><label class="field-lbl">Allergieen &amp; dieet</label><div class="checks" id="fltChecks"></div></div></div></section><section class="recipe-grid">${list.map(r => `<article class="recipe-card"><strong>${r.title}</strong><div class="sub">${r.sub} · ${r.minutes} min · EUR ${estimateRecipeCost(r).toFixed(2)}</div><div>${r.appliances.map(a => `<span class="badge">${a}</span>`).join('')}</div><div class="sub">Ingrediënten: ${r.ingredients.map(i => `${i.label} (${i.qty} ${i.unit})`).join(', ')}</div><ol style="margin:4px 0 0;padding-left:18px;font-size:0.88rem;">${r.steps.map(s => `<li>${s}</li>`).join('')}</ol></article>`).join('') || '<p>Geen recepten gevonden.</p>'}</section>`;
    document.getElementById('incInput').oninput = e => { state.includeIngredients = e.target.value; saveState(); render(); };
    document.getElementById('adInput').oninput = e => { state.adults = Number(e.target.value || 1); saveState(); render(); };
    document.getElementById('chInput').oninput = e => { state.children = Number(e.target.value || 0); saveState(); render(); };
    document.getElementById('buInput').oninput = e => { state.budget = Number(e.target.value || 0); saveState(); };
    renderChecks('appChecks', CATALOG.appliances, state.appliances);
    renderChecks('fltChecks', CATALOG.allergens_diets, state.filters);
  } else if (state.view === 'offers') {
    const entries = Object.entries(CATALOG.offers || {}).filter(([, offer]) => !state.onlyPromoOffers || Boolean(offer.promo));
    main.innerHTML = `<section class="panel"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;"><div><strong>Acties &amp; aanbiedingen (${entries.length})</strong><p class="sub">Prijspeil: ${CATALOG.price_updated_at} · Richtprijzen per basiseenheid</p></div><label class="chk"><input type="checkbox" id="onlyPromoChk" ${state.onlyPromoOffers ? 'checked' : ''} /> Alleen acties / aanbiedingen</label></div><table><thead><tr><th>Product</th><th>Actie</th><th>Winkel</th><th>Richtprijs</th><th>Lijst</th></tr></thead><tbody>${entries.map(([key, o]) => `<tr><td><strong>${o.label}</strong></td><td>${o.promo ? `<span class="badge promo">${o.promo}</span>` : '<span class="sub">Standaard</span>'}</td><td>${o.store}</td><td>EUR ${Number(o.price).toFixed(2)} / ${o.base_qty} ${o.unit}</td><td><button type="button" class="btn add-offer-btn" data-key="${key}">+ Lijst</button></td></tr>`).join('')}</tbody></table></section>`;
    document.getElementById('onlyPromoChk').onchange = e => { state.onlyPromoOffers = e.target.checked; saveState(); render(); };
    main.querySelectorAll('.add-offer-btn').forEach(b => { b.onclick = () => addOfferToShoppingList(b.dataset.key); });
  } else if (state.view === 'list') {
    const total = state.shoppingList.filter(i => !i.checked).reduce((a, b) => a + Number(b.price || 0), 0);
    main.innerHTML = `<section class="panel"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;"><div><strong>Boodschappenlijst</strong><p class="sub">Openstaand totaal: EUR ${total.toFixed(2)} · Voorraad afgetrokken: ${state.pantryCheckedInPopup.length}</p></div><button type="button" class="primary" id="reopenPopup">Voorraad-check openen</button></div><table><thead><tr><th>Klaar</th><th>Item</th><th>Aantal</th><th>Winkel</th><th>Prijs</th></tr></thead><tbody>${state.shoppingList.map((item, idx) => `<tr><td><input type="checkbox" data-idx="${idx}" ${item.checked ? 'checked' : ''} /></td><td style="${item.checked ? 'text-decoration:line-through;opacity:0.6;' : ''}">${item.label}</td><td>${item.qty} ${item.unit}</td><td>${item.store} ${item.promo ? `<span class="badge promo">${item.promo}</span>` : ''}</td><td>EUR ${Number(item.price || 0).toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="5">Nog geen lijst.</td></tr>'}</tbody></table></section>`;
    document.getElementById('reopenPopup').onclick = openStockPopup;
    main.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.onchange = () => { state.shoppingList[Number(cb.dataset.idx)].checked = cb.checked; saveState(); render(); }; });
  } else if (state.view === 'stores') {
    main.innerHTML = `<section class="panel"><strong>${CATALOG.stores.length} Nederlandse supermarkten</strong><div class="grid"><div><label class="field-lbl">Postcode / woonplaats</label><input id="pcInput" type="text" value="${state.postcode}" /></div><div><label class="field-lbl">Straal (km)</label><input id="radInput" type="number" min="1" max="50" value="${state.radiusKm}" /></div></div><div class="checks" id="storeChecks" style="margin-top:12px;"></div></section>`;
    document.getElementById('pcInput').oninput = e => { state.postcode = e.target.value; saveState(); };
    document.getElementById('radInput').oninput = e => { state.radiusKm = Number(e.target.value || 10); saveState(); };
    renderChecks('storeChecks', CATALOG.stores, state.selectedStores);
  } else if (state.view === 'settings') {
    main.innerHTML = `<section class="panel"><strong>Profiel, privacy &amp; back-up</strong><div class="grid"><div><label class="field-lbl"><input id="metricsChk" type="checkbox" ${state.useMetrics ? 'checked' : ''} /> Lengte &amp; gewicht meenemen</label></div><div><label class="field-lbl">Lengte (cm)</label><input id="hInput" type="number" value="${state.heightCm}" /></div><div><label class="field-lbl">Gewicht (kg)</label><input id="wInput" type="number" value="${state.weightKg}" /></div></div><div class="top-actions" style="margin-top:12px;"><button type="button" class="primary" id="expBtn">Export JSON</button><label class="btn" style="cursor:pointer;">Import JSON <input type="file" id="impInput" accept="application/json" style="display:none;" /></label><button type="button" class="warn" id="resetBtn">Wis lokale data</button></div><p class="sub">Laatste export: ${state.lastBackup || 'nog niet uitgevoerd'}.</p></section>`;
    document.getElementById('metricsChk').onchange = e => { state.useMetrics = e.target.checked; saveState(); render(); };
    document.getElementById('hInput').oninput = e => { state.heightCm = Number(e.target.value || 175); saveState(); };
    document.getElementById('wInput').oninput = e => { state.weightKg = Number(e.target.value || 75); saveState(); };
    document.getElementById('expBtn').onclick = exportJsonBackup;
    document.getElementById('impInput').onchange = e => e.target.files[0] && importJsonBackup(e.target.files[0]);
    document.getElementById('resetBtn').onclick = () => { if (confirm('Alle lokale data wissen?')) { localStorage.removeItem(STORAGE_KEY); state = { ...defaultState }; render(); } };
  }
}
async function init() {
  const res = await fetch('./data/catalog.json');
  CATALOG = await res.json();
  document.querySelectorAll('.tab-btn').forEach(btn => { btn.onclick = () => { state.view = btn.dataset.view; saveState(); render(); }; });
  document.getElementById('cookModeBtn').onclick = () => { state.cookDark = !state.cookDark; saveState(); render(); };
  document.getElementById('closeModalBtn').onclick = () => document.getElementById('stockModal').classList.remove('open');
  document.getElementById('confirmModalBtn').onclick = confirmStockPopup;
  if (!Object.keys(state.weekPlan).length) generateWeekMenu(); else render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
init();
