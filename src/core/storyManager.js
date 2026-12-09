/**
 * Reusable Story Mode & Co-Pilot Dialogue Engine ("Comandante Amilton") for LumaRush 3D.
 * Designed cleanly so Phase 1 ("Vale Ensolarado") and all future phases / open-world
 * chapters share the exact same subtitle, pilot-name interpolation, mood, and future
 * voice-recording (`voiceAudioPath`) architecture.
 */

export const ASSISTANT_NAME = 'Comandante Amilton';

export function sanitizePilotName(raw, fallback = 'Lucas') {
  const cleaned = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  return cleaned.length > 0 ? cleaned : fallback;
}

function interpolate(template, vars = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : '',
  );
}

/**
 * Returns the interactive pre-race story briefing script for a given phase,
 * personalized with the player's chosen pilot name.
 * Each line includes a `voiceAudioPath` slot ready for future voice recordings.
 */
export function getStoryBriefing(phaseId = 'phase1', playerName = 'Lucas', language = 'pt') {
  const pilot = sanitizePilotName(playerName);
  const isEn = language === 'en';

  const phase1Pt = [
    {
      id: 'p1_intro_1',
      speaker: ASSISTANT_NAME,
      role: 'Seu Carro & Copiloto IA',
      mood: 'excited',
      voiceAudioPath: null, // Future slot: './assets/audio/amilton_p1_01.mp3'
      text: interpolate(
        'Fala, {pilot}! Eu sou o Comandante Amilton — seu carro, seu parceiro e copiloto oficial na Copa LUMAIRAM!',
        { pilot },
      ),
    },
    {
      id: 'p1_intro_2',
      speaker: ASSISTANT_NAME,
      role: 'Fase 1 • Vale Ensolarado',
      mood: 'focused',
      voiceAudioPath: null,
      text: interpolate(
        'Olha o grid lá na frente: Marcelo, Igor, Vitor e toda a galera dos 11 amigos já estão com os motores roncando no Vale Ensolarado!',
        { pilot },
      ),
    },
    {
      id: 'p1_intro_3',
      speaker: ASSISTANT_NAME,
      role: 'Missão: Vitória na Fase 1',
      mood: 'boost',
      voiceAudioPath: null,
      text: interpolate(
        'Confia nos meus olhos nas curvas, puxa o Drift (SPACE) para carregar o Nitro e vamos buscar o 1º lugar juntos. Pronto pra acelerar, {pilot}?',
        { pilot },
      ),
    },
  ];

  const phase1En = [
    {
      id: 'p1_intro_1',
      speaker: ASSISTANT_NAME,
      role: 'Your Car & Co-Pilot',
      mood: 'excited',
      voiceAudioPath: null,
      text: interpolate(
        'Hey {pilot}! I am Commander Amilton — your car, partner, and co-pilot for the LUMAIRAM Cup!',
        { pilot },
      ),
    },
    {
      id: 'p1_intro_2',
      speaker: ASSISTANT_NAME,
      role: 'Stage 1 • Sunny Valley',
      mood: 'focused',
      voiceAudioPath: null,
      text: 'All 11 friends are lined up ahead on the Sunny Valley grid — Marcelo, Igor, Vitor and the whole crew came to win today!',
    },
    {
      id: 'p1_intro_3',
      speaker: ASSISTANT_NAME,
      role: 'Mission: Win Stage 1',
      mood: 'boost',
      voiceAudioPath: null,
      text: interpolate(
        'Trust my eyes through the apex, tap SPACE to drift-charge Nitro, and let’s take 1st place together. Ready to fly, {pilot}?',
        { pilot },
      ),
    },
  ];

  if (phaseId === 'phase1') {
    return isEn ? phase1En : phase1Pt;
  }
  return isEn ? phase1En : phase1Pt;
}

/**
 * Stateful live race radio director for Comandante Amilton.
 * Triggers contextual, non-spammy co-pilot subtitles during Story Mode races.
 */
