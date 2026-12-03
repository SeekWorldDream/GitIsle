# Git Quest Island — UI Overhaul & Redesign Document

> [!IMPORTANT]
> **One-sentence goal**: turn "a console screen stuffed with every feature" into a **level-based game in which each level teaches exactly one thing**. When beginners open the page, they **always see only one task, one highlighted button, and one plain-language explanation**; only after learning it does the next level unlock.
>
> The underlying `gitEngine.js` state machine is kept and reused (the 14-step script has been verified to run correctly), while the **entire UI layer `index.html / app.js / styles.css` is rewritten from scratch**.

---

## 1. Diagnosis of the Current UI

| # | Problem | How a beginner feels | Root cause |
| :-- | :-- | :-- | :-- |
| 1 | 4 zones + a topology graph + 20-plus buttons + a terminal, all on one screen | "Which one do I click first?" | Information has no hierarchy; every feature is laid out flat |
| 2 | Every button is clickable at any time | Random clicking leads to errors they cannot understand | Operations are not limited by current progress |
| 3 | A screen full of jargon: Staging, HEAD, DAG, 3-Way Merge | Feels like reading a manual | No everyday metaphors; concepts are not set up in advance |
| 4 | Script mode is watch-only, with no hands-on work | Forgotten right after watching | The "goal → do it → feedback" learning loop is missing |
| 5 | No progress, no sense of achievement | No motivation to continue | Levels, stars, unlocks, and other game-like incentives are missing |
| 6 | Dark colors, small fonts, high density | Feels like a programmer's tool, oppressive | The visual style targets veterans rather than beginners |

---

## 2. Core Design Principles

1. **One concept per level**: each level introduces only 1 new command or concept, and can be cleared in at most 3–5 actions.
2. **Progressive disclosure**: UI elements appear gradually as levels progress. Level 1 has only the "desk" and the "parcel box"; the "save album" appears only once you learn to commit, the topology graph once you learn branching, and the "cloud" once you learn remotes.
3. **Metaphor first, jargon second**: explain clearly with an everyday metaphor first, then tell the user the real term and command.
4. **Always know the next step**: a **spotlight highlight** always points at "where to click", and when stuck the user can claim 3 levels of hints.
5. **Mistakes are not scary**: a wrong action does not show a red error; the mentor character explains "why that does not work" and offers a "one-click undo".
6. **Buttons first, commands later**: early on use buttons, and every button displays its equivalent command; later the terminal unlocks, and typing commands yourself earns extra stars.

### Concept metaphor reference table (used consistently throughout)

| Git concept | Everyday metaphor | Icon | First appears |
| :-- | :-- | :-- | :-- |
| Working Directory | 📝 Your desk (the draft you are writing) | Desk | Level 1 |
| Staging Area | 📦 Parcel box (the drafts picked out to be shipped) | Cardboard box | Level 2 |
| Commit | 📸 Taking a save photo | Camera | Level 3 |
| Local Repo | 📒 Your save photo album | Album | Level 3 |
| Branch | 🌿 A parallel world / another route of saves | Tree branch | Level 6 |
| HEAD | 📍 The "you are here" pin | Pin | Level 7 |
| Merge | 🔀 Two routes converging | Merge arrows | Level 9 |
| Remote repo | ☁️ Cloud drive | Cloud | Level 12 |
| push / pull | ⬆️ Upload to the cloud drive / ⬇️ sync from the cloud drive | Arrows | Level 12 |

---

## 3. New Page Structure

```mermaid
flowchart LR
    A["Welcome page<br/>Understand Git in 30 seconds"] --> B["Quest map<br/>Chapters and levels"]
    B --> C["Level page<br/>Quest + stage + action bar"]
    C --> D["Level clear popup<br/>Stars + commands learned"]
    D --> B
    D --> C
    B --> E["Command codex<br/>Collected command cards"]
    B --> F["Free sandbox<br/>Unlocked after clearing Chapter 2"]
```

