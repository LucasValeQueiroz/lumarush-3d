# 🚀 LumaRush 3D — Living AAA Improvement Roadmap & Idea Bank

Este documento registra continuamente todas as melhorias e ideias AAA propostas para o **LumaRush 3D** (Fase 1 *Vale Ensolarado* e futuras expansões/Mundo Aberto) para que nenhuma boa ideia se perca entre PRs.

---

## ✅ Já Implementado na Fase 1 (PRs #1 – #72)
- **Carro Herói `Luma701` (`1.70×`, marca própria LUMAIRAM):** Draco GLB CC-BY 4.0, pintura Clearcoat metálica, 4 rodas independentes (PCA zero-wobble), **discos de freio cerâmicos incandescentes + 8 zonas reais de iluminação divididas diretamente nas lentes 3D do GLB (sem peças flutuantes): Farol Baixo/Alto/Auto/Off (`L`) com feixes volumétricos Fresnel + Setas Esquerda/Direita (`Q`/`E` com auto-cancelamento ao completar a curva) + Pisca-Alerta 4 vias (`X`) em âmbar sincronizado na frente e atrás + relé mecânico `tick-tock` + Luz de Freio + Barra Central Vermelha + Luz de Ré Branca Pura (`R`) + painel automotivo (`◀ 💡 ▶`) no velocímetro**, olhos Pixar 100% interativos, placa & brasão `LUMAIRAM`.
- **Qualidade Visual & Anti-Aliasing Configurável:** **WebGL2 Hardware MSAA 4x** no `EffectComposer` (bordas lisas sem serrilhado no `🔥 Ultra` com Bloom) + seletor configurável **`🔍 Nitidez / Bordas (Pixels)`** na garagem (`75%`, `100%`, `150% HD`, `200% 4K`).
- **Áudio Automotivo & Ambiente Vivo (`CarAudioEngine`):** Flat-6 Boxer 6 marchas, formantes, twin-turbo, BOV flutter, backfire/pops, buzina GT (`H`), **aço Armco rasgando (`playGuardrailSmash`)**, **cantada de pneu** e **5 camadas dinâmicas de superfície/clima (`computeSurfaceAudioLevels`: zebra FIA `brrrrr!`, cascalho off-road, ponte metálica, torcida & chuva ambiente)**.
- **Mundo Alpino 2.1 km + Climas Cinematográficos + Ponte + Lago PBR + Ultra Fluidez:** **🌦️ Climas Cinematográficos (`☀️ Sol` / `🌅 Pôr do Sol Dourado` c/ raios solares God-Rays + faróis quentes / `🌧️ Chuva Reflexiva` c/ asfalto espelhado, 320 gotas 3D, faróis volumétricos Fresnel, spray d'água rooster-tail das rodas & som de chuva)**, céu 360° HDRI, floresta `@dgreenheck/ez-tree` com **zona de exclusão limpa (zero árvore na Arquibancada/Moinho/Lago)**, vegetação rasteira 5 espécies, fauna integrada, **Lago Turquesa PBR Animado**, 5 balões `LUMAIRAM`, Arquibancada F1 130 torcedores, **Moinho com pás afastadas da torre em inclinação holandesa**, Ponte Suspensa Alpina e **otimização Ultra FPS**.
- **Pista, Física Sólida, Gravidade Real na Ponte, Skidmarks Contínuos, Modo Foto 360° & Modos:** **Fitas 3D Contínuas de Borracha (ZERO escadinha, 1:1 com os pneus do `Luma701`)**, **Colisões Sólidas 3D exatas em espaço de mundo nas Rampas (lateral + traseira na contramão sem entrar na treliça) & Muro de Viaduto + Queda Gravitacional Real ao sair da Ponte Elevada**, Guardrails Armco Burnout-Grade, Off-Road Vivo, Suspensão Mola-Amortecedor + faíscas de titânio + Zebras FIA, Largada Turbo (`🚀 LARGADA TURBO!`), Vácuo Aerodinâmico (`🌬️ VÁCUO!`), **📸 Modo Foto 360° (`P`)**, **Modo História (Comandante Amilton)**, **Modo Arcade (1P / 2P Split-Screen / LAN)**, **Gamepad + Rumble** e **PWA Instalável**.

---

## 🔜 Próximos Grandes Marcos (Prontos para Decisão do Lucas!)
1. **🎙️ Vozes Reais do Comandante Amilton:** ligar os arquivos MP3 gravados pelo Lucas nos slots `voiceAudioPath` de `src/core/storyManager.js`.
2. **🌍 Expansão Mundo Aberto & Fase 2+:** novas regiões (*Costa Azul*, *Serra Noturna Neon*, *Deserto Vermelho*) reaproveitando 100% dessa engine AAA!
