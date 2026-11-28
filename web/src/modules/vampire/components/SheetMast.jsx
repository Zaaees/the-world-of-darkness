import React from 'react';
import { useSiteContent } from '../../../core/content/store';
import { vitaeMax } from '../lib/thirst';
import ThirstInstrument from './ThirstInstrument';
import MastIdentity from './MastIdentity';
import MastTools from './MastTools';

// En-tête de fiche (socle « En-tête de fiche », fiche v7 scène lecture) : photo nocturne assombrie, avatar à bord or,
// nom en display, ligne clan / Puissance / stade, « Joué par… », puis l'instrument Soif / Vitae et les outils.
// children : outils en plus (bouton MJ).
export default function SheetMast({
  name, clan, potency, stage, player, avatarUrl, avatarAlt,
  vitae, max, rulesActive, onRules, onLogout, children,
}) {
  useSiteContent();
  return (
    <header className="mast">
      <div className="mast__photo" aria-hidden="true" />
      <div className="mast__inner">
        <MastIdentity name={name} clan={clan} potency={potency} stage={stage} player={player}
          avatarUrl={avatarUrl} avatarAlt={avatarAlt} />
        <div className="mast__side">
          {vitae != null && <ThirstInstrument vitae={vitae} max={max ?? vitaeMax(potency)} variant="mast" />}
          <MastTools rulesActive={rulesActive} onRules={onRules} onLogout={onLogout}>{children}</MastTools>
        </div>
      </div>
    </header>
  );
}
