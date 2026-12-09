# 🚀 LumaRush 3D — Living AAA Improvement Roadmap & Idea Bank

Este documento registra continuamente todas as melhorias e ideias AAA propostas para o **LumaRush 3D** (Fase 1 *Vale Ensolarado* e futuras expansões/Mundo Aberto) para que nenhuma boa ideia se perca entre PRs.

---

## ✅ Já Implementado na Fase 1 (PRs #1 – #57)
- **Carro Herói GT 911 Carrera 4S (`1.70×`):** Draco GLB CC-BY 4.0, pintura Clearcoat metálica, 4 rodas independentes (PCA zero-wobble), olhos Pixar 100% interativos (piscar, olhar na curva, dilatação no Nitro, careta em batida), placa & brasão `LUMAIRAM`.
- **Áudio Automotivo Procedural:** Flat-6 Boxer (`CarAudioEngine`) com 6 marchas, formantes de escape, assobio twin-turbo, BOV flutter, backfire/pops sincronizados com flashes de escape, buzina GT (`H`) e som 3-camadas de **aço Armco rasgando + postes estourando (`playGuardrailSmash`)**.
- **Mundo Alpino 2.1 km + Ponte Monumental:** Céu 360° HDRI Poly Haven CC0 + IBL real, nuvens volumétricas FBM, cordilheira alpina 360° multi-bioma (`getTerrainHeight`), floresta GPU-instanced `@dgreenheck/ez-tree` subindo as encostas, 5 espécies de vegetação rasteira com vento + vácuo aerodinâmico, fauna integrada (pássaros, 56 borboletas pousando nas flores, 16 libélulas, 10 carpas koi), 5 balões `LUMAIRAM`, arquibancada F1 com ~130 torcedores animados, moinho pedra/madeira e Ponte Suspensa Alpina.
- **Pista, Física, Destruição Burnout-Grade & Modos:** Zebras FIA 3D, guardrails Armco duplos com **ruptura limpa por degeneração de triângulos (ZERO estiramento até o chão), pontas de aço retorcidas no ar, postes/refletores arrancados 1:1 + postes de borda tortos (~30°), brecha fisicamente aberta sem parede invisível, câmera lenta cinematográfica 140ms + camera punch, estilhaços 3D corrugados W-beam & reset por corrida**, pórtico F1 com semáforo animado (`3-2-1-JÁ!`), rampas parabólicas treliçadas AAA (`⚡ SALTO RADICAL ⚡`), física real de Drift 2D + Airtime/Voo + bônus de Nitro, 4 Portais Checkpoint 3D + Auto-Restore, **12 pilotos (11 amigos + Lucas)** reagindo a turbos e rampas, **Modo História (Comandante Amilton + Nome do Piloto)**, **Modo Arcade (1P / 2P Tela Dividida / LAN Sincronizada)**, **Controle Gamepad + Rumble**, e **PWA Instalável**.

---

## 🔜 Próximas Melhorias AAA Propostas (Priorizadas)
1. **🌊 Água PBR Animada com Reflexos e Espuma no Lago Turquesa:** shader de água realista (normal map duplo animado, reflexo Fresnel do céu HDRI/Alpes, ondulações e borda de pedras/juncos naturais).
2. **🔊 Gravação & Integração das Vozes Reais do Comandante Amilton:** ligar os áudios MP3 gravados pelo Lucas nos slots `voiceAudioPath` de `src/core/storyManager.js` + equalizador sutil de rádio no HUD.
3. **🎵 Trilha Sonora Dinâmica de Corrida + Som de Vento/Ponte/Multidão:** música energética procedural/royalty-free com intensidade adaptativa à velocidade + aplauso da arquibancada na reta principal + eco metálico ao cruzar a Ponte Suspensa.
4. **⚡ Otimização Extra de FPS no Ultra (LOD de Árvores & 12 Carros):** atingir `40–60 FPS` estáveis mesmo com todos os 12 carros juntos no grid no modo `🔥 Ultra`.
5. **💨 Efeitos de Nitro, Faíscas e Poeira nos 11 Amigos Rivais (AI FX):** chama de turbo e poeira/faíscas de pouso quando Marcelo, Igor, Vitor e os outros amigos passam nos Boost Pads e Rampas.
6. **📸 Modo Foto / Câmera Livre Cinematográfica (Pause):** pausar no meio de um salto radical ou drift, girar a câmera 360° ao redor do carro e salvar foto PNG com marca d'água `LUMAIRAM GP`.
7. **🌦️ Clima Dinâmico & Ciclo de Iluminação (Pôr do Sol Dourado / Chuva Reflexiva):** asfalto molhado espelhando o céu e faróis + pingos de chuva no modo Arcade/Mundo Aberto.
8. **🌍 Expansão Mundo Aberto & Fase 2+:** entradas abertas conectando o *Vale Ensolarado* a novas regiões (Costa Azul, Serra Noturna Neon, Deserto Vermelho) reaproveitando 100% da engine construída na Fase 1.
