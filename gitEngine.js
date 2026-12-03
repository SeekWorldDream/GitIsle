/**
 * GitEngine — a pure front-end Git state machine + command parser.
 *
 * Models the four zones (working dir → staging → local repo → remote) plus
 * branches, checkout, fast-forward / 3-way merge (with simplified conflicts),
 * push, pull and reset. Every command is atomic: a failing command leaves the
 * state untouched and returns `{ ok:false, code, msg }`.
 *
 * Hooks for the game layer:
 *   engine.onAction = (cmd, result) => {}   // fired after every execCommand
 *   engine.loadSetup(['git init', ...])       // preset a level's starting state
 */

const BRANCH_COLORS = {
  main: '#1CB0F6',
  master: '#1CB0F6',
  feature: '#58CC02',
  'feature/login': '#58CC02',
  dev: '#CE82FF',
};

const PALETTE = ['#1CB0F6', '#58CC02', '#FF9600', '#CE82FF', '#FF4B4B', '#2EC4B6', '#FFC800', '#8549BA'];

const DEFAULT_REMOTE = 'https://github.com/my-team/my-project.git';

class GitEngine {
  constructor() {
    this.historyStack = [];
    this.redoStack = [];
    this.onAction = null;
    this.resetToEmpty();
  }

  // Short readable hash: c01xxx, c02xxx …
  generateHash(seedNum) {
    const chars = '0123456789abcdef';
    let hash = 'c' + String(seedNum).padStart(2, '0');
    for (let i = 0; i < 3; i++) hash += chars[(seedNum * (i + 7) + i * 13) % 16];
    return hash;
  }

  getBranchColor(branchName) {
    if (BRANCH_COLORS[branchName]) return BRANCH_COLORS[branchName];
    let sum = 0;
    for (let i = 0; i < branchName.length; i++) sum += branchName.charCodeAt(i);
    return PALETTE[sum % PALETTE.length];
  }

  cloneState(state = this.state) {
    return JSON.parse(JSON.stringify(state));
  }

  saveSnapshot() {
    this.historyStack.push(this.cloneState());
    if (this.historyStack.length > 60) this.historyStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (this.historyStack.length === 0) return { ok: false, code: 'NOTHING_TO_UNDO', msg: 'Already at the starting point.' };
    this.redoStack.push(this.cloneState());
    this.state = this.historyStack.pop();
    return { ok: true, msg: 'Went back one step.' };
  }

  redo() {
    if (this.redoStack.length === 0) return { ok: false, code: 'NOTHING_TO_REDO', msg: 'Nothing to redo.' };
    this.historyStack.push(this.cloneState());
    this.state = this.redoStack.pop();
    return { ok: true, msg: 'Redid one step.' };
  }

  resetToEmpty() {
    this.historyStack = [];
    this.redoStack = [];
    this.state = {
      initialized: false,
      remoteConnected: false,
      remoteUrl: DEFAULT_REMOTE,
      commitCounter: 0,
      revCounter: 0,
      laneCounter: 0,
      branchLanes: { main: 0 },
      branchColors: { main: this.getBranchColor('main') },
      // Working dir: { name, status: 'untracked'|'modified'|'clean'|'conflict', version, rev, desc }
      workingDir: [
        { name: 'README.md', status: 'untracked', version: 1, rev: 0, desc: 'Project introduction' },
        { name: 'src/index.js', status: 'untracked', version: 1, rev: 0, desc: 'App entry point' },
        { name: 'package.json', status: 'untracked', version: 1, rev: 0, desc: 'Dependency list' }
      ],
      stagingArea: [],
      trackedFiles: {},
      commits: [],
      remoteCommits: [],
      branches: {},
      remoteBranches: {},
      HEAD: { type: 'branch', target: 'main' },
      merging: null,
      lastAnimation: null,
      lastExplanation: {
        cmd: 'ready',
        title: 'Welcome to the sandbox',
        detail: 'Your desk holds 3 new files. Try git init to set up a save system.'
      },
      logs: []
    };
  }

  /** Run commands silently to build a level's starting state; clears undo history. */
  loadSetup(cmds = []) {
    const hook = this.onAction;
    this.onAction = null;
    this.resetToEmpty();
    const results = cmds.map(c => this.execCommand(c, false));
    this.historyStack = [];
    this.redoStack = [];
    this.state.logs = [];
    this.state.lastAnimation = null;
    this.onAction = hook;
    return results;
  }

  loadQuickStartTemplate() {
    this.loadSetup([
      'git init',
      `git remote add origin ${DEFAULT_REMOTE}`,
      'git add .',
      'git commit -m "first save"'
    ]);
    this.state.lastExplanation = {
      cmd: 'quick start',
      title: 'Repository ready with a first save photo',
      detail: 'You are on main. Try opening a parallel world (git checkout -b feature), editing files, or uploading with git push.'
    };
  }

