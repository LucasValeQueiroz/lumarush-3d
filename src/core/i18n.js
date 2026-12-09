/**
 * Pure PT-BR / EN localization dictionary & LUMA SPORTS voice-over track mapping.
 */

export const SUPPORTED_LANGUAGES = ['pt', 'en'];

export const VOICE_TRACKS = {
  pt: {
    brand: './assets/audio/pt/luma-esportes.mp3',
    ready: './assets/audio/pt/voce-esta-preparado.mp3',
    brandText: 'LUMA ESPORTES',
    readyText: 'VOCÊ ESTÁ PREPARADO?!',
    goText: 'JÁ!',
  },
  en: {
    brand: './assets/audio/en/luma-sports.mp3',
    ready: './assets/audio/en/are-you-ready.mp3',
    brandText: 'LUMA SPORTS',
    readyText: 'ARE YOU READY?!',
    goText: 'GO!',
  },
};

export const STRINGS = {
  pt: {
    badge: '✨ Edição Especial LUMAIRAM',
    subtitle:
      'Corra contra <strong>11 amigos</strong> no <strong>Vale Ensolarado</strong>! Na curva, dê um toque no <strong>SPACE</strong> (freio de mão) e jogue o volante pro lado oposto para fazer um <strong>Drift real</strong>!',
    trackName: 'Vale Ensolarado',
    trackSub: 'Copa LUMAIRAM',
    btnStart: '🏁 LARGAR AGORA!',
    btnResume: '▶️ CONTINUAR CORRIDA',
    btnRestart: '🔄 CORRER NOVAMENTE',
    btnPreviewVoice: '🎙️ Ouvir Intro',
    labelMode: '👥 Modo de Jogo',
    mode1p: '👤 1 Jogador',
    mode2p: '👥 2 Jogadores (Tela Dividida)',
    labelBots: '🤖 Rivais (Bots)',
    labelLang: '🌐 Idioma / Voz',
    wrongWay: '⚠️ CONTRAMÃO! Dê meia-volta',
    takedownSuffix: 'DESTRUÍDO!',
    skipIntroHint: 'Clique ou pressione Enter para pular',
  },
  en: {
    badge: '✨ LUMAIRAM Special Edition',
    subtitle:
      'Race against <strong>11 friends</strong> in <strong>Sunny Valley</strong>! Tap <strong>SPACE</strong> (handbrake) into a turn and counter-steer opposite for a <strong>real Drift</strong>!',
    trackName: 'Sunny Valley',
    trackSub: 'LUMAIRAM Cup',
    btnStart: '🏁 RACE NOW!',
    btnResume: '▶️ RESUME RACE',
    btnRestart: '🔄 RACE AGAIN',
    btnPreviewVoice: '🎙️ Play Intro',
    labelMode: '👥 Game Mode',
    mode1p: '👤 1 Player',
    mode2p: '👥 2 Players (Split-Screen)',
    labelBots: '🤖 Rivals (Bots)',
    labelLang: '🌐 Language / Voice',
    wrongWay: '⚠️ WRONG WAY! Turn around',
    takedownSuffix: 'WRECKED!',
    skipIntroHint: 'Click or press Enter to skip',
  },
};

export function normalizeLanguage(lang) {
  return lang === 'en' ? 'en' : 'pt';
}

export function getStrings(lang) {
  return STRINGS[normalizeLanguage(lang)];
}

export function getVoiceTracks(lang) {
  return VOICE_TRACKS[normalizeLanguage(lang)];
}
