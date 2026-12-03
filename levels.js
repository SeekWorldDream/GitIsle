/**
 * levels.js — data for the 16 levels + Boss level.
 *
 * Each level declares:
 *   zones     which stage zones are visible (progressive disclosure)
 *   actions   the only buttons available (≤ 4 visible); `hidden` ones live in popups
 *   setup     commands run silently before the level starts
 *   goals     live checks (state, ctx, engine) => boolean
 *   next      which action the spotlight / hints should point at right now
 *   guide     'strong' | 'soft' | 'none'
 *   terminal  whether the command box is unlocked (typing earns the 3rd star)
 */
(function () {
  const BASE = ['git init', 'git add .', 'git commit -m "first save"'];

  // ---------- small state helpers ----------
  const wd = (s, name) => s.workingDir.find(f => f.name === name);
  const staged = (s, name) => s.stagingArea.some(f => f.name === name);
  const hasChanges = s => s.workingDir.some(f => f.status === 'untracked' || f.status === 'modified');
  const ran = (ctx, re) => ctx.cmds.some(c => re.test(c));
  const mergeCommits = s => s.commits.filter(c => c.type === 'merge');
  const onBranch = (s, b) => s.HEAD.type === 'branch' && s.HEAD.target === b;

  const act = (id, icon, label, cmd, hint, extra = {}) => ({ id, icon, label, cmd, hint, ...extra });

  const CHAPTERS = [
    { id: 1, emoji: '🏝️', name: 'Novice Village', subtitle: 'Learn to save', color: '#58CC02' },
    { id: 2, emoji: '🌲', name: 'Parallel World Forest', subtitle: 'Branching', color: '#1CB0F6' },
    { id: 3, emoji: '🌊', name: 'Confluence Valley', subtitle: 'Merging', color: '#2EC4B6' },
    { id: 4, emoji: '☁️', name: 'Cloud City', subtitle: 'Remote collaboration', color: '#CE82FF' },
    { id: 5, emoji: '⏪', name: 'Temple of Time', subtitle: 'The regret pill', color: '#FF9600' },
    { id: 6, emoji: '👑', name: 'Boss Level', subtitle: 'Ship a real project', color: '#FFC800' }
  ];

  const LEVELS = [
    // ===================== Chapter 1 · Novice Village =====================
    {
      id: '1-1', chapter: 1, title: 'Set Up Your Save System',
      story: 'Welcome, adventurer! You just started a new project — 3 drafts are sitting on your desk. Before Git can protect them, we need to set up a save system.',
      concept: { icon: '🗄️', metaphor: 'Setting up a save system for your project', name: 'repository', cmd: 'git init',
        explain: 'Git creates a hidden <b>.git</b> folder. Everything you save from now on lives there.' },
      zones: ['working', 'local'],
      setup: [],
      actions: [act('init', '🗄️', 'Set up save system', 'git init', 'Nothing can be saved until the save system exists. Press the only button!')],
      goals: [{ text: 'Set up the save system', check: s => s.initialized }],
      next: () => 'init',
      optimal: 1, guide: 'strong',
      cards: [{ cmd: 'git init', icon: '🗄️', metaphor: 'Set up a save system', purpose: 'Turns a folder into a Git repository.' }]
    },
    {
      id: '1-2', chapter: 1, title: 'Put the Draft in the Parcel Box',
      story: 'Git does not save everything on your desk automatically. You choose which drafts to ship by putting them into the parcel box.',
      concept: { icon: '📦', metaphor: 'A parcel box for drafts you picked to save', name: 'staging area', cmd: 'git add <file>',
        explain: 'The box lets you pick exactly which changes go into your next save photo.' },
      zones: ['working', 'staging'],
      setup: ['git init'],
      actions: [act('add', '📦', 'Put index.js in the box', 'git add src/index.js', 'src/index.js is still on your desk — it has to go into the parcel box.')],
      goals: [{ text: 'Put src/index.js into the parcel box', check: s => staged(s, 'src/index.js') }],
      next: () => 'add',
      optimal: 1, guide: 'strong',
      cards: [{ cmd: 'git add <file>', icon: '📦', metaphor: 'Put a draft into the parcel box', purpose: 'Stages a file for the next commit.' }]
    },
    {
      id: '1-3', chapter: 1, title: 'Take Your First Save Photo',
      story: 'The boss wants to see a demo tomorrow! The parcel box already holds the draft — now take a save photo of it.',
      concept: { icon: '📸', metaphor: 'Taking a save photo of everything in the box', name: 'commit', cmd: 'git commit -m "message"',
        explain: 'A commit is a permanent snapshot that goes into your <b>📒 save album</b> (the local repository). You can always come back to it.' },
      zones: ['working', 'staging', 'local'],
      setup: ['git init', 'git add src/index.js'],
      actions: [act('commit', '📸', 'Take a save photo', 'git commit -m "first save"', 'The parcel box is packed — the next step is to take the photo.')],
      goals: [{ text: 'Take a save photo', check: s => s.commits.length >= 1 }],
      next: () => 'commit',
      optimal: 1, guide: 'strong',
      cards: [{ cmd: 'git commit -m "msg"', icon: '📸', metaphor: 'Take a save photo', purpose: 'Saves the staged changes as a snapshot.' }]
    },
    {
      id: '1-4', chapter: 1, title: 'Revise and Save Again',
      story: 'You found a typo in index.js. Real work is a loop: edit → pack → photo. Let\'s go around the loop once.',
      concept: { icon: '🔁', metaphor: 'Edit, pack, photograph — repeat', name: 'the save loop', cmd: 'edit → git add → git commit',
        explain: 'Every time you edit a file it shows up as <b>edited</b> on your desk. Pack it and take a new photo to save the new version.' },
      zones: ['working', 'staging', 'local'],
      setup: ['git init', 'git add src/index.js', 'git commit -m "first save"'],
      actions: [
        act('edit', '✏️', 'Edit index.js', 'edit src/index.js Fix a typo', 'Start by changing the draft: edit index.js on your desk.'),
        act('add', '📦', 'Put index.js in the box', 'git add src/index.js', 'The edited draft is on your desk — put it in the parcel box.'),
        act('commit', '📸', 'Take a save photo', 'git commit -m "fix typo"', 'The box is packed — take the photo!')
      ],
      goals: [
        { text: 'Edit index.js on your desk', check: s => s.commits.length >= 2 || staged(s, 'src/index.js') || (wd(s, 'src/index.js') || {}).status === 'modified' },
        { text: 'Put it in the parcel box', check: s => s.commits.length >= 2 || staged(s, 'src/index.js') },
        { text: 'Take a second save photo', check: s => s.commits.length >= 2 }
      ],
      next: s => s.stagingArea.length ? 'commit' : ((wd(s, 'src/index.js') || {}).status === 'modified' ? 'add' : 'edit'),
      optimal: 3, guide: 'strong',
      cards: [{ cmd: 'edit → add → commit', icon: '🔁', metaphor: 'The save loop', purpose: 'The everyday rhythm of working with Git.' }]
    },
    {
      id: '1-5', chapter: 1, title: 'Package Several Files at Once',
      story: 'Three files changed at the same time. Packing them one by one is slow — let\'s check the status report and pack everything in one go.',
      concept: { icon: '🧾', metaphor: 'A status report + scooping the whole desk into the box', name: 'status & add all', cmd: 'git status / git add .',
        explain: '<b>git status</b> tells you what changed. <b>git add .</b> (the dot means “everything here”) packs every change at once.' },
      zones: ['working', 'staging', 'local'],
      setup: ['git init', 'git add src/index.js', 'git commit -m "first save"', 'edit src/index.js Add a greeting'],
      actions: [
        act('status', '🧾', 'Check the status report', 'git status', 'First look at what changed — check the status report.'),
        act('addAll', '📦', 'Pack everything', 'git add .', 'Three files are waiting on the desk. Pack them all at once.'),
        act('commit', '📸', 'Take a save photo', 'git commit -m "add greeting and docs"', 'All three are in the box — take one photo of them.')
      ],
      goals: [
        { text: 'Read the status report', check: (s, ctx) => ran(ctx, /^git status$/) },
        { text: 'Put all 3 files in the box at once', check: s => s.stagingArea.length >= 3 || s.commits.some(c => c.changedFiles.length >= 3) },
        { text: 'Save them in a single photo', check: s => s.commits.some(c => c.changedFiles.length >= 3) }
      ],
      next: (s, ctx) => !ran(ctx, /^git status$/) ? 'status' : (s.stagingArea.length >= 3 ? 'commit' : 'addAll'),
      optimal: 3, guide: 'strong',
      cards: [
        { cmd: 'git status', icon: '🧾', metaphor: 'Read the status report', purpose: 'Shows what is edited, new, or packed.' },
        { cmd: 'git add .', icon: '🧺', metaphor: 'Pack the whole desk', purpose: 'Stages every change at once.' }
      ]
    },

    // ===================== Chapter 2 · Parallel World Forest =====================
    {
      id: '2-1', chapter: 2, title: 'Open a Parallel World',
      story: 'You want to try a risky new login feature without breaking the working version. Git lets you open a parallel world to experiment in.',
      concept: { icon: '🌿', metaphor: 'A parallel world — another route of saves', name: 'branch', cmd: 'git branch <name>',
        explain: 'A branch is just a <b>label</b> stuck on a save photo. Creating one copies nothing, so it is instant. The <b>🌳 world map</b> on the right shows every route.' },
      zones: ['working', 'graph'],
      setup: BASE,
      actions: [act('branch', '🌿', 'Open world "feature"', 'git branch feature', 'Create a new parallel world called feature.')],
      goals: [{ text: 'Create a branch named feature', check: s => !!s.branches.feature }],
      next: () => 'branch',
      optimal: 1, guide: 'soft',
      cards: [{ cmd: 'git branch <name>', icon: '🌿', metaphor: 'Open a parallel world', purpose: 'Creates a new branch label at the current photo.' }]
    },
    {
      id: '2-2', chapter: 2, title: 'Travel to the Parallel World',
      story: 'The feature world exists, but look at the 📍 pin — you are still standing in main. Time to travel!',
      concept: { icon: '📍', metaphor: 'The “you are here” pin', name: 'HEAD & checkout', cmd: 'git checkout <branch>',
        explain: '<b>HEAD</b> is Git\'s “you are here” pin. <b>git checkout</b> moves the pin to another branch, and your desk changes to match that world.' },
      zones: ['working', 'graph'],
      setup: [...BASE, 'git branch feature'],
      actions: [act('checkout', '🧭', 'Travel to feature', 'git checkout feature', 'The pin shows you are in main. Travel to feature.')],
      goals: [{ text: 'Move the 📍 pin (HEAD) to feature', check: s => onBranch(s, 'feature') }],
      next: () => 'checkout',
      optimal: 1, guide: 'soft',
      cards: [{ cmd: 'git checkout <branch>', icon: '📍', metaphor: 'Travel to another world', purpose: 'Moves HEAD to a branch and updates your files.' }]
    },
    {
      id: '2-3', chapter: 2, title: 'Save in the Parallel World',
      story: 'You are in the feature world. Build the login page here and save it — main will not be affected at all.',
      concept: { icon: '🌱', metaphor: 'Saving in a parallel world makes its route grow', name: 'diverging history', cmd: 'commit on a branch',
        explain: 'Photos taken here only move the <b>feature</b> label forward. Watch the world map: the route splits off from main.' },
      zones: ['working', 'staging', 'graph'],
      setup: [...BASE, 'git branch feature', 'git checkout feature'],
      actions: [
        act('edit', '✏️', 'Write login.js', 'edit src/login.js Login page', 'Write some code first: create login.js.'),
        act('addAll', '📦', 'Pack everything', 'git add .', 'login.js is on your desk — pack it.'),
        act('commit', '📸', 'Take a save photo', 'git commit -m "add login page"', 'Take the photo — in this world only!')
      ],
      goals: [
        { text: 'Create src/login.js', check: s => !!wd(s, 'src/login.js') },
        { text: 'Save it so feature is 1 photo ahead of main', check: (s, ctx, e) => s.branches.feature !== s.branches.main && e.isAncestor(s.branches.main, s.branches.feature) }
      ],
      next: s => s.stagingArea.length ? 'commit' : (hasChanges(s) ? 'addAll' : 'edit'),
      optimal: 3, guide: 'soft',
      cards: [{ cmd: 'commit on a branch', icon: '🌱', metaphor: 'Grow a route', purpose: 'Only the current branch moves forward.' }]
    },
    {
      id: '2-4', chapter: 2, title: 'Branch in One Step',
      story: 'Opening a world and then travelling there is so common that Git has a shortcut. Do both with one command! (The ⌨️ terminal is now unlocked — type it yourself for the 3rd star.)',
      concept: { icon: '⚡', metaphor: 'Open a parallel world and jump straight in', name: 'checkout -b', cmd: 'git checkout -b <name>',
        explain: '<b>-b</b> means “create the branch first”. It equals <code>git branch x</code> + <code>git checkout x</code>.' },
      zones: ['working', 'graph'],
      setup: BASE,
      terminal: true,
      actions: [act('newBranch', '⚡', 'Create & travel to feature/login', 'git checkout -b feature/login', 'Use the shortcut that creates a branch and switches to it at once.')],
      goals: [{ text: 'Create a branch and switch to it with ONE command', check: (s, ctx) => ran(ctx, /^git (checkout -b|switch -c) /) && s.HEAD.type === 'branch' && s.HEAD.target !== 'main' }],
      next: () => 'newBranch',
      optimal: 1, guide: 'soft',
      cards: [{ cmd: 'git checkout -b <name>', icon: '⚡', metaphor: 'Open a world and jump in', purpose: 'Creates a branch and switches to it.' }]
    },

    // ===================== Chapter 3 · Confluence Valley =====================
    {
      id: '3-1', chapter: 3, title: 'Downstream at Full Speed',
      story: 'The login page in feature is finished and main has not changed since. Bring the work home!',
      concept: { icon: '⏩', metaphor: 'main just slides forward along the same route', name: 'fast-forward merge', cmd: 'git checkout main → git merge feature',
        explain: 'Merge <b>into</b> the branch you are standing on. Since main has nothing new, Git just moves the main label forward — no new photo needed.' },
      zones: ['working', 'graph'],
      setup: [...BASE, 'git checkout -b feature', 'edit src/login.js Login page', 'git add .', 'git commit -m "add login page"'],
      terminal: true,
      actions: [
        act('toMain', '🧭', 'Travel to main', 'git checkout main', 'You merge INTO the world you are standing in — go back to main first.'),
        act('merge', '🔀', 'Merge feature into here', 'git merge feature', 'You are on main — now merge feature in.')
      ],
      goals: [
        { text: 'Stand on main', check: s => onBranch(s, 'main') },
        { text: 'Merge feature (main slides forward, no merge photo)', check: s => s.branches.main === s.branches.feature && mergeCommits(s).length === 0 }
      ],
      next: s => onBranch(s, 'main') ? 'merge' : 'toMain',
      optimal: 2, guide: 'soft',
      cards: [{ cmd: 'git merge <branch>', icon: '⏩', metaphor: 'Bring another route\'s work here', purpose: 'Fast-forwards when there is no fork.' }]
    },
    {
      id: '3-2', chapter: 3, title: 'Two Rivers Meet',
      story: 'This time someone also fixed the README on main while you built login on feature. The routes have forked — let\'s join them.',
      concept: { icon: '🔀', metaphor: 'Two routes converging into one', name: 'three-way merge', cmd: 'git merge feature',
        explain: 'Both routes have new photos, so Git takes a special <b>merge photo</b> with <b>two parents</b> that contains both sets of work.' },
      zones: ['working', 'graph'],
      setup: [...BASE, 'git checkout -b feature', 'edit src/login.js Login page', 'git add .', 'git commit -m "add login page"',
        'git checkout main', 'edit README.md Update docs', 'git add .', 'git commit -m "update readme"'],
      terminal: true,
      actions: [act('merge', '🔀', 'Merge feature into main', 'git merge feature', 'You are on main and both routes have new photos — merge feature in.')],
      goals: [{ text: 'Create a merge photo with two parents', check: s => mergeCommits(s).some(c => c.parents.length === 2) }],
      next: () => 'merge',
      optimal: 1, guide: 'soft',
      cards: [{ cmd: 'git merge (3-way)', icon: '🔀', metaphor: 'Two rivers meet', purpose: 'Creates a merge commit with two parents.' }]
    },
    {
      id: '3-3', chapter: 3, title: 'Two Routes Changed the Same Spot',
      story: 'Uh-oh: feature made the theme blue, main made it red — both in index.js. Git cannot guess which one you want. You decide!',
      concept: { icon: '⚔️', metaphor: 'Two routes disagree — you are the judge', name: 'merge conflict', cmd: 'git checkout --ours/--theirs <file> → git commit',
        explain: 'A <b>conflict</b> happens when both branches changed the same file differently. Pick a version, then commit to finish the merge. (Real projects let you mix lines too.)' },
      zones: ['working', 'staging', 'graph'],
      setup: [...BASE, 'git checkout -b feature', 'edit src/index.js Blue theme', 'git add .', 'git commit -m "blue theme"',
        'git checkout main', 'edit src/index.js Red theme', 'git add .', 'git commit -m "red theme"'],
      terminal: true,
      actions: [
        act('merge', '🔀', 'Merge feature into main', 'git merge feature', 'Start by merging feature into main.'),
        act('keepOurs', '🔴', 'Keep main\'s red', 'git checkout --ours src/index.js', 'Pick a version in the popup.', { hidden: true }),
        act('keepTheirs', '🔵', 'Keep feature\'s blue', 'git checkout --theirs src/index.js', 'Pick a version in the popup.', { hidden: true }),
        act('commit', '📸', 'Finish with a save photo', 'git commit -m "merge feature"', 'Every conflict is settled — take the merge photo.')
      ],
      goals: [
        { text: 'Start merging feature', check: (s, ctx) => !!s.merging || ctx.flags.conflict || mergeCommits(s).length > 0 },
        { text: 'Choose which version to keep', check: s => mergeCommits(s).length > 0 || (!!s.merging && s.merging.conflicts.every(c => c.resolved)) },
        { text: 'Commit to finish the merge', check: s => mergeCommits(s).some(c => c.parents.length === 2) }
      ],
      next: s => {
        if (!s.merging) return 'merge';
        return s.merging.conflicts.every(c => c.resolved) ? 'commit' : 'keepTheirs';
      },
      optimal: 3, guide: 'soft',
      cards: [{ cmd: 'resolve a conflict', icon: '⚔️', metaphor: 'Be the judge', purpose: 'Choose a version, then commit the merge.' }]
    },

    // ===================== Chapter 4 · Cloud City =====================
    {
      id: '4-1', chapter: 4, title: 'Connect Your Cloud Drive',
      story: 'Your album only lives on this computer. If the laptop dies, everything is gone! Let\'s connect a cloud drive.',
      concept: { icon: '☁️', metaphor: 'A cloud drive for your save album', name: 'remote (origin)', cmd: 'git remote add origin <url>',
        explain: 'A <b>remote</b> is a copy of your repository on a server like GitHub. <b>origin</b> is the usual nickname for it.' },
      zones: ['working', 'graph', 'remote'],
      setup: BASE,
      terminal: true,
      actions: [act('remote', '🔗', 'Connect cloud drive', 'git remote add origin https://github.com/my-team/my-project.git', 'Link a cloud drive called origin.')],
      goals: [{ text: 'Link a remote named origin', check: s => s.remoteConnected }],
      next: () => 'remote',
      optimal: 1, guide: 'none',
      cards: [{ cmd: 'git remote add origin <url>', icon: '🔗', metaphor: 'Connect a cloud drive', purpose: 'Registers a remote repository.' }]
    },
    {
      id: '4-2', chapter: 4, title: 'Upload the Project for the First Time',
      story: 'The cloud drive is connected but still empty. Upload your album so your team can see it.',
      concept: { icon: '⬆️', metaphor: 'Upload your photos to the cloud drive', name: 'push', cmd: 'git push',
        explain: '<b>git push</b> uploads every photo the cloud does not have yet and moves the cloud label <b>origin/main</b>.' },
      zones: ['working', 'graph', 'remote'],
      setup: [...BASE, 'git remote add origin https://github.com/my-team/my-project.git'],
      terminal: true,
      actions: [act('push', '⬆️', 'Upload to the cloud', 'git push origin main', 'Upload main to the cloud drive.')],
      goals: [{ text: 'Make origin/main match your main', check: s => s.remoteBranches['origin/main'] === s.branches.main }],
      next: () => 'push',
      optimal: 1, guide: 'none',
      cards: [{ cmd: 'git push', icon: '⬆️', metaphor: 'Upload to the cloud drive', purpose: 'Sends your commits to the remote.' }]
    },
    {
      id: '4-3', chapter: 4, title: 'A Teammate Updated the Cloud',
      story: 'While you slept, a teammate uploaded API docs. The cloud is now ahead of you. What do you do first?',
      concept: { icon: '⬇️', metaphor: 'Sync your teammates\' photos from the cloud drive', name: 'pull', cmd: 'git pull',
        explain: '<b>git pull</b> downloads new photos from the cloud and merges them into your branch. You must pull before you can push again.' },
      zones: ['working', 'graph', 'remote'],
      setup: [...BASE, 'git remote add origin https://github.com/my-team/my-project.git', 'git push', 'simulate teammate'],
      terminal: true,
      actions: [
        act('push', '⬆️', 'Upload to the cloud', 'git push origin main', 'Try uploading?'),
        act('pull', '⬇️', 'Sync from the cloud', 'git pull origin main', 'The cloud has a photo you do not have. Download it first.')
      ],
      goals: [{ text: 'Get your teammate\'s photo into your main', check: s => s.branches.main === s.remoteBranches['origin/main'] }],
      next: () => 'pull',
      optimal: 1, guide: 'none',
      cards: [{ cmd: 'git pull', icon: '⬇️', metaphor: 'Sync from the cloud drive', purpose: 'Downloads and merges remote commits.' }]
    },

    // ===================== Chapter 5 · Temple of Time =====================
    {
      id: '5-1', chapter: 5, title: 'Back to the Past',
      story: 'Oops! The last photo saved broken code 💥. Check the history, then take the regret pill and go back one photo.',
      concept: { icon: '⏪', metaphor: 'A regret pill — jump back to an earlier photo', name: 'log & reset', cmd: 'git log / git reset --hard HEAD~1',
        explain: '<b>git log</b> lists your photos. <b>HEAD~1</b> means “one photo before where I am”. <b>reset --hard</b> moves the branch back there and throws away the newer changes — use it with care!' },
      zones: ['working', 'graph'],
      setup: [...BASE, 'edit src/index.js Broken code', 'git add .', 'git commit -m "oops: broken code"'],
      terminal: true,
      actions: [
        act('log', '📜', 'Look at the history', 'git log', 'Look at the history first to see which photo is broken.'),
        act('reset', '⏪', 'Go back one photo', 'git reset --hard HEAD~1', 'The newest photo is broken — go back one step.')
      ],
      goals: [
        { text: 'Look at the history', check: (s, ctx) => ran(ctx, /^git log/) },
        { text: 'Move main back to the first save', check: s => s.commits.length > 0 && s.branches.main === s.commits[0].id }
      ],
      next: (s, ctx) => ran(ctx, /^git log/) ? 'reset' : 'log',
      optimal: 2, guide: 'none',
      cards: [
        { cmd: 'git log', icon: '📜', metaphor: 'Flip through the album', purpose: 'Lists the commit history.' },
        { cmd: 'git reset --hard HEAD~1', icon: '⏪', metaphor: 'Take the regret pill', purpose: 'Moves the branch back one commit.' }
      ]
    },

    // ===================== Boss Level =====================
    {
      id: 'boss', chapter: 6, title: 'Ship a Real Project', boss: true,
      story: 'Graduation exam! No buttons, no spotlight — only the terminal. Initialize the project → upload it → build 2 commits on feature/login → fix 1 bug on main → merge → push it live. Tip: use <code>edit &lt;file&gt;</code> to change a file, and <code>help</code> if you get stuck.',
      concept: { icon: '👑', metaphor: 'Everything you learned, together', name: 'real workflow', cmd: 'all of it!',
        explain: 'Use different files on each branch (e.g. <code>src/login.js</code> on feature/login, <code>README.md</code> on main) to avoid a conflict — or embrace one!' },
      zones: ['working', 'staging', 'graph', 'remote'],
      setup: [],
      terminal: true, buttons: false,
      actions: [
        act('init', '🗄️', 'init', 'git init', 'Start by setting up the save system.'),
        act('remote', '🔗', 'remote', 'git remote add origin https://github.com/my-team/my-project.git', 'Connect the cloud drive.'),
        act('addAll', '📦', 'add', 'git add .', 'Pack your changes.'),
        act('commit', '📸', 'commit', 'git commit -m "save progress"', 'Take a save photo.'),
        act('push', '⬆️', 'push', 'git push', 'Upload main to the cloud.'),
        act('newBranch', '⚡', 'branch', 'git checkout -b feature/login', 'Open the feature/login world and jump in.'),
        act('toFeature', '🧭', 'to feature', 'git checkout feature/login', 'Go to feature/login.'),
        act('editFeature', '✏️', 'edit', 'edit src/login.js Login form', 'Write some login code.'),
        act('toMain', '🧭', 'to main', 'git checkout main', 'Go back to main.'),
        act('editMain', '✏️', 'edit', 'edit README.md Fix a typo', 'Fix the bug (edit a file on main).'),
        act('merge', '🔀', 'merge', 'git merge feature/login', 'Merge feature/login into main.'),
        act('keepOurs', '🔴', 'ours', 'git checkout --ours src/index.js', 'Choose a version for the conflicted file.', { hidden: true }),
        act('abort', '↩️', 'abort', 'git merge --abort', 'Cancel the merge.')
      ],
      goals: [
        { text: 'Initialize the project', check: s => s.initialized },
        { text: 'Upload main to the cloud', check: s => !!s.remoteBranches['origin/main'] },
        { text: 'Make 2 commits on feature/login', check: s => s.commits.filter(c => c.branch === 'feature/login' && c.type === 'normal').length >= 2 },
        { text: 'Fix 1 bug on main (a 2nd commit on main)', check: s => s.commits.filter(c => c.branch === 'main' && c.type === 'normal').length >= 2 },
        { text: 'Merge feature/login into main', check: (s, ctx, e) => s.commits.some(c => c.branch === 'feature/login') && e.isAncestor(s.branches['feature/login'], s.branches.main) },
        { text: 'Push the final main live', check: (s, ctx, e) => s.commits.some(c => c.branch === 'feature/login') && e.isAncestor(s.branches['feature/login'], s.branches.main) && s.remoteBranches['origin/main'] === s.branches.main }
      ],
      next: (s, ctx, e) => {
        if (!s.initialized) return 'init';
        if (!s.remoteConnected) return 'remote';
        if (s.merging) return s.merging.conflicts.every(c => c.resolved) ? 'commit' : 'keepOurs';
        const saveStep = edit => (s.stagingArea.length ? 'commit' : (hasChanges(s) ? 'addAll' : edit));
        if (!s.commits.length) return saveStep('addAll');
        if (!s.remoteBranches['origin/main']) return onBranch(s, 'main') ? 'push' : 'toMain';
        const feat = s.commits.filter(c => c.branch === 'feature/login' && c.type === 'normal').length;
        if (feat < 2) {
          if (!s.branches['feature/login']) return 'newBranch';
          if (!onBranch(s, 'feature/login')) return 'toFeature';
          return saveStep('editFeature');
        }
        if (s.commits.filter(c => c.branch === 'main' && c.type === 'normal').length < 2) {
          if (!onBranch(s, 'main')) return 'toMain';
          return saveStep('editMain');
        }
        if (!e.isAncestor(s.branches['feature/login'], s.branches.main)) return onBranch(s, 'main') ? 'merge' : 'toMain';
        return onBranch(s, 'main') ? 'push' : 'toMain';
      },
      optimal: 18, guide: 'none',
      cards: [{ cmd: 'The full workflow', icon: '👑', metaphor: 'Graduate of GitIsle', purpose: 'init → push → branch → commit → merge → push.' }]
    }
  ];

  LEVELS.forEach((l, i) => { l.index = i; l.buttons = l.buttons !== false; l.terminal = !!l.terminal; });

  window.GQ = window.GQ || {};
  window.GQ.CHAPTERS = CHAPTERS;
  window.GQ.LEVELS = LEVELS;
  window.GQ.getLevel = id => LEVELS.find(l => l.id === id) || null;
})();