  getTimeStr() {
    return new Date().toTimeString().split(' ')[0];
  }

  addLog(type, text, cmd = '') {
    this.state.logs.push({ time: this.getTimeStr(), type, cmd, text });
    if (this.state.logs.length > 80) this.state.logs.shift();
  }

  currentBranch() {
    return this.state.HEAD.type === 'branch' ? this.state.HEAD.target : null;
  }

  getCurrentCommitId() {
    const { HEAD, branches } = this.state;
    if (HEAD.type === 'branch') return branches[HEAD.target] || null;
    return HEAD.target || null;
  }

  getCommitById(id) {
    return this.state.commits.find(c => c.id === id) || null;
  }

  isAncestor(ancestorId, commitId) {
    if (!ancestorId || !commitId) return false;
    return this.getReachableCommits(commitId).has(ancestorId);
  }

  getReachableCommits(headCommitId) {
    const result = new Set();
    if (!headCommitId) return result;
    const queue = [headCommitId];
    while (queue.length > 0) {
      const id = queue.shift();
      if (!id || result.has(id)) continue;
      result.add(id);
      const c = this.getCommitById(id);
      if (c && c.parents) queue.push(...c.parents);
    }
    return result;
  }

  /** Nearest common ancestor of two commits (good enough for a teaching DAG). */
  mergeBase(a, b) {
    const ancestorsOfA = this.getReachableCommits(a);
    const queue = [b];
    const seen = new Set();
    while (queue.length) {
      const id = queue.shift();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      if (ancestorsOfA.has(id)) return id;
      const c = this.getCommitById(id);
      if (c) queue.push(...c.parents);
    }
    return null;
  }

  fileKey(f) {
    return f ? `${f.version}|${f.rev || 0}|${f.desc || ''}` : null;
  }

  syncWorkingDirToCommit(commitId) {
    const commit = this.getCommitById(commitId);
    if (!commit) return;
    this.state.trackedFiles = JSON.parse(JSON.stringify(commit.filesSnapshot || {}));
    this.state.workingDir = Object.values(this.state.trackedFiles).map(f => ({
      name: f.name, status: 'clean', version: f.version, rev: f.rev || 0, desc: f.desc
    }));
    this.state.stagingArea = [];
  }

  fail(code, msg) {
    return { ok: false, code, msg };
  }

  guardMerging() {
    return this.state.merging
      ? this.fail('MERGE_IN_PROGRESS', 'You are in the middle of a merge. Resolve the conflict and commit, or run git merge --abort.')
      : null;
  }

  // ================== Git commands ==================

  gitInit() {
    if (this.state.initialized) return this.fail('ALREADY_INIT', 'Reinitialized existing Git repository (already set up).');
    this.state.initialized = true;
    this.state.HEAD = { type: 'branch', target: 'main' };
    this.state.branchLanes.main = 0;
    this.state.branchColors.main = this.getBranchColor('main');
    this.state.lastAnimation = { type: 'init', zone: 'local' };
    this.state.lastExplanation = {
      cmd: 'git init',
      title: 'Created a local repository (.git)',
      detail: 'A hidden .git folder now stores every snapshot, the staging index and branch pointers. The default branch is main.'
    };
    return { ok: true, msg: 'Initialized empty Git repository in my-project/.git/' };
  }

  gitRemoteAdd(url = DEFAULT_REMOTE) {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    this.state.remoteConnected = true;
    this.state.remoteUrl = url;
    this.state.lastAnimation = { type: 'remote', zone: 'remote' };
    this.state.lastExplanation = {
      cmd: `git remote add origin ${url}`,
      title: 'Linked a remote repository called origin',
      detail: 'Your local repo now knows the address of the cloud copy. Upload with git push, download with git pull.'
    };
    return { ok: true, msg: `Remote origin -> ${url}` };
  }

  touchOrModifyFile(fileName, desc = 'Code update') {
    const merging = this.state.merging;
    if (merging && merging.conflicts.some(c => c.name === fileName && !c.resolved)) {
      return this.fail('UNRESOLVED_CONFLICT', `${fileName} has a conflict. Choose a version first.`);
    }
    this.state.revCounter = (this.state.revCounter || 0) + 1;
    const rev = this.state.revCounter;
    const existing = this.state.workingDir.find(f => f.name === fileName);
    if (existing) {
      existing.version += 1;
      existing.rev = rev;
      existing.status = this.state.trackedFiles[fileName] ? 'modified' : 'untracked';
      existing.desc = desc;
      this.state.lastAnimation = { type: 'modify', zone: 'working', file: fileName };
      this.state.lastExplanation = {
        cmd: `edit ${fileName}`,
        title: `Edited ${fileName} (now v${existing.version})`,
        detail: 'The change lives only on your desk (working directory) until you git add it.'
      };
      return { ok: true, msg: `Modified ${fileName} (v${existing.version})` };
    }
    this.state.workingDir.push({ name: fileName, status: 'untracked', version: 1, rev, desc });
    this.state.lastAnimation = { type: 'touch', zone: 'working', file: fileName };
    this.state.lastExplanation = {
      cmd: `touch ${fileName}`,
      title: `Created ${fileName}`,
      detail: 'A brand-new (untracked) file. Git ignores it until you git add it.'
    };
    return { ok: true, msg: `Created ${fileName}` };
  }

