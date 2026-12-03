/**
 * game.js — level controller + progress storage.
 *   Progress: stars / cleared levels / collected command cards in localStorage.
 *   Game: runs one level — executes actions, checks goals, hints, stars, clear.
 */
(function () {
  const { esc, Coach } = window.GQ;
  const STORE_KEY = 'gitQuest.progress.v1';

  // ===================== Progress =====================
  const Progress = {
    data: { levels: {}, cards: [], seenWelcome: false },

    load() {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          this.data = { levels: d.levels || {}, cards: d.cards || [], seenWelcome: !!d.seenWelcome };
        }
      } catch (e) { /* private mode / blocked storage: play without saving */ }
      return this;
    },

    save() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
    },

    stars(id) { return (this.data.levels[id] || {}).stars || 0; },
    cleared(id) { return this.stars(id) > 0; },

    record(level, stars) {
      const prev = this.stars(level.id);
      this.data.levels[level.id] = { stars: Math.max(prev, stars) };
      (level.cards || []).forEach(c => { if (!this.data.cards.includes(c.cmd)) this.data.cards.push(c.cmd); });
      this.save();
      return { improved: stars > prev, first: prev === 0 };
    },

    isUnlocked(level) {
      if (level.index === 0) return true;
      const L = window.GQ.LEVELS;
      if (level.boss) return L.filter(l => !l.boss).every(l => this.cleared(l.id));
      return this.cleared(L[level.index - 1].id);
    },

    sandboxUnlocked() {
      return window.GQ.LEVELS.filter(l => l.chapter <= 2).every(l => this.cleared(l.id));
    },

    totalStars() { return Object.values(this.data.levels).reduce((n, l) => n + (l.stars || 0), 0); },

    markWelcome() { this.data.seenWelcome = true; this.save(); },

    reset() { this.data = { levels: {}, cards: [], seenWelcome: true }; this.save(); }
  };

  // ===================== Game =====================
  class Game {
    constructor() {
      this.engine = new window.GitEngine();
      this.stage = new window.GQ.Stage(document.getElementById('stage'));
      this.$ = id => document.getElementById(id);
      this.termHistory = [];
      this.termIdx = 0;

      this.$('btnHint').addEventListener('click', () => this.useHint());
      this.$('btnRetry').addEventListener('click', () => this.start(this.level.id));
      this.$('actionButtons').addEventListener('click', ev => {
        const b = ev.target.closest('[data-action]');
        if (b && !b.disabled) this.performAction(b.getAttribute('data-action'), false);
      });
      this.$('coachBubble').addEventListener('click', ev => {
        const b = ev.target.closest('[data-coach]');
        if (!b) return;
        const what = b.getAttribute('data-coach');
        if (what === 'show') { this.forcedSpot = true; this.applyGuide(); }
        if (what === 'undo') this.undo();
        if (what === 'run') this.perform(b.getAttribute('data-cmd'), { typed: false });
      });
      const input = this.$('termInput');
      input.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') {
          const v = input.value.trim();
          if (!v) return;
          this.termHistory.push(v);
          this.termIdx = this.termHistory.length;
          input.value = '';
          this.perform(v, { typed: true });
        } else if (ev.key === 'ArrowUp' && this.termIdx > 0) {
          input.value = this.termHistory[--this.termIdx];
          ev.preventDefault();
        } else if (ev.key === 'ArrowDown') {
          this.termIdx = Math.min(this.termHistory.length, this.termIdx + 1);
          input.value = this.termHistory[this.termIdx] || '';
        }
      });
      this.engine.onAction = (cmd, res) => {
        if (!this.ctx) return;
        if (res.ok) this.ctx.cmds.push(cmd);
        if (res.conflict) this.ctx.flags.conflict = true;
      };
    }

    // ---------- lifecycle ----------
    start(levelId) {
      const level = window.GQ.getLevel(levelId);
      this.level = level;
      this.ctx = { cmds: [], flags: {} };
      this.engine.loadSetup(level.setup);
      this.ctx.cmds = [];
      this.moves = 0;
      this.allTyped = true;
      this.hintLevel = 0;
      this.hint2Used = false;
      this.hint3Used = false;
      this.forcedSpot = false;
      this.cleared = false;
      this.termLines = [];
      this.stage.reset();
      clearTimeout(this.clearTimer);
      Coach.closeModal();

      const ch = window.GQ.CHAPTERS.find(c => c.id === level.chapter);
      this.$('lvChapter').textContent = level.boss ? '👑 Boss Level' : `${ch.emoji} Chapter ${level.chapter} · Level ${level.id}`;
      this.$('lvTitle').textContent = level.title;
      document.getElementById('page-level').style.setProperty('--chapter-color', ch.color);
      this.renderConcept();
      this.renderActions();
      this.$('terminal').hidden = !level.terminal;
      this.$('termInput').placeholder = level.buttons
        ? 'Or type the command yourself… (Enter)'
        : 'Type a command… try "help"';
      this.$('termBonus').hidden = !level.terminal;
      this.renderTerm();

      const goal = level.goals.length === 1 ? `Your goal: <b>${esc(level.goals[0].text)}</b>.` : 'Follow the goal checklist below.';
      this.say('story', `${level.story}<div class="bubble-goal">${goal}</div>`);
      this.render();
      if (level.terminal && !level.buttons) setTimeout(() => this.$('termInput').focus(), 50);
    }

    nextAction() {
      const id = this.level.next(this.engine.state, this.ctx, this.engine);
      const a = this.level.actions.find(x => x.id === id);
      if (!a) return null;
      if (/^keep(Ours|Theirs)$/.test(a.id) && this.engine.state.merging) {
        const f = this.engine.state.merging.conflicts.find(c => !c.resolved);
        if (f) return { ...a, cmd: `git checkout --${a.id === 'keepOurs' ? 'ours' : 'theirs'} ${f.name}` };
      }
      return a;
    }

    performAction(id, typed) {
      const a = this.level.actions.find(x => x.id === id);
      if (a) this.perform(a.cmd, { typed });
    }

    perform(cmd, { typed = false, popup = false } = {}) {
      if (this.cleared) return;
      this.moves++;
      if (!typed && !popup) this.allTyped = false;
      const res = this.engine.execCommand(cmd, true);
      this.forcedSpot = false;
      this.termPush(cmd, res);

      if (res.ok) {
        this.hintLevel = 0;
        const ex = Coach.explainSuccess(res, this.engine);
        this.say(ex.mood, ex.html);
      } else {
        const canUndo = this.engine.historyStack.length > 0;
        this.say('oops', `${Coach.translateError(res)}
          <div class="bubble-actions">
            ${this.level.buttons && this.nextAction() && !this.nextAction().hidden ? '<button class="btn btn-small btn-blue" data-coach="show">👉 Take me there</button>' : ''}
            ${canUndo ? '<button class="btn btn-small btn-ghost" data-coach="undo">↶ Undo last step</button>' : ''}
          </div>`);
      }
      this.render();
      this.checkClear();
    }

    undo() {
      const r = this.engine.undo();
      this.say('info', r.ok ? '↶ Rewound one step. Try again — mistakes are how we learn!' : Coach.translateError(r));
      this.termLines.push({ cmd: '(undo)', ok: r.ok, html: r.ok ? 'Went back one step.' : 'Nothing to undo.' });
      this.renderTerm();
      this.render();
    }

    // ---------- hints ----------
    useHint() {
      if (this.cleared) return;
      const next = this.nextAction();
      if (!next) return;
      this.hintLevel = Math.min(3, this.hintLevel + 1);
      if (this.hintLevel === 1) {
        this.say('hint', `💡 <b>Hint 1:</b> ${next.hint}`);
      } else if (this.hintLevel === 2) {
        this.hint2Used = true;
        const visibleBtn = (this.level.buttons && !next.hidden) || (next.hidden && Coach.modalOpen());
        if (visibleBtn) {
          this.forcedSpot = true;
          this.say('hint', '💡 <b>Hint 2:</b> Press the glowing button!');
        } else {
          const kw = next.cmd.split(' ').slice(0, 2).join(' ');
          this.say('hint', `💡 <b>Hint 2:</b> The next command starts with <code>${esc(kw)}</code>.`);
        }
      } else {
        this.hint3Used = true;
        this.say('hint', `💡 <b>Answer:</b><pre class="mono">${esc(next.cmd)}</pre>
          <div class="bubble-actions"><button class="btn btn-small btn-green" data-coach="run" data-cmd="${esc(next.cmd)}">▶ Run it</button></div>`);
      }
      this.render();
    }

    hintButtonLabel() {
      if (this.hintLevel === 0) return '💡 Hint';
      if (this.hintLevel === 1) return `💡 Hint 2 ${this.hint2Used ? '' : '<small>−1★</small>'}`;
      return `💡 Answer ${this.hint3Used ? '' : '<small>−1★</small>'}`;
    }

    // ---------- stars ----------
    efficient() {
      return this.moves <= this.level.optimal && (!this.level.terminal || this.allTyped);
    }

    computeStars() {
      let n = 3;
      if (this.hint2Used) n--;
      if (this.hint3Used) n--;
      if (!this.efficient()) n--;
      return Math.max(1, n);
    }

    // ---------- rendering ----------
    say(mood, html) {
      const b = this.$('coachBubble');
      b.className = `bubble mood-${mood}`;
      b.innerHTML = html;
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
      this.$('owl').className = `owl mood-${mood}`;
    }

    renderConcept() {
      const c = this.level.concept;
      this.$('conceptBox').innerHTML = `
        <div class="concept-metaphor"><span class="concept-icon">${c.icon}</span><span>${esc(c.metaphor)}</span></div>
        <div class="concept-term">Real name: <b>${esc(c.name)}</b></div>
        <code class="concept-cmd">${esc(c.cmd)}</code>
        <p>${c.explain}</p>`;
    }

    renderActions() {
      const box = this.$('actionButtons');
      if (!this.level.buttons) {
        box.innerHTML = '<div class="boss-note">👑 Terminal only — you\'ve got this!</div>';
        return;
      }
      box.innerHTML = this.level.actions.filter(a => !a.hidden).map(a => {
        const shown = /^edit /.test(a.cmd) ? `edit ${a.cmd.split(' ')[1]}  (your editor)` : a.cmd;
        return `<button class="action-btn" data-action="${a.id}">
          <span class="ab-icon">${a.icon}</span>
          <span class="ab-text"><span class="ab-label">${esc(a.label)}</span><span class="ab-cmd mono">${esc(shown)}</span></span>
        </button>`;
      }).join('');
    }

    render() {
      const s = this.engine.state;
      this.stage.render(this.engine, this.level.zones);

      const goals = this.level.goals.map(g => g.check(s, this.ctx, this.engine));
      this.$('goalList').innerHTML = this.level.goals.map((g, i) =>
        `<li class="${goals[i] ? 'done' : ''}"><span class="check">${goals[i] ? '✔' : ''}</span>${esc(g.text)}</li>`).join('');

      this.$('lvStars').innerHTML = Coach.starsHtml(this.computeStars());
      this.$('lvStars').title = 'Stars you would get right now';
      this.$('lvMoves').innerHTML = `Moves <b>${this.moves}</b> <span class="muted">/ best ${this.level.optimal}</span>`;
      this.$('btnHint').innerHTML = this.hintButtonLabel();

      const merging = s.merging && s.merging.conflicts.some(c => !c.resolved);
      if (merging && !this.cleared) Coach.conflictModal(this.engine, cmd => this.perform(cmd, { popup: true }));
      else if (Coach.modalOpen('conflict-modal')) Coach.closeModal();

      this.applyGuide();
    }

    applyGuide() {
      if (this.cleared) { Coach.clearSpotlight(); return; }
      const next = this.nextAction();
      const mode = this.forcedSpot ? 'strong' : this.level.guide;
      Coach.spotlight(next && next.id, mode);
    }

    termPush(cmd, res) {
      let html;
      if (res.ok) html = esc((res.msg || '').split('\n').slice(0, res.readOnly ? 12 : 2).join('\n'));
      else html = Coach.translateError(res);
      this.termLines.push({ cmd, ok: res.ok, html });
      this.renderTerm();
    }

    renderTerm() {
      const log = this.$('termLog');
      log.innerHTML = this.termLines.slice(-6).map(l =>
        `<div class="term-line"><span class="term-cmd">$ ${esc(l.cmd)}</span><div class="${l.ok ? 'term-ok' : 'term-err'}">${l.html}</div></div>`).join('') ||
        '<div class="term-line muted">Commands you run appear here.</div>';
      log.scrollTop = log.scrollHeight;
    }

    // ---------- clear ----------
    checkClear() {
      const s = this.engine.state;
      if (!this.level.goals.every(g => g.check(s, this.ctx, this.engine))) return;
      this.cleared = true;
      Coach.clearSpotlight();
      const stars = this.computeStars();
      const rec = Progress.record(this.level, stars);
      this.render();
      this.clearTimer = setTimeout(() => this.showClear(stars, rec), 750);
    }

    showClear(stars, rec) {
      const L = window.GQ.LEVELS;
      const next = L[this.level.index + 1];
      const reasons = [];
      if (this.hint2Used || this.hint3Used) reasons.push('Use fewer paid hints');
      if (!this.efficient()) {
        reasons.push(this.level.terminal && !this.allTyped
          ? `Type every command yourself in ≤ ${this.level.optimal} moves`
          : `Finish in ≤ ${this.level.optimal} moves`);
      }
      const unlockSandbox = this.level.id === '2-4' && rec.first;
      const cards = (this.level.cards || []).map(c => `
        <div class="mini-card"><div class="mini-icon">${c.icon}</div><div><div class="mono mini-cmd">${esc(c.cmd)}</div><div class="muted">${esc(c.metaphor)}</div></div></div>`).join('');
      Coach.confetti();
      const m = Coach.openModal(`
        <div class="clear-burst">${this.level.boss ? '🎓' : '🎉'}</div>
        <h2>${this.level.boss ? 'You graduated from GitIsle!' : 'Level clear!'}</h2>
        <div class="clear-stars">${[0, 1, 2].map(i => `<span class="star big ${i < stars ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.3}s">★</span>`).join('')}</div>
        <p class="muted">${this.moves} move${this.moves === 1 ? '' : 's'} · best ${this.level.optimal}${rec.improved && !rec.first ? ' · <b>new record!</b>' : ''}</p>
        ${stars < 3 && reasons.length ? `<p class="small muted">For 3★: ${reasons.join(' · ')}</p>` : ''}
        <div class="clear-cards"><div class="clear-cards-title">📚 Added to your codex</div>${cards}</div>
        ${unlockSandbox ? '<div class="unlock-note">🎁 <b>Free sandbox unlocked!</b> Find it on the map.</div>' : ''}
        <div class="modal-foot">
          <a class="btn btn-ghost" href="#/map">🗺️ Map</a>
          <button class="btn btn-ghost" id="clearReplay">↺ Replay</button>
          ${next ? `<a class="btn btn-green" href="#/level/${next.id}">Next level ▶</a>` : '<a class="btn btn-green" href="#/sandbox">🧪 Free sandbox</a>'}
        </div>`, { cls: 'clear-modal' });
      m.querySelector('#clearReplay').addEventListener('click', () => this.start(this.level.id));
      m.querySelectorAll('a').forEach(a => a.addEventListener('click', () => Coach.closeModal()));
    }
  }

  window.GQ.Progress = Progress;
  window.GQ.Game = Game;
})();