| Page | Purpose |
| :-- | :-- |
| **Welcome page** | Uses 3 animated cards to explain that "Git takes save photos of your code + lets you open parallel worlds + can store everything in the cloud", then invites the user to click "Start the quest". |
| **Quest map** | A mobile-game-style island route map; level nodes are arranged by chapter and show cleared, current, and locked states along with star ratings. |
| **Level page** | The core page; see the wireframe below. |
| **Level clear summary** | Confetti animation, a 1–3 star rating, card(s) for the commands learned in this level (automatically filed into the codex), and a "Next level" button. |
| **Command codex** | A collectible cheat sheet: each learned command is a card (metaphor + command + one-line purpose + a small animation). |
| **Free sandbox** | Keeps all the original features but uses the new visuals, as a graduation reward after clearing the game. |

---

## 4. Level Page Wireframe

```text
┌────────────────────────────────────────────────────────────────────────┐
│ ← Map   Chapter 1 · Level 3 "Take Your First Save Photo"  ⭐⭐☆ 💡Hints ↺Retry │
├────────────────────────┬───────────────────────────────────────────────┤
│  🎯 Quest card         │                  S t a g e                    │
│                        │                                               │
│  🦉 Gitty the mentor:  │   📝 Desk         📦 Parcel box   📒 Save album │
│  "The parcel box      │  ┌────────┐      ┌────────┐      ┌────────┐   │
│   already holds the    │  │        │ ───▶ │index.js│ ───▶ │  (empty) │   │
│   draft — now take a   │  │        │      │README  │      │          │   │
│   save photo of it!"   │  └────────┘      └────────┘      └────────┘   │
│                        │                                               │
│  ✅ Goal checklist     │   (Only the zones this level needs are shown;  │
│  ☑ Put files in the    │    the other zones stay hidden for now)        │
│    parcel box          │                                               │
│  ☐ Take a save photo   │                                               │
│                        │                                               │
│  📖 New knowledge ▾    │                                               │
│  commit = take a save  │                                               │
│  photo                 │                                               │
├────────────────────────┴───────────────────────────────────────────────┤
│  Action bar:  [ 📸 Take a save photo ]  ← spotlight + breathing animation │
│               Equivalent command: git commit -m "first save"            │
│  (Later levels: ⌨️ terminal input box, type commands yourself for extra ⭐) │
└────────────────────────────────────────────────────────────────────────┘
```

**Layout essentials**

- **Quest card on the left (30%)**: mentor dialogue bubble, goal checklist (each item is checked off automatically when completed), and a collapsible "New knowledge in this level".
- **Stage on the right (70%)**: only the elements relevant to this level are shown; actions come with clear fly-in effects, camera-flash effects, and branch-growth animations.
- **Action bar at the bottom**: shows **only the 1–4 buttons allowed in this level**; the button to click next carries a spotlight effect and displays its equivalent Git command.
- **Top bar**: back to the map, level name, live star rating, hints, retry.

---

## 5. Level Map Design (5 chapters, 16 levels + Boss level)

### 🏝️ Chapter 1 · Novice Village: Learn to Save

| Level | Name | What you learn | Clear condition |
| :-- | :-- | :-- | :-- |
| 1-1 | Set up your save system | `git init` | Repository initialized |
| 1-2 | Put the draft into the parcel box | `git add <file>` | `index.js` is in the staging area |
| 1-3 | Take your first save photo | `git commit` | Commit count = 1 |
| 1-4 | Revise and save again | edit → `add` → `commit` loop | Commit count = 2 |
| 1-5 | Package several files at once | `git add .` and `git status` | One commit contains 3 files |

### 🌲 Chapter 2 · Parallel World Forest: Branching

| Level | Name | What you learn | Clear condition |
| :-- | :-- | :-- | :-- |
| 2-1 | Open a parallel world | `git branch` | Branch `feature` exists |
| 2-2 | Travel to the parallel world | `git checkout` / HEAD pin | HEAD points to `feature` |
| 2-3 | Save in the parallel world | Commit on the branch and watch it fork | `feature` is 1 commit ahead of `main` |
| 2-4 | Branch in one step | `git checkout -b` | Create + switch with a single command |

> 🎁 Unlocked after clearing Chapter 2: **Free sandbox**

### 🌊 Chapter 3 · Confluence Valley: Merging

| Level | Name | What you learn | Clear condition |
| :-- | :-- | :-- | :-- |
| 3-1 | Downstream at full speed | Fast-forward merge | The `main` pointer moves forward with no new merge node |
| 3-2 | Two rivers meet | Three-way merge | A merge commit with two parents appears |
| 3-3 | Two routes changed the same spot | Conflict (simplified: choose which version to keep in a popup) | Conflict resolved and committed |

