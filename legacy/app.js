/**
 * app.js - 四大区域流转渲染器 + SVG 分支拓扑图引擎 + 剧本控制器
 */

class GitVisualizerApp {
  constructor() {
    this.engine = new window.GitEngine();
    this.currentStorybookIndex = 0;
    this.currentStepIndex = -1;
    this.selectedCommitId = null;
    this.autoPlayTimer = null;

    this.initDOMRefs();
    this.initStorybookSelect();
    this.bindEvents();
    this.renderAll();
  }

  initDOMRefs() {
    // 顶部剧本控制
    this.storybookSelect = document.getElementById('storybookSelect');
    this.stepBadge = document.getElementById('stepBadge');
    this.btnPrevStep = document.getElementById('btnPrevStep');
    this.btnNextStep = document.getElementById('btnNextStep');
    this.btnAutoPlay = document.getElementById('btnAutoPlay');
    this.btnQuickTemplate = document.getElementById('btnQuickTemplate');
    this.btnReset = document.getElementById('btnReset');

    // 原理讲解横幅
    this.explainCmdPill = document.getElementById('explainCmdPill');
    this.explainTitle = document.getElementById('explainTitle');
    this.explainDetail = document.getElementById('explainDetail');
    this.headStatusText = document.getElementById('headStatusText');

    // 四大区域容器
    this.zoneWorking = document.getElementById('zoneWorkingBody');
    this.zoneStaging = document.getElementById('zoneStagingBody');
    this.zoneLocal = document.getElementById('zoneLocalBody');
    this.zoneRemote = document.getElementById('zoneRemoteBody');

    this.colWorking = document.getElementById('colWorking');
    this.colStaging = document.getElementById('colStaging');
    this.colLocal = document.getElementById('colLocal');
    this.colRemote = document.getElementById('colRemote');

    this.countWorking = document.getElementById('countWorking');
    this.countStaging = document.getElementById('countStaging');
    this.countLocal = document.getElementById('countLocal');
    this.countRemote = document.getElementById('countRemote');

    // 右侧 SVG 拓扑图与节点详情
    this.dagSvg = document.getElementById('dagSvg');
    this.dagLegend = document.getElementById('dagLegend');
    this.commitInspector = document.getElementById('commitInspector');

    // 底部快捷输入框与选择器
    this.inputNewFile = document.getElementById('inputNewFile');
    this.inputCommitMsg = document.getElementById('inputCommitMsg');
    this.inputBranchName = document.getElementById('inputBranchName');
    this.selectCheckoutBranch = document.getElementById('selectCheckoutBranch');
    this.selectMergeBranch = document.getElementById('selectMergeBranch');

    // 终端与日志
    this.terminalLogs = document.getElementById('terminalLogs');
    this.terminalInput = document.getElementById('terminalInput');
  }

  initStorybookSelect() {
    this.storybookSelect.innerHTML = '';
    window.STORYBOOKS.forEach((sb, idx) => {
      const opt = document.createElement('option');
      opt.value = idx;
      opt.textContent = sb.name;
      this.storybookSelect.appendChild(opt);
    });
  }

