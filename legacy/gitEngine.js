/**
 * GitEngine - 纯前端 Git 状态机与命令解析引擎
 * 支持完整的四大区域（工作区、暂存区、本地仓库、远程仓库）流转
 * 以及分支创建、切换、Fast-Forward / 3-Way Merge、Rebase、Push、Pull、Reset 等主流函数
 */

const BRANCH_COLORS = {
  main: '#38bdf8',        // Sky blue
  master: '#38bdf8',
  dev: '#a855f7',         // Purple
  'feature/auth': '#10b981', // Emerald
  'feature/ui': '#f59e0b',   // Amber
  'hotfix/bug': '#f43f5e',   // Rose
};

const PALETTE = ['#38bdf8', '#10b981', '#a855f7', '#f59e0b', '#f43f5e', '#ec4899', '#14b8a6', '#6366f1'];

class GitEngine {
  constructor() {
    this.historyStack = [];
    this.redoStack = [];
    this.resetToEmpty();
  }

  // 生成高可读的 6 位短 Hash
  generateHash(seedNum) {
    const chars = '0123456789abcdef';
    let hash = 'c' + String(seedNum).padStart(2, '0');
    for (let i = 0; i < 3; i++) {
      hash += chars[(seedNum * (i + 7) + i * 13) % 16];
    }
    return hash;
  }

  getBranchColor(branchName) {
    if (BRANCH_COLORS[branchName]) return BRANCH_COLORS[branchName];
    let sum = 0;
    for (let i = 0; i < branchName.length; i++) sum += branchName.charCodeAt(i);
    return PALETTE[sum % PALETTE.length];
  }

  // 深拷贝当前状态用于撤销/回退
  cloneState(state = this.state) {
    return JSON.parse(JSON.stringify(state));
  }