  gitAdd(target = '.') {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    const all = target === '.' || target === '-A' || target === '--all';
    const pool = this.state.workingDir.filter(f => f.status !== 'clean' && (all || f.name === target));
    const conflicted = pool.filter(f => f.status === 'conflict');
    const candidates = pool.filter(f => f.status !== 'conflict');

    if (candidates.length === 0) {
      if (conflicted.length) return this.fail('UNRESOLVED_CONFLICT', 'Conflicted files need a version chosen first.');
      if (all) return this.fail('NOTHING_TO_ADD', 'nothing to add, working tree clean');
      const exists = this.state.workingDir.some(f => f.name === target);
      return this.fail(exists ? 'FILE_UNCHANGED' : 'NO_SUCH_FILE', exists
        ? `${target} has no changes to add`
        : `fatal: pathspec '${target}' did not match any files`);
    }

    const addedNames = [];
    candidates.forEach(file => {
      addedNames.push(file.name);
      const entry = {
        name: file.name,
        version: file.version,
        rev: file.rev || 0,
        desc: file.desc,
        stageType: file.status === 'untracked' ? 'new file' : 'modified'
      };
      const idx = this.state.stagingArea.findIndex(s => s.name === file.name);
      if (idx >= 0) this.state.stagingArea[idx] = entry;
      else this.state.stagingArea.push(entry);
      file.status = 'clean';
    });

    this.state.lastAnimation = { type: 'add', from: 'working', to: 'staging', files: addedNames };
    this.state.lastExplanation = {
      cmd: `git add ${target}`,
      title: 'Working directory → staging area',
      detail: `${addedNames.join(', ')} went into the staging area, ready to be committed together.`
    };
    return { ok: true, msg: `Staged ${addedNames.length} file(s): ${addedNames.join(', ')}` };
  }

  gitCommit(message = 'update') {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    const merging = this.state.merging;
    if (merging && merging.conflicts.some(c => !c.resolved)) {
      return this.fail('UNRESOLVED_CONFLICT', 'error: Committing is not possible because you have unmerged files.');
    }
    if (!merging && this.state.stagingArea.length === 0) {
      return this.fail('EMPTY_STAGING', 'nothing to commit, working tree clean');
    }

    this.state.commitCounter += 1;
    const commitId = this.generateHash(this.state.commitCounter);
    const parentId = this.getCurrentCommitId();
    const branch = this.currentBranch() || 'detached';

    const base = merging ? merging.merged : this.state.trackedFiles;
    const newSnapshot = JSON.parse(JSON.stringify(base));
    const committedFiles = [];
    this.state.stagingArea.forEach(item => {
      newSnapshot[item.name] = { name: item.name, version: item.version, rev: item.rev || 0, desc: item.desc };
      committedFiles.push(`${item.name} (v${item.version})`);
    });
    this.state.trackedFiles = newSnapshot;

    const commit = {
      id: commitId,
      message: merging ? `Merge ${merging.sourceLabel} into ${branch}` : message,
      parents: merging ? [merging.currentCommit, merging.sourceCommit] : (parentId ? [parentId] : []),
      branch,
      lane: this.state.branchLanes[branch] ?? 0,
      color: this.state.branchColors[branch] || this.getBranchColor(branch),
      timestamp: this.getTimeStr(),
      changedFiles: committedFiles,
      filesSnapshot: newSnapshot,
      type: merging ? 'merge' : 'normal'
    };
    if (merging) commit.mergedFrom = merging.sourceLabel;

    this.state.commits.push(commit);
    this.state.stagingArea = [];
    this.state.workingDir.forEach(f => { if (f.status === 'conflict') f.status = 'clean'; });
    this.state.merging = null;

    if (this.state.HEAD.type === 'branch') this.state.branches[branch] = commitId;
    else this.state.HEAD.target = commitId;

    this.state.lastAnimation = { type: merging ? 'merge-3way' : 'commit', from: 'staging', to: 'local', commitId };
    this.state.lastExplanation = {
      cmd: `git commit -m "${commit.message}"`,
      title: `New snapshot [${commitId}] saved to the local repo`,
      detail: `${committedFiles.length} staged file(s) were sealed into commit ${commitId} (parent: ${commit.parents.join(' + ') || 'none — root'}). ${branch} and HEAD moved forward.`
    };
    return { ok: true, msg: `[${branch} ${commitId}] ${commit.message} (${committedFiles.length} file(s) changed)` };
  }

