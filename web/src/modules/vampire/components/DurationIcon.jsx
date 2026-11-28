import React from 'react';
import { AppWindow, Infinity as Endless, Moon, Zap } from 'lucide-react';

// Icône de durée (disciplines v7) : éclair, cadre de scène, lune, boucle sans fin. Décorative : le libellé suit toujours.
const ICONS = { instant: Zap, scene: AppWindow, prolonged: Moon, permanent: Endless };

export default function DurationIcon({ duration }) {
  const Icon = ICONS[duration];
  return Icon ? <Icon className="ic" aria-hidden="true" /> : null;
}