  saveSnapshot() {
    this.historyStack.push(this.cloneState());
    if (this.historyStack.length > 60) this.historyStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.historyStack.length === 0) return { ok: false, msg: '已经是初始状态，无法继续回退' };
    this.redoStack.push(this.cloneState());
    this.state = this.historyStack.pop();
    return { ok: true, msg: '已回退到上一步状态' };
  }

  redo() {
    if (this.redoStack.length === 0) return { ok: false, msg: '没有可前进的步骤' };
    this.historyStack.push(this.cloneState());
    this.state = this.redoStack.pop();
    return { ok: true, msg: '已恢复下一步状态' };
  }

  resetToEmpty() {
    this.historyStack = [];
    this.redoStack = [];
    this.state = {
      initialized: false,
      remoteConnected: false,
      remoteUrl: 'https://github.com/my-team/my-project.git',
      commitCounter: 0,
      laneCounter: 0,
      branchLanes: { main: 0 },
      branchColors: { main: '#38bdf8' },
      // 工作区文件: { name, status: 'untracked'|'modified'|'clean', version, content }
      workingDir: [
        { name: 'README.md', status: 'untracked', version: 1, desc: '项目说明文档' },
        { name: 'src/index.js', status: 'untracked', version: 1, desc: '应用主入口' },
        { name: 'package.json', status: 'untracked', version: 1, desc: '依赖配置文件' }
      ],
      // 暂存区文件: { name, status: 'staged', version, desc }
      stagingArea: [],
      // 已跟踪的基线文件版本快照 (由当前 HEAD commit 决定)
      trackedFiles: {},
      // 本地仓库 commits 列表（按时间顺序）
      commits: [],
      // 远程仓库同步的 commits ID 列表
      remoteCommits: [],
      // 本地分支指针: { branchName: commitId }
      branches: {},
      // 远程分支指针: { 'origin/main': commitId }
      remoteBranches: {},
      // HEAD 指针: { type: 'branch'|'detached', target: 'main' | commitId }
      HEAD: { type: 'branch', target: 'main' },
      // 最近一次触发的动画事件提示
      lastAnimation: null,
      // 最近一次命令原理讲解
      lastExplanation: {
        cmd: '准备就绪',
        title: '欢迎使用 Git 可视化演示沙盒',
        detail: '目前工作区已有 3 个新建项目文件（Untracked）。你可以点击顶部【剧本演示：下一步】体验完整项目上传与分支合并流程，或直接在下方操作台点击命令按钮。'
      },
      // 终端日志
      logs: [
        { time: this.getTimeStr(), type: 'info', text: '系统初始化完成。工作区包含 3 个待上传的项目文件。' }
      ]
    };
  }

  // 加载一个已经初始化并包含基础提交的快捷沙盒
  loadQuickStartTemplate() {
    this.resetToEmpty();
    this.execCommand('git init', false);
    this.execCommand('git remote add origin https://github.com/my-team/my-project.git', false);
    this.execCommand('git add .', false);
    this.execCommand('git commit -m "chore: initial project structure"', false);
    this.historyStack = [];
    this.state.lastExplanation = {
      cmd: '快速开始模板',
      title: '已完成仓库初始化与首次提交 (c01)',
      detail: '当前位于 main 分支。你可以立即尝试创建新分支（git checkout -b feature/auth）、修改文件、提交代码，或者将代码推送到远程仓库（git push）。'
    };
  }

  getTimeStr() {
    const d = new Date();
    return d.toTimeString().split(' ')[0];
  }

  addLog(type, text, cmd = '') {
    this.state.logs.push({
      time: this.getTimeStr(),
      type,
      cmd,
      text
    });
  }

  getCurrentCommitId() {
    const { HEAD, branches } = this.state;
    if (HEAD.type === 'branch') {
      return branches[HEAD.target] || null;
    }
    return HEAD.target || null;
  }

  getCommitById(id) {
    return this.state.commits.find(c => c.id === id) || null;
  }

  // 判断 ancestorId 是否是 commitId 的祖先
  isAncestor(ancestorId, commitId) {
    if (!ancestorId || !commitId) return false;
    if (ancestorId === commitId) return true;
    const visited = new Set();
    const queue = [commitId];
    while (queue.length > 0) {
      const currId = queue.shift();
      if (currId === ancestorId) return true;
      if (visited.has(currId)) continue;
      visited.add(currId);
      const node = this.getCommitById(currId);
      if (node && node.parents) {
        queue.push(...node.parents);
      }
    }
    return false;
  }

  // 获取某个 Commit 及其所有祖先 Commit 的 ID 集合
  getReachableCommits(headCommitId) {
    const result = new Set();
    if (!headCommitId) return result;
    const queue = [headCommitId];
    while (queue.length > 0) {
      const id = queue.shift();
      if (!id || result.has(id)) continue;
      result.add(id);
      const c = this.getCommitById(id);
      if (c && c.parents) {
        queue.push(...c.parents);
      }
    }
    return result;
  }

  // 根据目标 Commit 快照同步工作区文件
  syncWorkingDirToCommit(commitId) {
    const commit = this.getCommitById(commitId);
    if (!commit) return;
    this.state.trackedFiles = JSON.parse(JSON.stringify(commit.filesSnapshot || {}));
    this.state.workingDir = Object.values(this.state.trackedFiles).map(f => ({
      name: f.name,
      status: 'clean',
      version: f.version,
      desc: f.desc
    }));
    this.state.stagingArea = [];
  }

  // ================== 主流 Git 函数实现 ==================

  // 1. git init
  gitInit() {
    if (this.state.initialized) {
      return { ok: false, msg: '本地 Git 仓库已经初始化过了 (.git 目录已存在)' };
    }
    this.state.initialized = true;
    this.state.HEAD = { type: 'branch', target: 'main' };
    this.state.branchLanes['main'] = 0;
    this.state.branchColors['main'] = this.getBranchColor('main');
    this.state.lastAnimation = { type: 'init', zone: 'local' };
    this.state.lastExplanation = {
      cmd: 'git init',
      title: '初始化本地 Git 仓库 (.git)',
      detail: '在项目根目录创建了隐藏的 .git 子目录，用于存储后续所有的暂存索引（Index）、提交对象（Commits）和分支引用（Refs）。默认主分支设为 main。'
    };
    return { ok: true, msg: 'Initialized empty Git repository in g:/my-project/.git/' };
  }

  // 2. git remote add origin <url>
  gitRemoteAdd(url = 'https://github.com/my-team/my-project.git') {
    if (!this.state.initialized) {
      this.gitInit();
    }
    this.state.remoteConnected = true;
    this.state.remoteUrl = url;
    this.state.lastAnimation = { type: 'remote', zone: 'remote' };
    this.state.lastExplanation = {
      cmd: `git remote add origin ${url}`,
      title: '绑定远程仓库地址 (origin)',
      detail: `将本地仓库与云端 GitHub/GitLab 仓库（别名 origin）建立关联，后续即可通过 git push 上传项目代码，或通过 git pull 拉取更新。`
    };
    return { ok: true, msg: `已绑定远程仓库 origin -> ${url}` };
  }

  // 3. 在工作区新建或修改文件（模拟写代码）
  touchOrModifyFile(fileName, desc = '功能代码更新') {
    const existing = this.state.workingDir.find(f => f.name === fileName);
    if (existing) {
      existing.version += 1;
      existing.status = this.state.trackedFiles[fileName] ? 'modified' : 'untracked';
      existing.desc = desc;
      this.state.lastAnimation = { type: 'modify', zone: 'working', file: fileName };
      this.state.lastExplanation = {
        cmd: `修改文件 ${fileName}`,
        title: `工作区文件发生变更 (Modified v${existing.version})`,
        detail: `你在编辑器中修改了 ${fileName}（版本升至 v${existing.version}）。此时变更仅存在于【工作区】，尚未进入 Git 暂存区，需要执行 git add 将其暂存。`
      };
      return { ok: true, msg: `Modified file: ${fileName} (v${existing.version})` };
    } else {
      const newFile = { name: fileName, status: 'untracked', version: 1, desc };
      this.state.workingDir.push(newFile);
      this.state.lastAnimation = { type: 'touch', zone: 'working', file: fileName };
      this.state.lastExplanation = {
        cmd: `touch ${fileName}`,
        title: `在工作区新建文件 (${fileName})`,
        detail: `工作区新增了未跟踪文件（Untracked）。Git 默认不会自动管理新文件，需使用 git add 将其纳入暂存区跟踪。`
      };
      return { ok: true, msg: `Created untracked file: ${fileName}` };
    }
  }

  // 4. git add <file | .>
  gitAdd(target = '.') {
    if (!this.state.initialized) {
      return { ok: false, msg: 'fatal: not a git repository. 请先执行 git init 初始化仓库！' };
    }
    const candidates = target === '.' || target === '-A' || target === '--all'
      ? this.state.workingDir.filter(f => f.status !== 'clean')
      : this.state.workingDir.filter(f => f.name === target && f.status !== 'clean');

    if (candidates.length === 0) {
      return { ok: false, msg: target === '.' ? '工作区没有需要暂存的变更文件 (nothing to add)' : `文件 ${target} 无变更或不存在` };
    }

    const addedNames = [];
    candidates.forEach(file => {
      addedNames.push(file.name);
      const existingStaged = this.state.stagingArea.find(s => s.name === file.name);
      if (existingStaged) {
        existingStaged.version = file.version;
        existingStaged.desc = file.desc;
        existingStaged.stageType = file.status === 'untracked' ? 'new file' : 'modified';
      } else {
        this.state.stagingArea.push({
          name: file.name,
          version: file.version,
          desc: file.desc,
          stageType: file.status === 'untracked' ? 'new file' : 'modified'
        });
      }
      file.status = 'clean';
    });

    this.state.lastAnimation = { type: 'add', from: 'working', to: 'staging', files: addedNames };
    this.state.lastExplanation = {
      cmd: `git add ${target}`,
      title: `文件流转：工作区 ➔ 暂存区 (Staging Area)`,
      detail: `已将 ${addedNames.join(', ')} 的当前快照写入 Git 暂存区（.git/index）。暂存区就像打包快递的纸箱，你可以分批放入多个文件，准备好后一次性 git commit 封装。`
    };
    return { ok: true, msg: `Staged ${addedNames.length} file(s): ${addedNames.join(', ')}` };
  }

  // 5. git commit -m "<message>"
  gitCommit(message = 'feat: update project code') {
    if (!this.state.initialized) {
      return { ok: false, msg: 'fatal: not a git repository. 请先执行 git init' };
    }
    if (this.state.stagingArea.length === 0) {
      return { ok: false, msg: 'nothing to commit (暂存区为空，请先修改文件并执行 git add)' };
    }

    this.state.commitCounter += 1;
    const commitId = this.generateHash(this.state.commitCounter);
    const parentId = this.getCurrentCommitId();
    const currentBranch = this.state.HEAD.type === 'branch' ? this.state.HEAD.target : 'detached';

    // 更新 trackedFiles 快照
    const newSnapshot = JSON.parse(JSON.stringify(this.state.trackedFiles));
    const committedFiles = [];
    this.state.stagingArea.forEach(item => {
      newSnapshot[item.name] = {
        name: item.name,
        version: item.version,
        desc: item.desc
      };
      committedFiles.push(`${item.name} (v${item.version})`);
    });
    this.state.trackedFiles = newSnapshot;

    const lane = this.state.branchLanes[currentBranch] ?? 0;
    const color = this.state.branchColors[currentBranch] || '#38bdf8';

    const newCommit = {
      id: commitId,
      message,
      parents: parentId ? [parentId] : [],
      branch: currentBranch,
      lane,
      color,
      timestamp: this.getTimeStr(),
      changedFiles: committedFiles,
      filesSnapshot: newSnapshot,
      type: 'normal'
    };

    this.state.commits.push(newCommit);
    this.state.stagingArea = [];

    // 移动分支指针或 HEAD
    if (this.state.HEAD.type === 'branch') {
      this.state.branches[currentBranch] = commitId;
    } else {
      this.state.HEAD.target = commitId;
    }

    this.state.lastAnimation = { type: 'commit', from: 'staging', to: 'local', commitId };
    this.state.lastExplanation = {
      cmd: `git commit -m "${message}"`,
      title: `生成永久快照节点 [${commitId}] ➔ 本地仓库`,
      detail: `暂存区中的 ${committedFiles.length} 个文件被打包成一个不可篡改的 Commit 节点（${commitId}），指向父节点 ${parentId || 'Root'}。同时当前分支指针【${currentBranch}】与【HEAD】自动向前推进到 ${commitId}。`
    };
    return { ok: true, msg: `[${currentBranch} ${commitId}] ${message} (${committedFiles.length} files changed)` };
  }

  // 6. git branch <branchName>
  gitBranch(branchName) {
    if (!this.state.initialized) {
      return { ok: false, msg: '请先执行 git init' };
    }
    if (!branchName) {
      const list = Object.keys(this.state.branches).map(b =>
        (this.state.HEAD.type === 'branch' && this.state.HEAD.target === b) ? `* ${b}` : `  ${b}`
      ).join('\n');
      return { ok: true, msg: list || '尚无已提交的分支' };
    }
    const currCommitId = this.getCurrentCommitId();
    if (!currCommitId) {
      return { ok: false, msg: '当前还没有任何 Commit 节点，请先完成首次 git commit 后再创建分支' };
    }
    if (this.state.branches[branchName]) {
      return { ok: false, msg: `fatal: A branch named '${branchName}' already exists.` };
    }

    this.state.branches[branchName] = currCommitId;
    if (this.state.branchLanes[branchName] === undefined) {
      this.state.laneCounter += 1;
      this.state.branchLanes[branchName] = this.state.laneCounter;
      this.state.branchColors[branchName] = this.getBranchColor(branchName);
    }

    this.state.lastAnimation = { type: 'branch', branchName, commitId: currCommitId };
    this.state.lastExplanation = {
      cmd: `git branch ${branchName}`,
      title: `在节点 [${currCommitId}] 上建立新分支指针【${branchName}】`,
      detail: `Git 创建分支极其轻量！本质上只是新建了一个指向当前提交节点（${currCommitId}）的指针标签【${branchName}】，并不会复制一份项目文件。注意：git branch 只创建分支，HEAD 仍留在原分支。`
    };
    return { ok: true, msg: `Created branch '${branchName}' at ${currCommitId}` };
  }

  // 7. git checkout / git switch (-b / -c)
  gitCheckout(target, createNew = false) {
    if (!this.state.initialized) {
      return { ok: false, msg: '请先执行 git init' };
    }
    if (createNew) {
      const res = this.gitBranch(target);
      if (!res.ok) return res;
    }

    // 检查是否是分支名
    if (this.state.branches[target]) {
      const targetCommitId = this.state.branches[target];
      this.state.HEAD = { type: 'branch', target };
      this.syncWorkingDirToCommit(targetCommitId);

      this.state.lastAnimation = { type: 'checkout', branchName: target, commitId: targetCommitId };
      this.state.lastExplanation = {
        cmd: createNew ? `git checkout -b ${target}` : `git checkout ${target}`,
        title: createNew
          ? `创建并切换到新分支【${target}】`
          : `切换活跃分支：HEAD ➔ 【${target}】`,
        detail: `HEAD 指针已指向【${target}】分支（节点 ${targetCommitId}），同时工作区文件已自动还原为该分支对应的代码快照。接下来所有的 commit 都将沿着【${target}】轨道延伸。`
      };
      return { ok: true, msg: `Switched to ${createNew ? 'a new ' : ''}branch '${target}'` };
    }

    // 检查是否是直接 checkout 某个 commitId (Detached HEAD)
    const commit = this.getCommitById(target);
    if (commit) {
      this.state.HEAD = { type: 'detached', target: commit.id };
      this.syncWorkingDirToCommit(commit.id);
      this.state.lastExplanation = {
        cmd: `git checkout ${commit.id}`,
        title: `进入分离头指针状态 (Detached HEAD @ ${commit.id})`,
        detail: `HEAD 直接指向了具体的历史提交节点 ${commit.id} 而非分支名，工作区已回滚到该时刻的文件状态。`
      };
      return { ok: true, msg: `HEAD is now at ${commit.id} (${commit.message})` };
    }

    return { ok: false, msg: `error: pathspec '${target}' did not match any branch or commit` };
  }

  // 8. git merge <sourceBranch>
  gitMerge(sourceBranch) {
    if (!this.state.initialized) {
      return { ok: false, msg: '请先执行 git init' };
    }
    if (this.state.HEAD.type !== 'branch') {
      return { ok: false, msg: '当前处于分离头指针状态，请先切换到具体分支后再执行合并' };
    }
    const currentBranch = this.state.HEAD.target;
    if (sourceBranch === currentBranch) {
      return { ok: false, msg: `已在 '${currentBranch}' 分支，无需合并自身` };
    }
    const sourceCommitId = this.state.branches[sourceBranch];
    const currentCommitId = this.state.branches[currentBranch];

    if (!sourceCommitId) {
      return { ok: false, msg: `merge: ${sourceBranch} - not something we can merge (分支不存在)` };
    }

    // 情况 1: sourceBranch 已经是 currentBranch 的祖先
    if (this.isAncestor(sourceCommitId, currentCommitId)) {
      return { ok: true, msg: `Already up to date. (${sourceBranch} 的提交已包含在 ${currentBranch} 中)` };
    }

    // 情况 2: Fast-forward 快进合并 (currentCommitId 是 sourceCommitId 的祖先)
    if (this.isAncestor(currentCommitId, sourceCommitId)) {
      this.state.branches[currentBranch] = sourceCommitId;
      this.syncWorkingDirToCommit(sourceCommitId);
      this.state.lastAnimation = {
        type: 'merge-ff',
        fromBranch: sourceBranch,
        toBranch: currentBranch,
        commitId: sourceCommitId
      };
      this.state.lastExplanation = {
        cmd: `git merge ${sourceBranch}`,
        title: `触发快进合并 (Fast-Forward Merge)：【${currentBranch}】➔ [${sourceCommitId}]`,
        detail: `由于【${currentBranch}】自切出【${sourceBranch}】以来没有产生新的分叉提交，Git 无需创建额外节点，直接将【${currentBranch}】指针平滑前移到【${sourceBranch}】所在的节点 ${sourceCommitId}。`
      };
      return { ok: true, msg: `Fast-forward merge: ${currentBranch} (${currentCommitId}..${sourceCommitId})` };
    }

    // 情况 3: 3-Way Merge (三方合并，两个分支都有各自的新提交，生成双父节点的 Merge Commit)
    this.state.commitCounter += 1;
    const mergeCommitId = this.generateHash(this.state.commitCounter);
    const currCommit = this.getCommitById(currentCommitId);
    const srcCommit = this.getCommitById(sourceCommitId);

    // 合并两边的文件快照
    const mergedSnapshot = {
      ...(currCommit ? currCommit.filesSnapshot : {}),
      ...(srcCommit ? srcCommit.filesSnapshot : {})
    };

    const lane = this.state.branchLanes[currentBranch] ?? 0;
    const color = this.state.branchColors[currentBranch] || '#38bdf8';

    const mergeCommit = {
      id: mergeCommitId,
      message: `Merge branch '${sourceBranch}' into ${currentBranch}`,
      parents: [currentCommitId, sourceCommitId],
      branch: currentBranch,
      mergedFrom: sourceBranch,
      lane,
      color,
      timestamp: this.getTimeStr(),
      changedFiles: [`合并自 ${sourceBranch} (${sourceCommitId})`],
      filesSnapshot: mergedSnapshot,
      type: 'merge'
    };

    this.state.commits.push(mergeCommit);
    this.state.branches[currentBranch] = mergeCommitId;
    this.syncWorkingDirToCommit(mergeCommitId);

    this.state.lastAnimation = {
      type: 'merge-3way',
      fromBranch: sourceBranch,
      toBranch: currentBranch,
      commitId: mergeCommitId,
      parents: [currentCommitId, sourceCommitId]
    };
    this.state.lastExplanation = {
      cmd: `git merge ${sourceBranch}`,
      title: `触发三方合并 (3-Way Merge)：生成双亲节点 [${mergeCommitId}]`,
      detail: `因为【${currentBranch}】和【${sourceBranch}】各自都有独立的新提交，Git 自动对比共同祖先与两条分支末端，合并代码并生成了一个拥有两个父节点（${currentCommitId} 与 ${sourceCommitId}）的合并节点 [${mergeCommitId}]！`
    };
    return { ok: true, msg: `Merge made by the 'ort' strategy: [${mergeCommitId}] Merge '${sourceBranch}' into ${currentBranch}` };
  }

  // 9. git push (将当前分支或指定分支上传到远程仓库)
  gitPush(branchArg) {
    if (!this.state.initialized) {
      return { ok: false, msg: '请先执行 git init' };
    }
    if (!this.state.remoteConnected) {
      this.gitRemoteAdd();
    }
    const targetBranch = branchArg || (this.state.HEAD.type === 'branch' ? this.state.HEAD.target : 'main');
    const localHeadId = this.state.branches[targetBranch];
    if (!localHeadId) {
      return { ok: false, msg: `error: src refspec ${targetBranch} does not match any commit. 请先执行 git commit` };
    }

    const reachable = this.getReachableCommits(localHeadId);
    const newlyPushed = [];
    reachable.forEach(cid => {
      if (!this.state.remoteCommits.includes(cid)) {
        this.state.remoteCommits.push(cid);
        newlyPushed.push(cid);
      }
    });

    const remoteBranchName = `origin/${targetBranch}`;
    const prevRemoteId = this.state.remoteBranches[remoteBranchName];
    this.state.remoteBranches[remoteBranchName] = localHeadId;

    this.state.lastAnimation = {
      type: 'push',
      from: 'local',
      to: 'remote',
      branch: targetBranch,
      commits: newlyPushed
    };

    if (newlyPushed.length === 0 && prevRemoteId === localHeadId) {
      this.state.lastExplanation = {
        cmd: `git push origin ${targetBranch}`,
        title: `远程仓库已是最新状态 (Everything up-to-date)`,
        detail: `远程分支【${remoteBranchName}】与本地【${targetBranch}】均指向 [${localHeadId}]，无需重复上传。`
      };
      return { ok: true, msg: 'Everything up-to-date' };
    }

    this.state.lastExplanation = {
      cmd: `git push origin ${targetBranch}`,
      title: `项目上传：本地仓库 ➔ 远程仓库 (${remoteBranchName})`,
      detail: `已通过网络将本地新增的 ${newlyPushed.length} 个提交节点（${newlyPushed.join(', ')}）上传至远程仓库，云端【${remoteBranchName}】指针已同步更新至 [${localHeadId}]！`
    };
    return {
      ok: true,
      msg: `To ${this.state.remoteUrl}\n   ${prevRemoteId || '000000'}..${localHeadId}  ${targetBranch} -> ${targetBranch} (上传了 ${newlyPushed.length} 个节点)`
    };
  }

  // 10. 模拟远程团队成员提交 + git pull 拉取远程更新
  simulateRemoteTeamCommit() {
    if (!this.state.initialized || this.state.commits.length === 0) {
      return { ok: false, msg: '请先完成至少一次本地提交并 push 后再模拟远程协作更新' };
    }
    if (!this.state.remoteConnected) this.gitRemoteAdd();

    const baseId = this.state.remoteBranches['origin/main'] || this.state.branches['main'] || this.getCurrentCommitId();
    const baseCommit = this.getCommitById(baseId);
    this.state.commitCounter += 1;
    const newId = this.generateHash(this.state.commitCounter);

    const newSnapshot = JSON.parse(JSON.stringify(baseCommit ? baseCommit.filesSnapshot : {}));
    newSnapshot['docs/API.md'] = { name: 'docs/API.md', version: 1, desc: '队友上传的接口文档' };

    const remoteCommit = {
      id: newId,
      message: 'docs: team member added API documentation',
      parents: baseId ? [baseId] : [],
      branch: 'main',
      lane: 0,
      color: '#38bdf8',
      timestamp: this.getTimeStr(),
      changedFiles: ['docs/API.md (v1)'],
      filesSnapshot: newSnapshot,
      type: 'remote-only'
    };

    this.state.commits.push(remoteCommit);
    this.state.remoteCommits.push(newId);
    this.state.remoteBranches['origin/main'] = newId;

    this.state.lastAnimation = { type: 'remote-commit', zone: 'remote', commitId: newId };
    this.state.lastExplanation = {
      cmd: '模拟队友推送到远程仓库',
      title: `远程仓库产生新提交 [${newId}] (origin/main 领先本地)`,
      detail: `团队其他成员向云端仓库推送了新节点 [${newId}]。此时可以看到【origin/main】已经领先于你本地的【main】指针，你可以执行 git pull 将远程更新拉取并合并到本地。`
    };
    return { ok: true, msg: `Remote origin/main updated to ${newId}. 本地落后 1 个提交，请执行 git pull` };
  }

  gitPull() {
    if (!this.state.initialized) return { ok: false, msg: '请先执行 git init' };
    const remoteMainId = this.state.remoteBranches['origin/main'];
    if (!remoteMainId) {
      return { ok: false, msg: '远程仓库暂无任何分支记录，请先执行 git push' };
    }
    const currBranch = this.state.HEAD.type === 'branch' ? this.state.HEAD.target : 'main';
    const localId = this.state.branches[currBranch];

    if (localId === remoteMainId) {
      return { ok: true, msg: 'Already up to date. 本地已是最新代码' };
    }

    // 如果本地落后于远程，快进更新
    if (this.isAncestor(localId, remoteMainId)) {
      this.state.branches[currBranch] = remoteMainId;
      this.syncWorkingDirToCommit(remoteMainId);
      this.state.lastAnimation = { type: 'pull', from: 'remote', to: 'local', commitId: remoteMainId };
      this.state.lastExplanation = {
        cmd: 'git pull origin main',
        title: `拉取并同步远程更新：远程仓库 ➔ 本地仓库与工作区`,
        detail: `git pull 等价于 git fetch + git merge。已从远程仓库下载最新节点 [${remoteMainId}]，并将本地【${currBranch}】指针及工作区文件更新至最新状态。`
      };
      return { ok: true, msg: `Updating ${localId}..${remoteMainId}\nFast-forward: 工作区已同步远程最新文件` };
    }

    // 否则做合并
    this.state.branches['origin/main'] = remoteMainId;
    const res = this.gitMerge('origin/main');
    delete this.state.branches['origin/main'];
    return res;
  }

  // 11. git reset --hard <target>
  gitResetHard(target) {
    if (!this.state.initialized || this.state.commits.length === 0) {
      return { ok: false, msg: '暂无可回滚的 Commit 节点' };
    }
    const currBranch = this.state.HEAD.type === 'branch' ? this.state.HEAD.target : null;
    let targetCommitId = target;

    if (!target || target === 'HEAD~1' || target === 'HEAD^') {
      const currId = this.getCurrentCommitId();
      const currNode = this.getCommitById(currId);
      if (!currNode || currNode.parents.length === 0) {
        return { ok: false, msg: '当前已是根提交节点，无法继续向前回退 (HEAD~1 不存在)' };
      }
      targetCommitId = currNode.parents[0];
    }

    const targetNode = this.getCommitById(targetCommitId);
    if (!targetNode) {
      return { ok: false, msg: `fatal: ambiguous argument '${targetCommitId}': 找不到该提交节点` };
    }

    if (currBranch) {
      this.state.branches[currBranch] = targetNode.id;
    } else {
      this.state.HEAD.target = targetNode.id;
    }
    this.syncWorkingDirToCommit(targetNode.id);

    this.state.lastAnimation = { type: 'reset', commitId: targetNode.id };
    this.state.lastExplanation = {
      cmd: `git reset --hard ${target || 'HEAD~1'}`,
      title: `版本回退：【${currBranch || 'HEAD'}】指针强行回滚至 [${targetNode.id}]`,
      detail: `已将当前分支指针回退至 [${targetNode.id}]，同时彻底重置暂存区和工作区文件到 [${targetNode.id}] 时的快照状态。`
    };
    return { ok: true, msg: `HEAD is now at ${targetNode.id} ${targetNode.message}` };
  }

  // ================== 统一命令行解析器 ==================
  execCommand(rawCmd, recordHistory = true) {
    const cmdStr = rawCmd.trim();
    if (!cmdStr) return { ok: false, msg: '' };

    if (recordHistory) {
      this.saveSnapshot();
    }

    let result = { ok: false, msg: '' };

    // 解析自定义辅助命令与标准 git 命令
    if (cmdStr.startsWith('touch ') || cmdStr.startsWith('edit ')) {
      const parts = cmdStr.split(/\s+/);
      const fileName = parts[1] || 'src/newFile.js';
      const desc = parts.slice(2).join(' ') || '代码新增与修改';
      result = this.touchOrModifyFile(fileName, desc);
    } else if (cmdStr === 'git init') {
      result = this.gitInit();
    } else if (cmdStr.startsWith('git remote add')) {
      const parts = cmdStr.split(/\s+/);
      const url = parts[4] || 'https://github.com/my-team/my-project.git';
      result = this.gitRemoteAdd(url);
    } else if (cmdStr.startsWith('git add')) {
      const target = cmdStr.replace(/^git\s+add\s*/, '').trim() || '.';
      result = this.gitAdd(target);
    } else if (cmdStr.startsWith('git commit')) {
      const match = cmdStr.match(/-m\s+["']([^"']+)["']/);
      const msg = match ? match[1] : (cmdStr.replace(/^git\s+commit\s*(-m)?\s*/, '').trim() || 'feat: update project');
      result = this.gitCommit(msg);
    } else if (cmdStr.startsWith('git checkout -b ') || cmdStr.startsWith('git switch -c ')) {
      const branch = cmdStr.replace(/^git\s+(checkout\s+-b|switch\s+-c)\s+/, '').trim();
      result = this.gitCheckout(branch, true);
    } else if (cmdStr.startsWith('git checkout ') || cmdStr.startsWith('git switch ')) {
      const target = cmdStr.replace(/^git\s+(checkout|switch)\s+/, '').trim();
      result = this.gitCheckout(target, false);
    } else if (cmdStr.startsWith('git branch')) {
      const branch = cmdStr.replace(/^git\s+branch\s*/, '').trim();
      result = this.gitBranch(branch);
    } else if (cmdStr.startsWith('git merge ')) {
      const src = cmdStr.replace(/^git\s+merge\s+/, '').trim();
      result = this.gitMerge(src);
    } else if (cmdStr.startsWith('git push')) {
      const parts = cmdStr.split(/\s+/);
      const branch = parts.length >= 4 ? parts[3] : (parts.length === 3 && parts[2] !== 'origin' ? parts[2] : undefined);
      result = this.gitPush(branch);
    } else if (cmdStr.startsWith('git pull')) {
      result = this.gitPull();
    } else if (cmdStr.startsWith('git reset')) {
      const target = cmdStr.replace(/^git\s+reset\s*(--hard|--soft|--mixed)?\s*/, '').trim() || 'HEAD~1';
      result = this.gitResetHard(target);
    } else if (cmdStr === 'git status') {
      const modified = this.state.workingDir.filter(f => f.status !== 'clean').map(f => `${f.name} (${f.status})`);
      const staged = this.state.stagingArea.map(f => `${f.name} (staged)`);
      const branch = this.state.HEAD.target;
      result = {
        ok: true,
        msg: `On branch ${branch}\n暂存区 (${staged.length}): ${staged.join(', ') || '无'}\n工作区变更 (${modified.length}): ${modified.join(', ') || '干净 (working tree clean)'}`
      };
    } else if (cmdStr === 'help' || cmdStr === 'git help') {
      result = {
        ok: true,
        msg: '支持命令: git init | git add . | git commit -m "msg" | git branch <name> | git checkout [-b] <name> | git merge <branch> | git push | git pull | git reset --hard HEAD~1 | touch <file>'
      };
    } else {
      if (recordHistory) this.historyStack.pop();
      result = {
        ok: false,
        msg: `未知命令: "${cmdStr}"。输入 help 查看支持的 Git 主流命令，或直接点击下方快捷按钮。`
      };
    }

    this.addLog(result.ok ? 'success' : 'error', result.msg, cmdStr);
    return result;
  }
}

