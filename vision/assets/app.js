// PricePally Logistics · vision demo. Shared chrome, demo data and a stylised map.
// Content follows pricepally-logistics-proposal.md (v3, 2026-12-01). Data is illustrative;
// nothing calls a real API.

const STORY = [
  { file: 'index.html', key: 'home', label: 'Home' },
  { file: 'simulate.html', key: 'sim', label: 'Simulation', n: 1, ic: '▶️', refs: '§4.4, §7, §9', title: 'Watch one order being delivered',
    desc: 'A simulated delivery morning at speed. It opens on the customer’s full-screen tracking page; switch to the driver, support, operations and admin views to see the same moment through their eyes. No real order is involved.' },
  { file: 'track.html', key: 'customer', label: 'Customers', n: 2, ic: '🛍️', refs: '§4.4, §9, §11', title: 'Customers follow every order',
    desc: 'A signed tracking link in the messages they already get. Milestones from the existing ops pipeline, the promised batch window, then a live map, ETA range and proof of delivery once the driver is out.' },
  { file: 'driver.html', key: 'driver', label: 'Drivers', n: 3, ic: '🛵', refs: '§8, §9.2', title: 'Drivers report location from the app they already use',
    desc: 'The existing React Native drivers app adds background location on trips only, a photo at delivery, and setup help for Tecno, Infinix and itel phones. Accept, enroute, deliver and not-available stay as they are.' },
  { file: 'operations.html', key: 'ops', label: 'Operations', n: 4, ic: '📦', refs: '§9, §9.4, §4.7', title: 'Operations see every trip live',
    desc: 'Floor staff keep updating stages as today, and those updates become customer milestones. Logistics admins get a live fleet map, silent-driver and at-risk lists, and reassignment through the existing flow.' },
  { file: 'support.html', key: 'support', label: 'Support', n: 5, ic: '🎧', refs: '§9, §9.4, §13.1', title: 'Support answers "where is my order?" from one widget',
    desc: 'A tracking widget on the Medusa admin order page: the ops timeline, live status and ETA, messages sent, 30-day trip replay and proof of delivery for disputes.' },
  { file: 'admin.html', key: 'admin', label: 'Admins', n: 6, ic: '🎛️', refs: '§4.9, §1.6', title: 'Admins tune policy without a release',
    desc: 'Operational choices are settings, not code: bounded values per region in pp-settings, rollout per region in pp-feature-flag, permission-gated and written to the audit log.' },
  { file: 'tech.html', key: 'tech', label: 'Tech team', n: 7, ic: '🛠️', refs: '§6, §7, §16', title: 'The tech team keeps tracking healthy',
    desc: 'Metrics into the existing Grafana and Loki, alerts on freshness and silent drivers, and pp-sim to replay a production-shaped day before each scale step.' },
  { file: 'partners.html', key: 'partners', label: 'Partners & international', n: 8, ic: '🌍', refs: '§10, §11, §15.1, §17', title: 'Partners, carriers and international orders',
    desc: 'Partner orders get tracking through the partners gateway. Buyers abroad get dual time zones and proof of delivery. Cross-border carrier tracking is designed but waits for a real launch.' },
  { file: 'architecture.html', key: 'arch', label: 'Architecture', n: 9, ic: '🧩', refs: '§4, §6, §16', title: 'How it is built',
    desc: 'One new service on top of Medusa and the ops backend. No new message bus, database server or observability stack. TypeScript first, Rust for the hot path from Phase 2.' },
];
window.STORY = STORY;
const LAST = STORY.length - 1;

