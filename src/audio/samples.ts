import type { MoveSound } from './moveSound';

const loaded = new Map<MoveSound, Promise<AudioBuffer>>();

/** Charge un son de `public/sounds/` ; chaque fichier n'est lu qu'une fois. */
export function loadSound(sound: MoveSound): Promise<AudioBuffer> {
  let buffer = loaded.get(sound);
  if (!buffer) {
    buffer = fetchSound(sound);
    loaded.set(sound, buffer);
    // Après un échec, le prochain coup réessaiera.
    buffer.catch(() => loaded.delete(sound));
  }
  return buffer;
}

async function fetchSound(sound: MoveSound): Promise<AudioBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}sounds/${sound}.mp3`);
  if (!response.ok) throw new Error(`${sound}.mp3 : ${response.status}`);
  // Un contexte hors ligne sait décoder sans attendre un geste de l'utilisateur.
  return new OfflineAudioContext(1, 1, 44100).decodeAudioData(await response.arrayBuffer());
}
