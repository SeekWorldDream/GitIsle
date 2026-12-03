/**
 * stage.js — renders only the zones a level needs:
 *   working 📝 desk · staging 📦 parcel box · local 📒 save album
 *   graph 🌳 world map (commit DAG) · remote ☁️ cloud drive
 * New items get entry animations by diffing against the previous render.
 */
(function () {
  const esc = (...a) => window.GQ.esc(...a);

  const ZONES = {
    working: { emoji: '📝', name: 'Your desk', term: 'Working directory' },
    staging: { emoji: '📦', name: 'Parcel box', term: 'Staging area' },
    local: { emoji: '📒', name: 'Save album', term: 'Local repository' },
    remote: { emoji: '☁️', name: 'Cloud drive', term: 'Remote (origin)' },
    graph: { emoji: '🌳', name: 'World map', term: 'Branches & commits' }
  };
  const ARROWS = {
    'working>staging': 'git add',
    'staging>local': 'git commit',
    'local>remote': 'git push',
    'staging>remote': 'git push',
    'working>remote': 'push / pull'
  };
  const STATUS = {
    untracked: { label: 'new', cls: 'st-new' },
    modified: { label: 'edited', cls: 'st-edit' },
    clean: { label: 'saved', cls: 'st-clean' },
    conflict: { label: 'conflict!', cls: 'st-conflict' }
  };

  const trunc = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');

  class Stage {
    constructor(el, opts = {}) {
      this.el = el;
      this.opts = opts;
      this.prev = null;
    }

    reset() { this.prev = null; }

    snapshot(s) {
      return {
        staged: new Set(s.stagingArea.map(f => `${f.name}@${f.version}@${f.rev}`)),
        commits: new Set(s.commits.map(c => c.id)),
        remote: new Set(s.remoteCommits),
        wd: new Set(s.workingDir.map(f => `${f.name}@${f.version}@${f.status}`)),
        init: s.initialized,
        connected: s.remoteConnected
      };
    }

    render(engine, zones) {
      const s = engine.state;
      const now = this.snapshot(s);
      const p = this.prev;
      const isNew = (set, key) => !!p && !p[set].has(key);
      const newCommit = !!p && s.commits.some(c => !p.commits.has(c.id));
      const anim = (p && s.lastAnimation) || {};

      const rowZones = ['working', 'staging', 'local', 'remote'].filter(z => zones.includes(z));
      const pulse = z => {
        if (!p) return '';
        if (z === 'working' && (anim.zone === 'working' || anim.from === 'working' || anim.type === 'conflict')) return 'pulse';
        if (z === 'staging' && (anim.to === 'staging' || anim.from === 'staging')) return 'pulse';
        if (z === 'local' && (anim.to === 'local' || anim.type === 'init')) return 'pulse';
        if (z === 'remote' && (anim.to === 'remote' || anim.from === 'remote' || anim.zone === 'remote')) return 'pulse';
        return '';
      };

      let row = '';
      rowZones.forEach((z, i) => {
        if (i > 0) {
          const label = ARROWS[`${rowZones[i - 1]}>${z}`] || '';
          row += `<div class="zone-arrow"><span>➜</span><small class="mono">${label}</small></div>`;
        }
        row += this.zoneHtml(z, engine, pulse(z), isNew);
      });

      let html = row ? `<div class="zones-row">${row}</div>` : '';
      if (zones.includes('graph')) html += this.graphZone(engine, isNew);
      this.el.innerHTML = html;

      const g = this.el.querySelector('.graph-scroll');
      if (g) g.scrollLeft = g.scrollWidth;
      if (newCommit && (zones.includes('local') || zones.includes('graph'))) window.GQ.Coach.flash();
      if (this.opts.onCommitClick) {
        this.el.querySelectorAll('[data-cid]').forEach(n => n.addEventListener('click', () => this.opts.onCommitClick(n.getAttribute('data-cid'))));
      }
      this.prev = now;
    }

    zoneHtml(z, engine, pulseCls, isNew) {
      const s = engine.state;
      const meta = ZONES[z];
      let body = '';
      let count = '';

      if (z === 'working') {
        count = s.workingDir.length;
        body = s.workingDir.length
          ? s.workingDir.map(f => {
            const packed = f.status === 'clean' && s.stagingArea.some(x => x.name === f.name);
            const st = packed ? { label: 'packed 📦', cls: 'st-staged' } : (STATUS[f.status] || STATUS.clean);
            const fresh = isNew('wd', `${f.name}@${f.version}@${f.status}`) && f.status !== 'clean' ? 'anim-wiggle' : '';
            return `<div class="file-card ${st.cls} ${fresh}" title="${esc(f.desc || '')}">
              <span class="file-icon">📄</span>
              <span class="file-name mono">${esc(f.name)}</span>
              <span class="chip ${st.cls}">${st.label}</span>
            </div>`;
          }).join('')
          : '<div class="empty">✨ Clean desk</div>';
      }

      if (z === 'staging') {
        count = s.stagingArea.length;
        body = s.stagingArea.length
          ? s.stagingArea.map(f => {
            const fresh = isNew('staged', `${f.name}@${f.version}@${f.rev}`) ? 'anim-fly' : '';
            return `<div class="file-card st-staged ${fresh}" title="${esc(f.desc || '')}">
              <span class="file-icon">📄</span>
              <span class="file-name mono">${esc(f.name)}</span>
              <span class="chip st-staged">${esc(f.stageType === 'new file' ? 'new' : f.stageType)}</span>
            </div>`;
          }).join('')
          : '<div class="empty">Empty box</div>';
      }

      if (z === 'local') {
        count = s.commits.filter(c => c.type !== 'remote-only' || engine.isAncestor(c.id, engine.getCurrentCommitId())).length;
        const headId = engine.getCurrentCommitId();
        if (!s.initialized) {
          body = '<div class="empty locked">🔒 No save system yet</div>';
        } else {
          const own = [...s.commits].reverse().filter(c => c.type !== 'remote-only' || Object.values(s.branches).some(b => engine.isAncestor(c.id, b)));
          body = own.length
            ? own.slice(0, 6).map(c => `
              <div class="photo ${isNew('commits', c.id) ? 'anim-drop' : ''} ${c.id === headId ? 'is-head' : ''}" data-cid="${esc(c.id)}">
                <div class="photo-img" style="background:${c.color}">${c.type === 'merge' ? '🔀' : '📸'}</div>
                <div class="photo-meta">
                  <div class="mono photo-id">${esc(c.id)} ${c.id === headId ? '<span class="pin">📍</span>' : ''}</div>
                  <div class="photo-msg">${esc(trunc(c.message, 30))}</div>
                </div>
              </div>`).join('') + (own.length > 6 ? `<div class="empty small">+ ${own.length - 6} older photos</div>` : '')
            : '<div class="empty">✅ Save system ready<br><small>No photos yet</small></div>';
        }
      }

      if (z === 'remote') {
        count = s.remoteCommits.length;
        if (!s.remoteConnected) {
          body = '<div class="empty locked">🔌 Not connected yet</div>';
        } else {
          const pushed = [...s.commits].reverse().filter(c => s.remoteCommits.includes(c.id));
          const labels = Object.entries(s.remoteBranches);
          body = `<div class="cloud-url mono" title="${esc(s.remoteUrl)}">origin · ${esc(s.remoteUrl.replace(/^https?:\/\//, ''))}</div>` +
            (pushed.length
              ? pushed.slice(0, 6).map(c => {
                const tags = labels.filter(([, id]) => id === c.id).map(([n]) => `<span class="chip st-remote">${esc(n)}</span>`).join('');
                return `<div class="file-card st-remote-card ${isNew('remote', c.id) ? 'anim-float' : ''}">
                  <span class="file-icon">${c.author === 'teammate' ? '👤' : '☁️'}</span>
                  <span class="file-name"><span class="mono">${esc(c.id)}</span> ${esc(trunc(c.message, 22))}</span>${tags}
                </div>`;
              }).join('')
              : '<div class="empty">Empty cloud<br><small>Upload with git push</small></div>');
        }
      }

      return `<section class="zone zone-${z} ${pulseCls}">
        <header class="zone-head">
          <span class="zone-emoji">${meta.emoji}</span>
          <div class="zone-titles"><div class="zone-name">${meta.name}</div><div class="zone-term">${meta.term}</div></div>
          ${count !== '' ? `<span class="zone-count">${count}</span>` : ''}
        </header>
        <div class="zone-body">${body}</div>
      </section>`;
    }

    graphZone(engine, isNew) {
      const s = engine.state;
      const meta = ZONES.graph;
      const head = s.HEAD.type === 'branch'
        ? `📍 You are in <b style="color:${s.branchColors[s.HEAD.target] || '#1CB0F6'}">${esc(s.HEAD.target)}</b>`
        : (s.initialized ? `📍 Detached at <b class="mono">${esc(s.HEAD.target)}</b>` : '');
      return `<section class="zone zone-graph">
        <header class="zone-head">
          <span class="zone-emoji">${meta.emoji}</span>
          <div class="zone-titles"><div class="zone-name">${meta.name}</div><div class="zone-term">${meta.term}</div></div>
          <span class="head-status">${head}</span>
        </header>
        <div class="graph-scroll">${this.graphSvg(engine, isNew)}</div>
      </section>`;
    }

    graphSvg(engine, isNew) {
      const s = engine.state;
      const commits = s.commits;
      if (!commits.length) {
        return `<div class="empty graph-empty">${s.initialized ? 'No photos yet — your first commit will appear here.' : 'Set up a save system to start your map.'}</div>`;
      }
      const tags = {};
      const push = (id, t) => { (tags[id] = tags[id] || []).push(t); };
      Object.entries(s.branches).forEach(([b, id]) => {
        const here = s.HEAD.type === 'branch' && s.HEAD.target === b;
        push(id, { label: here ? `📍 ${b}` : b, color: s.branchColors[b] || '#1CB0F6', head: here });
      });
      if (s.HEAD.type === 'detached') push(s.HEAD.target, { label: '📍 HEAD', color: '#FFC800', head: true });
      Object.entries(s.remoteBranches).forEach(([b, id]) => push(id, { label: `☁️ ${b}`, color: '#CE82FF', remote: true }));

      const maxTags = Math.max(1, ...Object.values(tags).map(t => t.length));
      const startX = 150, gapX = 100, startY = 30 + maxTags * 25, gapY = 80 + maxTags * 25;
      const lanesUsed = Object.entries(s.branchLanes).filter(([b]) => b === 'main' || s.branches[b] || commits.some(c => c.branch === b));
      const laneIndex = {};
      lanesUsed.sort((a, b) => a[1] - b[1]).forEach(([b, lane], i) => { laneIndex[lane] = i; });
      const yOf = lane => startY + (laneIndex[lane] ?? 0) * gapY;

      const pos = {};
      commits.forEach((c, i) => { pos[c.id] = { x: startX + i * gapX, y: yOf(c.lane || 0), c }; });
      const width = Math.max(520, startX + commits.length * gapX + 60);
      const height = startY + (Math.max(1, lanesUsed.length) - 1) * gapY + 64;

      let out = `<svg class="graph-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;

      lanesUsed.forEach(([b, lane]) => {
        const y = yOf(lane);
        const color = s.branchColors[b] || '#1CB0F6';
        out += `<line x1="${startX - 34}" y1="${y}" x2="${width - 12}" y2="${y}" stroke="${color}" stroke-opacity=".18" stroke-width="10" stroke-linecap="round"/>`;
        out += `<text x="14" y="${y + 4}" class="lane-label" fill="${color}">${esc(trunc(b, 14))}</text>`;
      });

      commits.forEach(c => {
        const t = pos[c.id];
        c.parents.forEach((pid, idx) => {
          const pp = pos[pid];
          if (!pp) return;
          const color = idx === 1 ? (pp.c.color || '#58CC02') : c.color;
          const d = pp.y === t.y
            ? `M ${pp.x} ${pp.y} L ${t.x} ${t.y}`
            : `M ${pp.x} ${pp.y} C ${(pp.x + t.x) / 2} ${pp.y}, ${(pp.x + t.x) / 2} ${t.y}, ${t.x} ${t.y}`;
          out += `<path d="${d}" class="edge ${isNew('commits', c.id) ? 'anim-draw' : ''}" stroke="${color}" ${idx === 1 ? 'stroke-dasharray="7 5"' : ''}/>`;
        });
      });

      const headId = engine.getCurrentCommitId();
      commits.forEach(c => {
        const { x, y } = pos[c.id];
        const fresh = isNew('commits', c.id) ? 'anim-grow' : '';
        const pushed = s.remoteCommits.includes(c.id);
        out += `<g class="node ${fresh}" data-cid="${esc(c.id)}" style="transform-origin:${x}px ${y}px">
          <title>${esc(c.id)} — ${esc(c.message)}</title>
          ${c.id === headId ? `<circle cx="${x}" cy="${y}" r="24" class="head-ring"/>` : ''}
          <circle cx="${x}" cy="${y}" r="17" fill="${c.type === 'merge' ? '#fff' : c.color}" stroke="${c.type === 'merge' ? c.color : '#fff'}" stroke-width="${c.type === 'merge' ? 5 : 3}"/>
          <text x="${x}" y="${y + 5}" text-anchor="middle" class="node-icon">${c.type === 'merge' ? '🔀' : (c.author === 'teammate' ? '👤' : '')}</text>
          ${pushed ? `<circle cx="${x + 13}" cy="${y - 13}" r="6" fill="#CE82FF" stroke="#fff" stroke-width="2"/>` : ''}
          <text x="${x}" y="${y + 36}" text-anchor="middle" class="node-id">${esc(c.id)}</text>
          <text x="${x}" y="${y + 50}" text-anchor="middle" class="node-msg">${esc(trunc(c.message, 14))}</text>
        </g>`;
        (tags[c.id] || []).forEach((t, i) => {
          const w = Math.max(54, t.label.length * 7.4 + 18);
          const ty = y - 46 - i * 25;
          out += `<g class="tag ${t.head ? 'tag-head' : ''}">
            <rect x="${x - w / 2}" y="${ty}" width="${w}" height="21" rx="10.5" fill="${t.head ? '#FFF6D1' : '#fff'}" stroke="${t.head ? '#FFC800' : t.color}" stroke-width="${t.head ? 2.5 : 1.8}"/>
            <text x="${x}" y="${ty + 15}" text-anchor="middle" fill="${t.remote ? '#8549BA' : '#3C3C3C'}" class="tag-text">${esc(t.label)}</text>
          </g>`;
        });
      });
      return out + '</svg>';
    }
  }

  window.GQ = window.GQ || {};
  window.GQ.Stage = Stage;
})();
