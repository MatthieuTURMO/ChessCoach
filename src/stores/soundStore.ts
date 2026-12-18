import { create } from 'zustand';
import { MOVE_SOUNDS } from '../audio/moveSound';
import type { MoveSound } from '../audio/moveSound';
import { loadSound } from '../audio/samples';

const KEY = 'chesscoach.sound';
/** Au-delà, un son encore en chargement arriverait trop tard pour son coup. */
const MAX_DELAY_MS = 400;

function storedChoice(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

/** Un son manquant ne doit jamais gêner la partie. */
function reportMissing(error: unknown) {
  console.error('Son indisponible', error);
}

interface SoundState {
  enabled: boolean;
  toggle(): void;
  /** Charge les sons d'avance, pour que le premier coup sonne sans délai. */
  preload(): void;
  play(sound: MoveSound): void;
}

/** Créé au premier son : les navigateurs exigent un geste de l'utilisateur avant. */
let context: AudioContext | null = null;

export const useSoundStore = create<SoundState>()((set, get) => ({
  enabled: storedChoice(),
  toggle() {
    const enabled = !get().enabled;
    set({ enabled });
    try {
      localStorage.setItem(KEY, enabled ? 'on' : 'off');
    } catch {
      // Le choix ne vaut alors que pour cette visite.
    }
    if (enabled) {
      get().preload();
      get().play('move');
    }
  },
  preload() {
    if (!get().enabled) return;
    for (const sound of MOVE_SOUNDS) loadSound(sound).catch(reportMissing);
  },
  play(sound) {
    if (!get().enabled) return;
    const asked = performance.now();
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') void context.resume().catch(() => {});
      const output = context;
      loadSound(sound).then((buffer) => {
        if (!get().enabled || performance.now() - asked > MAX_DELAY_MS) return;
        const source = output.createBufferSource();
        source.buffer = buffer;
        source.connect(output.destination);
        source.start();
      }).catch(reportMissing);
    } catch (error) {
      reportMissing(error);
    }
  },
}));
