import { getVoiceTracks } from '../core/i18n.js';

/**
 * Plays the cinematic EA-Sports-style LUMA ESPORTES / LUMA SPORTS voice intro
 * ("LUMA ESPORTES... VOCÊ ESTÁ PREPARADO?!" / "LUMA SPORTS... ARE YOU READY?!").
 * Safe in headless/muted browsers: always resolves via audio `ended` OR fallback timer.
 */
export function createVoiceIntroPlayer() {
  let activeAudio = null;
  let activeTimer = null;
  let cancelResolve = null;

  function stop() {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch {
        // Ignore audio cleanup errors
      }
      activeAudio = null;
    }
    if (cancelResolve) {
      const fn = cancelResolve;
      cancelResolve = null;
      fn();
    }
  }

  function playSingleClip(url, fallbackMs, soundEnabled) {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        if (activeTimer) {
          clearTimeout(activeTimer);
          activeTimer = null;
        }
        activeAudio = null;
        cancelResolve = null;
        resolve();
      };

      cancelResolve = done;

      if (!soundEnabled || typeof Audio === 'undefined') {
        activeTimer = setTimeout(done, Math.min(fallbackMs, 1050));
        return;
      }

      const audio = new Audio(url);
      audio.volume = 0.95;
      activeAudio = audio;

      audio.addEventListener('ended', () => {
        activeTimer = setTimeout(done, 160);
      });
      audio.addEventListener('error', done);

      // Hard safety ceiling so intro can never stall the race start
      activeTimer = setTimeout(done, fallbackMs);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If browser blocks autoplay, still show brief visual beat and continue
          if (activeTimer) clearTimeout(activeTimer);
          activeTimer = setTimeout(done, 900);
        });
      }
    });
  }

  async function playIntroSequence(lang, options = {}) {
    stop();
    const {
      fullIntro = true,
      soundEnabled = true,
      onPhase = () => {},
    } = options;

    const tracks = getVoiceTracks(lang);
    let skipped = false;
    const origStop = stop;
    const markSkip = () => {
      skipped = true;
      origStop();
    };

    if (fullIntro) {
      onPhase('brand', tracks.brandText);
      await playSingleClip(tracks.brand, 2600, soundEnabled);
      if (skipped) return;
    }

    onPhase('ready', tracks.readyText);
    await playSingleClip(tracks.ready, 2100, soundEnabled);
    if (!skipped) {
      onPhase('done', '');
    }

    return { skip: markSkip };
  }

  return {
    playIntroSequence,
    stop,
  };
}
