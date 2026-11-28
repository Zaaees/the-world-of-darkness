// Vitae et Soif : une seule valeur. Seule la Vitae est stockée ; la Soif (0-5) se dérive de son pourcentage.
const VITAE_MAX = { 1: 5, 2: 8, 3: 12, 4: 18, 5: 25 };

export function vitaeMax(potency) {
  const value = Math.floor(Number(potency));
  if (!Number.isFinite(value) || value < 1) return VITAE_MAX[1];
  return VITAE_MAX[Math.min(value, 5)];
}

export function thirstFromVitae(vitae, max) {
  const m = Number(max);
  const v = Number(vitae);
  if (vitae == null || !Number.isFinite(v) || !Number.isFinite(m) || m <= 0) return 5;
  const bounded = Math.min(Math.max(v, 0), m);
  if (bounded <= 0) return 5;
  const pct = (bounded * 100) / m;
  if (pct >= 80) return 0;
  if (pct >= 60) return 1;
  if (pct >= 40) return 2;
  if (pct >= 20) return 3;
  return 4;
}
