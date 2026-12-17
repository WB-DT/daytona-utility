# Version Control for PBIR Editing

## Contents

- [Pre-Flight: Check for Git Repo](#pre-flight-check-for-git-repo)
  - [Initialize a New Repo (if user approves)](#initialize-a-new-repo-if-user-approves)
- [Branching Workflow](#branching-workflow)
  - [1. Create a working branch](#1-create-a-working-branch)
  - [2. Make changes](#2-make-changes)
  - [3. Validate & verify](#3-validate--verify)
  - [4. Ask user before committing](#4-ask-user-before-committing)
  - [5. Continue or finish](#5-continue-or-finish)
- [Reverting Changes](#reverting-changes)
  - [Revert all uncommitted changes](#revert-all-uncommitted-changes)
  - [Revert the last commit](#revert-the-last-commit)
  - [Revert to the original state (before any copilot edits)](#revert-to-the-original-state-before-any-copilot-edits)
  - [Revert a specific file](#revert-a-specific-file)
- [Decision Tree](#decision-tree)
- [Important Notes](#important-notes)


> From SKILL.md. Run this workflow **before** modifying any report files.

## Pre-Flight: Check for Git Repo

Before any PBIP folder change, check for git repo:

```bash
git -C "<pbip-folder>" rev-parse --is-inside-work-tree 2>&1
```

| Result | Meaning | Action |
|--------|---------|--------|
| `true` | Git repo exists | Branching workflow below |
| `fatal: not a git repository` | No repo | Ask user: "This report folder has no git repo. Want me to initialize one so I can safely track and revert changes?" |

User declines init → warn changes can't be auto-reverted; proceed w/ extra caution (validate before every write).

### Initialize a New Repo (if user approves)

```bash
cd "<pbip-folder>"
git init
git add -A
git commit -m "Initial commit: baseline report state"
```

→ clean baseline all future edits branch from.

---

## Branching Workflow

**Always branch before editing report files** → protects user's working state, enables clean revert.

### 1. Create a working branch

```bash
git -C "<pbip-folder>" checkout -b copilot/report-edits
```

Specific intent → descriptive names:
- `copilot/add-sales-page`
- `copilot/fix-layout`
- `copilot/apply-dark-theme`

`copilot/*` branch exists from earlier session → ask user before reusing or creating new.

### 2. Make changes

Edit report files (pages, visuals, filters, formatting) as requested.

### 3. Validate & verify

Validate after every logical batch:

```bash
powerbi-report-author validate "<path-to-.Report-dir>"
```

Rendered output affected → host-specific screenshot workflow in `references/authoring/preview.md`. Don't proceed until structural validation + req visual review complete.

### 4. Ask user before committing

**Never auto-commit.** After validation + preview pass → show user what changed, ask whether to commit; user decides.

User approves:

```bash
cd "<pbip-folder>"
git add -A
git commit -m "<descriptive message of what changed>"
```

Commit messages describe user intent:
- `"Add Executive Summary page with 4 KPI cards and trend chart"`
- `"Apply dark theme and fix font colors for contrast"`
- `"Add year slicer and region filter to Sales page"`

### 5. Continue or finish

- **More changes requested**: same branch; validate + verify each batch; ask user before each commit.
- **User satisfied**: tell user changes are on branch `copilot/report-edits`; they merge to main when ready.

---

## Reverting Changes

### Revert all uncommitted changes

Discard only when user explicitly requests it. Before destructive command, identify + preserve unrelated untracked files.

Edits fail validation or user wants to undo WIP:

```bash
git -C "<pbip-folder>" checkout -- .
git -C "<pbip-folder>" clean -fd
```

→ restores last committed state + removes new untracked files/dirs.

### Revert the last commit

Undo last committed batch:

```bash
git -C "<pbip-folder>" reset --hard HEAD~1
```

### Revert to the original state (before any copilot edits)

Discard all working-branch changes, return to start:

```bash
git -C "<pbip-folder>" checkout main
git -C "<pbip-folder>" branch -D copilot/report-edits
```

Replace `main` w/ branch active before edits. Unsure → check:

```bash
git -C "<pbip-folder>" log --oneline --all --graph | head -20
```

### Revert a specific file

Restore one file:

```bash
git -C "<pbip-folder>" checkout HEAD -- "path/to/file.json"
```

---

## Decision Tree

```text
User requests a report change
    │
    ▼
Is the PBIP folder a git repo?
    │
    ├── NO → Ask user to initialize → git init + initial commit
    │
    ▼ YES
    │
Are there uncommitted changes?
    │
    ├── YES → Warn user: "There are uncommitted changes. Shall I commit
    │         them first as a checkpoint, or stash them?"
    │         • Commit: git add -A && git commit -m "checkpoint before copilot edits"
    │         • Stash:  git stash push -m "stashed before copilot edits"
    │
    ▼ NO (clean working tree)
    │
Create working branch → copilot/<intent>
    │
    ▼
Make changes → Validate → Commit
    │
    ├── Validation fails → Fix and retry (discard changes only if the user asks)
    │
    ├── User requests revert → git reset --hard HEAD~N or checkout main
    │
    ▼ Success
    │
Inform user: changes committed on branch, ready to merge or use
```

---

## Important Notes

- **Never force-push or rewrite history** on user-created branches. Manage only `copilot/*` branches.
- **Check for uncommitted changes** before branching; dirty tree → checkout failures.
- **Commit frequently** — after each validated change set (w/ user approval per §4), not at end of long session → fine-grained revert points.
- **`.pbip` file is outside `.Report/`** — git repo must cover full PBIP folder (dir containing `.pbip`), not just `.Report/`.
- **`localSettings.json`** → `.gitignore` (user-local state, don't version).
- Store mandatory validation screenshots outside PBIP project + every Git worktree. Follow workflow-owned destination + cleanup lifecycle in preview.md (see `preview.md`); never stage or commit validation screenshots.
