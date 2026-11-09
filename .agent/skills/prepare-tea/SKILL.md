---
name: prepare-tea
description: Work with Gitea through the tea CLI and the minerva remote—issues (create, list, close, reopen) with mirrors under product/issues/, and releases (create local release docs, group issues by version, publish with tea releases) with mirrors under product/releases/ or product/<version>/ plus index files (_journal.json or features/_changelog.json). Issue creates require at least one default label (bug, duplicate, enhancement, help wanted, invalid, question, wontfix) and a Working branch link in the body. Use for tea, Gitea, forge sync, issue lifecycle, cut a release, write release notes, publish tags, Refs/Fixes commits, or refreshing product/issues and product/releases. If the repo uses a different remote than minerva, pass the correct --remote value.
---

# Gitea issues & releases via tea

Lightweight workflow for **issues** and **releases** at Minerva Data Solutions, using **[tea](https://gitea.com/gitea/tea)** from the **local clone**, with auth and repo context from the **`minerva`** git remote. Issues are mirrored under **`product/issues/`**; releases group issues (and feature slugs) by semver with local docs under **`product/`**, and optionally a forge release via **`tea releases`**.

## How `product/` fits together

Paths are relative to the repo's **`product/`** directory.

| Area | Path | Role |
|------|------|------|
| Vision & roadmap | `vision.md`, `roadmap.md` | Direction and sequencing (add when you use them). |
| Feature briefs | `features/<slug>.md` | Short definitions; see **pathfinder**. |
| Decision maps | `plans/<slug>/` | Pathfinder map + decision tickets (Phase A); legacy also under `.plan/<slug>/`. |
| Specs | `specs/<slug>.md` or `specs/<slug>/` | Slim single-file spec (default) or legacy multi-file; see **pathfinder**. |
| Decisions | `decisions/` | ADR-style records (add when you use them). |
| **Forge mirrors** | `issues/` | One **`issues/<n>.md`** per forge issue; synced via **tea** (Gitea) or maintained manually (GitHub). |
| **Ships (layout A)** | `releases/` | **`releases/<version>.md`** per semver + **`releases/_journal.json`** index; optional **`tea releases`**. |
| **Ships (layout B)** | `<version>/` | **`product/v0.1.0/changelog.md`** + **`overview.md`** + **`features/_changelog.json`** version registry. |

**Execution** lives in forge issues (mirrored under **`issues/`**), not in separate ticket files.

### Which release layout to use

Detect once per repo before creating a release:

1. If **`product/releases/_journal.json`** exists → **layout A** (`releases/<version>.md`).
2. Else if **`product/features/_changelog.json`** exists → **layout B** (`product/<version>/changelog.md` + `overview.md`).
3. Else ask the user, or create **layout A** (simpler for forge-centric repos).

Both layouts can coexist; prefer the layout the repo already uses. **Always update the index file** (`_journal.json` or `_changelog.json`) when recording a release.

## When to use this skill

**Issues**

- User asks to create/file/open a Gitea issue, or to “put this in Gitea” / “track in the forge”.
- User wants to close or reopen an issue after work is done.
- User wants open issues or an issue number for commits (`Fixes #123`).
- User wants **`product/issues/`** synced with Gitea.

**Releases**

- User asks to **create a release**, **cut a ship**, **write release notes**, or **publish a version**.
- User wants to **group issues** (or feature slugs) under a semver.
- User wants **`product/releases/`**, **`product/<version>/`**, or index files refreshed.
- User wants a **git tag** and/or **Gitea release** published with **tea**.

**tea** commands require Gitea. **Local `product/` release docs** work regardless of forge (GitHub, Gitea, etc.).

## Prerequisites

- `tea` is installed and on `PATH` (`tea --help` works).
- The current directory is a git repo (or a subdirectory of one) that has a remote named **`minerva`** pointing at the Gitea repo where issues/releases should live.
- `tea` is logged in for that instance (`tea logins list`).

**Default remote flag:** use `-R minerva` on every **`tea issues`** and **`tea releases`** command.

If the remote is not named `minerva`, ask which remote to use once, then use `-R <that-name>` consistently.

---

## Issues

### Before running tea: issue clarity

Confirm or infer:

1. **Title** — short, imperative or outcome-focused.
2. **Body** — problem, scope, acceptance notes, links. No secrets or raw PII.
3. **Default labels (required)** — at least one from: `bug`, `duplicate`, `enhancement`, `help wanted`, `invalid`, `question`, `wontfix`. Pass with `-L` (quote names with spaces).
4. **Working branch** — always in the body (see below).
5. **Optional:** extra labels, assignees (`-a`), milestone (`-m`).

### Working branch in the issue body

`tea issues create` has no branch flag. **Always** append:

1. `git branch --show-current`
2. Build repo web base URL from `git remote get-url minerva` (SSH → `https://host/org/repo`).
3. Append Gitea branch path: `<repo-base>/src/branch/<encoded-branch>`.
4. Add to body:

```markdown
**Working branch:** [`<branch-name>`](<full-https-url-to-src/branch>)
```

### Create an issue

```bash
tea issues create -R minerva -t "TITLE" -d "BODY_INCLUDING_WORKING_BRANCH_LINE" -L enhancement
```

Multi-line body:

```bash
tea issues create -R minerva -t "TITLE" -L bug -d "$(cat <<'EOF'
First line of body.

**Working branch:** [`my-branch`](https://forge.example.org/org/repo/src/branch/my-branch)
EOF
)"
```

After creation, **repeat the issue index and URL to the user**.

**Local mirror:** write **`product/issues/<index>.md`** with frontmatter: `issue`, `state`, `url`, `title`, `branch`, optional `branch_url`, `labels`, `synced_at` (ISO-8601 UTC). Body matches the forge description.

**On close/reopen/edit:** refresh from `tea issues <index> -R minerva -f index,state,url,title,body,labels,created,updated -o yaml`.

### List / close / reopen issues

```bash
tea issues -R minerva
tea issues -R minerva --state open
tea issues -R minerva -k "keyword"
tea issues close -R minerva 12 13
tea issues reopen -R minerva 12
```

After close/reopen, refresh **`product/issues/<index>.md`**.

---

## Releases

A **release** is a **semver** that groups **issue numbers** and/or **feature slugs** for a coherent ship, with human-readable **release notes**.

### Before creating a release: minimal clarity

Confirm or infer (ask only what is missing):

1. **Version** — recommend next semver (see below); user may override.
2. **Scope** — which **issue numbers** ship, and/or which **feature slugs** from `product/features/`.
3. **Title / theme** — one-line human title (e.g. “Model page performance polish”).
4. **Target** — branch or commit for the tag (default: current default branch, often `main`).
5. **Publish?** — local docs only, or also **git tag + Gitea release**?
6. **Flags** — draft (`--draft`) or pre-release (`--prerelease`) if publishing.

If the user named a version already in **`features/_changelog.json`** with `status: unreleased`, treat that as the release candidate unless they say otherwise.

### Version format (SemVer)

Use **`MAJOR.MINOR.PATCH`** (digits in filenames; optional **`v`** prefix on git tags only).

| Bump | Meaning | Typical contents |
|------|---------|------------------|
| **MAJOR** | Breaking change | API removals, incompatible contracts |
| **MINOR** | Additive, non-breaking | **`enhancement`** issues, new capabilities |
| **PATCH** | Fixes | **`bug`** fixes, small corrections |

**Recommend the next version:**

1. Read the index:
   - **Layout A:** `product/releases/_journal.json` → `releases[0].version` (newest first).
   - **Layout B:** `product/features/_changelog.json` → highest semver key (strip leading `v` for math).
   - If empty → suggest **`1.0.0`** or **`0.1.0`** for pre-1.0 work.
2. From included issues/features:
   - **Breaking** → `MAJOR+1`, `MINOR=0`, `PATCH=0`
   - Else **`enhancement`** or additive feature → `MINOR+1`, `PATCH=0`
   - Else → `PATCH+1`
3. State recommendation; **user can override**.

### Create a release (step-by-step)

Run from the repo root. **Behavior-preserving order:**

#### 1. Collect scope

- List issue numbers from user input, or scan **`product/issues/*.md`** with `state: closed` since the last release.
- List feature slugs from **`product/features/_changelog.json`** or user input.
- Read each **`product/issues/<n>.md`** for title and labels (drives semver recommendation).

#### 2. Write local release docs

**Layout A — `product/releases/<version>.md`**

Create from this shape (or `product/releases/template.md` if it exists):

```markdown
---
version: "1.2.34"
title: "Short human title"
issues: [12, 13]
features: []
branch: main
tag: v1.2.34
gitea_release_url: ""
synced_at: "2026-06-16T12:00:00Z"
---

## Summary

One paragraph on what shipped and why.

## Issues

- #12 — Title ([local mirror](../issues/12.md))
- #13 — Title

## Features

- (optional feature slugs with links to `product/features/<slug>.md`)
```

**Layout B — `product/<version>/`**

Ensure both files exist (create if missing):

- **`product/v0.1.0/overview.md`** — theme, scope, headline outcomes, planned features.
- **`product/v0.1.0/changelog.md`** — Keep a Changelog sections: Added, Changed, Fixed, Removed, Security.

Update **`product/features/_changelog.json`** for that version:

```json
{
  "v0.1.0": {
    "status": "unreleased",
    "date": null,
    "theme": "…",
    "features": ["feature-slug"]
  }
}
```

When the release **ships**, set `"status": "released"` and `"date"` to ISO date (`YYYY-MM-DD`).

#### 3. Update the index

**Layout A — prepend to `product/releases/_journal.json`:**

```json
{
  "schema_version": 1,
  "releases": [
    {
      "version": "1.2.34",
      "path": "releases/1.2.34.md",
      "issues": [12, 13],
      "features": [],
      "tag": "v1.2.34",
      "gitea_release_url": "",
      "synced_at": "2026-06-16T12:00:00Z"
    }
  ]
}
```

**Layout B — update `product/features/_changelog.json`** (status/date as above).

Keep index and mirror files **in sync**; bump **`synced_at`** on every material edit.

#### 4. Close shipped issues (optional)

If issues are done but still open:

```bash
tea issues close -R minerva 12 13
```

Refresh each **`product/issues/<n>.md`**.

#### 5. Create git tag (optional, before forge publish)

```bash
git tag -a v1.2.34 -m "Release 1.2.34"
git push origin v1.2.34
```

Use the user's target branch/commit if they specified one. Tag name usually has **`v`** prefix; local mirror filename does **not**.

#### 6. Publish on Gitea with tea

Prepare notes body (strip YAML frontmatter from the mirror file for forge body, or use changelog sections only).

```bash
tea releases create -R minerva \
  --tag v1.2.34 \
  --target main \
  -t "Release 1.2.34" \
  -f product/releases/1.2.34.md
```

Short inline notes instead of file:

```bash
tea releases create -R minerva --tag v1.2.34 --target main -t "Release 1.2.34" -n "Summary paragraph and bullet list."
```

Draft or pre-release:

```bash
tea releases create -R minerva --tag v1.2.34 --target main -t "Release 1.2.34" -f notes.md --draft
tea releases create -R minerva --tag v1.2.34 --target main -t "Release 1.2.34" -f notes.md --prerelease
```

Gitea creates the tag if it does not exist yet (when using `--tag`).

After publish:

1. Note the release URL from tea output.
2. Store it in mirror frontmatter (`gitea_release_url`) and **`_journal.json`**.
3. For layout B, set **`status: released`** and **`date`** in **`_changelog.json`**.

#### 7. Report to the user

Always return:

- **Version** and **tag**
- **Local paths** updated (`releases/<version>.md` or `v0.1.0/changelog.md`, index file)
- **Issue list** included
- **Gitea release URL** (if published)
- Suggested commit footer: `Refs #12, #13` if relevant

### List releases on Gitea

```bash
tea releases list -R minerva
tea releases list -R minerva -o yaml
```

### Edit or delete a Gitea release

```bash
tea releases edit -R minerva --tag v1.2.34 -t "Updated title" -f product/releases/1.2.34.md
tea releases delete -R minerva --tag v1.2.34
```

After edit, refresh local mirror and index **`synced_at`**.

---

## Cross-repo tracking

- Prefer **one issue on the primary repo** and list sibling repos in the body.
- Commits: `Refs #N` or `Fixes #N` on the hosting forge; otherwise paste the full issue URL.

## What not to do

- Do not put credentials, tokens, or customer data in titles, bodies, or release notes.
- Do not assume `origin`; prefer `-R minerva` unless the user names another remote.
- Do not let index files drift from release mirror files.
- Do not publish to Gitea without user intent when they only asked for local docs.

## If tea fails

- Check `git remote -v` and that `minerva` exists and points at Gitea.
- Re-run with `tea --debug ...` once (do not paste tokens into chat).
- Confirm login: `tea logins list`.
