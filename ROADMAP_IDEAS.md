# 🚀 LumaRush 3D — Living AAA Improvement Roadmap & Idea Bank

Este documento registra continuamente todas as melhorias e ideias AAA propostas para o **LumaRush 3D** (Fase 1 *Vale Ensolarado* e futuras expansões/Mundo Aberto) para que nenhuma boa ideia se perca entre PRs.

---

## ✅ Já Implementado na Fase 1 (PRs #1 – #67)
- **Carro Herói GT 911 Carrera 4S (`1.70×`):** Draco GLB CC-BY 4.0, pintura Clearcoat metálica, 4 rodas independentes (PCA zero-wobble), **discos de freio cerâmicos incandescentes (glow laranja-brasa `brakeHeat` alinhados 1:1 nos cubos do GLB) + luzes brancas de ré dinâmicas + 3º brake light central**, olhos Pixar 100% interativos (60Hz herói + LOD 10Hz/70m nos 11 rivais), placa & brasão `LUMAIRAM`.
- **Áudio Automotivo & Ambiente Vivo (`CarAudioEngine`):** Flat-6 Boxer com 6 marchas, formantes de escape, assobio twin-turbo, BOV flutter, backfire/pops sincronizados com flashes de escape, buzina GT (`H`), som 3-camadas de **aço Armco rasgando + postes estourando (`playGuardrailSmash`)**, **cantada de pneu na arrancada (`isWheelspinning`)** e **4 camadas dinâmicas de superfície/ambiente (`computeSurfaceAudioLevels`: zebra FIA `brrrrr!`, cascalho/grama off-road, ressonância metálica na Ponte Suspensa e torcida/aplausos na arquibancada principal)**.
- **Mundo Alpino 2.1 km + Clima Dinâmico + Ponte + Lago PBR + Ultra Fluidez:** **🌦️ Clima Dinâmico & Horários (`☀️ Sol Alpino` / `🌅 Pôr do Sol Dourado` c/ céu Rayleigh/Mie ao horizonte / `🌧️ Chuva Reflexiva` c/ asfalto espelhado `setRoadWetness`, 320 gotas 3D GPU-instanced & física real de pista molhada `gripFactor = 0.72`)**, céu 360° HDRI Poly Haven CC0 + IBL real, nuvens volumétricas FBM, cordilheira alpina 360° multi-bioma (`getTerrainHeight`), floresta GPU-instanced `@dgreenheck/ez-tree`, 5 espécies de vegetação rasteira com vento + vácuo, fauna integrada, **Lago Turquesa PBR Animado**, 5 balões `LUMAIRAM`, arquibancada F1 130 torcedores, moinho, Ponte Suspensa Alpina e **otimização Ultra FPS**.
- **Pista, Física, Destruição Burnout-Grade, Modo Foto 360° & Modos:** Guardrails Armco com **ruptura limpa por degeneração de triângulos (ZERO estiramento), pontas retorcidas, postes/refletores arrancados 1:1, brecha persistente, torque angular, slow-mo 140ms + camera punch & estilhaços W-beam**, **Off-Road Vivo**, **Suspensão Mola-Amortecedor Real + faíscas de titânio + vibração nas Zebras FIA**, **Largada com Patinagem Real + `🚀 LARGADA TURBO!` + 900 rastros contínuos**, **Vácuo Aerodinâmico Real + chamas de Nitro nos 11 amigos**, **📸 Modo Foto Cinematográfico 360° (Tecla `P` / `📸`)**, **Modo História (Comandante Amilton + Nome do Piloto)**, **Modo Arcade (1P / 2P Split-Screen / LAN Sincronizada)**, **Controle Gamepad + Rumble**, e **PWA Instalável**.

---

## 🔜 Próximos Marcos (Fase 1 Final / Fase 2 Mundo Aberto)
1. **🎙️ Vozes Reais do Comandante Amilton:** ligar os arquivos MP3 gravados pelo Lucas nos slots `voiceAudioPath` de `src/core/storyManager.js`.
2. **🌍 Expansão Mundo Aberto & Fase 2+:** novas regiões (*Costa Azul*, *Serra Noturna Neon*, *Deserto Vermelho*) reaproveitando 100% da engine construída na Fase 1!
