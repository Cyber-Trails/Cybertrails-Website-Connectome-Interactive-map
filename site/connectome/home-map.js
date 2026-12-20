// Home-page map of Loy's website (approved 2026-11-13). The OB13 Connectome engine (map.js) runs unchanged; this
// replaces website.js for the home page only: each bulb of her Connectome picture is a part of her site (data/home_map.json),
// and the engine's own dark card is swapped for her pearl "water on water" card, which grows out of the touched bulb and
// shrinks back into it when closed. The card lives in the Connectome's area, so it never covers CIPHER.
(() => {
  'use strict';
  const P = Object.assign({ layout: 'layout.json', map: '../data/home_map.json', base: 'assets/base_v3.png' }, window.HOME_MAP_PATHS || {});
  const safe = (u) => (typeof u === 'string' && (/^https:\/\//.test(u) || /^\/(?!\/)/.test(u))) ? u : undefined;

  function toMap(lay, M) {
    const nodes = [], links = [];
    const add = (n) => { nodes.push(n); return n.id; };
    // CW2 (Loy 2026-12-04): a bulb's real items are its tendrils (node.tips: title, link, kids), drawn by the map as
    // branches ending in tiny pulse nodes; CIPHER's own list (core.children) is empty until Loy chooses it
    const tipsOf = (list) => (Array.isArray(list) ? list : []).filter((c) => c && c.title)
      .map((c) => ({ title: String(c.title), link: safe(c.link), colour: typeof c.colour === 'string' ? c.colour : undefined, kids: tipsOf(c.children) }));
    const coreId = add({ id: 'cipher', title: M.core.title, type: 'core', public: M.core.text || '', link: safe(M.core.link), tips: tipsOf(M.core.children) });
    const slotNode = { core: coreId };
    (M.bulbs || []).forEach((b) => {
      const domain = { top: 'cyber', upper_left: 'empower', upper_right: 'resil' }[b.slot] || b.domain;   // 2026-12-19: right-side bulbs may carry their own colour (lav, aqua)
      const id = add({ id: 'bulb:' + b.slot, title: b.title, type: 'part', kicker: b.kicker || '', public: b.text || '', status: '',
        domain, bulb: b.slot, link: safe(b.link), titleColour: typeof b.title_colour === 'string' ? b.title_colour : undefined, tips: tipsOf(b.children) });
      links.push({ source: coreId, target: id, kind: 'dendrite' });
      slotNode[b.slot] = id;
    });
    const core = Object.assign({}, lay.core, { node: coreId, subtitle: M.core.subtitle || '' });
    const lab = {}; (M.bulbs || []).forEach((b) => { if (Array.isArray(b.label_at) && b.label_at.length === 3) lab[b.slot] = b.label_at; });   // CW2b: a name moved a little off its bulb
    const bulbs = (lay.bulbs || []).map((b) => Object.assign({}, b, { node: slotNode[b.slot] }, lab[b.slot] ? { label_at: lab[b.slot] } : {})).filter((b) => b.node);
    // the three colour domains of the picture keep their colour, but are named after her pages
    const words = {}; (M.bulbs || []).forEach((b) => { const d = { top: 'cyber', upper_left: 'empower', upper_right: 'resil' }[b.slot]; if (d) words[d] = b.title; });
    return Object.assign({}, lay, { core, bulbs, nodes, links, domain_words: Object.assign({}, lay.domain_words, words), mode: 'public', health_feed: false, meta: { label: '' } });
  }

  // ---- the pearl card -------------------------------------------------------------------------------------------
  const card = document.getElementById('card');
  const pearl = document.createElement('article'); pearl.id = 'pearl'; pearl.setAttribute('role', 'dialog'); pearl.setAttribute('aria-modal', 'false'); pearl.hidden = true;
  pearl.innerHTML = '<button class="x" type="button" aria-label="Close">×</button><div class="body"><p class="k"></p><h2></h2><p class="t"></p><div class="go"></div><ul class="kids"></ul></div>';   // 2026-12-19: the glass no longer scrolls itself (that made it flicker); only .body scrolls inside it
  document.body.appendChild(pearl);
  let from = [innerWidth / 2, innerHeight / 2], open = false;
  addEventListener('pointerdown', (e) => { if (!pearl.contains(e.target)) from = [e.clientX, e.clientY]; }, true);

  const show = () => {
    const kind = document.getElementById('cKind').textContent.trim(), title = document.getElementById('cTitle').textContent.trim();
    const text = document.getElementById('cText').textContent.trim(), a = card.querySelector('#cLinks a.open');
    const node = window.__homeMap && window.__homeMap.nodes.find((n) => n.title === title);
    pearl.querySelector('.k').textContent = (node && (node.kicker || (node.type === 'core' ? 'CIPHER' : ''))) || kind; pearl.querySelector('h2').textContent = title; pearl.querySelector('.t').textContent = text;
    pearl.querySelector('.go').innerHTML = a ? `<a class="btn" href="${a.getAttribute('href')}"${/^https?:/.test(a.getAttribute('href')) ? ' target="_blank" rel="noopener"' : ''}>Open ${title.length < 26 ? title : 'page'} <span aria-hidden="true">↗</span></a>` : '';
    // the touched bulb's own items (projects, stories): listed as links, newest/first first
    const kids = pearl.querySelector('.kids'); kids.innerHTML = '';
    const leaves = (l) => l.flatMap((t) => (t.kids && t.kids.length ? leaves(t.kids) : [t]));   // CW2: its tendrils' items
    if (node && node.tips) leaves(node.tips).filter((n) => n.link).forEach((n) => { const li = document.createElement('li'); const a = document.createElement('a'); a.href = n.link; a.textContent = n.title; a.dataset.own = node.id; li.appendChild(a); kids.appendChild(li); });
    const r0 = pearl.getBoundingClientRect();
    pearl.hidden = false; const r = pearl.getBoundingClientRect();
    pearl.style.transformOrigin = `${from[0] - r.left}px ${from[1] - r.top}px`;
    pearl.classList.remove('in'); void pearl.offsetWidth; pearl.classList.add('in'); open = true;
    try { parent.postMessage({ homeMap: 'open' }, location.origin); } catch (e) {}
    card.hidden = true;                                   // the engine's own card (and its lens) stays off
    pearl.querySelector('.x').focus({ preventScroll: true });
  };
  const close = (fromEngine) => {
    if (!open) return; open = false; pearl.classList.remove('in'); pearl.classList.add('out'); try { window.ConnectomeMap.tipFocus(null, null, 'clear'); } catch (e) {}
    setTimeout(() => { pearl.hidden = true; pearl.classList.remove('out'); }, 420);
    try { parent.postMessage({ homeMap: 'closed' }, location.origin); } catch (e) {}
    if (!fromEngine) document.getElementById('cardClose').click();     // the engine eases the map back home
  };
  new MutationObserver(() => { if (!card.hidden) show(); }).observe(card, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => { if (!card.hidden && open) show(); }).observe(document.getElementById('cTitle'), { childList: true, characterData: true, subtree: true });
  pearl.querySelector('.x').addEventListener('click', () => close(false));
  // 2026-12-19 (Loy): "don't make visitors hunt for a tiny node": pointing at a title brightens its node on the map; choosing it turns
  // that node and its branch red (two pulses), the others dim a little, and the page opens a moment later
  const focus = (m, a) => { try { window.ConnectomeMap && window.ConnectomeMap.tipFocus(a ? a.dataset.own : null, a ? a.textContent : null, m); } catch (e) {} };
  const kidsEl = pearl.querySelector('.kids');
  kidsEl.addEventListener('pointerover', (e) => { const a = e.target.closest('a'); if (a) focus('hover', a); });
  kidsEl.addEventListener('pointerout', (e) => { if (e.target.closest('a')) focus('leave'); });
  kidsEl.addEventListener('focusin', (e) => { const a = e.target.closest('a'); if (a) focus('hover', a); });
  kidsEl.addEventListener('focusout', () => focus('leave'));
  kidsEl.addEventListener('click', (e) => {
    const a = e.target.closest('a'); if (!a || a.dataset.go || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); focus('active', a);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => { a.dataset.go = '1'; a.click(); }, reduced ? 200 : 850);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });

  // Auto-populate (Loy, 2026-11-13): the map's lists come from the same data the site's pages use, plus her Medium feed.
  async function autoFill(M, get) {
    const imp = (u) => import(u).catch(() => null);
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const [proj, pubs, creds, port, about, medium] = await Promise.all([imp('/src/projects/archive-data.js'), imp('/src/publications/publications-data.js'),
      imp('/src/credentials/credentials-data.js'), imp('/src/portfolio/portfolio-data.js'), imp('/src/about/about-data.js'), (local ? null : get('/api/medium'))]);   // the feed function runs on Cloudflare, not on a local preview
    const pmeta = await imp('/src/publications/publications-meta.js');   // each story opens its own page (pageOf), the newest lives on publications.html
    let stories = ((pubs && pubs.stories) || []).map((s) => ({ title: s.title, text: s.kicker || '', link: pmeta ? '/' + pmeta.pageOf(s.cover) : `/publications.html#${s.cover}`, date: s.date, id: s.url.split('-').pop() }));
    if (Array.isArray(medium)) medium.forEach((m) => { const id = m.link.split('-').pop();
      if (!stories.some((s) => s.id === id)) stories.push({ title: m.title, text: m.kicker || '', link: m.link, date: m.date, id }); });   // new on Medium, not yet on the site: opens on Medium
    stories.sort((a, b) => (a.date < b.date ? 1 : -1));
    const projects = proj ? [...(proj.archive || proj.default || [])].reverse().map((a) => ({ title: a.title, link: '/' + a.href })) : [];
    // CW2: the Credentials page's own sections and items (its headings, word for word), each linked to its section
    const cr = (h) => '/credentials.html#' + h, credentials = creds ? [
      // CW2b (Loy: "education, certs ... yes group"): grouped by the Credentials page's own headings; "Degree" holds her
      // degree and its honours (both on the page's degree card)
      { title: 'Degree', link: cr('cr-degree'), children: [{ title: creds.degree.title, link: cr('cr-degree') }, ...creds.honors.map((h) => ({ title: h.name, link: cr('cr-degree') }))] },
      { title: 'Certifications & Badges', link: cr('cr-certs'), children: creds.certs.map((c) => ({ title: c.name, link: cr('cr-certs') })) },
      { title: 'Memberships', link: cr('cr-degree'), children: creds.memberships.map((m) => ({ title: m, link: cr('cr-degree') })) },
      ...creds.tabs.map((t) => ({ title: t.label, link: cr('cr-console'), children: t.items.map((i) => ({ title: i.title, link: cr('cr-console') })) })),
    ] : [];
    const portfolio = port ? port.portfolioProjects.map((p) => ({ title: p.title, link: '/' + p.page })) : [];   // the Portfolio stage's projects
    const aboutFacts = about ? about.facts.map((f) => ({ title: f, link: '/about.html#ab-facts' })) : [];        // the About page's facts strip
    (M.bulbs || []).forEach((b) => {
      if (b.children === 'auto:projects') b.children = projects;
      if (b.children === 'auto:academic' || b.children === 'auto:personal') {   // 2026-12-20 (Loy): Academic Projects (-> Cybersecurity, Automation and Control Prototypes) and Personal Projects
        const all = proj ? [...(proj.archive || proj.default || [])].reverse() : [], mk = (a) => ({ title: a.title, link: '/' + a.href, colour: a.id === 'cipher' ? 'gold' : undefined }), auto = ['smarthome', 'traffic', 'tech460'];
        const acad = all.filter((a) => a.kind !== 'Personal project');
        b.children = b.children === 'auto:personal' ? all.filter((a) => a.kind === 'Personal project').map(mk) : [
          { title: 'Cybersecurity and Networking', link: '/projects.html#academic', colour: 'cyber', children: acad.filter((a) => !auto.includes(a.id)).map(mk) },
          { title: 'Embedded Systems and Sensor-Based Security Automation', link: '/projects.html#academic', colour: 'aqua', children: acad.filter((a) => auto.includes(a.id)).map(mk) }]; }
      if (b.children === 'auto:publications') b.children = stories;
      if (b.children === 'auto:credentials') b.children = credentials;
      if (b.children === 'auto:portfolio') b.children = portfolio;
      if (b.children === 'auto:about') b.children = aboutFacts;
      if (!Array.isArray(b.children)) b.children = [];
    });
  }

  async function start() {
    const get = (u) => fetch(u, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [lay, M] = await Promise.all([get(P.layout), get(P.map)]);
    if (!lay || !M) return;
    await autoFill(M, get);
    const data = toMap(lay, M); window.__homeMap = data;
    await window.ConnectomeMap.start(data, { base: P.base });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
