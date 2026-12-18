import type { MoveSound } from './moveSound';

// Sons originaux, synthétisés : aucun fichier à charger ni droit d'auteur à respecter.

let noise: AudioBuffer | null = null;

function noiseBuffer(context: BaseAudioContext): AudioBuffer {
  if (noise?.sampleRate === context.sampleRate) return noise;
  noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.2), context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** Volume qui monte très vite puis s'éteint en `duration` secondes. */
function envelope(context: BaseAudioContext, out: AudioNode, at: number, volume: number, duration: number) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  gain.connect(out);
  return gain;
}

/** Pièce en bois posée : un claquement bref et une résonance grave. */
function knock(context: BaseAudioContext, out: AudioNode, at: number, pitch: number, volume: number) {
  const click = context.createBufferSource();
  click.buffer = noiseBuffer(context);
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch * 7;
  filter.Q.value = 0.9;
  click.connect(filter).connect(envelope(context, out, at, volume, 0.045));
  click.start(at);
  click.stop(at + 0.06);

  const body = context.createOscillator();
  body.frequency.setValueAtTime(pitch * 1.5, at);
  body.frequency.exponentialRampToValueAtTime(pitch, at + 0.03);
  body.connect(envelope(context, out, at, volume * 0.8, 0.1));
  body.start(at);
  body.stop(at + 0.12);
}

function note(
  context: BaseAudioContext, out: AudioNode,
  at: number, frequency: number, volume: number, duration: number,
) {
  const oscillator = context.createOscillator();
  oscillator.type = 'triangle';
  oscillator.frequency.value = frequency;
  oscillator.connect(envelope(context, out, at, volume, duration));
  oscillator.start(at);
  oscillator.stop(at + duration + 0.02);
}

/** Programme un son dans `context` à partir de l'instant `at`. */
export function scheduleSound(context: BaseAudioContext, sound: MoveSound, at: number): void {
  const out = context.createGain();
  out.gain.value = 0.6;
  out.connect(context.destination);
  switch (sound) {
    case 'move':
      knock(context, out, at, 190, 0.6);
      break;
    case 'capture':
      // Deux chocs rapprochés : la pièce prise, puis celle qui se pose.
      knock(context, out, at, 330, 0.7);
      knock(context, out, at + 0.045, 210, 0.75);
      break;
    case 'promotion':
      knock(context, out, at, 190, 0.5);
      [523, 659, 784, 1047].forEach((f, i) => note(context, out, at + 0.05 + i * 0.07, f, 0.22, 0.28));
      break;
    case 'check':
      knock(context, out, at, 240, 0.6);
      note(context, out, at + 0.02, 740, 0.28, 0.14);
      note(context, out, at + 0.11, 988, 0.28, 0.22);
      break;
    case 'checkmate':
      knock(context, out, at, 170, 0.75);
      [784, 622, 523].forEach((f, i) => note(context, out, at + 0.06 + i * 0.13, f, 0.26, 0.3));
      [131, 262, 392].forEach((f) => note(context, out, at + 0.45, f, 0.2, 0.9));
      break;
  }
}