  gitBranch(branchName) {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    if (!branchName) {
      const list = Object.keys(this.state.branches)
        .map(b => (this.currentBranch() === b ? `* ${b}` : `  ${b}`)).join('\n');
      return { ok: true, readOnly: true, msg: list || '(no branches yet — make a first commit)' };
    }
    const blocked = this.guardMerging();
    if (blocked) return blocked;
    if (!/^[\w./-]+$/.test(branchName) || branchName.startsWith('-')) {
      return this.fail('BAD_BRANCH_NAME', `fatal: '${branchName}' is not a valid branch name`);
    }
    const currCommitId = this.getCurrentCommitId();
    if (!currCommitId) return this.fail('NO_COMMITS', 'fatal: Not a valid object name: \'main\'.');
    if (this.state.branches[branchName]) return this.fail('BRANCH_EXISTS', `fatal: A branch named '${branchName}' already exists.`);

    this.state.branches[branchName] = currCommitId;
    if (this.state.branchLanes[branchName] === undefined) {
      this.state.laneCounter += 1;
      this.state.branchLanes[branchName] = this.state.laneCounter;
      this.state.branchColors[branchName] = this.getBranchColor(branchName);
    }
    this.state.lastAnimation = { type: 'branch', branchName, commitId: currCommitId };
    this.state.lastExplanation = {
      cmd: `git branch ${branchName}`,
      title: `New branch ${branchName} at [${currCommitId}]`,
      detail: 'A branch is just a lightweight label pointing at a commit — no files are copied. HEAD stays where it was.'
    };
    return { ok: true, msg: `Created branch '${branchName}' at ${currCommitId}` };
  }

  gitCheckout(target, createNew = false) {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    const blocked = this.guardMerging();
    if (blocked) return blocked;
    if (!target) return this.fail('BAD_REF', 'error: switch needs a branch name');
    if (createNew) {
      const res = this.gitBranch(target);
      if (!res.ok) return res;
    }
    if (!createNew && this.currentBranch() === target) {
      return { ok: true, noop: true, msg: `Already on '${target}'` };
    }

    if (this.state.branches[target]) {
      const targetCommitId = this.state.branches[target];
      this.state.HEAD = { type: 'branch', target };
      this.syncWorkingDirToCommit(targetCommitId);
      this.state.lastAnimation = { type: 'checkout', branchName: target, commitId: targetCommitId, created: createNew };
      this.state.lastExplanation = {
        cmd: createNew ? `git checkout -b ${target}` : `git checkout ${target}`,
        title: createNew ? `Created and switched to ${target}` : `HEAD → ${target}`,
        detail: `HEAD now points at ${target} (commit ${targetCommitId}) and the working directory matches that snapshot. New commits will grow along ${target}.`
      };
      return { ok: true, msg: `Switched to ${createNew ? 'a new ' : ''}branch '${target}'` };
    }

    const commit = this.getCommitById(target);
    if (commit) {
      this.state.HEAD = { type: 'detached', target: commit.id };
      this.syncWorkingDirToCommit(commit.id);
      this.state.lastAnimation = { type: 'checkout', commitId: commit.id };
      this.state.lastExplanation = {
        cmd: `git checkout ${commit.id}`,
        title: `Detached HEAD at ${commit.id}`,
        detail: 'HEAD points straight at a commit instead of a branch. You can look around, but switch back to a branch before committing.'
      };
      return { ok: true, msg: `HEAD is now at ${commit.id} ${commit.message}` };
    }
    return this.fail('BAD_REF', `error: pathspec '${target}' did not match any branch or commit`);
  }

