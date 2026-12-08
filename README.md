# 🏎️ LumaRush 3D

[![Play Online](https://img.shields.io/badge/Play_Online-GitHub_Pages-2f81f7?style=for-the-badge&logo=github)](https://lucasvalequeiroz.github.io/lumarush-3d/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_3D-000000?style=for-the-badge&logo=threedotjs)](https://threejs.org/)
[![Tests](https://img.shields.io/badge/Node_Tests-24%2F24_Passing-2ea043?style=for-the-badge)](#running-tests)
[![PWA Ready](https://img.shields.io/badge/PWA-Offline_Installable-58a6ff?style=for-the-badge)](#key-features)
[![License: MIT](https://img.shields.io/badge/License-MIT-e3b341?style=for-the-badge)](LICENSE)

A **Pixar-inspired 3D arcade racing game** that runs directly in the browser — built with **Three.js**, **Forza-style scalable graphics**, **2-Player Local Split-Screen**, **Asphalt-style Nitro Takedowns**, **mobile touch controls**, and **offline PWA support**, crafted with love for **LUMAIRAM** for kids and adults alike.

👉 **Play instantly in your browser (no install):** https://lucasvalequeiroz.github.io/lumarush-3d/

![LumaRush 3D — Live 3D Race Gameplay](assets/previews/gameplay-1p.png)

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

- **🎮 1-Player & 2-Player Local Split-Screen:** Race solo against adaptive AI rivals or challenge a friend side-by-side on the same keyboard, plus full **mobile touch controls**.
- **💥 Asphalt-Style Nitro Takedowns & Elastic Drift Physics:** Two-way car collisions, Space-bar Drift + Mini-Turbo charging, boost pads, Nitro Takedown explosions, and automatic track realignment.
- **🌄 Scalable Forza-Style Graphics Pipeline (WebGL / Three.js):**
  - Physical **Rayleigh Sky**, PBR Normal + Roughness asphalt, volumetric spherical-normal foliage canopies, 7-tier pines, mossy boulders, wildflowers, and wind-animated **3D grass carpet (up to 36k blades)** with selectable quality presets.
- **📱 Installable Offline PWA:** Runs straight from GitHub Pages and can be installed on desktop or mobile with Service Worker caching.
- **🧪 Pure, Testable Game-Engine Core:** Core physics, drift/nitro math, collisions, and settings live in DOM-free ES modules verified by **`24/24` native `node --test`** unit tests.

---

## 🕹️ Controls

| Action | Player 1 (1P / Split-Screen Left) | Player 2 (Split-Screen Right) |
| :--- | :---: | :---: |
| **Accelerate / Brake** | `W` / `S` (or `↑` / `↓` in 1P) | `↑` / `↓` |
| **Steer Left / Right** | `A` / `D` (or `←` / `→` in 1P) | `←` / `→` |
| **Drift + Mini-Turbo** | `Space` | `Shift` |
| **Nitro Boost** | `Shift` / `N` | `Enter` / `0` |

---

## 🧪 Running Tests & Local Preview

Requires only **Node.js 20+**:

```bash
git clone https://github.com/LucasValeQueiroz/lumarush-3d.git
cd lumarush-3d

# Run all 24 unit tests (node:test)
node --test tests/*.test.js

# Preview locally
python -m http.server 8080
```

---

## 🎨 3D Model & Environment Attribution

- GT 911 Carrera 4S base 3D mesh (`assets/models/gt911-draco.glb`) adapted from **"Free Porsche 911 Carrera 4S"** by **[Karol Miklas](https://sketchfab.com/3d-models/free-porsche-911-carrera-4s-d01b254483794de3819786d93e0e1ebf)** under the **[CC Attribution 4.0 (CC-BY 4.0)](https://creativecommons.org/licenses/by/4.0/)** license (modified in LumaRush 3D with Pixar-style expressive windshield eyes, dynamic Forza clearcoat paint, LUMAIRAM license plate & crest, and trademark badges removed).
- Photorealistic 360° Sky & HDR IBL Environment (`assets/env/sunny_sky_2k.jpg`, `assets/env/sunny_sky_1k.hdr`) from **[Poly Haven](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)** (*Kloofendal 48d Partly Cloudy Pure Sky*) under **CC0 1.0 Universal (Public Domain)**.
- Multi-species realistic 3D trees & bushes powered by **[@dgreenheck/ez-tree](https://github.com/dgreenheck/ez-tree)** (Dan Greenheck) under the **MIT License**.

---

## 📄 License

Released under the [MIT License](LICENSE) © Lucas Vale Queiroz.
