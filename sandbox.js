/**
 * sandbox.js — Free sandbox (unlocked after Chapter 2): every feature of the
 * original console, in the new visual style, plus the scripted Demo mode.
 */
(function () {
  const { esc, Coach } = window.GQ;

  const STORYBOOKS = [
    {
      name: '🚀 Full project lifecycle: upload, branch & merge (14 steps)',
      steps: [
        { title: 'Initialize a local repository', cmd: 'git init', desc: 'Create the .git folder; main is the default branch.' },
        { title: 'Link the cloud repository', cmd: 'git remote add origin https://github.com/my-team/my-project.git', desc: 'Connect the project to a remote called origin.' },
        { title: 'Stage the starter files', cmd: 'git add .', desc: 'README.md, src/index.js and package.json go into the staging area.' },
        { title: 'Commit the first version', cmd: 'git commit -m "chore: init project structure"', desc: 'The root commit c01 is now safe in the local repository.' },
        { title: 'First upload to the cloud', cmd: 'git push origin main', desc: 'c01 is uploaded and origin/main appears.' },
        { title: 'Create and switch to feature/auth', cmd: 'git checkout -b feature/auth', desc: 'Develop login without touching main.' },
        { title: 'Write the login module', cmd: 'edit src/auth.js Login module', desc: 'A new untracked file appears on the desk.' },
        { title: 'Stage the login module', cmd: 'git add .', desc: 'src/auth.js moves into the staging area.' },
        { title: 'First commit on the feature branch', cmd: 'git commit -m "feat(auth): add login module"', desc: 'c02 on feature/auth — the map starts to fork.' },
        { title: 'Iterate and commit again', cmd: 'edit src/auth.js JWT token check', followUpCmds: ['git add .', 'git commit -m "feat(auth): add JWT token verify"'], desc: 'feature/auth is now 2 commits ahead of main.' },
        { title: 'Back to main for a hotfix', cmd: 'git checkout main', desc: 'HEAD returns to main; src/auth.js disappears from the desk.' },
        { title: 'Fix production on main', cmd: 'edit src/index.js Fix production port', followUpCmds: ['git add .', 'git commit -m "hotfix: fix production port config"'], desc: 'main and feature/auth have now forked.' },
        { title: 'Merge the feature into main', cmd: 'git merge feature/auth', desc: 'A three-way merge creates a merge commit with two parents.' },
        { title: 'Upload the merged result', cmd: 'git push origin main', desc: 'All new commits are uploaded; origin/main is up to date.' }
      ]
    },
    {
      name: '🌿 Fast-forward vs three-way merge (6 steps)',
      steps: [
        { title: 'Initialize with a base commit', cmd: 'git init', followUpCmds: ['git add .', 'git commit -m "init: base commit"'], desc: 'Prepare the starting commit c01.' },
        { title: 'Develop on dev', cmd: 'git checkout -b dev', followUpCmds: ['edit src/ui.js UI layout', 'git add .', 'git commit -m "feat: add UI layout"'], desc: 'dev gets c02 while main stays on c01.' },
        { title: 'Merge into main (fast-forward)', cmd: 'git checkout main', followUpCmds: ['git merge dev'], desc: 'main had nothing new, so its pointer just slides forward.' },
        { title: 'Keep working on dev', cmd: 'git checkout dev', followUpCmds: ['edit src/ui.js Dark mode', 'git add .', 'git commit -m "feat: add dark mode"'], desc: 'dev moves on to c03.' },
        { title: 'Make an independent commit on main', cmd: 'git checkout main', followUpCmds: ['edit README.md Release notes', 'git add .', 'git commit -m "docs: update readme"'], desc: 'Now both branches have new commits.' },
        { title: 'Merge again (three-way)', cmd: 'git merge dev', desc: 'Git creates a merge commit with two parents.' }
      ]
    }
  ];

  class Sandbox {
    constructor(root) {
      this.root = root;
      this.engine = new window.GitEngine();
      this.engine.loadQuickStartTemplate();
      this.mode = 'free';
      this.sb = 0;
      this.step = -1;
      this.timer = null;
      this.buildDom();
      this.stage = new window.GQ.Stage(this.root.querySelector('#sbStage'));
      this.render();
    }

    buildDom() {
      this.root.innerHTML = `
        <header class="topbar">
          <a class="btn btn-ghost" href="#/map">← Map</a>
          <div class="topbar-title"><div class="eyebrow">🎁 Graduation reward</div><h1>Free Sandbox</h1></div>
          <div class="tabs" role="tablist">
            <button class="tab active" data-mode="free">🧪 Free play</button>
            <button class="tab" data-mode="demo">🎬 Demo mode</button>
          </div>
          <div class="topbar-actions">
            <button class="btn btn-ghost btn-small" data-op="undo">↶ Undo</button>
            <button class="btn btn-ghost btn-small" data-op="redo">↷ Redo</button>
            <button class="btn btn-ghost btn-small" data-op="quick">⚡ Quick start</button>
            <button class="btn btn-ghost btn-small" data-op="empty">↺ Empty</button>
          </div>
        </header>
        <div class="explain-banner">
          <code class="explain-cmd" id="sbCmd"></code>
          <div><div class="explain-title" id="sbTitle"></div><div class="explain-detail" id="sbDetail"></div></div>
        </div>
        <div class="sandbox-body">
          <main class="stage" id="sbStage"></main>
          <aside class="sandbox-side">
            <div class="panel" id="sbFree">
              <div class="ctrl-group"><div class="ctrl-title">📝 Desk</div>
                <div class="ctrl-row"><input id="sbFile" class="input mono" value="src/feature.js" aria-label="File name"/><button class="btn btn-orange btn-small" data-op="edit">✏️ Edit / create</button></div>
              </div>
              <div class="ctrl-group"><div class="ctrl-title">📦 Save</div>
                <div class="ctrl-row"><button class="btn btn-small" data-cmd="git init">🗄️ git init</button><button class="btn btn-small" data-cmd="git status">🧾 git status</button><button class="btn btn-small btn-green" data-cmd="git add .">📦 git add .</button></div>
                <div class="ctrl-row"><input id="sbMsg" class="input" value="feat: new module" aria-label="Commit message"/><button class="btn btn-blue btn-small" data-op="commit">📸 commit</button></div>
              </div>
              <div class="ctrl-group"><div class="ctrl-title">🌿 Branches</div>
                <div class="ctrl-row"><input id="sbBranch" class="input mono" value="feature/ui" aria-label="Branch name"/><button class="btn btn-small" data-op="branch">git branch</button><button class="btn btn-small btn-green" data-op="checkoutb">⚡ checkout -b</button></div>
                <div class="ctrl-row"><select id="sbCheckout" class="input mono" aria-label="Branch to switch to"></select><button class="btn btn-small" data-op="checkout">🧭 checkout</button></div>
                <div class="ctrl-row"><select id="sbMerge" class="input mono" aria-label="Branch to merge"></select><button class="btn btn-small btn-purple" data-op="merge">🔀 merge</button></div>
              </div>
              <div class="ctrl-group"><div class="ctrl-title">☁️ Cloud & ⏪ time</div>
                <div class="ctrl-row"><button class="btn btn-small" data-cmd="git remote add origin https://github.com/my-team/my-project.git">🔗 remote add</button><button class="btn btn-small btn-purple" data-cmd="git push">⬆️ push</button><button class="btn btn-small btn-green" data-cmd="git pull">⬇️ pull</button></div>
                <div class="ctrl-row"><button class="btn btn-small btn-orange" data-cmd="simulate teammate">👥 Teammate pushes</button><button class="btn btn-small btn-red" data-cmd="git reset --hard HEAD~1">⏪ reset HEAD~1</button></div>
              </div>
            </div>
            <div class="panel" id="sbDemo" hidden>
              <select id="sbBook" class="input" aria-label="Demo script"></select>
              <div class="demo-progress" id="sbStep"></div>
              <div class="ctrl-row">
                <button class="btn btn-ghost btn-small" data-op="prev">⬅ Back</button>
                <button class="btn btn-blue btn-small" data-op="next">Next ➡</button>
                <button class="btn btn-green btn-small" id="sbPlay" data-op="play">▶ Auto-play</button>
              </div>
              <p class="muted small">Great for presentations: each step runs real commands on the same engine.</p>
            </div>
            <div class="terminal sandbox-term">
              <div class="term-log" id="sbLog"></div>
              <div class="term-row"><span class="mono prompt">$</span><input id="sbInput" class="mono" placeholder="Type any git command… (help)" aria-label="Command"/></div>
            </div>
          </aside>
        </div>`;

      const q = sel => this.root.querySelector(sel);
      q('#sbBook').innerHTML = STORYBOOKS.map((b, i) => `<option value="${i}">${esc(b.name)}</option>`).join('');
      q('#sbBook').addEventListener('change', e => { this.stop(); this.sb = Number(e.target.value); this.restartDemo(); });

      this.root.addEventListener('click', ev => {
        const tab = ev.target.closest('[data-mode]');
        if (tab) return this.setMode(tab.getAttribute('data-mode'));
        const c = ev.target.closest('[data-cmd]');
        if (c && this.root.contains(c)) return this.run(c.getAttribute('data-cmd'));
        const op = ev.target.closest('[data-op]');
        if (op) this.op(op.getAttribute('data-op'));
      });
      const input = q('#sbInput');
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && input.value.trim()) { this.run(input.value.trim()); input.value = ''; }
      });
    }

    op(name) {
      const v = id => this.root.querySelector(id).value.trim();
      switch (name) {
        case 'undo': this.stop(); this.engine.undo(); if (this.step >= 0) this.step--; break;
        case 'redo': this.engine.redo(); break;
        case 'quick': this.stop(); this.step = -1; this.engine.loadQuickStartTemplate(); this.stage.reset(); break;
        case 'empty': this.stop(); this.step = -1; this.engine.resetToEmpty(); this.stage.reset(); break;
        case 'edit': return this.run(`edit ${v('#sbFile') || 'src/feature.js'} Code update`);
        case 'commit': return this.run(`git commit -m "${(v('#sbMsg') || 'update').replace(/"/g, "'")}"`);
        case 'branch': return this.run(`git branch ${v('#sbBranch') || 'dev'}`);
        case 'checkoutb': return this.run(`git checkout -b ${v('#sbBranch') || 'dev'}`);
        case 'checkout': return v('#sbCheckout') && this.run(`git checkout ${v('#sbCheckout')}`);
        case 'merge': return v('#sbMerge') && this.run(`git merge ${v('#sbMerge')}`);
        case 'next': this.stop(); this.nextStep(); break;
        case 'prev': this.stop(); if (this.step >= 0) { this.engine.undo(); this.step--; } break;
        case 'play': this.timer ? this.stop() : this.play(); break;
      }
      this.render();
    }

    setMode(mode) {
      this.mode = mode;
      this.stop();
      this.root.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.getAttribute('data-mode') === mode));
      this.root.querySelector('#sbFree').hidden = mode !== 'free';
      this.root.querySelector('#sbDemo').hidden = mode !== 'demo';
      if (mode === 'demo') this.restartDemo();
      this.render();
    }

    run(cmd) {
      const res = this.engine.execCommand(cmd, true);
      if (!res.ok) {
        const log = this.engine.state.logs[this.engine.state.logs.length - 1];
        if (log) log.friendly = Coach.translateError(res);
      }
      this.render();
      return res;
    }

    restartDemo() {
      this.step = -1;
      this.engine.resetToEmpty();
      this.stage.reset();
      this.render();
    }

    nextStep() {
      const book = STORYBOOKS[this.sb];
      if (this.step + 1 >= book.steps.length) return false;
      if (this.step === -1) { this.engine.resetToEmpty(); this.stage.reset(); }
      this.step++;
      const st = book.steps[this.step];
      this.engine.saveSnapshot();
      this.engine.execCommand(st.cmd, false);
      (st.followUpCmds || []).forEach(c => this.engine.execCommand(c, false));
      this.engine.state.lastExplanation = {
        cmd: [st.cmd, ...(st.followUpCmds || [])].join(' && '),
        title: `Step ${this.step + 1}: ${st.title}`,
        detail: st.desc
      };
      return true;
    }

    play() {
      const book = STORYBOOKS[this.sb];
      if (this.step + 1 >= book.steps.length) this.restartDemo();
      this.nextStep();
      this.timer = setInterval(() => {
        if (!this.nextStep()) this.stop();
        this.render();
      }, 2200);
      this.render();
    }

    stop() {
      clearInterval(this.timer);
      this.timer = null;
    }

    render() {
      const s = this.engine.state;
      const q = sel => this.root.querySelector(sel);
      this.stage.render(this.engine, ['working', 'staging', 'local', 'remote', 'graph']);

      const ex = s.lastExplanation || {};
      q('#sbCmd').textContent = `$ ${ex.cmd || ''}`;
      q('#sbTitle').textContent = ex.title || '';
      q('#sbDetail').textContent = ex.detail || '';

      const branches = Object.keys(s.branches);
      const cur = this.engine.currentBranch();
      q('#sbCheckout').innerHTML = branches.map(b => `<option value="${esc(b)}" ${b === cur ? 'selected' : ''}>${esc(b)}${b === cur ? ' (here)' : ''}</option>`).join('') || '<option value="">no branches yet</option>';
      const others = branches.filter(b => b !== cur);
      q('#sbMerge').innerHTML = others.map(b => `<option value="${esc(b)}">${esc(b)} → ${esc(cur || 'HEAD')}</option>`).join('') || '<option value="">create another branch first</option>';

      const book = STORYBOOKS[this.sb];
      q('#sbStep').innerHTML = `<div class="bar"><i style="width:${((this.step + 1) / book.steps.length) * 100}%"></i></div><span>${this.step + 1} / ${book.steps.length}</span>`;
      q('#sbPlay').textContent = this.timer ? '⏸ Pause' : '▶ Auto-play';
      q('[data-op="undo"]').disabled = this.engine.historyStack.length === 0;
      q('[data-op="redo"]').disabled = this.engine.redoStack.length === 0;

      const log = q('#sbLog');
      log.innerHTML = s.logs.slice(-30).map(l => `<div class="term-line">
        ${l.cmd ? `<span class="term-cmd">$ ${esc(l.cmd)}</span>` : ''}
        <div class="${l.type === 'error' ? 'term-err' : 'term-ok'}">${l.friendly || esc(l.text).replace(/\n/g, '<br>')}</div></div>`).join('') ||
        '<div class="term-line muted">Type a command or use the buttons. Try <code>help</code>.</div>';
      log.scrollTop = log.scrollHeight;

      const pending = s.merging && s.merging.conflicts.some(c => !c.resolved);
      if (pending && window.location.hash.startsWith('#/sandbox')) Coach.conflictModal(this.engine, cmd => this.run(cmd));
      else if (Coach.modalOpen('conflict-modal')) Coach.closeModal();
    }
  }

  window.GQ.Sandbox = Sandbox;
  window.GQ.STORYBOOKS = STORYBOOKS;
})();
