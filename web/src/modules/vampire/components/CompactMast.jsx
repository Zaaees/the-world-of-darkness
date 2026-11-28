import React from 'react';
import SiteText from '../../../core/content/SiteText';
import { useSiteContent } from '../../../core/content/store';
import { vitaeMax } from '../lib/thirst';
import ThirstInstrument from './ThirstInstrument';
import MastIdentity from './MastIdentity';
import MastTools from './MastTools';

// En-tête compact collant (socle §15 à §17) : hauteur --mast-h (80 px desktop, 72 px mobile), seuils 540 / 560 / 760 / 820 / 1080.
// mode="player" : identité + instrument Soif / Vitae + outils ;
// mode="gm" (tableau de bord CAIN) : surtitre « Mode Caïn (MJ) » et titre, ni instrument ni « Joué par » ;
// mode="npc" (PNJ ouvert) : identité du PNJ (« PNJ · clan », Puissance), sans instrument ni « Joué par ».
// children : outils en plus, après « Règlement » et « Déconnexion » (bouton MJ).
export default function CompactMast({
  name, clan, potency, stage, player, avatarUrl, avatarAlt,
  vitae, max, rulesActive, onRules, onLogout, mode = 'player', children,
}) {
  useSiteContent();
  const isPlayer = mode === 'player';
  const classes = ['mast', 'mast--compact'];
  if (!isPlayer) classes.push('mast--gm');
  if (mode === 'npc') classes.push('mast--npc');

  return (
    <header className={classes.join(' ')}>
      {isPlayer && <div className="mast__photo" aria-hidden="true" />}
      <div className="mast__inner">
        {mode === 'gm' ? (
          <div className="gm-id">
            <span className="gm-seal" aria-hidden="true" />
            <div className="gm-id__txt">
              <p className="gm-kicker"><SiteText contentKey="vampire.text.01587" /></p>
              <h1 className="gm-title">{name}</h1>
            </div>
          </div>
        ) : (
          <MastIdentity compact npc={mode === 'npc'} name={name} clan={clan} potency={potency} stage={stage}
            player={isPlayer ? player : null} avatarUrl={avatarUrl} avatarAlt={avatarAlt} />
        )}
        <div className="mast__side">
          {isPlayer && vitae != null && <ThirstInstrument vitae={vitae} max={max ?? vitaeMax(potency)} variant="mast" />}
          <MastTools rulesActive={rulesActive} onRules={onRules} onLogout={onLogout}>{children}</MastTools>
        </div>
      </div>
    </header>
  );
}
