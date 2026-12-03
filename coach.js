/**
 * coach.js — Gitty the mentor 🦉: plain-language feedback, friendly error
 * translation, spotlight guidance, modals and celebration effects.
 */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Friendly error translation (no raw git errors for beginners) ----------
  const ERRORS = {
    NOT_INIT: 'You haven\'t set up a save system yet — do that first! (<code>git init</code>)',
    ALREADY_INIT: 'Your save system is already set up — no need to do it twice. 😊',
    NOTHING_TO_ADD: 'Your desk has no new changes to pack. Edit a file first!',
    FILE_UNCHANGED: 'That file hasn\'t changed since your last save photo, so there is nothing new to pack.',
    NO_SUCH_FILE: 'I can\'t find that file on your desk. Check the spelling!',
    EMPTY_STAGING: 'The parcel box is empty, so there is nothing to photograph. Put the drafts from the desk into the box first!',
    NO_COMMITS: 'There are no save photos yet. Take your first save photo, then try again.',
    BRANCH_EXISTS: 'A parallel world with that name already exists. Pick a new name — or travel there with <code>git checkout</code>.',
    BAD_BRANCH_NAME: 'Branch names can use letters, numbers, <code>-</code>, <code>_</code>, <code>/</code> and <code>.</code> — no spaces.',
    BAD_REF: 'There is no world (branch) or photo with that name. Check the spelling!',
    DETACHED_MERGE: 'Your pin is on a photo, not on a world. Travel to a branch first, then merge.',
    MERGE_SELF: 'You are already in this world! Pick a different branch to merge.',
    NO_SUCH_BRANCH: 'There is no world by that name to merge. Check the spelling!',
    NO_REMOTE: 'You haven\'t connected a cloud drive yet. Link one with <code>git remote add origin &lt;url&gt;</code>.',
    NOTHING_TO_PUSH: 'There is nothing to upload yet — take a save photo first.',
    PUSH_REJECTED: 'The cloud has photos you don\'t have yet (a teammate uploaded something). Download them with <code>git pull</code> first, then upload.',
    NO_REMOTE_HISTORY: 'The cloud drive has nothing for this branch yet — upload with <code>git push</code> first.',
    NOTHING_TO_RESET: 'There are no photos to go back to yet.',
    ROOT_RESET: 'This is the very first photo — there is nothing earlier to go back to.',
    MERGE_IN_PROGRESS: 'You\'re in the middle of a merge! Settle the conflict and commit first (or cancel with <code>git merge --abort</code>).',
    UNRESOLVED_CONFLICT: 'There is still a conflict to settle. Pick which version to keep first!',
    NO_MERGE: 'There is no merge going on right now.',
    UNKNOWN_CMD: 'Hmm, I don\'t know that spell. Type <code>help</code> to see the commands I understand.',
    NOTHING_TO_UNDO: 'You are already back at the start of this level.',
    INTERNAL: 'Something went wrong on my side. Try ↺ Retry.'
  };

  function translateError(res) {
    return ERRORS[res.code] || 'That didn\'t work this time. Check the goal list and try again!';
  }

  // ---------- Plain-language success explanations ----------
  function explainSuccess(res, engine) {
    const s = engine.state;
    const a = s.lastAnimation || {};
    if (res.readOnly) return { mood: 'info', html: `Here is what Git says:<pre class="mono">${esc(res.msg)}</pre>` };
    if (res.noop) return { mood: 'info', html: res.code === 'UP_TO_DATE' ? 'Already up to date — there was nothing new to bring in.' : `Nothing changed: ${esc(res.msg)}` };
    const commit = a.commitId ? engine.getCommitById(a.commitId) : null;
    switch (a.type) {
      case 'init': return { mood: 'happy', html: '🎉 Your save system is ready! Git made a hidden <b>.git</b> folder to keep every save photo.' };
      case 'touch': return { mood: 'info', html: `✏️ You created <b>${esc(a.file)}</b>. It's a brand-new draft on your desk — Git isn't saving it yet.` };
      case 'modify': return { mood: 'info', html: `✏️ You edited <b>${esc(a.file)}</b>. The change is only on your desk for now.` };
      case 'add': return { mood: 'happy', html: `📦 <b>${esc((a.files || []).join(', '))}</b> went into the parcel box. <span class="term">Real name: staging area</span>` };
      case 'commit': return { mood: 'happy', html: `📸 Click! Photo <b class="mono">${esc(a.commitId)}</b> is now in your album. <span class="term">Real name: commit</span>` };
      case 'branch': return { mood: 'happy', html: `🌿 A new parallel world <b>${esc(a.branchName)}</b> opened at photo <span class="mono">${esc(a.commitId)}</span>. Your 📍 pin hasn't moved — a branch is just a label!` };
      case 'checkout': return a.branchName
        ? { mood: 'happy', html: `📍 Whoosh! ${a.created ? 'You created and travelled to' : 'You travelled to'} <b>${esc(a.branchName)}</b>. The pin (HEAD) shows where you are, and your desk now matches this world.` }
        : { mood: 'info', html: `📍 Your pin is now on photo <b class="mono">${esc(a.commitId)}</b> directly (detached HEAD). Travel back to a branch before saving.` };
      case 'merge-ff': return { mood: 'happy', html: `⏩ Fast-forward! <b>${esc(a.toBranch)}</b> simply slid forward to <b>${esc(a.fromBranch)}</b>'s photo — no merge photo needed.` };
      case 'merge-3way': return { mood: 'happy', html: `🔀 The two routes joined! Merge photo <b class="mono">${esc(a.commitId)}</b> has <b>two parents</b>${commit ? ` (${commit.parents.map(esc).join(' + ')})` : ''}.` };
      case 'conflict': return { mood: 'warn', html: `⚔️ Both routes changed <b>${esc((a.files || []).join(', '))}</b> differently. You are the judge — choose which version to keep!` };
      case 'abort': return { mood: 'info', html: '↩️ Merge cancelled — everything is back as before.' };
      case 'remote': return { mood: 'happy', html: '☁️ Cloud drive connected under the nickname <b>origin</b>.' };
      case 'push': return { mood: 'happy', html: `⬆️ Uploaded ${a.commits ? a.commits.length : ''} photo(s) to the cloud! <b>origin/${esc(a.branch)}</b> now matches your branch.` };
      case 'pull': return { mood: 'happy', html: '⬇️ Synced! Your teammate\'s work is now in your album and on your desk.' };
      case 'remote-commit': return { mood: 'info', html: '👥 A teammate uploaded a new photo to the cloud. The cloud is now ahead of you.' };
      case 'reset': return { mood: 'happy', html: `⏪ Back in time! Your branch now points at <b class="mono">${esc(a.commitId)}</b>, and your desk matches that photo.` };
      default: return { mood: 'happy', html: esc(res.msg) };
    }
  }

  // ---------- Modal ----------
  function openModal(html, { cls = '', dismissable = true } = {}) {
    closeModal();
    const root = document.getElementById('modalRoot');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
    root.classList.add('open');
    if (dismissable) {
      root.querySelector('.modal-backdrop').addEventListener('click', ev => { if (ev.target === ev.currentTarget) closeModal(); });
    }
    return root.querySelector('.modal');
  }

  function closeModal() {
    const root = document.getElementById('modalRoot');
    if (!root) return;
    root.innerHTML = '';
    root.classList.remove('open');
  }

  function modalOpen(cls) {
    const m = document.querySelector('#modalRoot .modal');
    return !!m && (!cls || m.classList.contains(cls));
  }

  // ---------- Conflict popup (simplified: keep one version) ----------
  function conflictModal(engine, onPick) {
    const m = engine.state.merging;
    if (!m) return;
    const pending = m.conflicts.filter(c => !c.resolved);
    if (!pending.length) { if (modalOpen('conflict-modal')) closeModal(); return; }
    const ourBranch = engine.currentBranch();
    const rows = pending.map(c => `
      <div class="conflict-file">
        <div class="conflict-name mono">📄 ${esc(c.name)}</div>
        <div class="conflict-sides">
          <div class="conflict-side ours">
            <div class="side-label">📍 ${esc(ourBranch)}'s version <span class="term">ours</span></div>
            <div class="side-content">“${esc(c.ours ? c.ours.desc : '(deleted)')}”</div>
            <button class="btn btn-blue" data-action="keepOurs" data-cmd="git checkout --ours ${esc(c.name)}">Keep this</button>
          </div>
          <div class="conflict-vs">VS</div>
          <div class="conflict-side theirs">
            <div class="side-label">🌿 ${esc(m.sourceLabel)}'s version <span class="term">theirs</span></div>
            <div class="side-content">“${esc(c.theirs ? c.theirs.desc : '(deleted)')}”</div>
            <button class="btn btn-green" data-action="keepTheirs" data-cmd="git checkout --theirs ${esc(c.name)}">Keep this</button>
          </div>
        </div>
      </div>`).join('');
    const el = openModal(`
      <div class="modal-owl">🦉</div>
      <h2>Two routes changed the same spot!</h2>
      <p class="muted">Git can't guess which one you want. Pick the version to keep — then commit to finish the merge.</p>
      ${rows}
      <div class="modal-foot"><button class="btn btn-ghost" data-cmd="git merge --abort">↩️ Cancel the merge</button></div>
    `, { cls: 'conflict-modal', dismissable: false });
    el.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('click', () => onPick(b.getAttribute('data-cmd'))));
  }

  // ---------- Spotlight ----------
  function clearSpotlight() {
    document.body.classList.remove('spotlight-on');
    document.querySelectorAll('.spot-strong, .spot-soft').forEach(el => el.classList.remove('spot-strong', 'spot-soft'));
  }

  function spotlight(actionId, mode) {
    clearSpotlight();
    if (!actionId || mode === 'none') return null;
    const modal = document.querySelector('#modalRoot .modal');
    const scope = modal || document;
    const el = scope.querySelector(`[data-action="${actionId}"]`);
    if (!el) return null;
    if (mode === 'strong') {
      el.classList.add('spot-strong');
      if (!modal) document.body.classList.add('spotlight-on');
    } else {
      el.classList.add('spot-soft');
    }
    return el;
  }

  // ---------- Effects ----------
  function flash() {
    const f = document.createElement('div');
    f.className = 'camera-flash';
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 700);
  }

  function confetti(count = 90) {
    const colors = ['#58CC02', '#1CB0F6', '#FFC800', '#FF4B4B', '#CE82FF', '#FF9600'];
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.6) + 's';
      p.style.animationDuration = (1.8 + Math.random() * 1.4) + 's';
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      if (i % 3 === 0) p.style.borderRadius = '50%';
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 3800);
  }

  function toast(html, ms = 2200) {
    const root = document.getElementById('toastRoot');
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = html;
    root.appendChild(t);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }

  function starsHtml(n, max = 3) {
    let h = '';
    for (let i = 0; i < max; i++) h += `<span class="star ${i < n ? 'on' : ''}">★</span>`;
    return h;
  }

  window.GQ = window.GQ || {};
  window.GQ.esc = esc;
  window.GQ.Coach = {
    translateError, explainSuccess, conflictModal, spotlight, clearSpotlight,
    openModal, closeModal, modalOpen, flash, confetti, toast, starsHtml
  };
})();
