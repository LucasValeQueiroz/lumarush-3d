# 🚀 LumaRush 3D — Living AAA Improvement Roadmap & Idea Bank

Este documento registra continuamente todas as melhorias e ideias AAA propostas para o **LumaRush 3D** (Fase 1 *Vale Ensolarado* e futuras expansões/Mundo Aberto) para que nenhuma boa ideia se perca entre PRs.

---

## ✅ Já Implementado na Fase 1 (PRs #1 – #58)
- **Carro Herói GT 911 Carrera 4S (`1.70×`):** Draco GLB CC-BY 4.0, pintura Clearcoat metálica, 4 rodas independentes (PCA zero-wobble), olhos Pixar 100% interativos (piscar, olhar na curva, dilatação no Nitro, careta em batida), placa & brasão `LUMAIRAM`.
- **Áudio Automotivo Procedural:** Flat-6 Boxer (`CarAudioEngine`) com 6 marchas, formantes de escape, assobio twin-turbo, BOV flutter, backfire/pops sincronizados com flashes de escape, buzina GT (`H`), som 3-camadas de **aço Armco rasgando + postes estourando (`playGuardrailSmash`)** e **cantada de pneu na arrancada (`isWheelspinning`)**.
- **Mundo Alpino 2.1 km + Ponte Monumental:** Céu 360° HDRI Poly Haven CC0 + IBL real, nuvens volumétricas FBM, cordilheira alpina 360° multi-bioma (`getTerrainHeight`), floresta GPU-instanced `@dgreenheck/ez-tree` subindo as encostas, 5 espécies de vegetação rasteira com vento + vácuo aerodinâmico, fauna integrada (pássaros, 56 borboletas pousando nas flores, 16 libélulas, 10 carpas koi), 5 balões `LUMAIRAM`, arquibancada F1 com ~130 torcedores animados, moinho pedra/madeira e Ponte Suspensa Alpina.
- **Pista, Física, Destruição Burnout-Grade & Modos:** Zebras FIA 3D, guardrails Armco duplos com **ruptura limpa por degeneração de triângulos (ZERO estiramento até o chão), pontas de aço retorcidas no ar, postes/refletores arrancados 1:1 + postes de borda tortos (~30°), brecha fisicamente aberta sem parede invisível, câmera lenta cinematográfica 140ms + camera punch, estilhaços 3D corrugados W-beam & reset por corrida**, **Largada com Patinagem Real (Wheelspin Burnout) + `🚀 LARGADA TURBO!` (rev no semáforo `3-2-1`) + 900 rastros contínuos de pneu no asfalto (arrancada, drift, frenagem ABS e pouso) + fumaça dupla + squat/nose-dive de suspensão**, pórtico F1 com semáforo animado (`3-2-1-JÁ!`), rampas parabólicas treliçadas AAA (`⚡ SALTO RADICAL ⚡`), física real de Drift 2D + Airtime/Voo + bônus de Nitro, 4 Portais Checkpoint 3D + Auto-Restore, **12 pilotos (11 amigos + Lucas)** reagindo a turbos e rampas, **Modo História (Comandante Amilton + Nome do Piloto)**, **Modo Arcade (1P / 2P Tela Dividida / LAN Sincronizada)**, **Controle Gamepad + Rumble**, e **PWA Instalável**.

---

## 🔜 Fila de Física, Fluidez & Micro-Detalhes AAA (1 por resposta!)
1. **💥 PR #59 — Física Real ao Quebrar a Grade & Off-Road Vivo:** torque angular/deflexão realista do chassi ao atravessar a grade (em vez de desacelerar em linha reta), suspensão quicando no terreno irregular da grama, jatos de terra/folhas/grama voando das 4 rodas fora da pista e aderência reduzida realista no off-road.
2. **🛞 PR #60 — Suspensão Independente 4-Rodas + Compressão no Pouso & Vibração nas Zebras FIA:** compressão física real da suspensão (molas + amortecedor) ao aterrissar de saltos radicais com **faíscas de fundo do carro (bottom-out sparks)** e trepidação individual das rodas ao morder as zebras vermelho/branco!
3. **🔥 PR #61 — Discos de Freio Incandescentes (Glow Laranja) + Luzes de Freio/Ré Dinâmicas & Transferência de Peso Lateral:** discos de freio aquecendo em laranja vivo durante frenagens fortes, farol de ré branco ao dar ré e transferência de carga nas curvas.
4. **🌬️ PR #62 — Vácuo Aerodinâmico Real (Slipstream / Drafting) + Linhas de Velocidade + FX nos 11 Amigos Rivais:** andar colado atrás de um amigo gera vácuo (ganho de velocidade + linhas de ar fluindo + aviso `VÁCUO!`) e os 11 amigos ganham chama de Nitro, poeira de pouso e marcas de pneu.
5. **🔊 PR #63 — Áudio Dinâmico de Superfície & Ambiente Vivo:** som característico de zebra (`brrrrr!`), cascalho/grama fora da pista, eco metálico ao cruzar a Ponte Suspensa Alpina e aplauso da torcida na arquibancada principal.
6. **🌊 PR #64 — Água PBR Animada com Reflexos Fresnel no Lago Turquesa:** normal map duplo animado, reflexo do céu HDRI/Alpes e bordas naturais com pedras/juncos.
7. **⚡ PR #65 — Otimização Extra de Fluidez (`45–60 FPS` no `🔥 Ultra`):** LOD de árvores distantes + otimização de sombras para rodar super liso mesmo com os 12 carros juntos.
8. **📸 PR #66 — Modo Foto Cinematográfico 360° (Pause) + Integração das Vozes Reais do Comandante Amilton:** pausar no meio de um salto ou drift, girar a câmera 360° e salvar foto PNG `LUMAIRAM GP` + conectar os áudios MP3 gravados pelo Lucas.
9. **🌦️ PR #67+ — Clima Dinâmico (Pôr do Sol / Chuva com Asfalto Espelhado) & Expansão Mundo Aberto / Fase 2+.**