### ☁️ Chapter 4 · Cloud City: Remote Collaboration

| Level | Name | What you learn | Clear condition |
| :-- | :-- | :-- | :-- |
| 4-1 | Connect your cloud drive | `git remote add` | Remote repository linked |
| 4-2 | Upload the project for the first time | `git push` | `origin/main` = `main` |
| 4-3 | A teammate updated the cloud drive | `git pull` | Locally synced to the teammate's commit |

### ⏪ Chapter 5 · Temple of Time: The Regret Pill

| Level | Name | What you learn | Clear condition |
| :-- | :-- | :-- | :-- |
| 5-1 | Back to the past | `git reset --hard HEAD~1` | Branch pointer moves back 1 step |

### 👑 Boss Level · Ship a Real Project

Only the final goal is given, with no step-by-step guidance: "initialize the project → upload to the cloud → develop 2 commits on `feature/login` → fix 1 bug on `main` → merge → push live". **The bottom has only a terminal input box**, making this the graduation exam.

---

## 6. Onboarding and Feedback Mechanisms

### 6.1 Mentor Character "Gitty 🦉"
- Each level opens with 1–2 sentences of background story, e.g. "The boss wants to see a demo tomorrow — let's take a save photo of the code first!"
- On success, praise immediately and explain what happened; on failure, explain the reason in plain language.

### 6.2 Spotlight Guidance
- Chapter 1: **strong guidance**; the overlay dims so that only the next button is bright.
- Chapters 2–3: **soft guidance**; buttons only have a breathing glow, with no overlay.
- Chapter 4 onward: **no guidance**; only the goal checklist is shown and the user decides what to do.

### 6.3 Three-Level Hint System (💡 button)

| Level | Example content | Stars deducted |
| :-- | :-- | :-- |
| Hint 1: direction | "The file is still on the desk — you need to put it in the parcel box first." | none |
| Hint 2: button | Highlights the "📦 Put in the parcel box" button | -1 ⭐ |
| Hint 3: answer | Directly shows the command `git add index.js`, executable in one click | -1 ⭐ |

### 6.4 Friendly Error Handling

| Error scenario | Old version | New version |
| :-- | :-- | :-- |
| Committing with an empty staging area | `nothing to commit` | 🦉 "The parcel box is empty, so there is nothing to photograph. Put the drafts from the desk into the box first!" + [Take me there] |
| Adding without init | `fatal: not a git repository` | 🦉 "You haven't set up a save system yet — finish the previous step first!" |
| Merging the current branch into itself | One line of gray text | 🦉 "You are already in this world! Pick a different branch to merge." |

After each error, a **[↶ Undo this step]** button is shown, reusing the engine's existing `undo()`.

### 6.5 Star Rating

- ⭐ Cleared
- ⭐⭐ No paid hints used
- ⭐⭐⭐ Actions ≤ optimal number of actions (terminal levels require the command to be typed by hand)

Progress, stars, and collected command cards are stored in `localStorage`, so they are not lost when the page is refreshed.

---

## 7. Visual Design Specification

**Style**: bright, rounded, cartoon flat (inspired by Duolingo and Brilliant) — a farewell to the dark console look.

| Design token | Value | Usage |
| :-- | :-- | :-- |
| Background | `#F7F9FC` light gray-blue | Page background |
| Cards | `#FFFFFF` + 16px radius + soft shadow | Quest cards, zone containers |
| Primary | `#58CC02` vivid green | Primary buttons, level clear, completion checkmarks |
| Secondary | `#1CB0F6` sky blue | Local repository, informational hints |
| Accent | `#FFC800` golden yellow | Stars, HEAD pin, highlights |
| Warning | `#FF4B4B` coral red | Errors, conflicts |
| Cloud | `#CE82FF` light purple | Remote repository |
| Font size | body 16px / headings 22px / commands 15px monospace | About 30% larger than the old version |
| Buttons | 48px tall, 4px bottom 3D shadow, sink when pressed | A game-like feel |

