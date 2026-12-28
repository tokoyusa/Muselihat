<div align="center">

# MuseLihat

**A Warm Folio multi-account desktop studio for Muse AI & all major web AI / Personal Agents**

Run isolated Muse AI accounts alongside ChatGPT, Gemini, Claude, Grok, DeepSeek, Doubao, Qwen/Tongyi, Kimi, Manus, Perplexity & custom URLs · Real-time avatar &amp; name sync · Dynamic portrait theming · Dual-Muse Interactive Theater · Prompt Broadcast &amp; Context Handoff · Shared Skills &amp; MCP Hub

<p>
  <img src="https://img.shields.io/badge/Platform-Windows%20%26%20macOS-A34E2E?style=flat-square" alt="Windows and macOS" />
  <img src="https://img.shields.io/badge/Built%20with-Electron%20%2B%20React-3B5998?style=flat-square" alt="Electron + React" />
  <img src="https://img.shields.io/badge/License-MIT-6E7065?style=flat-square" alt="MIT License" />
</p>

[Bahasa Indonesia](./README.md) | **English**

</div>

---

## Download & Install

Configure your own GitHub repository (`owner/repo`) in **Settings → Pembaruan Perangkat Lunak** to enable update checks.

- **Windows Installer**: `MuseLihat-Setup-x.x.x.exe`
- **Windows Portable**: `MuseLihat-Portable-x.x.x.exe`
- **macOS (Apple Silicon M-series)**: `MuseLihat-x.x.x-mac-arm64.dmg` (or `.zip`)
- **macOS (Intel)**: `MuseLihat-x.x.x-mac-x64.dmg` (or `.zip`)

> **macOS Gatekeeper Note**: Builds are currently unsigned (no Apple Developer ID certificate). If macOS warns that the app cannot be opened or is damaged, run once in Terminal after moving `MuseLihat.app` to `/Applications`:
> ```bash
> xattr -cr /Applications/MuseLihat.app
> ```

## Key Features

- **Strict Account Isolation**: Each account runs in its own `persist:muse-acct-<id>` session partition with isolated cookies, storage, and cache. OAuth login popups automatically inherit the parent account's session.
- **Built-In Web AI & Personal Agent Presets**: Deeply tailored for Muse AI while offering an editable dropdown with one-click presets for **ChatGPT, Gemini, Google AI Studio, Claude, Grok, NotebookLM, DeepSeek, Doubao, Tongyi / Qwen, Kimi, Tencent Yuanbao, ChatGLM, ERNIE Bot, Manus, Genspark, Coze, Perplexity, Poe, MiniMax Agent**, plus any custom URL — complete with Smart User-Agent switching for seamless Google/Gemini sign-in.
- **Instant Account Switching**: Built on Electron `WebContentsView`—switching accounts toggles view visibility without reloading pages or losing conversation state.
- **Side-by-Side Split Screen**: Open any two accounts simultaneously with a draggable 25%–75% splitter.
- **Warm Folio & Windows 11 Mica UI**: Warm paper canvas, elevated ivory cards, forest-green ink accents, bookmark ribbons, translucent dialog backdrops, and Light / Dark / System themes.
- **Silent Background Preloading**: Automatically warms up secondary accounts once the primary account settles, eliminating blank first-switch waits.
- **Real-Time Muse Profile Sync**: Starts clean with no pre-seeded demo accounts, and automatically syncs your real Muse avatar and display name once signed in (supports manual upload or re-sync).
- **Dynamic Portrait Accent**: Extracts each Muse's dominant portrait hue with WCAG contrast clamping and smoothly adapts app accent colors as you switch accounts.
- **Dual-Muse Interactive Theater**: Launch interactive debates, critiques, or story relays inside Split Screen using Muse's native side chats (with an optional anti-memory-pollution opener disclaimer), supporting 1-click relay and 2/3/5-round auto-relay.
- **Desktop Mini Companion (`Ctrl+M`)**: Collapse into a `420×680` always-on-top compact window with quick avatar pill switching; restores exact window bounds when exited.
- **Cross-Muse Scheduled Tasks Digest**: Aggregates scheduled tasks from every Muse account's profile drawer into one unified **Tasks** modal.
- **Shared Skills & MCP Hub**: Audit installed custom Skills (`SKILL.md`) and remote/stdio MCP tools from your primary account and batch-sync them to any other account in one click.
- **Full Bilingual UI (`简体中文` / `English`)**: Auto-detects your system locale on launch (`System Auto`), with live switching between Simplified Chinese and English across every UI panel, menu, notification, and built-in prompt inside **Settings → Appearance & Language**.
- **Context Handoff (`Ctrl+Shift+H`)**: Extract recent conversation turns and carry them over to another account (pre-fill or auto-send), with optional fresh Muse side chat and source cooldown timer.
- **Prompt Broadcast / Multi-AI Compare (`Ctrl+Shift+B`)**: Send a single prompt sequentially across selected accounts (Muse, Gemini, DeepSeek, etc.) with optional automatic side-by-side Split Compare.
- **Background Reply Watch & Desktop Alerts**: Displays live `Replying…` indicators in the sidebar and split bar, protects generating accounts from hibernation/throttling, and triggers clickable OS notifications when background replies finish.
- **Global Quick Ask (`Alt+Shift+Q`) & Region Snip (`Alt+Shift+S`)**: Launch a transparent floating prompt bar or HiDPI screen region capture from anywhere and paste cropped screenshots straight into your chosen AI / Muse account.
- **AES-256 Encrypted WebDAV Cloud Sync**: End-to-end encrypted (`scrypt` + `aes-256-gcm`) sync for accounts, Skills/MCP hub, context cards, and portable settings via Jianguoyun / Nextcloud / WebDAV (excludes cookies & local PIN).
- **Workspace Groups & Shared Context Cards**: Filter accounts by workspace group with 1-click group hibernation, and inject saved profile/project/style cards into any account cleanly.
- **Productivity & Privacy Suite**:
  - `Ctrl+1~9` jump to account, `Ctrl+Tab` cycle accounts
  - `Ctrl+T` / `Ctrl+W` sub-tabs per account, `Ctrl+K` Command Palette, `Ctrl+F` find in page
  - `Ctrl+\` toggle split screen, `Ctrl+M` Mini Companion, `Alt+Shift+M` global show/hide
  - Per-account memory monitor, auth-expiry alerts, cooldown timers with desktop notifications, proxy latency & exit IP tester
  - Auto-hibernation / 1-click hibernate inactive accounts, PIN privacy lock, `.zip` full environment backup/restore, and silent in-app auto-updates

## Local Development & Packaging

```bash
# Install dependencies
npm install

# Typecheck & build
npm run typecheck
npm run build

# Launch desktop app
npm start

# Package Windows Setup & Portable installers (outputs to release/)
npm run dist
```

## Automated Releases

Push any `v*` tag to trigger `.github/workflows/release.yml`, which typechecks, builds, packages the Windows Setup + Portable `.exe` installers, extracts matching release notes from `CHANGELOG.md`, and publishes to GitHub Releases:

```bash
git add .
git commit -m "chore: release v1.6.6"
git tag v1.6.6
git push origin main --tags
```