// ================== 预设演示剧本（一键演示项目上传、分支建立与合并） ==================
const STORYBOOKS = [
  {
    id: 'full-lifecycle',
    name: '🚀 剧本一：我的项目完整上传、多分支开发与合并全流程（推荐汇报使用）',
    steps: [
      {
        title: '第 1 步：初始化本地 Git 仓库',
        cmd: 'git init',
        desc: '在项目目录创建 .git 本地仓库，初始化 main 主分支。'
      },
      {
        title: '第 2 步：关联云端远程仓库地址',
        cmd: 'git remote add origin https://github.com/my-team/my-project.git',
        desc: '将本地项目与 GitHub/GitLab 远程仓库（origin）绑定。'
      },
      {
        title: '第 3 步：将项目初始文件添加到暂存区',
        cmd: 'git add .',
        desc: '将工作区的 README.md、src/index.js、package.json 全部移入暂存区准备打包。'
      },
      {
        title: '第 4 步：提交首个版本到本地仓库',
        cmd: 'git commit -m "chore: init project structure"',
        desc: '生成根提交节点 [c01]，此时代码已安全保存在本地仓库。'
      },
      {
        title: '第 5 步：首次上传项目到远程仓库',
        cmd: 'git push origin main',
        desc: '将本地 main 分支的节点 [c01] 上传到远程服务器，生成 origin/main 标签！'
      },
      {
        title: '第 6 步：建立并切换到新功能分支 (feature/auth)',
        cmd: 'git checkout -b feature/auth',
        desc: '为了开发用户登录模块而不污染主分支，从 c01 切出一条独立的功能分支 feature/auth。'
      },
      {
        title: '第 7 步：在功能分支编写登录组件代码',
        cmd: 'touch src/auth.js 新增用户鉴权模块',
        desc: '在工作区新建 src/auth.js 文件（Untracked 状态）。'
      },
      {
        title: '第 8 步：暂存登录模块代码',
        cmd: 'git add .',
        desc: '将 src/auth.js 放入暂存区。'
      },
      {
        title: '第 9 步：在功能分支提交第一个功能节点',
        cmd: 'git commit -m "feat(auth): add login module"',
        desc: '在 feature/auth 轨道上生成节点 [c02]，注意看拓扑图分支已经开始向上分叉！'
      },
      {
        title: '第 10 步：继续迭代功能分支并再次提交',
        cmd: 'touch src/auth.js 完善JWT令牌校验',
        followUpCmds: ['git add .', 'git commit -m "feat(auth): add JWT token verify"'],
        desc: '修改 src/auth.js 并完成第二次提交 [c03]，feature/auth 分支领先主干 2 个版本。'
      },
      {
        title: '第 11 步：切换回 main 主分支处理紧急修复',
        cmd: 'git checkout main',
        desc: '线上发现紧急配置问题！HEAD 切回 main 分支（[c01]），注意工作区的 src/auth.js 会自动隐藏，回到 c01 状态。'
      },
      {
        title: '第 12 步：在 main 主分支修复线上问题并提交',
        cmd: 'touch src/index.js 修复生产环境端口配置',
        followUpCmds: ['git add .', 'git commit -m "hotfix: fix production port config"'],
        desc: '在 main 主干生成了提交节点 [c04]。此时 main(c04) 与 feature/auth(c03) 形成了经典的双向分叉！'
      },
      {
        title: '第 13 步：核心时刻！将功能分支合并回 main 主干',
        cmd: 'git merge feature/auth',
        desc: '在 main 分支执行 git merge feature/auth，触发三方合并（3-Way Merge），生成同时连接 c04 和 c03 的双亲合并节点 [c05]！'
      },
      {
        title: '第 14 步：将合并后的完整版本上传到远程仓库',
        cmd: 'git push origin main',
        desc: '将包含功能分支与热修复的所有新增节点（c02, c03, c04, c05）一次性推送到云端远程仓库，origin/main 同步至最新！'
      }
    ]
  },
  {
    id: 'fast-forward-vs-3way',
    name: '🌿 剧本二：深入对比【快进合并 Fast-Forward】与【三方合并 3-Way Merge】',
    steps: [
      {
        title: '第 1 步：初始化并完成基础提交',
        cmd: 'git init',
        followUpCmds: ['git add .', 'git commit -m "init: base commit"'],
        desc: '准备初始节点 [c01]。'
      },
      {
        title: '第 2 步：创建并切换到 dev 分支进行开发',
        cmd: 'git checkout -b dev',
        followUpCmds: ['touch src/ui.js 开发界面组件', 'git add .', 'git commit -m "feat: add UI layout"'],
        desc: '在 dev 分支产生新提交 [c02]，而此时 main 分支停留在 [c01] 没有任何新改动。'
      },
      {
        title: '第 3 步：切回 main 执行合并（观察快进合并 Fast-Forward）',
        cmd: 'git checkout main',
        followUpCmds: ['git merge dev'],
        desc: '因为 main 自从切出 dev 后没有新提交，Git 直接把 main 指针快进（Fast-Forward）滑移到了 [c02]，不产生多余的合并节点！'
      },
      {
        title: '第 4 步：切回 dev 继续开发新特性',
        cmd: 'git checkout dev',
        followUpCmds: ['touch src/ui.js 增加深色模式', 'git add .', 'git commit -m "feat: add dark mode"'],
        desc: 'dev 分支向前推进到 [c03]。'
      },
      {
        title: '第 5 步：切回 main 也产生一个独立提交（制造分叉）',
        cmd: 'git checkout main',
        followUpCmds: ['touch README.md 更新发版文档', 'git add .', 'git commit -m "docs: update readme"'],
        desc: 'main 分支推进到 [c04]，现在 main([c04]) 与 dev([c03]) 各自都有新提交，不再满足快进条件。'
      },
      {
        title: '第 6 步：再次在 main 合并 dev（观察三方合并 3-Way Merge）',
        cmd: 'git merge dev',
        desc: '由于两边都有新提交，Git 执行三方合并，自动创建了拥有两个父节点（c04 和 c03）的合并提交 [c05]！'
      }
    ]
  }
];

window.GitEngine = GitEngine;
window.STORYBOOKS = STORYBOOKS;