  /** Merge a commit into the current branch. sourceLabel is only used for messages. */
  mergeCommitInto(sourceCommitId, sourceLabel) {
    const currentBranch = this.state.HEAD.target;
    const currentCommitId = this.state.branches[currentBranch];

    if (this.isAncestor(sourceCommitId, currentCommitId)) {
      return { ok: true, noop: true, code: 'UP_TO_DATE', msg: 'Already up to date.' };
    }

    if (!currentCommitId || this.isAncestor(currentCommitId, sourceCommitId)) {
      this.state.branches[currentBranch] = sourceCommitId;
      this.syncWorkingDirToCommit(sourceCommitId);
      this.state.lastAnimation = { type: 'merge-ff', fromBranch: sourceLabel, toBranch: currentBranch, commitId: sourceCommitId };
      this.state.lastExplanation = {
        cmd: `git merge ${sourceLabel}`,
        title: `Fast-forward: ${currentBranch} → [${sourceCommitId}]`,
        detail: `${currentBranch} had no new commits of its own, so Git simply slid its pointer forward to ${sourceLabel}. No merge commit needed.`
      };
      return { ok: true, msg: `Updating ${currentCommitId || '0000'}..${sourceCommitId}\nFast-forward` };
    }

    // Three-way merge
    const baseId = this.mergeBase(currentCommitId, sourceCommitId);
    const baseSnap = (this.getCommitById(baseId) || {}).filesSnapshot || {};
    const ours = this.getCommitById(currentCommitId).filesSnapshot || {};
    const theirs = this.getCommitById(sourceCommitId).filesSnapshot || {};
    const names = new Set([...Object.keys(ours), ...Object.keys(theirs)]);
    const merged = {};
    const conflicts = [];
    names.forEach(name => {
      const b = baseSnap[name], o = ours[name], t = theirs[name];
      const kb = this.fileKey(b), ko = this.fileKey(o), kt = this.fileKey(t);
      if (ko === kt) merged[name] = o;
      else if (ko === kb) merged[name] = t;
      else if (kt === kb) merged[name] = o;
      else conflicts.push({ name, ours: o, theirs: t, resolved: null });
    });

    if (conflicts.length) {
      this.state.merging = {
        sourceLabel, sourceCommit: sourceCommitId, currentCommit: currentCommitId,
        merged, conflicts
      };
      this.state.trackedFiles = JSON.parse(JSON.stringify(merged));
      this.state.workingDir = Object.values(merged).map(f => ({ ...f, status: 'clean' }));
      conflicts.forEach(c => this.state.workingDir.push({
        name: c.name, status: 'conflict', version: (c.ours || c.theirs).version, rev: 0, desc: 'Conflict!'
      }));
      this.state.stagingArea = [];
      this.state.lastAnimation = { type: 'conflict', files: conflicts.map(c => c.name) };
      this.state.lastExplanation = {
        cmd: `git merge ${sourceLabel}`,
        title: `Merge conflict in ${conflicts.map(c => c.name).join(', ')}`,
        detail: 'Both branches changed the same file differently. Pick which version to keep, then commit to finish the merge.'
      };
      return {
        ok: true, conflict: true, code: 'MERGE_CONFLICT',
        msg: conflicts.map(c => `CONFLICT (content): Merge conflict in ${c.name}`).join('\n') +
          '\nAutomatic merge failed; fix conflicts and then commit the result.'
      };
    }

    this.state.commitCounter += 1;
    const mergeCommitId = this.generateHash(this.state.commitCounter);
    this.state.commits.push({
      id: mergeCommitId,
      message: `Merge ${sourceLabel} into ${currentBranch}`,
      parents: [currentCommitId, sourceCommitId],
      branch: currentBranch,
      mergedFrom: sourceLabel,
      lane: this.state.branchLanes[currentBranch] ?? 0,
      color: this.state.branchColors[currentBranch] || this.getBranchColor(currentBranch),
      timestamp: this.getTimeStr(),
      changedFiles: [`merged from ${sourceLabel}`],
      filesSnapshot: merged,
      type: 'merge'
    });
    this.state.branches[currentBranch] = mergeCommitId;
    this.syncWorkingDirToCommit(mergeCommitId);
    this.state.lastAnimation = {
      type: 'merge-3way', fromBranch: sourceLabel, toBranch: currentBranch,
      commitId: mergeCommitId, parents: [currentCommitId, sourceCommitId]
    };
    this.state.lastExplanation = {
      cmd: `git merge ${sourceLabel}`,
      title: `Three-way merge → new merge commit [${mergeCommitId}]`,
      detail: `Both ${currentBranch} and ${sourceLabel} had their own commits, so Git combined them into a commit with two parents (${currentCommitId} + ${sourceCommitId}).`
    };
    return { ok: true, msg: `Merge made by the 'ort' strategy. [${mergeCommitId}]` };
  }

  gitMerge(sourceBranch) {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    if (sourceBranch === '--abort') return this.gitMergeAbort();
    const blocked = this.guardMerging();
    if (blocked) return blocked;
    if (this.state.HEAD.type !== 'branch') return this.fail('DETACHED_MERGE', 'You are in detached HEAD state.');
    if (sourceBranch === this.state.HEAD.target) return this.fail('MERGE_SELF', `Already on '${sourceBranch}'.`);
    const sourceCommitId = this.state.branches[sourceBranch] || this.state.remoteBranches[sourceBranch];
    if (!sourceCommitId) return this.fail('NO_SUCH_BRANCH', `merge: ${sourceBranch} - not something we can merge`);
    return this.mergeCommitInto(sourceCommitId, sourceBranch);
  }

