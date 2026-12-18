import { create } from 'zustand';
import type { MoveSound } from '../audio/moveSound';
import { scheduleSound } from '../audio/synth';

const KEY = 'chesscoach.sound';

function storedChoice(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

interface SoundState {
  enabled: boolean;
  toggle(): void;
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
    if (enabled) get().play('move');
  },
  play(sound) {
    if (!get().enabled) return;
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') void context.resume().catch(() => {});
      scheduleSound(context, sound, context.currentTime + 0.005);
    } catch (error) {
      // Un son manquant ne doit jamais gêner la partie.
      console.error('Son indisponible', error);
    }
  },
}));
