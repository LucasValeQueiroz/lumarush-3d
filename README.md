# 🏎️ LumaRush 3D

[![Play Online](https://img.shields.io/badge/Play_Online-GitHub_Pages-2f81f7?style=for-the-badge&logo=github)](https://lucasvalequeiroz.github.io/lumarush-3d/)
[![Download Windows x64](https://img.shields.io/badge/Windows_x64-Download_.EXE-0078D6?style=for-the-badge&logo=windows)](https://github.com/LucasValeQueiroz/lumarush-3d/releases/latest/download/LumaRush-3D-Windows-x64-Setup.exe)
[![Download Android 10+](https://img.shields.io/badge/Android_10%2B-Download_.APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/LucasValeQueiroz/lumarush-3d/releases/latest/download/LumaRush-3D-Android-10-plus.apk)
[![Latest Release](https://img.shields.io/github/v/release/LucasValeQueiroz/lumarush-3d?style=for-the-badge&label=Release&color=8957e5)](https://github.com/LucasValeQueiroz/lumarush-3d/releases/latest)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_3D-000000?style=for-the-badge&logo=threedotjs)](https://threejs.org/)
[![Tests](https://img.shields.io/badge/Node_Tests-67%2F67_Passing-2ea043?style=for-the-badge)](#running-tests--local-preview)
[![License: MIT](https://img.shields.io/badge/License-MIT-e3b341?style=for-the-badge)](LICENSE)

A **Pixar-inspired 3D arcade racing game** built with **Three.js**, **Forza-style scalable graphics**, **2-Player Local Split-Screen**, **LAN Multiplayer**, **Asphalt-style Nitro Takedowns**, **mobile touch controls**, and **offline PWA support**, crafted with love for **LUMAIRAM** for kids and adults alike.

👉 **Play instantly in your browser (no install):** https://lucasvalequeiroz.github.io/lumarush-3d/

![LumaRush 3D — Live 3D Race Gameplay](assets/previews/gameplay-1p.png)

---

## 📥 Download (Windows 64-bit & Android 10+)

Choose your platform below to download the latest official build from [GitHub Releases](https://github.com/LucasValeQueiroz/lumarush-3d/releases/latest):

| Platform | Package | Requirements | Direct Download |
| :--- | :--- | :--- | :---: |
| **🪟 Windows (64-bit)** | **Installer** (`.exe`) | Windows 10 / 11 (x64) | [![Download Setup](https://img.shields.io/badge/Download-Setup_.exe-0078D6?style=flat-square&logo=windows)](https://github.com/LucasValeQueiroz/lumarush-3d/releases/latest/download/LumaRush-3D-Windows-x64-Setup.exe) |
| **🪟 Windows (64-bit)** | **Portable** (`.exe`, no install) | Windows 10 / 11 (x64) | [![Download Portable](https://img.shields.io/badge/Download-Portable_.exe-005a9e?style=flat-square&logo=windows)](https://github.com/LucasValeQueiroz/lumarush-3d/releases/latest/download/LumaRush-3D-Windows-x64-Portable.exe) |
| **🤖 Android** | **APK** (`.apk`) | **Android 10+** (API 29+) | [![Download APK](https://img.shields.io/badge/Download-Android_10%2B_.apk-3DDC84?style=flat-square&logo=android&logoColor=white)](https://github.com/LucasValeQueiroz/lumarush-3d/releases/latest/download/LumaRush-3D-Android-10-plus.apk) |
| **🌐 Browser / PWA** | **Web App** (Instant Play) | Chrome, Edge, Safari, Firefox | [![Play Online](https://img.shields.io/badge/Play-GitHub_Pages-2f81f7?style=flat-square&logo=github)](https://lucasvalequeiroz.github.io/lumarush-3d/) |

> 💡 **Tip:** Prefer seeing all versions and release notes? Visit the **[Releases page](https://github.com/LucasValeQueiroz/lumarush-3d/releases)**.

<details>
<summary><strong>🪟 Installation Guide — Windows 64-bit (Setup & Portable)</strong></summary>

1. Download **`LumaRush-3D-Windows-x64-Setup.exe`** (creates Desktop & Start Menu shortcuts) or **`LumaRush-3D-Windows-x64-Portable.exe`** (double-click and play without installing).
2. If Windows Defender SmartScreen shows a warning (normal for open-source unsigned builds), click **More info** → **Run anyway** (*Mais informações* → *Executar assim mesmo*).
3. Press **`F11`** anytime to toggle fullscreen.
4. **Built-in LAN Multiplayer:** Launching the Windows executable automatically hosts the local LAN server on your Wi-Fi so friends on phones or other PCs can join!

</details>

<details>
<summary><strong>🤖 Installation Guide — Android 10+ (API 29 or higher)</strong></summary>

1. On your Android phone or tablet (Android 10 or newer), download **`LumaRush-3D-Android-10-plus.apk`**.
2. Tap the downloaded file in your notifications or **Files** app.
3. If prompted, enable **Install unknown apps** (*Instalar apps desconhecidos*) for your browser/file manager.
4. Tap **Install** and launch **LumaRush 3D** — the app opens in landscape mode with full touch controls and WebGL hardware acceleration.

</details>

<details>
<summary><strong>🛠️ Building Locally or Publishing a New Release</strong></summary>

Executables are compiled and attached automatically by [GitHub Actions](.github/workflows/release-builds.yml) whenever you push a version tag (`v*`) or trigger **Actions → Build & Publish Releases → Run workflow**:

```bash
# Publish a new release automatically via Git tag
git tag v1.0.0
git push origin v1.0.0
```

To build locally:

```bash
npm install

# Windows 64-bit (.exe Setup + Portable -> dist-release/windows/)
npm run build:win

# Android 10+ APK (requires Java 21 + Android SDK)
npm run prepare:web
npx cap add android
npm run android:configure
cd android && ./gradlew assembleRelease
```

</details>

---

## 📸 Live Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/previews/split-screen-2p.png" alt="LumaRush 3D — 2-Player Local Split-Screen" />
      <br /><sub><strong>🎮 2-Player Local Split-Screen (Same Keyboard)</strong></sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/previews/main-menu.png" alt="LumaRush 3D — Car Selector & Graphics Presets" />
      <br /><sub><strong>🏁 3D Car Selector, Bot Difficulty &amp; Graphics Presets</strong></sub>
    </td>
  </tr>
</table>

---

## ✨ Key Features

- **🎮 1-Player, 2-Player Local Split-Screen & LAN Multiplayer:** Race solo against adaptive AI rivals, challenge a friend side-by-side on the same keyboard, or race over local Wi-Fi/LAN, plus full **mobile touch** and **gamepad** controls.
- **💥 Asphalt-Style Nitro Takedowns & Elastic Drift Physics:** Two-way car collisions, Space-bar Drift + Mini-Turbo charging, boost pads, 3D jump ramps, slipstream drafting, Nitro Takedown explosions, and automatic track realignment.
- **🌄 Scalable Forza-Style Graphics Pipeline (WebGL / Three.js):**
  - Physical **Rayleigh Sky**, PBR Normal + Roughness asphalt, volumetric spherical-normal foliage canopies, 7-tier pines, mossy boulders, wildflowers, and wind-animated **3D grass carpet (up to 36k blades)** with selectable quality presets.
- **📱 Native Windows x64, Android 10+ & Offline PWA:** Available as downloadable `.exe` and `.apk` packages or playable directly from GitHub Pages with Service Worker caching.
- **🧪 Pure, Testable Game-Engine Core:** Core physics, drift/nitro math, collisions, audio, gamepad, LAN server, and settings live in DOM-free ES modules verified by **`67/67` native `node --test`** unit tests.

---

## 🕹️ Controls

| Action | Player 1 (1P / Split-Screen Left) | Player 2 (Split-Screen Right) |
| :--- | :---: | :---: |
| **Accelerate / Brake** | `W` / `S` (or `↑` / `↓` in 1P) | `↑` / `↓` |
| **Steer Left / Right** | `A` / `D` (or `←` / `→` in 1P) | `←` / `→` |
| **Drift + Mini-Turbo** | `Space` | `Shift` |
| **Nitro Boost** | `Shift` / `N` | `Enter` / `0` |
| **Fullscreen (Desktop)** | `F11` | — |

---

## 🧪 Running Tests & Local Preview

Requires **Node.js 22+** (for native WebSocket test support):

```bash
git clone https://github.com/LucasValeQueiroz/lumarush-3d.git
cd lumarush-3d

# Run all 67 unit tests (node:test)
npm test

# Start local server + Wi-Fi LAN multiplayer (http://localhost:4173)
npm run lan
```

---

## 🎨 3D Model & Environment Attribution

- GT 911 Carrera 4S base 3D mesh (`assets/models/gt911-draco.glb`) adapted from **"Free Porsche 911 Carrera 4S"** by **[Karol Miklas](https://sketchfab.com/3d-models/free-porsche-911-carrera-4s-d01b254483794de3819786d93e0e1ebf)** under the **[CC Attribution 4.0 (CC-BY 4.0)](https://creativecommons.org/licenses/by/4.0/)** license (modified in LumaRush 3D with Pixar-style expressive windshield eyes, dynamic Forza clearcoat paint, LUMAIRAM license plate & crest, and trademark badges removed).
- Photorealistic 360° Sky & HDR IBL Environment (`assets/env/sunny_sky_2k.jpg`, `assets/env/sunny_sky_1k.hdr`) from **[Poly Haven](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)** (*Kloofendal 48d Partly Cloudy Pure Sky*) under **CC0 1.0 Universal (Public Domain)**.
- Multi-species realistic 3D trees & bushes powered by **[@dgreenheck/ez-tree](https://github.com/dgreenheck/ez-tree)** (Dan Greenheck) under the **MIT License**.

---

## 📄 License

Released under the [MIT License](LICENSE) © Lucas Vale Queiroz.