  gitMergeAbort() {
    const m = this.state.merging;
    if (!m) return this.fail('NO_MERGE', 'fatal: There is no merge to abort.');
    this.state.merging = null;
    this.syncWorkingDirToCommit(m.currentCommit);
    this.state.lastAnimation = { type: 'abort' };
    this.state.lastExplanation = {
      cmd: 'git merge --abort',
      title: 'Merge cancelled',
      detail: 'Everything is back to how it was before the merge started.'
    };
    return { ok: true, msg: 'Merge aborted.' };
  }

  /** Simplified conflict resolution: keep one side's version and stage it. */
  resolveConflict(fileName, side) {
    const m = this.state.merging;
    if (!m) return this.fail('NO_MERGE', 'There is no merge in progress.');
    const c = m.conflicts.find(x => x.name === fileName);
    if (!c) return this.fail('NO_SUCH_FILE', `${fileName} is not in conflict.`);
    const chosen = side === 'theirs' ? c.theirs : c.ours;
    c.resolved = side;
    const wd = this.state.workingDir.find(f => f.name === fileName);
    Object.assign(wd, { status: 'clean', version: chosen.version, rev: chosen.rev || 0, desc: chosen.desc });
    this.state.stagingArea = this.state.stagingArea.filter(s => s.name !== fileName);
    this.state.stagingArea.push({ name: fileName, version: chosen.version, rev: chosen.rev || 0, desc: chosen.desc, stageType: 'resolved' });
    this.state.lastAnimation = { type: 'add', from: 'working', to: 'staging', files: [fileName] };
    this.state.lastExplanation = {
      cmd: `git checkout --${side} ${fileName} && git add ${fileName}`,
      title: `Kept ${side === 'ours' ? 'our' : 'their'} version of ${fileName}`,
      detail: m.conflicts.every(x => x.resolved) ? 'All conflicts resolved — commit to finish the merge.' : 'Resolve the remaining conflicts, then commit.'
    };
    return { ok: true, msg: `Resolved ${fileName} using ${side} version` };
  }

  gitPush(branchArg) {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    if (!this.state.remoteConnected) return this.fail('NO_REMOTE', "fatal: 'origin' does not appear to be a git repository");
    const targetBranch = branchArg || this.currentBranch() || 'main';
    const localHeadId = this.state.branches[targetBranch];
    if (!localHeadId) return this.fail('NOTHING_TO_PUSH', `error: src refspec ${targetBranch} does not match any`);

    const remoteName = `origin/${targetBranch}`;
    const prevRemoteId = this.state.remoteBranches[remoteName];
    if (prevRemoteId && !this.isAncestor(prevRemoteId, localHeadId)) {
      return this.fail('PUSH_REJECTED', ' ! [rejected] (fetch first) — the cloud has commits you do not have yet.');
    }

    const newlyPushed = [];
    this.getReachableCommits(localHeadId).forEach(cid => {
      if (!this.state.remoteCommits.includes(cid)) {
        this.state.remoteCommits.push(cid);
        newlyPushed.push(cid);
      }
    });
    this.state.remoteBranches[remoteName] = localHeadId;

    if (newlyPushed.length === 0 && prevRemoteId === localHeadId) {
      return { ok: true, noop: true, msg: 'Everything up-to-date' };
    }
    this.state.lastAnimation = { type: 'push', from: 'local', to: 'remote', branch: targetBranch, commits: newlyPushed };
    this.state.lastExplanation = {
      cmd: `git push origin ${targetBranch}`,
      title: `Uploaded to the cloud (${remoteName})`,
      detail: `${newlyPushed.length} commit(s) uploaded; ${remoteName} now points at [${localHeadId}].`
    };
    return { ok: true, msg: `To ${this.state.remoteUrl}\n   ${prevRemoteId || '0000000'}..${localHeadId}  ${targetBranch} -> ${targetBranch}` };
  }

  simulateRemoteTeamCommit() {
    if (!this.state.initialized || this.state.commits.length === 0) {
      return this.fail('NO_COMMITS', 'Make and push a first commit before simulating a teammate.');
    }
    if (!this.state.remoteConnected) this.gitRemoteAdd();

    const baseId = this.state.remoteBranches['origin/main'] || this.state.branches.main || this.getCurrentCommitId();
    const baseCommit = this.getCommitById(baseId);
    this.state.commitCounter += 1;
    const newId = this.generateHash(this.state.commitCounter);
    const snapshot = JSON.parse(JSON.stringify(baseCommit ? baseCommit.filesSnapshot : {}));
    const n = Object.keys(snapshot).filter(k => k.startsWith('docs/')).length + 1;
    const fileName = n === 1 ? 'docs/API.md' : `docs/notes-${n}.md`;
    snapshot[fileName] = { name: fileName, version: 1, rev: 0, desc: 'Written by your teammate' };

    this.state.commits.push({
      id: newId,
      message: 'docs: teammate added API docs',
      parents: baseId ? [baseId] : [],
      branch: 'main',
      lane: 0,
      color: this.state.branchColors.main,
      timestamp: this.getTimeStr(),
      changedFiles: [`${fileName} (v1)`],
      filesSnapshot: snapshot,
      type: 'remote-only',
      author: 'teammate'
    });
    this.state.remoteCommits.push(newId);
    this.state.remoteBranches['origin/main'] = newId;
    this.state.lastAnimation = { type: 'remote-commit', zone: 'remote', commitId: newId };
    this.state.lastExplanation = {
      cmd: 'simulate teammate',
      title: `A teammate pushed [${newId}] to the cloud`,
      detail: 'origin/main is now ahead of your local main. Run git pull to bring it down.'
    };
    return { ok: true, msg: `origin/main updated to ${newId} by a teammate` };
  }

