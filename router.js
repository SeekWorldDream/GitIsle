/**
 * router.js — hash routing between pages + welcome / map / codex rendering.
 *   #/welcome  #/map  #/level/<id>  #/codex  #/sandbox
 */
(function () {
  const { esc, Coach, Progress, LEVELS, CHAPTERS } = window.GQ;
  let game = null;
  let sandbox = null;

  const $ = id => document.getElementById(id);

  function show(page) {
    document.querySelectorAll('.page').forEach(p => { p.hidden = p.id !== `page-${page}`; });
    Coach.clearSpotlight();
    window.scrollTo(0, 0);
  }

  // ---------- Welcome ----------
  function renderWelcome() {
    const returning = Progress.totalStars() > 0;
    $('page-welcome').innerHTML = `
      <div class="welcome">
        <div class="welcome-hero">
          <div class="hero-owl">🦉</div>
          <h1>GitIsle <span class="hero-cn">Git 冒险岛</span></h1>
          <p class="lead">Hi, I'm <b>Gitty</b>! Understand Git in 30 seconds — then learn it one tiny level at a time.</p>
        </div>
        <div class="welcome-cards">
          <div class="w-card" style="--d:0s"><div class="w-anim anim-camera">📸</div><h3>Save photos of your code</h3><p>Every save is a snapshot you can always go back to.</p></div>
          <div class="w-card" style="--d:.15s"><div class="w-anim anim-branch">
            <svg viewBox="0 0 120 60" width="120" height="60" aria-hidden="true"><path class="w-trunk" d="M10 40 H110"/><path class="w-limb" d="M40 40 C60 40 60 15 80 15 H110"/><circle cx="10" cy="40" r="6"/><circle cx="40" cy="40" r="6"/><circle cx="80" cy="15" r="6" class="w-leaf"/><circle cx="110" cy="40" r="6"/></svg>
            </div><h3>Open parallel worlds</h3><p>Try ideas on a branch without breaking what works.</p></div>
          <div class="w-card" style="--d:.3s"><div class="w-anim anim-cloud">☁️</div><h3>Store it all in the cloud</h3><p>Upload to share with your team — and never lose work.</p></div>
        </div>
        <a class="btn btn-green btn-big spot-soft" href="#/map" id="btnStart">${returning ? 'Continue the quest ▶' : 'Start the quest ▶'}</a>
        <p class="muted small">No install, no account — everything stays in this browser.</p>
      </div>`;
    $('btnStart').addEventListener('click', () => Progress.markWelcome());
  }

  // ---------- Map ----------
  function currentLevel() {
    return LEVELS.find(l => Progress.isUnlocked(l) && !Progress.cleared(l.id)) || null;
  }

  function renderMap() {
    const total = LEVELS.length * 3;
    const cur = currentLevel();
    const sandboxOpen = Progress.sandboxUnlocked();
    const chapters = CHAPTERS.map(ch => {
      const levels = LEVELS.filter(l => l.chapter === ch.id);
      const nodes = levels.map((l, i) => {
        const unlocked = Progress.isUnlocked(l);
        const stars = Progress.stars(l.id);
        const state = stars ? 'done' : (unlocked ? 'open' : 'locked');
        const isCur = cur && cur.id === l.id;
        const inner = `
          <span class="node-circle">${state === 'locked' ? '🔒' : (l.boss ? '👑' : esc(l.id))}</span>
          <span class="node-title">${esc(l.title)}</span>
          <span class="node-stars">${stars ? Coach.starsHtml(stars) : (isCur ? '<span class="here">You are here</span>' : '')}</span>`;
        const offset = ['0', '-60px', '0', '60px'][i % 4];
        return unlocked
          ? `<a class="map-node ${state} ${isCur ? 'current' : ''}" style="--x:${offset}" href="#/level/${l.id}">${inner}</a>`
          : `<div class="map-node locked" style="--x:${offset}" title="Clear the previous level first">${inner}</div>`;
      }).join('');
      const got = levels.reduce((n, l) => n + Progress.stars(l.id), 0);
      const reward = ch.id === 2 ? `
        <a class="map-reward ${sandboxOpen ? '' : 'locked'}" ${sandboxOpen ? 'href="#/sandbox"' : ''}>
          ${sandboxOpen ? '🎁 Free sandbox — unlocked!' : '🔒 🎁 Clear Chapter 2 to unlock the free sandbox'}</a>` : '';
      return `<section class="island" style="--c:${ch.color}">
        <header class="island-head"><span class="island-emoji">${ch.emoji}</span>
          <div><div class="eyebrow">${ch.id === 6 ? 'Final' : `Chapter ${ch.id}`}</div><h2>${esc(ch.name)}</h2><div class="muted">${esc(ch.subtitle)}</div></div>
          <span class="island-stars">★ ${got}/${levels.length * 3}</span></header>
        <div class="island-path">${nodes}</div>${reward}
      </section>`;
    }).join('');

    $('page-map').innerHTML = `
      <header class="topbar">
        <div class="brand"><span class="brand-owl">🦉</span><div><h1>GitIsle</h1><div class="muted small">One level, one idea.</div></div></div>
        <div class="topbar-actions">
          <span class="total-stars">★ ${Progress.totalStars()} / ${total}</span>
          <a class="btn btn-ghost" href="#/codex">📚 Codex <small>${Progress.data.cards.length}</small></a>
          ${sandboxOpen ? '<a class="btn btn-ghost" href="#/sandbox">🧪 Sandbox</a>' : '<span class="btn btn-ghost disabled" title="Clear Chapter 2 to unlock">🔒 Sandbox</span>'}
          ${cur ? `<a class="btn btn-green" href="#/level/${cur.id}">▶ Play ${esc(cur.id)}</a>` : ''}
        </div>
      </header>
      <div class="map">${chapters}</div>
      <footer class="map-foot"><button class="link-btn" id="btnResetProgress">Reset all progress</button></footer>`;

    $('btnResetProgress').addEventListener('click', () => {
      const m = Coach.openModal(`
        <div class="modal-owl">🦉</div><h2>Start over?</h2>
        <p class="muted">This clears every star and codex card saved in this browser.</p>
        <div class="modal-foot"><button class="btn btn-ghost" id="rpNo">Keep my progress</button><button class="btn btn-red" id="rpYes">Reset everything</button></div>`);
      m.querySelector('#rpNo').addEventListener('click', Coach.closeModal);
      m.querySelector('#rpYes').addEventListener('click', () => { Progress.reset(); Coach.closeModal(); renderMap(); });
    });
    const node = document.querySelector('.map-node.current');
    if (node) setTimeout(() => node.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
  }

  // ---------- Codex ----------
  function renderCodex() {
    const owned = new Set(Progress.data.cards);
    const cards = LEVELS.flatMap(l => (l.cards || []).map(c => ({ ...c, level: l })));
    $('page-codex').innerHTML = `
      <header class="topbar">
        <a class="btn btn-ghost" href="#/map">← Map</a>
        <div class="topbar-title"><div class="eyebrow">Collected ${owned.size} / ${cards.length}</div><h1>📚 Command Codex</h1></div>
        <div></div>
      </header>
      <div class="codex-grid">${cards.map((c, i) => owned.has(c.cmd) ? `
        <article class="codex-card" style="--i:${i}">
          <div class="codex-icon">${c.icon}</div>
          <div class="codex-metaphor">${esc(c.metaphor)}</div>
          <code class="codex-cmd">${esc(c.cmd)}</code>
          <p>${esc(c.purpose)}</p>
          <a class="small" href="#/level/${c.level.id}">Replay ${c.level.boss ? 'Boss' : c.level.id} ↺</a>
        </article>` : `
        <article class="codex-card locked"><div class="codex-icon">❓</div><div class="codex-metaphor">???</div>
          <p class="muted">Clear ${c.level.boss ? 'the Boss level' : `level ${c.level.id}`} to collect.</p></article>`).join('')}
      </div>`;
  }

  // ---------- Routing ----------
  function route() {
    const hash = window.location.hash || '';
    Coach.closeModal();
    document.querySelectorAll('.confetti-layer, .camera-flash').forEach(el => el.remove());
    if (sandbox) sandbox.stop();
    let m;
    if ((m = /^#\/level\/([\w-]+)$/.exec(hash))) {
      const level = window.GQ.getLevel(m[1]);
      if (!level) return go('#/map');
      if (!Progress.isUnlocked(level)) { Coach.toast('🔒 Clear the previous level first!'); return go('#/map'); }
      show('level');
      game = game || new window.GQ.Game();
      game.start(level.id);
      return;
    }
    if (hash === '#/codex') { renderCodex(); return show('codex'); }
    if (hash === '#/sandbox') {
      if (!Progress.sandboxUnlocked()) { Coach.toast('🔒 Clear Chapter 2 to unlock the sandbox!'); return go('#/map'); }
      show('sandbox');
      sandbox = sandbox || new window.GQ.Sandbox($('page-sandbox'));
      sandbox.render();
      return;
    }
    if (hash === '#/welcome' || (!hash && !Progress.data.seenWelcome)) { renderWelcome(); return show('welcome'); }
    renderMap();
    show('map');
  }

  function go(hash) {
    if (window.location.hash === hash) route();
    else window.location.hash = hash;
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && Coach.modalOpen() && !Coach.modalOpen('conflict-modal')) Coach.closeModal();
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('DOMContentLoaded', () => {
    Progress.load();
    route();
  });
})();
