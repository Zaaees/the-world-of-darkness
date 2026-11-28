import React from 'react';
import SiteText from '../../../core/content/SiteText';
import CatalogText from '../../../core/content/CatalogText';
import { useSiteContent } from '../../../core/content/store';

// Identité de l'en-tête (socle « En-tête de fiche », §15 et §17) : avatar, nom, ligne clan / Puissance / stade.
// Chaque segment de la ligne est un enfant direct .nowrap (le CSS les range par ligne selon la largeur) ;
// le stade porte .who__gen : hors écran mais lu sous 560 px, jamais retiré.
// Aucun texte par défaut n'est supposé : un texte modifié par le MJ, ou le span du mode édition, reste dans son segment.
export default function MastIdentity({ name, clan, potency, stage, player, avatarUrl, avatarAlt, compact = false, npc = false }) {
  useSiteContent();
  const gen = compact ? ' who__gen' : '';
  // Une espace après chaque séparateur : la ligne peut passer à la ligne après une puce, jamais dans un segment (socle §15).
  const space = ' ';
  const initial = (typeof name === 'string' && name.trim()[0]) || '';
  return (
    <div className="who">
      {avatarUrl ? (
        <img className={`who__avatar${npc ? ' who__avatar--npc' : ''}`} src={avatarUrl} alt={avatarAlt || ''} />
      ) : (
        <div className={`who__avatar${npc ? ' who__avatar--npc' : ''}`} aria-hidden="true">{initial}</div>
      )}
      <div>
        <h1 className="who__name" title={typeof name === 'string' && name ? name : undefined}>
          {name || <SiteText contentKey="vampire.text.01581" />}
        </h1>
        <p className="who__line">
          <span className="nowrap">
            {npc && <><SiteText contentKey="vampire.bonds.npc" /><span className="sep sep--in" aria-hidden="true">·</span> </>}
            {clan || <SiteText contentKey="vampire.text.01582" />}
          </span>
          <span className="sep" aria-hidden="true">•</span>{space}
          <span className="nowrap"><SiteText contentKey="vampire.text.01583" />{potency}</span>
          {!npc && stage && (
            <>
              <span className={`sep${gen}`} aria-hidden="true">•</span>{space}
              <span className={`nowrap${gen}`}><CatalogText scope="vampire" value={stage} /></span>
            </>
          )}
        </p>
        {!npc && player && (
          <p className={`who__player${compact ? ' sr-only' : ''}`}><SiteText contentKey="vampire.text.01584" /><b>{player}</b></p>
        )}
      </div>
    </div>
  );
}