**Motion list**: file cards fly into the parcel box (parabolic arc); a camera flash on commit with the photo dropping into the album; branches growing like tree limbs; two lines converging on merge; files turning into light points and flying up to the cloud on push; confetti on level clear with stars lighting up one after another.

---

## 8. Technical Architecture (Rewrite Plan)

Keeping the **zero-dependency, double-click `index.html` to run** characteristics, with the code split into modules:

```mermaid
flowchart TD
    Engine["gitEngine.js (kept and reused)<br/>Git state machine + undo/redo"]
    Levels["levels.js (new)<br/>Data configuration for 16+1 levels"]
    Game["game.js (new)<br/>Level controller: goal checks / stars / hints / progress saving"]
    Coach["coach.js (new)<br/>Mentor dialogue + spotlight + friendly error translation"]
    Stage["stage.js (new)<br/>Stage rendering: show zones and topology graph on demand per level"]
    Router["router.js (new)<br/>Switching between welcome page / map / level / codex / sandbox"]

    Levels --> Game
    Engine --> Game
    Game --> Coach
    Game --> Stage
    Router --> Game
```

### Example level data structure (`levels.js`)

```javascript
{
  id: '1-3',
  chapter: 1,
  title: 'Take Your First Save Photo',
  story: 'The parcel box already holds the draft — now take a save photo of it!',
  newConcept: { name: 'commit', metaphor: '📸 Take a save photo', cmd: 'git commit -m "message"' },
  visibleZones: ['working', 'staging', 'local'],     // progressive disclosure
  allowedActions: ['commit'],                         // only these buttons are shown
  setup: ['git init', 'git add .'],                   // preset state executed before entering the level
  goals: [
    { text: 'Take a save photo', check: s => s.commits.length >= 1 }
  ],
  optimalSteps: 1,
  hints: ['The parcel box is packed — the next step is to take the photo', { highlight: 'commit' }, { answer: 'git commit -m "first save"' }],
  guideLevel: 'strong'                                // strong | soft | none
}
```

### Small changes the engine needs
- Add an event callback (`onAction`) to `execCommand`, so `game.js` can check after each action whether the goals are complete.
- Add `loadSetup(cmds)` for the preset state of a level.
- Add an error code field (e.g. `code: 'EMPTY_STAGING'`) for `coach.js` to translate into plain language.
- The conflict level needs a simplified conflict simulation (`gitMerge` detects the same file modified on both branches).

---

## 9. Development Schedule

| Stage | Content | Estimate |
| :-- | :-- | :-- |
| M1 | New visual specification + page routing + welcome page + quest map | 0.5 day |
| M2 | Level controller (goal checks, stars, progress saving) + Chapter 1's 5 levels | 1 day |
| M3 | Mentor guidance, spotlight, three-level hints, friendly errors | 0.5 day |
| M4 | Chapters 2 and 3 (branching, merging, conflicts) + a new skin for the topology graph | 1 day |
| M5 | Chapters 4 and 5 + Boss level + terminal mode | 0.5 day |
| M6 | Command codex, free sandbox redesign, motion polish, overall testing | 0.5 day |
| **Total** | | **About 4 days of work (can be greatly compressed with AI assistance)** |

---

## 10. Acceptance Criteria

- [ ] A user who has never touched Git opens the page and **knows where to click first within 10 seconds**.
- [ ] At any moment the screen has **no more than 4 actionable buttons** (the sandbox excepted).
- [ ] Every term appearing for the first time in a level has a **metaphor explanation first**.
- [ ] Every operation error has a **friendly prompt + undo button**, and no raw English error text is shown.
- [ ] After refreshing the page, **quest progress and stars are not lost**.
- [ ] Chapter 1's 5 levels can be completed **within 5 minutes**.
- [ ] **Double-clicking `index.html` still runs it directly**, with nothing to install.

---

## 11. To Be Confirmed By You

1. **Visual style**: adopt the **bright cartoon style from this document (Duolingo-like)**, or keep a dark but simplified style?
2. **Mentor character**: do you want a mascot character such as the owl "Gitty 🦉", or are concise hint bubbles enough?
3. **Level scope**: are 16 levels plus a Boss level appropriate? Should advanced chapters covering `rebase`, `stash`, `tag`, and similar commands be added?
4. **Original features**: should the old "script auto-play (good for presentation demos)" be kept as a separate "Demo Mode" entry?
