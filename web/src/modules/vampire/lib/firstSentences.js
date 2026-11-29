// Début d'une description pour la liste des pouvoirs : coupe au bord d'une phrase, jamais au milieu
// (disciplines v7, même règle que le générateur des maquettes). La fenêtre du pouvoir garde le texte entier.
export function firstSentences(text, limit = 150) {
  const parts = String(text || '').split(/(?<=[.!?…])\s+/);
  let out = parts[0];
  for (const part of parts.slice(1)) {
    if (out.length + 1 + part.length > limit) break;
    out += ` ${part}`;
  }
  return out;
}
