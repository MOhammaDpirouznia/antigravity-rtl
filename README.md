<div align="center">

<img src="assets/banner.png" alt="Antigravity RTL Banner" width="100%">

# Antigravity Tweak (RTL, Translation & Proxy)

**Comprehensive Customization Suite for Google Antigravity v2.41.3+: Smart Context-Aware RTL/BiDi, Persian & Arabic UI Localization, Embedded Fonts, and Isolated Proxy Manager**

[![GitHub Release](https://img.shields.io/github/v/release/MOhammaDpirouznia/antigravity-rtl?style=for-the-badge&logo=github&color=00D26A)](https://github.com/MOhammaDpirouznia/antigravity-rtl/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows-0078D6.svg?style=for-the-badge&logo=windows)](https://github.com/MOhammaDpirouznia/antigravity-rtl)
[![Stars](https://img.shields.io/github/stars/MOhammaDpirouznia/antigravity-rtl?style=for-the-badge&color=ffb703)](https://github.com/MOhammaDpirouznia/antigravity-rtl/stargazers)

---

### 🌐 Select Language / تغییر زبان / اختر لغتك / زبان تبدیل کریں
[**English**](README.md) • [**فارسی (Persian)**](docs/README.fa.md) • [**العربية (Arabic)**](docs/README.ar.md) • [**اردو (Urdu)**](docs/README.ur.md)

---

</div>

## 📌 Overview

By default, **Google Antigravity** renders all conversational output, prompts, and markdown lists using standard Left-to-Right (`LTR`) orientation. When reading or writing in Right-to-Left languages such as **Persian (فارسی)**, **Arabic (العربية)**, **Urdu (اردو)**, or **Hebrew (עברית)**:
* Punctuation marks (periods, colons, parentheses) appear misplaced at the wrong side of the line.
* List bullet points and numbered lists remain awkwardly anchored to the left.
* Sentences mixing English keywords (like model names or code identifiers) become jumbled.

**Antigravity Tweak** (formerly *Antigravity RTL*) solves this fundamentally by injecting a lightweight Smart Context-Aware BiDi & UI Customization engine directly into the application runtime—preserving English paragraphs and code blocks 100% LTR while ensuring Persian/Arabic/Urdu paragraphs (even those beginning with English technical terms or brand names) render cleanly Right-to-Left.

---

## 📸 Visual Comparison (Before vs After)

<div align="center">
  <img src="assets/comparison.png" alt="Antigravity RTL Comparison" width="100%">
</div>

| ❌ Before Patch (Default LTR) | ✅ After Patch (Antigravity RTL) |
| :--- | :--- |
| • Persian/Arabic text forced to the left | • Automatic Right-to-Left (RTL) alignment |
| • Bullet points awkwardly anchored to left | • Bullet points & numbers naturally positioned on the right |
| • Misplaced punctuation (periods, colons, brackets) | • Proper punctuation placement at the natural end of lines |
| • Disrupted mixed English & Persian sentences | • Flawless inline English & code keywords |

---

## ✨ Features (v2.0.0)

* **🧠 Smart Context-Aware BiDi Engine (New in v2.0.0):**
  * Solves the classic Unicode First-Strong limitation! Paragraphs and numbered list items that **start with an English word, brand name, or identifier** (e.g., `1. Auto-Provisioner هوشمند نمایندگان...`) are automatically detected as RTL and aligned cleanly on the right without misplaced periods or flipped bullets.
  * Genuine English sentences (including English sentences quoting an isolated Persian/Arabic word) remain 100% untouched LTR.
  * Real-time streaming detection updates direction on the fly as the AI streams responses, plus live smart direction in chat and search inputs.
* **✨ Built-In Settings Tweak Tab (`Tweak / توییک / تخصيص`) & Full UI Localization (New in v2.0.0):**
  * Added a native **Tweak** tab inside Antigravity Settings to customize **Language (English / فارسی / العربية)**, **Layout**, **Fonts**, and **Proxy** live without re-running scripts.
  * Translates Antigravity menus, buttons, and panels into **Persian (فارسی)** and **Arabic (العربية)** in real time.
* **🚀 Optimized for Antigravity v2.41.3+ & Smart In-Place Auto-Patcher (New in v2.0.0):**
  * Adapted for Antigravity's redesigned unified header bar and `Plugins` / `Automations` sidebar.
  * **Zero Downgrades on Updates:** `apply-patch.bat` now dynamically extracts and patches your currently installed `app.asar` in-place via `scripts/patch-asar.js` (so updating Antigravity and re-patching never reverts to an older version!).
* **🌐 Smart Proxy Manager & In-App Top Bar & Login Menu:**
  * **Top-Bar & Login Screen Menu (`Proxy 🌐`):** Integrated into Antigravity's unified top toolbar and Login screen for switching modes/ports without restarting scripts.
  * **Native Support for Hiddify (`12334`), v2rayN (`10808`), Clash (`7890`), v2ray Alt (`10809`):** Proper HTTP vs SOCKS5 protocol separation eliminates connection timeouts and slow responses.
  * **Mode 1 — Antigravity Only (Isolated):** Routes Antigravity UI and `language_server.exe` through your proxy while leaving Windows direct.
  * **Mode 2 — Full Dev Mode (CLI & System):** Routes Antigravity AND developer tools (`git`, `python`, `pip`, `npm`, `curl`) through your proxy.
  * **Mode 3 — Direct Connection:** Cleanly clears runtime Electron session and environment proxy variables for instant direct access.
  * **Smart Fast Auto-Detection:** Scans active local proxy ports (`10808`, `12334`, `7890`, `10809`, `2334`, etc.).
* **📐 Interactive Layout Selection (Standard vs Mirrored RTL IDE):**
  * **Option 1 (Standard):** Projects on Left, Console/Files on Right (with Smart RTL text formatting).
  * **Option 2 (Mirrored RTL):** Full RTL IDE layout with Projects sidebar moved to the Right, and Terminal/Console/Files moved to the Left (with protected Windows caption controls).
  * **🖱️ Natural Mouse Drag Direction:** In Mirrored RTL mode, divider resizing direction is automatically inverted to match mouse movement intuitively.
* **🎨 Embedded Offline Fonts & Dynamic Font Switcher:**
  * Choose from 5 embedded offline Base64-loaded fonts (**Vazirmatn**, **Lalezar**, **Cairo**, **Sahel**, **Shabnam**), **Stock Font**, **Windows Default**, or **Custom Font** — switchable live inside Settings > Tweak.
* **💻 Strict Code Block Isolation:** Inline code (`code`), multi-line code blocks (`pre`), Monaco editor, tables, and terminal outputs are strictly preserved in Left-to-Right (`LTR`) with monospace typography even after switching UI fonts.

---

## 🚀 Quick Installation (1-Click)

### Option 1: Using the Ready Package (Recommended)
1. Download the latest release from the [**Releases Page**](https://github.com/MOhammaDpirouznia/antigravity-rtl/releases) (or clone this repository).
2. Extract the downloaded archive.
3. Double-click **`apply-patch.bat`**.
4. Select your preferred font [0-7] (Press `Enter` for Vazirmatn, `2` for Lalezar, etc.).
5. Select your preferred layout:
   * Press `Enter` (or `1`) for Standard Layout.
   * Press `2` for Full Mirrored RTL Layout (Projects on Right, Console on Left).
6. The patcher will safely close Antigravity, create a backup, apply the patch, and relaunch Antigravity independently with full RTL support.

---

## 🔄 Restoration / Uninstall

If you ever wish to revert Antigravity back to its original default state:
1. Double-click **`restore-original.bat`**.
2. The script restores the factory `app.asar.backup` and relaunches the app.

---

## ⚙️ Advanced: Auto-Patcher for Future Updates

If Google Antigravity receives a major application update in the future that overwrites the core bundle, you can dynamically unpack, patch, and repack the new version using PowerShell:

```powershell
# Run with PowerShell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\auto-patch-script.ps1
```

*Requirements for dynamic script: Node.js / npx installed on your machine.*

---

## 🔬 How It Works (Technical Overview)

Antigravity 2.0 is built on the **Electron / Chromium** architecture. The application package (`app.asar`) contains a `dist/preload.js` script that executes in every BrowserWindow before DOM rendering.

This patch hooks into `preload.js` and applies:
1. `unicode-bidi: plaintext !important; text-align: start !important;` to message containers, paragraphs, headers, and inputs.
2. Dynamic `dir="auto"` attribute injection across dynamic markdown DOM mutations (using a `MutationObserver`).
3. Explicit `direction: ltr !important; unicode-bidi: isolate !important;` isolation for all `pre`, `code`, tables, and terminal containers.

---

## ❓ Frequently Asked Questions (FAQ)

### Why is Persian, Arabic, or Urdu text left-aligned in Google Antigravity?
By default, the Electron renderer in Google Antigravity lacks native `dir="auto"` or `unicode-bidi: plaintext` rules on its message markdown containers. As a result, all paragraphs default to the standard Chromium Left-to-Right (`LTR`) orientation.

### How does this patch fix the text direction issue in Antigravity?
The patch injects modern CSS rules into Antigravity's preload script. This enables Chromium's native bidirectional algorithm to inspect the first character of each paragraph: if it's an RTL character (Persian, Arabic, Urdu, Hebrew), the paragraph instantly aligns right with proper punctuation and bullet points; if it's Latin, it remains left-aligned.

### Does this patch interfere with code blocks, terminal outputs, or Monaco editor?
No. All `<pre>`, `<code>`, Monaco editor, and terminal elements are explicitly isolated with `direction: ltr !important; text-align: left !important; unicode-bidi: isolate !important;`. Your code indentation and syntax highlighting remain completely untouched.

---

## 🔍 SEO & Search Keywords

<details>
<summary><b>Click to expand search keywords and indexed topics</b></summary>

`google antigravity rtl` • `antigravity tweak` • `antigravity right to left` • `antigravity persian font` • `antigravity farsi` • `antigravity arabic fix` • `antigravity urdu support` • `antigravity hebrew` • `antigravity bidi patch` • `google antigravity text direction` • `antigravity electron asar patch` • `antigravity proxy manager` • `antigravity hiddify v2rayn` • `fix rtl in antigravity ide` • `antigravity ide persian support` • `antigravity chat right to left` • `antigravity markdown rtl` • `vazirmatn font antigravity` • `توییک آنتی گرویتی` • `فارسی ساز آنتی گرویتی` • `عربی ساز آنتی گرویتی` • `راست چین کردن آنتی گرویتی` • `حل مشکل چپ چین بودن در آنتی گرویتی` • `فارسی نویسی در گوگل آنتی گرویتی` • `پچ راست چین آنتی گرویتی` • `فونت فارسی در Antigravity` • `حل مشکل به هم ریختگی فونت فارسی در antigravity` • `پروکسی آنتی گرویتی` • `محاذاة النص العربي في google antigravity` • `حل مشكلة اتجاه النص في antigravity` • `تعريب جوجل آنتي جرافيتي` • `تخصيص antigravity` • `اینٹی گریویٹی اردو سپورٹ`

</details>

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/MOhammaDpirouznia/antigravity-rtl/issues).

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

