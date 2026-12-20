// The map guide (Loy, 2026-11-14). A short pearl pop-up that shows a first-time visitor how to explore the map.
// It appears softly once the home-page entrance has finished (or straight away when the map is opened on its own),
// only on the first visit (the browser remembers it), and it goes away on Start exploring, Esc, a click outside it,
// or the moment the visitor starts exploring (any click, drag, scroll or pinch on the map). A small cyan "?" in the
// corner brings it back at any time. It replaces the old line of how-to text.
(function () {
  const KEY = 'cybertrails.mapGuideSeen';
  const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const remember = () => { try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode: fine */ } };

  const g = document.createElement('div');
  g.id = 'guide'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-labelledby', 'guideTitle'); g.hidden = true;
  g.innerHTML = '<p class="gk">How to explore</p><h2 id="guideTitle">The CyberTrails Connectome</h2>'
    + '<ul><li>Touch a bulb to open that part of the site.</li><li>Interactive Graph: drag anything, even CIPHER.</li>'
    + '<li>Scroll or pinch to zoom.</li></ul><button type="button" class="go">Start exploring</button>';
  const help = document.createElement('button');
  help.id = 'guideHelp'; help.type = 'button'; help.textContent = '?'; help.setAttribute('aria-label', 'How to explore the map'); help.hidden = true;
  document.body.append(g);
  // Mildred 2026-12-14: on computers the ? sits right beside the map's name, so visitors see the instructions button first; on phones it stays at the bottom right
  const nameEl = document.querySelector('#bar .name'), wide = matchMedia('(min-width: 861px)');
  const placeHelp = () => { if (nameEl) nameEl.insertAdjacentElement('afterend', help); else document.body.appendChild(help); };   // Mildred 2026-12-15: on phones too
  placeHelp(); wide.addEventListener('change', placeHelp);

  let open = false;
  const show = () => { if (open) return; open = true; g.hidden = false; help.hidden = true; requestAnimationFrame(() => g.classList.add('on')); };
  const hide = () => { if (!open) return; open = false; remember(); g.classList.remove('on'); help.hidden = false;
    setTimeout(() => { if (!open) g.hidden = true; }, 450); };
  g.querySelector('.go').addEventListener('click', hide);
  help.addEventListener('click', (e) => { e.stopPropagation(); show(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  // the first touch of the map itself (anywhere outside the guide) closes it, and the gesture still goes through
  const firstMove = (e) => { if (open && !g.contains(e.target) && e.target !== help) hide(); };
  addEventListener('pointerdown', firstMove, true); addEventListener('wheel', firstMove, { capture: true, passive: true });

  // when to appear: after the home-page entrance ends (the parent page says so), or on its own if the map is opened directly
  const ready = () => { if (seen()) { help.hidden = false; return; } setTimeout(show, 700); };
  addEventListener('message', (e) => { if (e.origin === location.origin && e.data && e.data.mapGuide === 'show') ready(); });
  let home = false; try { home = window.parent !== window && !!window.parent.document.getElementById('cx'); } catch (e) { home = false; }
  if (!home) ready();
  else { try { if (window.parent.document.body.classList.contains('done')) ready(); } catch (e) { ready(); } }
})();
