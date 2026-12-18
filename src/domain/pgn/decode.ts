/** Les anciens fichiers PGN sont souvent en Windows-1252 plutôt qu'en UTF-8. */
export function decodePgnFile(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
