import React from 'react';
import { LogOut, ScrollText } from 'lucide-react';
import SiteText from '../../../core/content/SiteText';
import { siteText, useSiteContent } from '../../../core/content/store';

// Outils de l'en-tête (socle §16) : « Règlement » et « Déconnexion » toujours présents, avec un aria-label ;
// le libellé (.lbl) passe hors écran là où l'en-tête n'a la place que pour les icônes 44 x 44.
// children : outils en plus (bouton MJ).
export default function MastTools({ rulesActive = false, onRules, onLogout, children }) {
  useSiteContent();
  return (
    <div className="tools">
      <button type="button" className={`btn btn--link${rulesActive ? ' is-on' : ''}`} aria-label={siteText('vampire.text.01586')}
        aria-pressed={rulesActive} onClick={onRules}>
        <ScrollText className="ic" aria-hidden="true" /><span className="lbl"><SiteText contentKey="vampire.text.01586" /></span>
      </button>
      <button type="button" className="btn btn--link tool--logout" aria-label={siteText('vampire.text.01585')} onClick={onLogout}>
        <LogOut className="ic" aria-hidden="true" /><span className="lbl"><SiteText contentKey="vampire.text.01585" /></span>
      </button>
      {children}
    </div>
  );
}