  bindEvents() {
    // 剧本切换
    this.storybookSelect.addEventListener('change', (e) => {
      this.stopAutoPlay();
      this.currentStorybookIndex = Number(e.target.value);
      this.currentStepIndex = -1;
      this.engine.resetToEmpty();
      this.renderAll();
    });

    // 剧本下一步
    this.btnNextStep.addEventListener('click', () => {
      this.runNextStoryStep();
    });

    // 剧本上一步（撤销）
    this.btnPrevStep.addEventListener('click', () => {
      this.stopAutoPlay();
      const res = this.engine.undo();
      if (res.ok && this.currentStepIndex >= 0) {
        this.currentStepIndex -= 1;
      }
      this.renderAll();
    });

    // 自动连播剧本
    this.btnAutoPlay.addEventListener('click', () => {
      if (this.autoPlayTimer) {
        this.stopAutoPlay();
      } else {
        this.startAutoPlay();
      }
    });

    // 快速沙盒模板
    this.btnQuickTemplate.addEventListener('click', () => {
      this.stopAutoPlay();
      this.currentStepIndex = -1;
      this.engine.loadQuickStartTemplate();
      this.renderAll();
    });

    // 重置沙盒
    this.btnReset.addEventListener('click', () => {
      this.stopAutoPlay();
      this.currentStepIndex = -1;
      this.selectedCommitId = null;
      this.engine.resetToEmpty();
      this.renderAll();
    });

    // 快捷按钮绑定
    document.getElementById('btnGitInit').addEventListener('click', () => this.runCmd('git init'));
    document.getElementById('btnGitRemote').addEventListener('click', () => this.runCmd('git remote add origin https://github.com/my-team/my-project.git'));

    document.getElementById('btnTouchFile').addEventListener('click', () => {
      const name = this.inputNewFile.value.trim() || 'src/feature.js';
      this.runCmd(`touch ${name} 编写业务代码`);
    });

    document.getElementById('btnGitAddAll').addEventListener('click', () => this.runCmd('git add .'));

    document.getElementById('btnGitCommit').addEventListener('click', () => {
      const msg = this.inputCommitMsg.value.trim() || 'feat: update project module';
      this.runCmd(`git commit -m "${msg}"`);
    });

    document.getElementById('btnCreateBranch').addEventListener('click', () => {
      const b = this.inputBranchName.value.trim() || 'feature/login';
      this.runCmd(`git checkout -b ${b}`);
    });

    document.getElementById('btnOnlyBranch').addEventListener('click', () => {
      const b = this.inputBranchName.value.trim() || 'dev';
      this.runCmd(`git branch ${b}`);
    });

    document.getElementById('btnSwitchBranch').addEventListener('click', () => {
      const target = this.selectCheckoutBranch.value;
      if (target) this.runCmd(`git checkout ${target}`);
    });

    document.getElementById('btnMergeBranch').addEventListener('click', () => {
      const src = this.selectMergeBranch.value;
      if (src) this.runCmd(`git merge ${src}`);
    });

    document.getElementById('btnGitPush').addEventListener('click', () => this.runCmd('git push'));
    document.getElementById('btnSimRemote').addEventListener('click', () => {
      this.engine.saveSnapshot();
      const res = this.engine.simulateRemoteTeamCommit();
      this.engine.addLog(res.ok ? 'success' : 'error', res.msg, 'remote team push');
      this.renderAll();
    });
    document.getElementById('btnGitPull').addEventListener('click', () => this.runCmd('git pull'));
    document.getElementById('btnGitReset').addEventListener('click', () => this.runCmd('git reset --hard HEAD~1'));

    // 伪终端回车执行
    this.terminalInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const cmd = this.terminalInput.value.trim();
        if (cmd) {
          this.runCmd(cmd);
          this.terminalInput.value = '';
        }
      }
    });
  }

  runCmd(cmd) {
    this.engine.execCommand(cmd, true);
    this.renderAll();
  }

  runNextStoryStep() {
    const sb = window.STORYBOOKS[this.currentStorybookIndex];
    if (!sb) return;

    if (this.currentStepIndex === -1 && this.engine.state.commits.length > 0) {
      // 如果用户在沙盒随意点过，从头播放剧本时自动重置
      this.engine.resetToEmpty();
    }

    if (this.currentStepIndex + 1 >= sb.steps.length) {
      this.stopAutoPlay();
      return;
    }

    this.currentStepIndex += 1;
    const step = sb.steps[this.currentStepIndex];

    this.engine.saveSnapshot();
    const mainRes = this.engine.execCommand(step.cmd, false);
    if (step.followUpCmds && Array.isArray(step.followUpCmds)) {
      step.followUpCmds.forEach(c => this.engine.execCommand(c, false));
    }

    // 用剧本的定制讲解覆盖标题，保留技术细节
    const fullCmdDisplay = step.followUpCmds
      ? `${step.cmd} && ${step.followUpCmds.join(' && ')}`
      : step.cmd;

    this.engine.state.lastExplanation = {
      cmd: fullCmdDisplay,
      title: step.title,
      detail: `${step.desc} （底层反馈：${mainRes.msg.split('\n')[0]}）`
    };

    this.renderAll();
  }

  startAutoPlay() {
    const sb = window.STORYBOOKS[this.currentStorybookIndex];
    if (this.currentStepIndex + 1 >= sb.steps.length) {
      this.currentStepIndex = -1;
      this.engine.resetToEmpty();
    }
    this.btnAutoPlay.textContent = '⏸ 暂停连播';
    this.runNextStoryStep();
    this.autoPlayTimer = setInterval(() => {
      const currSb = window.STORYBOOKS[this.currentStorybookIndex];
      if (this.currentStepIndex + 1 >= currSb.steps.length) {
        this.stopAutoPlay();
      } else {
        this.runNextStoryStep();
      }
    }, 2200);
  }

  stopAutoPlay() {
    if (this.autoPlayTimer) {
      clearInterval(this.autoPlayTimer);
      this.autoPlayTimer = null;
    }
    this.btnAutoPlay.textContent = '▶ 自动播放剧本';
  }

  // ================== 综合渲染入口 ==================
  renderAll() {
    const state = this.engine.state;
    const sb = window.STORYBOOKS[this.currentStorybookIndex];

    // 1. 更新顶部剧本步骤进度
    const totalSteps = sb ? sb.steps.length : 0;
    const currStepNum = this.currentStepIndex + 1;
    this.stepBadge.textContent = currStepNum === 0
      ? `准备就绪 (共 ${totalSteps} 步)`
      : `步骤 ${currStepNum} / ${totalSteps}`;

    this.btnPrevStep.disabled = this.engine.historyStack.length === 0;
    this.btnNextStep.disabled = currStepNum >= totalSteps;

    // 2. 更新原理讲解横幅
    this.explainCmdPill.textContent = `$ ${state.lastExplanation.cmd}`;
    this.explainTitle.textContent = state.lastExplanation.title;
    this.explainDetail.textContent = state.lastExplanation.detail;

    const currCommitId = this.engine.getCurrentCommitId();
    const branchColor = state.branchColors[state.HEAD.target] || '#38bdf8';
    this.headStatusText.innerHTML = state.initialized
      ? `<span style="color:#facc15;font-weight:700;">HEAD</span> ➔ <span style="color:${branchColor};font-weight:700;">${state.HEAD.target}</span> <span class="mono" style="color:#94a3b8;">(${currCommitId || '尚无提交'})</span>`
      : `<span style="color:#fb7185;">未初始化 (等待 git init)</span>`;

    // 3. 渲染左侧四大区域流转视图
    this.renderFourZones();

    // 4. 渲染右侧 SVG 分支与提交拓扑图
    this.renderDAG();

    // 5. 更新底部下拉框与终端日志
    this.renderControlsAndLogs();
  }

  // ================== 渲染左侧四大区域 ==================
  renderFourZones() {
    const state = this.engine.state;
    const anim = state.lastAnimation;

    // 脉冲高亮刚发生流转的区域
    [this.colWorking, this.colStaging, this.colLocal, this.colRemote].forEach(col => {
      col.classList.remove('highlight-pulse');
    });
    if (anim) {
      if (anim.zone === 'working' || anim.from === 'working') this.colWorking.classList.add('highlight-pulse');
      if (anim.to === 'staging' || anim.from === 'staging') this.colStaging.classList.add('highlight-pulse');
      if (anim.to === 'local' || anim.zone === 'local') this.colLocal.classList.add('highlight-pulse');
      if (anim.to === 'remote' || anim.zone === 'remote') this.colRemote.classList.add('highlight-pulse');
    }

    // 1) 工作区 Working Directory
    this.countWorking.textContent = state.workingDir.length;
    this.zoneWorking.innerHTML = '';
    if (state.workingDir.length === 0) {
      this.zoneWorking.innerHTML = `<div class="empty-placeholder">工作区为空</div>`;
    } else {
      state.workingDir.forEach(file => {
        const card = document.createElement('div');
        card.className = `file-card status-${file.status}`;
        const badgeClass = file.status === 'untracked'
          ? 'badge-untracked'
          : (file.status === 'modified' ? 'badge-modified' : 'badge-clean');
        const badgeLabel = file.status === 'untracked'
          ? 'Untracked'
          : (file.status === 'modified' ? 'Modified' : 'Tracked');

        card.innerHTML = `
          <div class="file-card-top">
            <span class="mono">${file.name} <small style="color:#94a3b8;">v${file.version}</small></span>
            <span class="file-badge ${badgeClass}">${badgeLabel}</span>
          </div>
          <div class="file-card-desc">${file.desc || '项目文件'}</div>
          <div class="file-card-actions">
            <button class="mini-btn" data-act="modify" data-file="${file.name}">✏️ 修改代码</button>
            ${file.status !== 'clean' ? `<button class="mini-btn" data-act="add" data-file="${file.name}">➕ git add</button>` : ''}
          </div>
        `;
        this.zoneWorking.appendChild(card);
      });
    }

    // 绑定工作区文件卡片上的快捷按钮
    this.zoneWorking.querySelectorAll('.mini-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-act');
        const fileName = btn.getAttribute('data-file');
        if (act === 'modify') {
          this.runCmd(`touch ${fileName} 迭代更新代码`);
        } else if (act === 'add') {
          this.runCmd(`git add ${fileName}`);
        }
      });
    });

    // 2) 暂存区 Staging Area (Index)
    this.countStaging.textContent = state.stagingArea.length;
    this.zoneStaging.innerHTML = '';
    if (state.stagingArea.length === 0) {
      this.zoneStaging.innerHTML = `<div class="empty-placeholder">暂存区为空<br><small>执行 git add 将变更移入此处</small></div>`;
    } else {
      state.stagingArea.forEach(item => {
        const card = document.createElement('div');
        card.className = 'file-card status-staged';
        card.innerHTML = `
          <div class="file-card-top">
            <span class="mono">${item.name} <small>v${item.version}</small></span>
            <span class="file-badge badge-staged">${item.stageType}</span>
          </div>
          <div class="file-card-desc">${item.desc} (待打包提交)</div>
        `;
        this.zoneStaging.appendChild(card);
      });
    }

    // 3) 本地仓库 Local Repository (.git/objects)
    this.countLocal.textContent = state.commits.length;
    this.zoneLocal.innerHTML = '';
    if (!state.initialized) {
      this.zoneLocal.innerHTML = `<div class="empty-placeholder">尚未初始化<br><small>点击 git init 创建本地仓库</small></div>`;
    } else if (state.commits.length === 0) {
      this.zoneLocal.innerHTML = `<div class="empty-placeholder">已初始化 (.git)<br><small>等待首次 git commit</small></div>`;
    } else {
      [...state.commits].reverse().forEach(c => {
        const isHead = this.engine.getCurrentCommitId() === c.id;
        const card = document.createElement('div');
        card.className = 'file-card status-commit';
        card.style.borderLeftColor = c.color;
        if (isHead) {
          card.style.boxShadow = '0 0 10px rgba(56, 189, 248, 0.25)';
          card.style.borderColor = '#38bdf8';
        }
        card.innerHTML = `
          <div class="file-card-top">
            <span class="mono" style="color:${c.color};">[${c.id}]</span>
            <span class="file-badge badge-commit">${c.branch}</span>
          </div>
          <div class="file-card-desc" style="color:#e2e8f0;font-weight:600;">${c.message}</div>
          <div class="file-card-desc">包含: ${c.changedFiles.join(', ')}</div>
        `;
        card.addEventListener('click', () => {
          this.selectedCommitId = c.id;
          this.renderDAG();
        });
        this.zoneLocal.appendChild(card);
      });
    }

    // 4) 远程仓库 Remote Repository (origin)
    this.countRemote.textContent = state.remoteCommits.length;
    this.zoneRemote.innerHTML = '';
    if (state.remoteCommits.length === 0) {
      this.zoneRemote.innerHTML = `<div class="empty-placeholder">${state.remoteConnected ? '已连接 origin<br><small>等待 git push 上传项目</small>' : '未推送任何版本<br><small>执行 git push 上传到云端</small>'}</div>`;
    } else {
      const pushedCommits = state.commits.filter(c => state.remoteCommits.includes(c.id)).reverse();
      pushedCommits.forEach(c => {
        const card = document.createElement('div');
        card.className = 'file-card status-remote';
        card.innerHTML = `
          <div class="file-card-top">
            <span class="mono" style="color:#c084fc;">☁️ [${c.id}]</span>
            <span class="file-badge badge-remote">Synced</span>
          </div>
          <div class="file-card-desc" style="color:#e2e8f0;">${c.message}</div>
          <div class="file-card-desc">远程快照已备份</div>
        `;
        this.zoneRemote.appendChild(card);
      });
    }
  }

  // ================== 渲染右侧 SVG 分支与提交拓扑图 (DAG) ==================
  renderDAG() {
    const state = this.engine.state;
    const commits = state.commits;

    // 渲染右上角分支图例
    this.dagLegend.innerHTML = '';
    Object.keys(state.branchColors).forEach(bName => {
      if (state.branches[bName] || bName === 'main') {
        const item = document.createElement('div');
        item.className = 'legend-item';
        item.innerHTML = `<span class="legend-dot" style="background:${state.branchColors[bName]};"></span><span>${bName}</span>`;
        this.dagLegend.appendChild(item);
      }
    });

    if (commits.length === 0) {
      this.dagSvg.innerHTML = `
        <text x="50%" y="48%" text-anchor="middle" fill="#64748b" font-size="14">
          ${state.initialized ? '本地仓库已就绪 (.git)，执行 git add 与 git commit 生成首个节点' : '点击顶部【剧本下一步】或底部【git init】开始构建分支拓扑图'}
        </text>
      `;
      this.commitInspector.style.display = 'none';
      return;
    }

    // 计算每个 Commit 在 SVG 画布上的 (x, y) 坐标
    // X 轴按提交时间顺序排列，Y 轴按分支轨道 (lane) 排列
    const startX = 75;
    const gapX = 115;
    const startY = 85;
    const gapY = 78;

    const coords = {};
    let maxLane = 0;

    commits.forEach((c, index) => {
      const lane = c.lane || 0;
      if (lane > maxLane) maxLane = lane;
      coords[c.id] = {
        x: startX + index * gapX,
        y: startY + lane * gapY,
        commit: c
      };
    });

    const svgWidth = Math.max(680, startX + commits.length * gapX + 120);
    const svgHeight = Math.max(320, startY + (maxLane + 1) * gapY + 80);
    this.dagSvg.setAttribute('width', svgWidth);
    this.dagSvg.setAttribute('height', svgHeight);

    let svgContent = `
      <defs>
        <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>
    `;

    // 1. 绘制分支轨道背景虚线 (Branch Lanes)
    Object.keys(state.branchLanes).forEach(bName => {
      const lane = state.branchLanes[bName];
      const y = startY + lane * gapY;
      const color = state.branchColors[bName] || '#38bdf8';
      svgContent += `
        <line x1="20" y1="${y}" x2="${svgWidth - 30}" y2="${y}"
              stroke="${color}" stroke-opacity="0.14" stroke-width="2" stroke-dasharray="6 6" />
        <text x="16" y="${y - 10}" fill="${color}" fill-opacity="0.45" font-size="11" font-weight="700" class="mono">
          Track: ${bName}
        </text>
      `;
    });

    // 2. 绘制父子连线与 Merge 双亲贝塞尔曲线
    commits.forEach(c => {
      const targetPos = coords[c.id];
      (c.parents || []).forEach((pId, pIdx) => {
        const parentPos = coords[pId];
        if (!parentPos) return;

        const x1 = parentPos.x;
        const y1 = parentPos.y;
        const x2 = targetPos.x;
        const y2 = targetPos.y;

        // 第二父节点（Merge 来源分支）使用来源分支颜色及虚实高亮
        const isMergeEdge = pIdx === 1;
        const strokeColor = isMergeEdge ? (parentPos.commit.color || '#10b981') : c.color;
        const dashAttr = isMergeEdge ? 'stroke-dasharray="6 4"' : '';

        let pathD = '';
        if (y1 === y2) {
          pathD = `M ${x1} ${y1} L ${x2} ${y2}`;
        } else {
          const midX = (x1 + x2) / 2;
          pathD = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
        }

        svgContent += `
          <path d="${pathD}" class="dag-edge-path" stroke="${strokeColor}" ${dashAttr} stroke-opacity="0.88" />
        `;
      });
    });

    // 3. 收集每个 Commit 节点上挂载的指针标签 (HEAD, 本地分支, origin/远程分支)
    const pointersByCommit = {};
    commits.forEach(c => { pointersByCommit[c.id] = []; });

    Object.entries(state.branches).forEach(([bName, cid]) => {
      if (!pointersByCommit[cid]) return;
      const isHeadBranch = state.HEAD.type === 'branch' && state.HEAD.target === bName;
      pointersByCommit[cid].push({
        label: isHeadBranch ? `HEAD ➔ ${bName}` : bName,
        color: state.branchColors[bName] || '#38bdf8',
        isHead: isHeadBranch,
        type: 'local'
      });
    });

    if (state.HEAD.type === 'detached' && pointersByCommit[state.HEAD.target]) {
      pointersByCommit[state.HEAD.target].push({
        label: 'HEAD (detached)',
        color: '#facc15',
        isHead: true,
        type: 'detached'
      });
    }

    Object.entries(state.remoteBranches).forEach(([rbName, cid]) => {
      if (!pointersByCommit[cid]) return;
      pointersByCommit[cid].push({
        label: `☁️ ${rbName}`,
        color: '#c084fc',
        isHead: false,
        type: 'remote'
      });
    });

    const currentHeadCommitId = this.engine.getCurrentCommitId();

    // 4. 绘制 Commit 节点圆圈、Hash、提交信息与悬挂标签
    commits.forEach(c => {
      const { x, y } = coords[c.id];
      const isCurrentHead = c.id === currentHeadCommitId;
      const isPushed = state.remoteCommits.includes(c.id);
      const isSelected = this.selectedCommitId === c.id || (!this.selectedCommitId && isCurrentHead);

      // 节点外圈光环（当前 HEAD 或 Merge 节点）
      if (isCurrentHead) {
        svgContent += `
          <circle cx="${x}" cy="${y}" r="22" fill="none" stroke="#facc15" stroke-width="2" stroke-dasharray="4 3" />
        `;
      }

      const fillStyle = c.type === 'merge' ? '#0f172a' : c.color;
      const strokeStyle = c.type === 'merge' ? c.color : '#0f172a';
      const strokeWidth = c.type === 'merge' ? 4 : 3;

      svgContent += `
        <g class="dag-node-group" data-cid="${c.id}">
          <circle cx="${x}" cy="${y}" r="15" class="dag-node-circle"
                  fill="${fillStyle}" stroke="${strokeStyle}" stroke-width="${strokeWidth}" />
          <text x="${x}" y="${y + 4}" text-anchor="middle" fill="${c.type === 'merge' ? '#f8fafc' : '#090d16'}"
                font-size="10.5" font-weight="800" class="mono">
            ${c.id}
          </text>
          ${isPushed ? `<circle cx="${x + 12}" cy="${y - 12}" r="5" fill="#a855f7" stroke="#0f172a" stroke-width="1.5" title="已同步至远程仓库" />` : ''}
          <text x="${x}" y="${y + 31}" text-anchor="middle" fill="#cbd5e1" font-size="11">
            ${this.truncateText(c.message, 15)}
          </text>
        </g>
      `;

      // 绘制该节点上方的分支指针胶囊标签
      const tags = pointersByCommit[c.id] || [];
      tags.forEach((tag, idx) => {
        const tagWidth = Math.max(68, tag.label.length * 7.2 + 18);
        const tagHeight = 20;
        const tagX = x - tagWidth / 2;
        const tagY = y - 42 - idx * 24;

        const borderColor = tag.isHead ? '#facc15' : tag.color;
        const bgColor = tag.type === 'remote' ? 'rgba(88, 28, 135, 0.85)' : 'rgba(15, 23, 42, 0.92)';

        svgContent += `
          <g>
            <rect x="${tagX}" y="${tagY}" width="${tagWidth}" height="${tagHeight}" rx="5"
                  fill="${bgColor}" stroke="${borderColor}" stroke-width="${tag.isHead ? 2 : 1.3}" />
            <text x="${x}" y="${tagY + 14}" text-anchor="middle" fill="${tag.isHead ? '#fef08a' : tag.color}"
                  font-size="10.5" font-weight="700" class="mono">
              ${tag.label}
            </text>
          </g>
        `;
      });

      if (isSelected) {
        this.renderCommitInspector(c, isPushed);
      }
    });

    this.dagSvg.innerHTML = svgContent;

    // 绑定点击节点查看快照详情
    this.dagSvg.querySelectorAll('.dag-node-group').forEach(g => {
      g.addEventListener('click', () => {
        this.selectedCommitId = g.getAttribute('data-cid');
        this.renderDAG();
      });
    });
  }

  renderCommitInspector(commit, isPushed) {
    if (!commit) {
      this.commitInspector.style.display = 'none';
      return;
    }
    this.commitInspector.style.display = 'block';
    const filesList = Object.values(commit.filesSnapshot || {})
      .map(f => `<span class="mono" style="background:#1e293b;padding:2px 6px;border-radius:4px;font-size:10.5px;">${f.name} (v${f.version})</span>`)
      .join(' ');

    this.commitInspector.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <span class="mono" style="font-weight:800;color:${commit.color};">Commit [${commit.id}] ${commit.type === 'merge' ? '(Merge 节点)' : ''}</span>
        <span style="font-size:10.5px;color:${isPushed ? '#c084fc' : '#94a3b8'};">${isPushed ? '☁️ 已上传远端' : '💻 仅在本地'}</span>
      </div>
      <div style="color:#f1f5f9;font-weight:600;margin-bottom:4px;">${commit.message}</div>
      <div style="color:#94a3b8;font-size:11px;margin-bottom:6px;">
        父节点: <span class="mono">${commit.parents.length ? commit.parents.join(' + ') : 'Root (根提交)'}</span> | 所属分支: <span class="mono">${commit.branch}</span>
      </div>
      <div style="color:#94a3b8;font-size:10.5px;margin-bottom:3px;">该版本包含完整文件快照：</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;">${filesList || '无'}</div>
    `;
  }

  // ================== 更新底部控件与终端日志 ==================
  renderControlsAndLogs() {
    const state = this.engine.state;
    const branchNames = Object.keys(state.branches);
    const currBranch = state.HEAD.type === 'branch' ? state.HEAD.target : '';

    // 更新切换分支下拉框
    this.selectCheckoutBranch.innerHTML = '';
    branchNames.forEach(b => {
      const opt = document.createElement('option');
      opt.value = b;
      opt.textContent = b === currBranch ? `${b} (当前)` : b;
      if (b === currBranch) opt.selected = true;
      this.selectCheckoutBranch.appendChild(opt);
    });

    // 更新合并分支下拉框（排除当前分支）
    this.selectMergeBranch.innerHTML = '';
    const otherBranches = branchNames.filter(b => b !== currBranch);
    if (otherBranches.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '需先创建其他分支';
      this.selectMergeBranch.appendChild(opt);
    } else {
      otherBranches.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b;
        opt.textContent = `合并 ${b} ➔ ${currBranch}`;
        this.selectMergeBranch.appendChild(opt);
      });
    }

    // 渲染终端日志
    this.terminalLogs.innerHTML = '';
    state.logs.slice(-25).forEach(log => {
      const div = document.createElement('div');
      div.className = 'log-entry mono';
      const cmdHtml = log.cmd ? `<span class="log-cmd">$ ${log.cmd}</span><br>` : '';
      const msgClass = log.type === 'error' ? 'log-error' : 'log-success';
      div.innerHTML = `${cmdHtml}<span class="${msgClass}">${log.text.replace(/\n/g, '<br>')}</span>`;
      this.terminalLogs.appendChild(div);
    });
    this.terminalLogs.scrollTop = this.terminalLogs.scrollHeight;
  }

  truncateText(str, maxLen) {
    if (!str) return '';
    return str.length > maxLen ? str.slice(0, maxLen) + '…' : str;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.gitApp = new GitVisualizerApp();
});