  gitPull() {
    if (!this.state.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    const blocked = this.guardMerging();
    if (blocked) return blocked;
    if (!this.state.remoteConnected) return this.fail('NO_REMOTE', "fatal: 'origin' does not appear to be a git repository");
    const branch = this.currentBranch() || 'main';
    const remoteId = this.state.remoteBranches[`origin/${branch}`];
    if (!remoteId) return this.fail('NO_REMOTE_HISTORY', `There is no tracking information for '${branch}' (push it first).`);

    const res = this.mergeCommitInto(remoteId, `origin/${branch}`);
    if (res.ok && !res.noop && !res.conflict) {
      this.state.lastAnimation = { ...this.state.lastAnimation, type: 'pull', from: 'remote', to: 'local' };
      this.state.lastExplanation = {
        cmd: `git pull origin ${branch}`,
        title: 'Downloaded the latest from the cloud',
        detail: `git pull = git fetch + git merge. Your ${branch} and working directory now include your teammates' work.`
      };
    }
    return res;
  }

  gitResetHard(target) {
    if (!this.state.initialized || this.state.commits.length === 0) return this.fail('NOTHING_TO_RESET', 'No commits to reset to.');
    const blocked = this.guardMerging();
    if (blocked) return blocked;
    const currBranch = this.currentBranch();
    let targetCommitId = target;

    const m = /^HEAD(?:~(\d+)|(\^+))?$/.exec(target || 'HEAD~1');
    if (m) {
      let steps = m[1] ? Number(m[1]) : (m[2] ? m[2].length : 0);
      let id = this.getCurrentCommitId();
      while (steps-- > 0) {
        const node = this.getCommitById(id);
        if (!node || node.parents.length === 0) return this.fail('ROOT_RESET', 'fatal: ambiguous argument (no earlier commit)');
        id = node.parents[0];
      }
      targetCommitId = id;
    }
    const targetNode = this.getCommitById(targetCommitId);
    if (!targetNode) return this.fail('BAD_REF', `fatal: ambiguous argument '${targetCommitId}'`);

    if (currBranch) this.state.branches[currBranch] = targetNode.id;
    else this.state.HEAD.target = targetNode.id;
    this.syncWorkingDirToCommit(targetNode.id);
    this.state.lastAnimation = { type: 'reset', commitId: targetNode.id };
    this.state.lastExplanation = {
      cmd: `git reset --hard ${target || 'HEAD~1'}`,
      title: `${currBranch || 'HEAD'} moved back to [${targetNode.id}]`,
      detail: `The branch pointer, staging area and working directory were all reset to the snapshot in ${targetNode.id}.`
    };
    return { ok: true, msg: `HEAD is now at ${targetNode.id} ${targetNode.message}` };
  }

  gitStatus() {
    const s = this.state;
    if (!s.initialized) return this.fail('NOT_INIT', 'fatal: not a git repository');
    const lines = [`On branch ${s.HEAD.target}`];
    if (s.merging) lines.push('You have unmerged paths (fix conflicts and run "git commit").');
    if (s.stagingArea.length) lines.push('Changes to be committed:', ...s.stagingArea.map(f => `    ${f.stageType}: ${f.name}`));
    const conflicts = s.workingDir.filter(f => f.status === 'conflict');
    if (conflicts.length) lines.push('Unmerged paths:', ...conflicts.map(f => `    both modified: ${f.name}`));
    const modified = s.workingDir.filter(f => f.status === 'modified');
    if (modified.length) lines.push('Changes not staged for commit:', ...modified.map(f => `    modified: ${f.name}`));
    const untracked = s.workingDir.filter(f => f.status === 'untracked');
    if (untracked.length) lines.push('Untracked files:', ...untracked.map(f => `    ${f.name}`));
    if (lines.length === 1) lines.push('nothing to commit, working tree clean');
    return { ok: true, readOnly: true, msg: lines.join('\n') };
  }

  gitLog() {
    const head = this.getCurrentCommitId();
    if (!head) return this.fail('NO_COMMITS', "fatal: your current branch 'main' does not have any commits yet");
    const reach = this.getReachableCommits(head);
    const lines = [...this.state.commits].reverse().filter(c => reach.has(c.id)).map(c => `${c.id} ${c.message}`);
    return { ok: true, readOnly: true, msg: lines.join('\n') };
  }

  // ================== Command parser ==================

  dispatch(cmdStr) {
    let m;
    if ((m = /^(touch|edit)\s+(\S+)\s*(.*)$/.exec(cmdStr))) return this.touchOrModifyFile(m[2], m[3] || 'Code update');
    if (cmdStr === 'git init') return this.gitInit();
    if ((m = /^git remote add\s+(\S+)(?:\s+(\S+))?$/.exec(cmdStr))) return this.gitRemoteAdd(m[2] || DEFAULT_REMOTE);
    if (/^git remote( -v)?$/.test(cmdStr)) {
      return { ok: true, readOnly: true, msg: this.state.remoteConnected ? `origin  ${this.state.remoteUrl}` : '' };
    }
    if (/^git add(\s|$)/.test(cmdStr)) return this.gitAdd(cmdStr.replace(/^git add\s*/, '').trim() || '.');
    if (/^git commit(\s|$)/.test(cmdStr)) {
      const mm = cmdStr.match(/-m\s+(["'])(.+?)\1/) || cmdStr.match(/-m\s+(\S+)/);
      const msg = mm ? (mm[2] || mm[1]) : 'update';
      return this.gitCommit(msg);
    }
    if ((m = /^git checkout --(ours|theirs)\s+(\S+)$/.exec(cmdStr))) return this.resolveConflict(m[2], m[1]);
    if ((m = /^git (?:checkout -b|switch -c)\s+(\S+)$/.exec(cmdStr))) return this.gitCheckout(m[1], true);
    if ((m = /^git (?:checkout|switch)(?:\s+(\S+))?$/.exec(cmdStr))) return this.gitCheckout(m[1], false);
    if ((m = /^git branch(?:\s+(\S+))?$/.exec(cmdStr))) return this.gitBranch(m[1]);
    if ((m = /^git merge\s+(\S+)$/.exec(cmdStr))) return this.gitMerge(m[1]);
    if (/^git push(\s|$)/.test(cmdStr)) {
      const parts = cmdStr.split(' ').slice(2).filter(p => !p.startsWith('-'));
      const branch = parts.length >= 2 ? parts[1] : (parts.length === 1 && parts[0] !== 'origin' ? parts[0] : undefined);
      return this.gitPush(branch);
    }
    if (/^git pull(\s|$)/.test(cmdStr)) return this.gitPull();
    if (/^git reset(\s|$)/.test(cmdStr)) {
      return this.gitResetHard(cmdStr.replace(/^git reset\s*(--hard|--soft|--mixed)?\s*/, '').trim() || 'HEAD~1');
    }
    if (cmdStr === 'git status') return this.gitStatus();
    if (/^git log(\s|$)/.test(cmdStr)) return this.gitLog();
    if (cmdStr === 'simulate teammate') return this.simulateRemoteTeamCommit();
    if (cmdStr === 'help' || cmdStr === 'git help') {
      return {
        ok: true, readOnly: true,
        msg: 'git init | git add <file|.> | git commit -m "msg" | git status | git log | git branch <name> | ' +
          'git checkout [-b] <name> | git merge <branch> | git merge --abort | git checkout --ours|--theirs <file> | ' +
          'git remote add origin <url> | git push | git pull | git reset --hard HEAD~1 | edit <file> | simulate teammate'
      };
    }
    return this.fail('UNKNOWN_CMD', `Unknown command: "${cmdStr}". Type help to see what works here.`);
  }

  /**
   * Execute one command. Failed commands are atomic (state restored).
   * recordHistory=true pushes an undo snapshot for state-changing successes.
   */
  execCommand(rawCmd, recordHistory = true) {
    const cmdStr = String(rawCmd || '').trim().replace(/\s+/g, ' ');
    if (!cmdStr) return { ok: false, code: 'EMPTY', msg: '' };

    const before = this.cloneState();
    let result;
    try {
      result = this.dispatch(cmdStr);
    } catch (err) {
      result = this.fail('INTERNAL', String(err && err.message || err));
    }

    if (!result.ok) {
      this.state = before;
    } else if (recordHistory && !result.readOnly && !result.noop) {
      this.historyStack.push(before);
      if (this.historyStack.length > 60) this.historyStack.shift();
      this.redoStack = [];
    }

    this.addLog(result.ok ? 'success' : 'error', result.msg, cmdStr);
    if (typeof this.onAction === 'function') this.onAction(cmdStr, result);
    return result;
  }
}

window.GitEngine = GitEngine;