// Display IDs are Medusa's auto-incremented order number, shown as #48213.
const DEMO_ORDERS = {
  48190: { state: 'preparing', label: 'preparing' },
  48213: { state: 'out', label: 'out for delivery' },
  48207: { state: 'near', label: 'driver nearby', gift: true },
  47952: { state: 'delivered', label: 'delivered' },
  48226: { state: 'exception', label: 'customer not available' },
  48301: { state: 'carrier', label: 'cross-border preview' },
};
window.DEMO_ORDERS = DEMO_ORDERS;
// Accepts "#48213", "48213", "order 48213". Returns the number or null.
window.parseOrderId = v => { const m = String(v || '').trim().match(/^(?:order\s*)?#?\s*(\d{1,9})$/i); return m ? String(+m[1]) : null; };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
window.$ = $; window.$$ = $$;

const EXT = '<svg class="ext" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>';
function navHTML(active, dark) {
  const links = STORY.slice(1).map(s => `<a href="${s.file}" class="${s.key === active ? 'on' : ''}">${s.key === 'partners' ? 'Partners' : s.label}</a>`).join('');
  return `<nav class="nav${dark ? ' dark' : ''}"><div class="wrap">
    <a class="logo" href="index.html" aria-label="PricePally Logistics home"><img src="assets/logo.svg" alt=""><span class="lt">PricePally<small>Logistics</small></span></a>
    <div class="nav-links">${links}</div><div class="sp"></div>
    <a class="review-link" href="../index.html" target="_blank" rel="noopener" title="Open the proposal review tool in a new tab"><span class="full">Review the plan</span><span class="short">Review</span> ${EXT}</a>
    <a class="btn sm ${dark ? 'amber' : 'ghost'}" href="index.html#track"><span class="full">Track an order</span><span class="short">Track</span></a>
  </div></nav>`;
}

function headHTML(key, surface) {
  const i = STORY.findIndex(s => s.key === key), s = STORY[i];
  const prev = STORY[i - 1], next = STORY[i + 1];
  const dots = STORY.slice(1).map((x, j) => `<a href="${x.file}" title="${x.label}" class="${j + 1 < i ? 'done' : j + 1 === i ? 'on' : ''}"></a>`).join('');
  return `<header class="page-head"><div class="wrap">
    <div><span class="eyebrow">Chapter ${s.n} of ${LAST} · ${s.label}</span>
      <h1>${s.title}</h1><p>${s.desc}</p>
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><span class="surface-tag">▣ ${surface}</span><span class="surface-tag">Proposal ${s.refs}</span></div></div>
    <div class="story-nav">
      ${prev ? `<a class="btn sm ghost" href="${prev.file}" title="Previous: ${prev.key === 'home' ? 'Home' : prev.label}" aria-label="Previous: ${prev.key === 'home' ? 'Home' : prev.label}">←<span class="lbl"> ${prev.key === 'home' ? 'Home' : prev.label}</span></a>` : ''}
      <div class="story-dots">${dots}</div>
      ${next ? `<a class="btn sm dark" href="${next.file}" title="Next: ${next.label}" aria-label="Next: ${next.label}"><span class="lbl">${next.label} </span>→</a>` : `<a class="btn sm dark" href="index.html" title="Back to start" aria-label="Back to start"><span class="lbl">Back to start </span>↺</a>`}
    </div></div></header>`;
}

function footHTML() {
  return `<footer><div class="wrap"><img src="assets/logo.svg" alt="" style="width:18px">
    <span>PricePally Logistics · vision demo based on <span class="mono">pricepally-logistics-proposal.md</span> (v3, 1 Dec 2026). Names, orders and positions are illustrative.</span><span style="flex:1"></span>
    <a href="index.html">Start</a> · <a href="architecture.html">Architecture</a></div></footer>`;
}

function toast(msg) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
}
window.toast = toast;

// Stylised Lagos-ish basemap: lagoon, ocean, a few arterial roads. Not geographically exact.
function baseMap(opts = {}) {
  const dark = !!opts.dark;
  const land = dark ? '#16140f' : '#f2f1ec', water = dark ? '#0f1a22' : '#cfe1ea', road = dark ? '#2b2720' : '#ffffff',
    road2 = dark ? '#3a3428' : '#f8e3a6', block = dark ? '#1c1a14' : '#e8e7e0', label = dark ? '#6c6553' : '#9a978c';
  return `
  <rect width="800" height="500" fill="${land}"/>
  <g fill="${block}">${Array.from({ length: 70 }, (_, k) => { const x = (k * 97) % 780, y = (k * 53) % 330 + 20; return `<rect x="${x}" y="${y}" width="${30 + (k % 4) * 8}" height="${18 + (k % 3) * 7}" rx="3"/>`; }).join('')}</g>
  <path d="M0 300 C120 270 220 330 330 300 S520 250 620 290 S760 320 800 300 L800 360 C700 380 600 340 480 360 S260 380 150 350 S40 360 0 370Z" fill="${water}"/>
  <path d="M0 440 C200 420 400 450 800 425 L800 500 L0 500Z" fill="${water}"/>
  <g fill="none" stroke-linecap="round">
    <path d="M60 0 C90 120 120 220 180 300" stroke="${road}" stroke-width="10"/>
    <path d="M0 140 C200 150 400 120 800 160" stroke="${road}" stroke-width="10"/>
    <path d="M330 0 C340 100 360 200 380 320 C390 380 420 420 470 440" stroke="${road2}" stroke-width="9"/>
    <path d="M180 300 C260 330 300 360 380 380 S620 400 800 395" stroke="${road2}" stroke-width="11"/>
    <path d="M560 0 C560 120 590 220 620 290" stroke="${road}" stroke-width="8"/>
    <path d="M0 60 C250 70 500 50 800 80" stroke="${road}" stroke-width="6"/>
    <path d="M700 0 C690 150 720 260 760 400" stroke="${road}" stroke-width="6"/>
  </g>
  <g font-family="Geist, sans-serif" font-size="12" fill="${label}" font-weight="500">
    <text x="90" y="110">Ikeja</text><text x="360" y="110">Yaba</text><text x="600" y="215">Ikoyi</text>
    <text x="250" y="325" font-style="italic">Lagos Lagoon</text><text x="520" y="415">Lekki Phase 1</text><text x="80" y="395">Victoria Island</text>
    <text x="300" y="475" font-style="italic">Atlantic Ocean</text>
  </g>`;
}
window.baseMap = baseMap;

// Mermaid (for proposal diagrams), loaded on pages that have <pre class="mermaid">.
window.renderMermaid = async () => {
  if (!$('pre.mermaid')) return;
  try {
    if (!window.mermaid) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'assets/mermaid.min.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
    const mermaid = window.mermaid;
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base', themeVariables: {
      fontFamily: 'Geist, system-ui, sans-serif', fontSize: '14px', primaryColor: '#fffdf7', primaryTextColor: '#0e0d0d',
      primaryBorderColor: '#e4a712', lineColor: '#6b6e73', secondaryColor: '#fff4d6', tertiaryColor: '#f7f7f6',
      clusterBkg: '#fafaf8', clusterBorder: '#dcdcd9', noteBkgColor: '#fff4d6', noteBorderColor: '#fab814',
      actorBkg: '#fffdf7', actorBorder: '#e4a712', signalColor: '#3b3d42', signalTextColor: '#0e0d0d' } });
    for (const n of $$('pre.mermaid')) { try { await mermaid.run({ nodes: [n] }); } catch (e) { n.classList.add('failed'); n.title = String(e && e.message || e); } }
  } catch (e) { $$('pre.mermaid').forEach(p => p.classList.add('failed')); }
};

function mountChrome() {
  const b = document.body, key = b.dataset.page;
  if (b.dataset.chrome === 'none') return;   // full-screen pages (simulation) draw their own bar
  const navSlot = document.createElement('div'); navSlot.innerHTML = navHTML(key, b.dataset.dark === '1'); b.prepend(navSlot.firstElementChild);
  const hs = $('#page-head'); if (hs) hs.outerHTML = headHTML(key, b.dataset.surface || '');
  b.insertAdjacentHTML('beforeend', footHTML());
  window.renderMermaid();
}
document.addEventListener('DOMContentLoaded', mountChrome);
