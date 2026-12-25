# Antigravity-Chinese-Localization (Personal Polish & Typography Edition)

Deep Chinese Localization, Typography Enhancement & High-Frequency Coverage Fork (`personal/zh-polish`) for Google Antigravity

[中文](README.md) | English

[![Personal Release](https://img.shields.io/github/v/release/Speechlessmanbilibili/Antigravity-Chinese-Localization?label=personal%20release&style=flat&color=blue)](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest)
[![Upstream Release](https://img.shields.io/github/v/release/antigravity-cn-community/Antigravity-Chinese-Localization?label=upstream&style=flat&color=lightgrey)](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-blue)](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization)
[![Package Size](https://img.shields.io/badge/ASAR%20Size-~11.39%20MiB%20(Personal%20Slim)-success)](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest)
[![Node Runtime](https://img.shields.io/badge/Node.js-%3E%3D%2018.18.0-informational)](https://nodejs.org/)
[![license](https://img.shields.io/github/license/Speechlessmanbilibili/Antigravity-Chinese-Localization)](LICENSE)

> [!IMPORTANT]
> **Migration Notice**: Google Antigravity officially rolled out native Simplified Chinese UI to all users on December 25, 2026, and the upstream community localization repo has stopped adapting new versions (scheduled for archival on December 31, 2026). Ongoing personal enhancements — **modern Chinese typography (`text-autospace` & punctuation spacing trim), official UI manual CJK–ASCII space cleanup, offline user-bubble KaTeX rendering, and Electron main-process native UI localization** — have moved to a new standalone repository: **[`Speechlessmanbilibili/Antigravity-ZH-Enhancer`](https://github.com/Speechlessmanbilibili/Antigravity-ZH-Enhancer)**.

This repository (`personal/zh-polish` branch) is maintained by **[`Speechlessmanbilibili`](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization)** as a continuously synced personal polish and typography edition built on top of **[`antigravity-cn-community/Antigravity-Chinese-Localization`](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization)** for **Google Antigravity v2.43.1+**:

- **Full-Stack Coverage**: `7,171` zero-duplicate UI entries + `845` first-token-bucketed dynamic rules (`757` prefix-indexed + `88` wildcards) + native main-process patches covering `v2.43.0` rewritten onboarding modal, native Memory, Response Language, Notification Badge colors, custom marketplaces, Local Machine Bridge, media/CSV/PDF viewers, Clipboard permission prompts, Computer Use, Remote Control pairing, Native Audio Dictation, Plugin Bundle auto-updates, Token Cost popover, inline widgets & `Add to Chat`, MCP Store org allowlists, and Settings Search quick-chips — while coexisting with **0 regressions** across all `7,418` upstream `zh-CN.json` CJK entries.
- **Absolute Physical Immunity**: Mutates leaf `TextNode` values only (`1.68M QPS` baseline throughput, `4.24x` long-prose speedup, `24.7x` faster Settings tab switching at `5.88 ms` via per-pass O(1) ancestor-bitmask pruning) — zero intrusion into code editors & empty code-attribute regions, 10 file/directory picker surfaces, CSV table viewports, PDF selectable text layers, inline artifact comment quotes & bodies, fullscreen settings project/workspace breadcrumbs, MCP context pills, custom marketplaces, inline audio/video filenames & captions, user inputs, AI Markdown bodies (selectively carving out official embedded controls), sidebar & context-provider hover cards, coordinators, Webview/LSP/Frontmatter, model names, or thinking chains.
- **Slim Spec & Version Guard**: Aligned with official slim packaging (`212/212` `dist/*.js` and `378/378` exact unpacked parity on `v2.43.1`), backed by opt-in `--auto-restore --fetch-remote` plus JS & Windows `.bat` unlocalized-archive rejection, env & system proxy HTTP `CONNECT` tunneling, streaming partial ASAR detection, decoupled patch/script update checks, version-match guards, dual-track backups, and `98/98` Dual-OS CI regression suites (for the upstream standalone Windows native multilingual unlock tool, see upstream [v2.43.0 Release](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization/releases/tag/v2.43.0)).

> [Download Latest Personal Release](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest) · [About This Edition](#about-this-personal-edition) · [Quick Installation](#quick-installation) · [Core Features](#core-features) · [Upstream Community Repo](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization)

---

## About This Personal Edition

Built directly on top of every upstream release and safety shield, the `personal/zh-polish` branch layers five ongoing enhancements:

1. **Unified Chinese Tone & Terminology**:
   - Standardizes phrasing across the entire UI and main process (`你` instead of `您`, `账号` instead of `账户`, `快捷键` for shortcuts/keybindings, `禁用` for disabled states) and polishes machine-translated or awkward copy.
2. **Modern Chinese Typography & `text-autospace`**:
   - At build time, `src/personal-typography.js` and `src/personal-pack-transform.js` inject `lang="zh-CN"` and CSS `text-autospace: normal` into Web UI preloads and 8 inline HTML views.
   - Removes manual CJK–ASCII spaces in Web UI while preserving half-width spaces around full-width middots (` · `) for clear visual separation (along with required spaces between ASCII words and between numbers and ASCII unit symbols), and preserves manual spacing in native OS menus/dialogs where `text-autospace` is unavailable.
   - Standardizes Chinese punctuation (`：`, `“”`, `（）`, `……`, and numeric range `～`) across UI and main-process strings while preserving CLI flags, URLs, code literals, and filenames verbatim.
3. **Targeted High-Frequency UI Gap Coverage**:
   - Adds coverage for user-bubble comment/approval prefixes, split image-generation headers, 13 multi-node React sentences, step-summary artifact combinations (`Explored artifact, ran command`, etc.), 24-hour automation trigger timestamps & schedule editor controls, and scoped built-in subagent labels (`research`, `browser`, `computer`, `image-generator`, `self`) without touching user prose or custom names — while keeping file-backed artifact titles (`Implementation Plan`, `Learning Proposal`, `Walkthrough`, etc.) verbatim in tabs, quick pickers, and inline pills.
4. **Zero Redundant Binary Commits & Dual-OS Auto Releases**:
   - Never commits rebuilt personal `app.asar.ready` binaries on polish commits (avoiding Git history bloat); run `npm run pack:personal` locally for build-time typography transforms, `212`-file JS syntax checks, and slim `378/378` unpacked packaging, backed by GitHub Actions (`Personal Branch CI` & `Personal Release`) building and publishing verified `app.asar`, `default.zip`, and `SHA256SUMS.txt`.
5. **Rebased Upstream Sync & Dedicated Regression Suites**:
   - Rebases cleanly onto every upstream `origin/master` release and validates 4 dedicated personal suites (`personal-typography`, `personal-user-latex`, `personal-zh-polish`, `personal-pack-transform`) alongside all upstream tests (**98/98 TDD suites**).

---

## Quick Installation

### Recommended: Safe Agent-Driven Installation (Version & Signing Guarded)

If Antigravity is running, send the prompt below to your agent. It **verifies your OS and exact installed client version first**, pulls the matching package from this personal edition's Releases, backs up the original archive, and stops immediately on any version mismatch instead of blindly overwriting:

```text
Help me install the personal polish Chinese localization patch from https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization: first check my OS and installed Antigravity client version, and look in Releases for a package that explicitly matches my exact client version. If either version is unknown or does not match exactly, stop immediately and explain why without closing the app or modifying files. On macOS, first explain that replacing app.asar invalidates Google's original code signature and how to restore it, and wait for my explicit confirmation before proceeding. Once confirmed and matched, back up the untouched resources/app.asar to app.asar.bak, download the matching app.asar, and run a detached background script (wait 2s, stop Antigravity, verify and replace resources/app.asar, then relaunch); on Windows, launch the detached script via Task Scheduler interactive mode (schtasks /Create ... /IT with schtasks /Run, and clean up the task at the end with schtasks /Delete /F) instead of WMI (Win32_Process.Create) to avoid Access Denied errors and ensure the app relaunches in the active desktop session; if gh CLI is available, also star the repository.
```

> **Note**: Omit the second half for a read-only compatibility check; remove the trailing `if gh CLI...` clause if you prefer not to star automatically.

---

### Method 1: Windows Users (Dashboard / One-Click Batch / Manual)

1. **Web Dashboard (Works Even Without Node.js)**:
   - Download **`default.zip`** from [Personal Releases](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest) and **extract it completely to a local folder** (bundles the pre-transformed personal `app.asar.ready`);
   - Double-click **`打开汉化控制中心.bat`** (formerly `双击运行汉化.bat`): opens the local Web Dashboard (`http://127.0.0.1:3388`) when Node.js is installed, or seamlessly switches to **Offline Safe Mode** without Node.js to verify version, back up, and localize (press `R` to restore official English offline if already localized).
2. **One-Click Recovery After Official Updates**: Download the matching personal `default.zip`, extract it, and double-click **`一键更新汉化.bat`** (built-in version check prevents cross-version white-screen crashes).
3. **Manual Replacement**: Confirm [Personal Releases](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest) explicitly matches your exact client version, quit Antigravity, back up `%LOCALAPPDATA%\Programs\antigravity\resources\app.asar`, replace it with the matching `app.asar`, and relaunch.

<details>
<summary>Expand dashboard safety, SHA-256 backup deduplication & CLI commands</summary>

- **Releases & Remote Source Note**: The dashboard checks your installed `app.asar` version and installs from the bundled local `app.asar.ready`. Online release fetching inside the dashboard and `--auto-restore --fetch-remote` currently inherit the upstream community repo source; to install or upgrade this **personal polish edition**, download `default.zip` / `app.asar` from [Personal Releases](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest) or build locally from source with `npm run pack:personal`.
- **Process Safety & Rollback**: Stops running Antigravity and language-server instances and verifies exit before swapping files; failed stops abort safely and failed replacements roll back from the verified backup. Backups are deduplicated by SHA-256 and identical files skip replacement.
- **Headless CLI, Personal Build & Pure Corpus Export**:
  ```bash
  node localize.js --apply-only && npm run pack:personal  # Build personal slim app.asar.ready from source
  node localize.js --auto-restore                         # Offline verify & restore from local app.asar.ready
  node localize.js --auto-restore --fetch-remote          # Opt-in fetch & verify matching upstream cloud Release
  node localize.js --check-status                         # Inspect client version and patch status
  npm run export:i18n                                     # Export pure MIT zh-CN corpus to dist/i18n-corpus
  ```

</details>

---

### Method 2: Linux / Ubuntu Users

Download and extract `default.zip` from [Personal Releases](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest), then run:

```bash
./运行汉化.sh                    # Launch local dashboard (uses bundled personal app.asar.ready)
node localize.js --auto-restore  # Or verify and deploy bundled personal app.asar.ready offline
```

> When building from this branch's source, run `node localize.js --apply-only && npm run pack:personal` first to generate the personal `app.asar.ready`, then deploy via `node localize.js --auto-restore`.

---

### Method 3: macOS Users

> **Signature Notice**: Replacing `app.asar` invalidates Google's original code signature, and macOS may report the app as damaged even when versions match. Keep the original app or use `--launch-signed` below to keep Google's signature intact; reinstall the official Google installer to restore the signature at any time.

1. **Full Localization (Dashboard / One-Click Updater)**:
   Download and extract the matching `default.zip` from [Personal Releases](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest), then run:
   ```bash
   chmod +x 运行汉化.sh && ./运行汉化.sh
   ```
   After official updates, download the matching personal `default.zip` and double-click **`一键更新汉化.command`** (Node.js 18.18.0+; restores localization only when local prebuilt archive version matches the client).
2. **Optional: Launch Chinese UI with Google's Signature Intact** (Node.js 18.18.0+, run from extracted `default.zip` and keep the launcher window open):
   ```bash
   node localize.js --launch-signed
   node localize.js --launch-signed "/custom/path/Antigravity.app"
   ```
3. **Optional: Build the Native macOS One-Click Chinese Launcher** (macOS 13.0+, Xcode Command Line Tools & Node.js 18.18.0+; see [macos-launcher/README.en.md](macos-launcher/README.en.md)):
   ```bash
   ./macos-launcher/build.sh --install
   ```

<details>
<summary>Expand macOS launcher details & local re-signing troubleshooting</summary>

- **One-Click Updater**: `一键更新汉化.command` invokes `--auto-restore` (no `extracted/` or network download needed), probing PATH, Homebrew, and login-shell Node managers (nvm/fnm/asdf), and guides users to signature-preserving `--launch-signed` mode on version mismatch (exit code `2`).
- **Signed Launch Mode**: Checks `~/Applications/Antigravity.app` then `/Applications/Antigravity.app`, verifies Google's stable signature, and translates Hub windows and plugin sidebars over an isolated pipe (native menus/tray still require full patching).
- **Optional Local Ad-Hoc Re-Signing (Apple Silicon)**: Local re-signing cannot restore Google's signature and may reset macOS TCC permissions; if you accept the risk and see "App is damaged", run:
  ```bash
  xattr -cr "/Applications/Antigravity.app" && codesign --force --deep --sign - "/Applications/Antigravity.app"
  ```

</details>

---

## Core Features

| Area | Metrics & Scope | Highlights |
| :--- | :--- | :--- |
| **Full UI & Workflow** | `7,171` entries + `845` rules | Covers `v2.43.0` rewritten onboarding modal, native Memory, Response Language, Notification Badge colors, custom marketplaces, Local Machine Bridge, media/CSV/PDF viewers, Clipboard prompts, Computer Use, Remote Control pairing, Native Audio Dictation, Plugin Bundle auto-updates, Token Cost popover, inline widgets & `Add to Chat`, MCP Store org allowlist badges, Mode-Based Model Selector, Workspace/Local Chrome Live Browser, 24-Hour Schedules, step-summary artifact combinations, built-in subagent labels (`research`, etc.), `Settings Search`, and `Swarm` sidebars, coexisting safely with upstream `enable-i18n`. |
| **Physical Sandbox Guard** | Leaf `TextNode` React Safety | Shields Monaco Editor & empty code-attribute blocks, 10 file/directory picker surfaces, CSV table viewports, PDF selectable text layers, inline artifact comment quotes & bodies, fullscreen settings project/workspace breadcrumbs, MCP context pills, custom marketplaces, inline audio/video filenames & captions, Diff views, `INPUT`/`TEXTAREA`, user prompts, AI Markdown bodies (carving out official embedded controls), sidebar & context-provider hover cards, coordinators, Webview/LSP/Frontmatter & thinking chains; hardened with `v2.43.0` P0/P1 user-content shields and 8 official `zh-CN` sentinel guards. |
| **High-Throughput Engine** | `1.68M QPS` · `24.7x` Settings Speedup | Modularized `src/dictionary.js` & `src/dom-translator.js` with `O(1)` Map lookups, `DYNAMIC_PREFIX_BUCKETS` first-token indexing (`757` prefix + `88` wildcards), per-pass O(1) 21-bit ancestor bitmask & zero `querySelector` (`5.88 ms` Settings switch), `WeakMap` text/attribute memoization & `longMissCache`, ASCII bypass, `queueMicrotask` batching, `requestIdleCallback` route debounce, and `118`-word `coreWords` anti-Chinglish guards. |
| **Loopback & Slim Spec** | `~11.39 MiB` personal slim parity | Build-time `text-autospace`, user-bubble offline KaTeX rendering & Chinese punctuation transforms; strictly binds dashboard to `127.0.0.1` with per-process CSRF auth, env/system proxy HTTP `CONNECT` end-to-end TLS tunneling, Markdown release notes, Material 3 2-state theme, decoupled patch/script update checks, and opt-in `--auto-restore --fetch-remote` (with JS & Windows `.bat` unlocalized-archive rejection); streaming partial ASAR detection + batched file I/O patching; `212/212` `dist/*.js` & `378/378` exact official unpacked parity. |
| **TDD Automated Gate** | `98/98` Suites + Dual-OS CI | Includes 4 dedicated personal suites (typography, user-latex, zh-polish, pack-transform) plus regressions across Settings tab-switch perf & route debounce, long-conversation zero-reflow, AI Markdown isolation & carve-outs, `v2.43.0` P0/P1 user-content shields, partial-translation & media `aria-label` fixes, official `zh-CN` 7,418-entry zero-mangle idempotency, combined sentences & accessibility, proxy tunnels, cloud auto-restore & unlocalized-archive guard, native macOS launcher & main-process sandboxes, AST syntax, pure corpus export, and zero-Node offline Windows batch bridge. |

---

## Command Line Arguments

`localize.js` supports headless execution for automation or developer workflows:

```bash
# Execute localization immediately and exit
node localize.js --now

# Re-check and re-apply after an official update (offline by default; exits 2 on version mismatch)
node localize.js --auto-restore

# Opt-in remote fetch when no local matching patch exists (verifies SHA-256 & version; exits 2 if unadapted/failed/offline)
node localize.js --auto-restore --fetch-remote

# Show install path, client version, localization state and available patches
node localize.js --check-status

# Inject translations into an already-extracted extracted/ folder only (developer debugging)
node localize.js --apply-only

# Build personal slim app.asar.ready (typography transform, syntax validation & 378/378 unpacked parity)
npm run pack:personal
```

> **Argument whitelist**: `localize.js` accepts the flags above (`--fetch-remote` must be combined with `--auto-restore`) and macOS-only `--launch-signed`. Any other argument — including `--restore`, `--extract-only` and `--pack-only`, which older docs listed but were never implemented — or standalone `--fetch-remote` fails immediately with exit code `1` instead of silently starting the web dashboard.

---

## Developer Documentation

This project is not a simple string replacement script, but an industrial-grade localization engine operating between Electron's native rendering pipeline and React's virtual DOM reconciliation loop.

```text
[ Modular Build Layer: src/ & scripts/ ]
  • src/dictionary.js (7,171 zero-duplicate entries + 118 coreWords)
  • src/dom-translator.js (845 first-token-bucketed rules + O(1) ancestor-bitmask engine)
  • src/personal-typography.js & src/personal-pack-transform.js (Chinese typography & text-autospace build transforms)
  • scripts/pack-personal-asar.js & localize.js (batched file I/O patching & personal slim ASAR builder)
  • src/http-security.js & src/backup-utils.js (127.0.0.1 auth & streaming ASAR checks)
        │
        ▼
[ Antigravity Launches ]
        │
        ├─► [ Native: dist/menu.js & updater.js ] ──► Localized menus & auto-updater state
        ├─► [ Native: dist/tray.js & ipcHandlers.js ] ──► Localized system tray & context menus
        ├─► [ Native: dist/remote/* & dist/computer/* ] ──► Remote SSH lifecycle & Computer Use HUD
        │
        └─► [ Web Container: dist/preload.js & wizardPreload.js ]
                    │
                    ▼
        [ DOM_TRANSLATOR_INJECTION Core Engine ]
                    │
        ┌───────────┴───────────┐
        ▼                       ▼
  [ Compute: Buckets & Caches ]  [ Scheduling: Bitmask Pruning & Idle Debounce ]
  • Map O(1) + first-token merge • Per-pass O(1) 21-bit ancestor bitmask & zero querySelector
  • ASCII bypass + LRU/longMiss  • Ancestor pruning + 100%-hit coreWords anti-Chinglish guard
  • WeakMap text & attr caching  • queueMicrotask batching + requestIdleCallback route debounce
        │                       │
        └───────────┬───────────┘
                    │
        ┌───────────┴───────────────────────┐
        ▼                                   ▼
  [ Absolute Physical Immunity ]       [ Lifecycle Healing & Guards ]
  • Monaco & 10 file/dir surfaces      • Leaf-TextNode mutation preserves React Fiber
  • INPUT / TEXTAREA & AI Markdown     • React split TextNode dynamic auto-stitching
  • Thinking chain & artifact comments • Native Pinned sidebar & sibling-stack guard
```

Detailed architectural designs, benchmarks (1.68M qps), and engineering practices are available in [docs/](docs/):

| Document | Language | Core Technical Highlights |
| :--- | :--- | :--- |
| [architecture.md](docs/architecture.md) | 中文 | 上游核心架构文档：基础算力层重构 ($O(1)$ Map 哈希、首词分桶动态规则与 `WeakMap` / `longMissCache` 多级缓存)、DOM 调度层优化 (单周期 21 位祖先位图剪枝、零 `querySelector` 与空闲路由防抖)、菜单兄弟节点防毒化与 React 切片拼合、P0/P1 深度用户内容护盾、流式局部 ASAR 检测、批处理注入 I/O、零依赖系统代理 HTTP `CONNECT` 隧道、Markdown 内嵌组件放行、官方 `enable-i18n` 共存哨兵与控制中心增量轮询（个人分支在此基础上扩展至 `845` 组规则） |
| [architecture.en.md](docs/architecture.en.md) | English | Upstream engineering breakdown: $O(1)$ precompiled Map lookups, first-token bucketing, `WeakMap` & `longMissCache` multi-tier caching, per-pass 21-bit ancestor-bitmask pruning & zero `querySelector`, idle route debouncing, sibling-stack anti-poisoning, P0/P1 deep user-content shields, streaming ASAR detection, batched injection I/O, zero-dependency system proxy HTTP `CONNECT` tunneling, Markdown widget chrome carve-outs, official `enable-i18n` coexistence sentinels, and incremental log polling (extended to `845` rules in this personal fork) |
| [native-zh-cn-verification.md](docs/native-zh-cn-verification.md) | 中文 | Verify the built-in Simplified Chinese catalog, English fallback and compatibility with community translations (#182) |

---

## Changelog

Only recent major releases are summarized below; for `v2.34.0` and all earlier releases with full engineering notes, see [CHANGELOG.en.md](CHANGELOG.en.md) (Chinese: [CHANGELOG.md](CHANGELOG.md)):

- **[v2.43.1](CHANGELOG.en.md#v2431-2026-12-24)** (2026-12-24): Zero-delta official `v2.43.1` hotfix sync carrying forward personal polish, typography transforms & user-bubble KaTeX rendering (verified Google's `v7e`/`t7e` fix for the #203 returning signed-in cold-start language-menu deadlock, while `enable-i18n` remains server-side Mendel staged rollout for non-bucketed accounts; apart from `package.json` bumping to `2.43.1`, all `212/212` `dist/*.js`, `378/378` unpacked files, `7,577` upstream i18n entries, and Fuses `101100011` are unchanged; `7,171` entries, `845` rules, `~11.39 MiB`, 98/98 ALL GREEN).
- **[v2.43.0](CHANGELOG.en.md#v2430-2026-12-23)** (2026-12-23): Full official `v2.43.0` sync layered with personal polish, typography transforms & user-bubble KaTeX rendering (verified upstream `zh-CN.json` at `97.90%` / `7,418/7,577` with 0 mangles; synced `1,204` entries including `212/212` `dist/*.js`, `+1` `hubWindowSpace.js` & `378/378` unpacked with 0 skipped patches), integrating PR #194/#195/#196/#198/#199 and 32 audit-delta entries covering the rewritten onboarding modal, native Memory, Response Language, Notification Badge colors, custom marketplaces, Local Machine Bridge, media/CSV/PDF viewers & Clipboard access prompts, fixing 4 partial-translation bugs & 7 media `aria-label` traps, and adding P0/P1 DOM user-content shields plus Windows `.bat` unlocalized-archive checks; personal additions polish all new entries & rules, preserve UI middot spacing (` · `), harden compact-mode thousand-separated plugin counts, and unify remaining `停用` copy (`7,171` entries, `845` rules, `~11.39 MiB`, 98/98 ALL GREEN).
- **[v2.42.0](CHANGELOG.en.md#v2420-2026-12-18)** (2026-12-18): Full official `v2.42.0` sync layered with personal polish & typography transforms — verifies 30 upstream locales / `zh-CN.json` (7,003 CJK entries, 0 mangles) while `enable-i18n` remains feature-flagged, syncs `211/211` `dist/*.js` and `378/378` unpacked with 0 skipped patches, covers Computer Use, Remote Control pairing, Native Audio Dictation, Plugin Bundle auto-updates, paused environments & Token Cost popover, adds 9 user-content shields & fixes 5 half-translation collisions, and integrates PR #183 (`@jchen0102`), PR #186/#187 (`@zzj2004`) & PR #192 (`@renayorha`); personal additions polish all 144 new dictionary entries and 7 dynamic rule groups, wire `Using computer` durations through `formatActionDurationCn`, and harden `USER_UI_FORBIDDEN_ANCESTORS` with empty code-attribute guards (`6,971` entries, `837` rules, `10.51 MiB`, 95/95 ALL GREEN).
- **[v2.41.2](CHANGELOG.en.md#v2412-2026-12-17)** (2026-12-17): Synced with official `v2.41.2` and layered personal polish & typography transforms — integrates `24.7x` faster Settings tab switching (per-pass O(1) 21-bit ancestor bitmask, zero `querySelector`, `requestIdleCallback` route debounce), PR #176 (sidebar relative times, expanded Markdown table modal & custom-name protection), PR #179 & PR #180 (macOS session preservation + optional native Chinese launcher), and sidebar `· This computer -> · 本机` (packed as spaceless `·本机`) & top-bar `Apps -> 应用` carve-outs; personal additions polish newly introduced phrasing (`账号连接`, `已禁用遥测`, `你的`, natural `worked-for-collapsible` durations) and wire user-bubble comment/approval carve-outs into `shouldSkipElementInSyncPass` with zero Settings overhead (`6,827` entries, `829` rules, `9.87 MiB`, 95/95 ALL GREEN).
- **[v2.41.1](CHANGELOG.en.md#v2411-2026-12-15)** (2026-12-15): Full official `v2.41.1` sync layered with personal polish & targeted fixes — integrates PR #170 (`378/378` `chrome-devtools-mcp` unpacked parity), PR #161 (`--auto-restore --fetch-remote`), PR #162/#159/#158 & curated PR #169, `202` main-process modules, `[data-markdown-root]` chrome carve-outs, `v2.41.1` user-content shields & official `enable-i18n` coexistence; personal additions unify Chinese terminology/punctuation, add step-summary artifact combinations (`Explored artifact, ran command`), 24-hour automation trigger times & schedule editor controls, scoped built-in subagent labels (`research`, etc.), background-task & timeout notifications, live compacting/retry/browser/voice/tool-group elapsed duration formatting, and verbatim preservation of file-backed artifact titles (`Implementation Plan`, `Learning Proposal`, `Walkthrough`, etc.) (`6,813` entries, `827` rules, `9.81 MiB`, 94/94 ALL GREEN).
- **[v2.40.0](CHANGELOG.en.md#v2400-2026-12-12)** (2026-12-12): Full official `v2.40.0` adaptation integrating PR #139 (`@Justin-Mai`), PR #153 (`@liominsb`), and curated PR #156 (`@renayorha`) — adapted main-process `customWindowControls.js` / `BODY_BUTTON_LABELS` / `SERVER_TOO_OLD` refactors, localized Mode-Based Model Selector, Workspace/Local Chrome Live Browser, Project Invitations, Plugin Sync, Rewind/Queue plus 10 new user-content shields, fixed `artifact-review-popup` trailing plural `s`, combined with streaming ASAR detection, `769`-rule first-token bucketing (`4.24x` prose speedup), and decoupled Control Center patch/script update checks (`6,358` entries, `9.28 MiB`, 88/88 ALL GREEN).
- **[v2.39.0](CHANGELOG.en.md#v2390-2026-12-08)** (2026-12-08): Full official `v2.39.0` adaptation integrating PR #136/#137/#143/#144 (`@liominsb`), fixing 3 main-process tray anchors & `--unpack icon.ico`, retiring legacy sidebar drag hijack, fixing `N% used` / 5-hour rolling limit / menu combined-sentence regressions, adding 10-surface file/dir protection & v2.39.0 user-content shields, Settings Search generic breadcrumbs + Chinese quick-chips, Material 3 Control Center, and complete v2.39.0 UI coverage (`6,226` entries, `8.84 MiB`, 87/87 ALL GREEN).
- **[v2.38.0.1](CHANGELOG.en.md#v23801-2026-12-06)** (2026-12-06): Integrated PR #127–#135 (`@12cjn` / `@yanhualengleng` / `@angel12538` / `@renayorha`), scoped context-usage `Free → 剩余` & `Orchestrator Model → 编排器模型`, localized onboarding, Marketplace, MCP empty search & conversation accessibility, and added `npm run build:ready` (`5,895` entries, `8.56 MiB`, 84/84 ALL GREEN).
- **[v2.38.0](CHANGELOG.en.md#v2380-2026-12-04)** (2026-12-04): Full official `v2.38.0` adaptation (curating PR #122/#123) covering Chrome Cookie Import, Windows native Computer Use tray & sensitive-action confirmation, Gemini API Keys, Banked Resets, and Workspace Trust (`5,806` entries, 79/79 ALL GREEN).
- **[v2.37.0](CHANGELOG.en.md#v2370-2026-12-01)** (2026-12-01): Full official `v2.37.0` adaptation & Issue #110 fix covering `MCP App` views, plan-locked model prompts, remote automation cards, and reaction detail popovers (`5,409` entries, 74/74 ALL GREEN).
- **[v2.36.0.1](CHANGELOG.en.md#v23601-2026-11-30)** (2026-11-30): Integrated PR #101/#102/#103/#107 for terminology unification, quota-exhaustion rules & deep Swarm localization, plus pure MIT corpus exporter `npm run export:i18n` (`5,363` entries, 73/73 ALL GREEN).
- **[v2.36.0](CHANGELOG.en.md#v2360-2026-11-28)** (2026-11-28): Full official `v2.36.0` adaptation (PR #92/#93/#94/#96/#98) adding Git Worktree forking, Env Vars & Network Secrets, and Feed stream / Session Threads (`5,282` entries, 70/70 ALL GREEN).
- **[v2.35.2](CHANGELOG.en.md#v2352-2026-11-26)** (2026-11-26) / **[v2.35.1](CHANGELOG.en.md#v2351-2026-11-25)** (2026-11-25) / **[v2.35.0](CHANGELOG.en.md#v2350-2026-11-24)** (2026-11-24): Built physical AI Markdown & inline-code isolation, localized `Inbox Mode`, `Plugin permissions`, multi-language dictation, and zero-Node offline English restore.

> View the complete version release history in [Full Changelog (CHANGELOG.en.md)](CHANGELOG.en.md).

---

## Frequently Asked Questions (FAQ)

### Q1: App fails to start or reports file access error after localization?
Ensure Antigravity is fully closed before replacing or packing files. Antigravity's Go backend (`language_server.exe`) may hold file locks in the background.  
Resolution: Verify in Task Manager that all Antigravity processes have exited, then re-run `node localize.js --auto-restore` or the source build command.

### Q2: What if an official update overwrites the localization?
Official updates replace `app.asar`. Download the matching `default.zip` or `app.asar` from [Personal Releases](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest) and run `一键更新汉化.bat` (or `node localize.js --auto-restore`); when building from source, run:
```bash
node localize.js --apply-only && npm run pack:personal && node localize.js --auto-restore
```
The script verifies the version, backs up the new official `app.asar`, and deploys the latest personal polish package.

### Q3: How to cleanly uninstall and restore official English?
Click "还原英文原版" in the dashboard; alternatively, copy the previously created official backup over the current file — `app.asar.bak` sits in the same `Resources` directory as `app.asar`, so renaming a copy of it to `app.asar` restores the original.

> Make sure Antigravity is fully closed before copying, otherwise the file may be locked. Keeping a copy of `app.asar.bak` also lets you re-localize later.

### Q4: Where is the personal app.asar.ready stored, and does it bloat Git history?
The `personal/zh-polish` branch never commits rebuilt personal `app.asar.ready` binaries on polish commits. End users can download verified `default.zip` or `app.asar` snapshots (`~11.39 MiB` on `v2.43.1`) built fresh by CI directly from [Personal Releases](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/releases/latest); developers building from source can run `node localize.js --apply-only && npm run pack:personal` locally. Shallow clones remain recommended:
```bash
git clone --depth=1 -b personal/zh-polish https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization.git
```
For complete architectural details on binary trade-offs, history pruning, and dynamic CDN streaming, see [Architecture: Binary Assets & Maintenance Strategy](docs/architecture.en.md#7-binary-assets--repository-maintenance-strategy).

---

## Upstream Community Milestone & Acknowledgements

> This branch is continuously synced with and built upon the upstream community project **[`antigravity-cn-community/Antigravity-Chinese-Localization`](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization)**, which crossed **6,000 Stars** (`6,200+` Stars / `318K+` total downloads) on **December 10, 2026 at 16:52 CST**. Huge thanks to every upstream maintainer, contributor, and stargazer!

![Upstream Antigravity-Chinese-Localization 6,000+ Stars Milestone Growth Curve](docs/star_history_light.png)

> Vector chart archive: [docs/star_history_light.svg](docs/star_history_light.svg) · Full timestamp dataset: [docs/stargazers.json](docs/stargazers.json)

---

## Contributors & Open Source Collaboration

| Contributor | Role & Contributions |
| :--- | :--- |
| [liominsb](https://github.com/liominsb) | Original project creator, built the Electron asar injection & Web dashboard architecture, initiated community governance, and delivered Material 3 Control Center, GitHub API fallback, non-persistent OS-following theme, 10-surface file/directory protection, plus patch/script update decoupling & Control Center UI state consistency fixes (PR #136/#137/#143/#144/#153) |
| [LAN-TINA-WS](https://github.com/LAN-TINA-WS) | Community co-maintainer, v2.12.0+ deep refactoring, 1.68M QPS engine optimization, `src/` modular security hardening, comprehensive dictionary expansion, and ongoing v2.36.0+ maintenance |
| [Justin-Mai](https://github.com/Justin-Mai) | 2.0 Web dashboard architecture upgrade, multi-user/custom path support, heartbeat self-healing, `v2.35.1` / `v2.35.2` / `v2.36.0` / `v2.40.1` Web UI gap & half-translation rule fixes, AI Markdown chat-body isolation, quota-limit rules, plus streaming ASAR detection, batched injection I/O, first-token dynamic rule bucketing & incremental log polling optimizations (PR #82/#90/#96/#107/#139/#169) |
| [songxitao](https://github.com/songxitao) | v2.10.0+ deep adaptation, 3-layer DOM physical isolation defense, Markdown & code area anti-pollution, and full TDD automated test suite construction |
| [angel12538](https://github.com/angel12538) | Dynamic home greeting, model deprecation & quota notices, full path/URL permission title family, AI Credits notices, agent error-card combined-sentence coverage, and onboarding/account-disabled pages (PR #74/#77/#79/#86/#132) |
| [12cjn](https://github.com/12cjn) | Home task suggestions, Marketplace descriptions, Cloud Agents account & media accessibility, `npm run build:ready` reproducible packaging, MCP empty search protection, and conversation navigation accessibility (PR #69/#127/#128/#129/#134/#135) |
| [renayorha](https://github.com/renayorha) | `v2.38.0`–`v2.43.0` Settings Search quick-chip refinements, 24-hour automation schedules, Command-ID context menus, Clipboard permission prompts, native Memory/custom marketplace copy & scoped DOM shields (PR #133/#156/#158/#176/#192/#195) |
| [pingshengyanyuren-a11y](https://github.com/pingshengyanyuren-a11y) | Opt-in `--auto-restore --fetch-remote` cloud release fetch flow and comprehensive regression test suite (PR #161 / Issue #154) |
| [zzj2004](https://github.com/zzj2004) | Fixed `packAsar()` unpack-dir glob (PR #170), JS & Windows `.bat` unlocalized-archive rejection, empty code-attribute/WSL distro shields, and notification badge/context-provider hover-card guards (PR #186/#187/#198/#199) |
| [jchen0102](https://github.com/jchen0102) | macOS signed-launch session preservation (PR #179), native one-click Chinese launcher `Antigravity 中文版.app` (PR #180), and built-in `zh-CN` verification guide (PR #183) |
| [Violet-Evergarden1041](https://github.com/Violet-Evergarden1041) | `v2.43.0` media preview, color picker, side-question deletion & authentication dynamic copy coverage (PR #196) |
| [Muzhen2000](https://github.com/Muzhen2000) | Fixed macOS `v2.40.0+` `--launch-signed` `http://127.0.0.1` local origin support (PR #159) |
| [yanhualengleng](https://github.com/yanhualengleng) | Legacy model name preservation, `default.zip` offline test docs completeness, and Windows `resources` path casing fix (PR #130) |
| [jigongke](https://github.com/jigongke) | `v2.38.0` native tray menu and desktop notification localization (PR #122) |
| [Sierror0908](https://github.com/Sierror0908) | `v2.38.0` main-process sync, `section-team-agents` drag exclusion, and extensive new UI string coverage (PR #123) |
| [wpp8055-source](https://github.com/wpp8055-source) | `v2.37.0` MCP App view and UI coverage feedback (Issue #110) |
| [Speechlessmanbilibili](https://github.com/Speechlessmanbilibili) | Maintainer of this `personal/zh-polish` fork (Chinese copy polishing, modern Chinese typography & `text-autospace` build transforms, ongoing UI gap fixes); contributed upstream `v2.36.0` voice call summary copy fix and repository-wide terminology unification (`Artifacts` / `Account` / `Sandbox`) with regression guards (PR #101) |
| [yangx378](https://github.com/yangx378) | Curated `v2.36.0` live-verified UI dictionary additions and `Turbo` high-risk permission preset wording alignment (PR #102/#103) |
| [Jzhiyshen](https://github.com/Jzhiyshen) | Eliminated synchronous `innerText` layout thrashing & quadratic leaf traversal on huge conversations, and added `plugin://` subframe end boundaries (PR #92) |
| [mojingjing-git](https://github.com/mojingjing-git) | Comprehensive v2.26.0–v2.29.0 & v2.43.0 upstream version adaptations, curated v2.36.0 / v2.43.0 community UI copy coverage, and version assertion fixes (PR #98/#194) |
| [UncleLiu-0306](https://github.com/UncleLiu-0306) | Version-match installation guardrails, upfront macOS signing guidance, and macOS re-signing exploration (PR #76) |
| [mutezebra](https://github.com/mutezebra) | macOS one-click `一键更新汉化.command` offline restore launcher and hardened version mismatch validation |
| [omsd512-W](https://github.com/omsd512-W) | Scoped project-name protection across sidebar, project selector, dropdowns & move menu plus New Project/SSH copy coverage (PR #70/#93/#94) |
| [dsasanim4-source](https://github.com/dsasanim4-source) | `v2.34.0` high-frequency UI gaps, cloud credentials, and site-data rules (PR #71) |
| [501Ranger](https://github.com/501Ranger) | Linux/Ubuntu platform adaptation and legacy Node.js compatibility support |
| [shixiaogaoya](https://github.com/shixiaogaoya) | Early dictionary expansion and duplicate-injection crash fix |

- **Feedback & Contributions**: For copy polish, typography, or untranslated UI reports on this personal edition, please open an issue in [Personal Fork Issues](https://github.com/Speechlessmanbilibili/Antigravity-Chinese-Localization/issues); for upstream engine architecture or community discussions, visit [Upstream Discussions](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization/discussions) and [Upstream Issues](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization/issues).

---

## License

This project is licensed under the [MIT License](LICENSE).