export function createAmiltonRadio(playerName = 'Lucas', language = 'pt') {
  const pilot = sanitizePilotName(playerName);
  const isEn = language === 'en';

  let lastRadioAt = -10;
  let announcedLaunch = false;
  let announcedFinalLap = false;
  let bestRankSeen = 12;

  function pickLine(eventKey, vars = {}) {
    const pt = {
      launch: 'Pé no fundo, {pilot}! Vamos escalar esse pelotão juntos!',
      overtake: 'Bela ultrapassagem, {pilot}! Subimos para {rank}º lugar!',
      podiumZone: 'Entramos no pódio, {pilot}! Agora é mira no 1º lugar!',
      leadTaken: 'ASSUMIMOS A LIDERANÇA, {pilot}! Segura o ritmo até a bandeirada!',
      driftBoost: 'Drift de cinema, {pilot}! Nitro liberado — bora voar!',
      stuntJump: 'QUE SALTO RADICAL, {pilot}! Aterrissagem perfeita com bônus de Nitro!',
      guardrailSmash: 'EITA, {pilot}! Atravessamos a grade — restaurando no último checkpoint!',
      takedown: 'Takedown limpo no {rival}! Ninguém segura a gente hoje!',
      finalLap: 'Volta final no Vale Ensolarado, {pilot}! Tudo ou nada agora!',
      win: 'CAMPEÃO DO VALE ENSOLARADO, {pilot}! A gente fez história na Fase 1!',
      podiumFinish: 'Pódio garantido ({rank}º), {pilot}! Mais um ajuste e o 1º lugar é nosso!',
      finishEncourage: 'Corrida intensa, {pilot}! Vamos pra revanche que a gente chega lá!',
    };
    const en = {
      launch: 'Floor it, {pilot}! Let’s climb through the pack together!',
      overtake: 'Clean overtake, {pilot}! Up to P{rank}!',
      podiumZone: 'We’re in the podium zone, {pilot}! Eyes on P1!',
      leadTaken: 'WE TOOK THE LEAD, {pilot}! Hold the line to the flag!',
      driftBoost: 'Textbook drift, {pilot}! Nitro fired — let’s fly!',
      stuntJump: 'INSANE STUNT JUMP, {pilot}! Clean landing + Nitro bonus!',
      guardrailSmash: 'WHOA {pilot}! We smashed right through the guardrail — restoring to checkpoint!',
      takedown: 'Clean takedown on {rival}! Unstoppable today!',
      finalLap: 'Final lap in Sunny Valley, {pilot}! Give it everything!',
      win: 'SUNNY VALLEY CHAMPION, {pilot}! Stage 1 is ours!',
      podiumFinish: 'Podium finish (P{rank}), {pilot}! One more push for 1st!',
      finishEncourage: 'Great battle, {pilot}! Let’s run it back and take the crown!',
    };
    const dict = isEn ? en : pt;
    return interpolate(dict[eventKey] || '', { pilot, ...vars });
  }

  function evaluate(nowSec, ctx = {}) {
    const {
      rank = 12,
      lap = 1,
      totalLaps = 3,
      justLaunched = false,
      justBoosted = false,
      justLandedJump = false,
      justBrokeGuardrail = false,
      takedownName = null,
      finished = false,
    } = ctx;

    // Finish line overrides cooldown
    if (finished) {
      const key = rank === 1 ? 'win' : rank <= 3 ? 'podiumFinish' : 'finishEncourage';
      lastRadioAt = nowSec;
      return { speaker: ASSISTANT_NAME, text: pickLine(key, { rank }), durationSec: 5.5 };
    }

    if (justLaunched && !announcedLaunch) {
      announcedLaunch = true;
      bestRankSeen = rank;
      lastRadioAt = nowSec;
      return { speaker: ASSISTANT_NAME, text: pickLine('launch'), durationSec: 3.4 };
    }

    if (nowSec - lastRadioAt < 4.5) return null;

    if (takedownName) {
      lastRadioAt = nowSec;
      return { speaker: ASSISTANT_NAME, text: pickLine('takedown', { rival: takedownName }), durationSec: 3.2 };
    }

    if (justBrokeGuardrail) {
      lastRadioAt = nowSec;
      return { speaker: ASSISTANT_NAME, text: pickLine('guardrailSmash'), durationSec: 3.4 };
    }

    if (justLandedJump) {
      lastRadioAt = nowSec;
      return { speaker: ASSISTANT_NAME, text: pickLine('stuntJump'), durationSec: 3.2 };
    }

    if (lap >= totalLaps && !announcedFinalLap) {
      announcedFinalLap = true;
      lastRadioAt = nowSec;
      return { speaker: ASSISTANT_NAME, text: pickLine('finalLap'), durationSec: 3.8 };
    }

    if (rank < bestRankSeen) {
      const prevBest = bestRankSeen;
      bestRankSeen = rank;
      if (rank === 1) {
        lastRadioAt = nowSec;
        return { speaker: ASSISTANT_NAME, text: pickLine('leadTaken'), durationSec: 3.8 };
      }
      if (rank <= 3 && prevBest > 3) {
        lastRadioAt = nowSec;
        return { speaker: ASSISTANT_NAME, text: pickLine('podiumZone', { rank }), durationSec: 3.4 };
      }
      if (prevBest - rank >= 2) {
        lastRadioAt = nowSec;
        return { speaker: ASSISTANT_NAME, text: pickLine('overtake', { rank }), durationSec: 3.0 };
      }
    }

    if (justBoosted) {
      lastRadioAt = nowSec;
      return { speaker: ASSISTANT_NAME, text: pickLine('driftBoost'), durationSec: 2.8 };
    }

    return null;
  }

  return { evaluate, pilot };
}
