import React from 'react';
import SiteText from '../../../core/content/SiteText';
import CatalogText from '../../../core/content/CatalogText';
import { useSiteContent } from '../../../core/content/store';

const PEEK_PIPS = [true, true, false, false, false];

// Écran de connexion (maquette validée de la phase 1, refonte/versions/v2.html, écran 1) : composition ancrée à gauche,
// le titre sort du noir, un seul halo chaud (le réverbère), une seule action (Discord, en sang : l'action principale).
// À droite, une page de fiche entrevue dans l'ombre : image figée, inerte, absente sur mobile.
export default function LoginPage({ onLogin, error }) {
  useSiteContent();
  return (
    <main className="login" aria-labelledby="login-title">
      <div className="login__photo" aria-hidden="true" />
      <div className="login__lamp" aria-hidden="true" />
      <div className="login__veil" aria-hidden="true" />

      <div className="login__text">
        <p className="login__kicker">
          <span className="thirst-pips" aria-hidden="true">{PEEK_PIPS.map((on, i) => <i key={i} className={on ? 'on' : undefined} />)}</span>
          <SiteText contentKey="vampire.text.01568" />
        </p>
        <h1 className="login__title" id="login-title"><SiteText contentKey="vampire.text.01567" /></h1>
        <div className="login__rule" aria-hidden="true" />
        <p className="login__msg"><SiteText contentKey="vampire.text.01569" /></p>

        {error && (
          <p className="login__error" role="alert"><CatalogText scope="vampire" value={error} /></p>
        )}

        <button type="button" className="btn-discord" onClick={onLogin}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
          </svg>
          <SiteText contentKey="vampire.text.01570" />
        </button>
        <p className="login__note"><SiteText contentKey="vampire.text.01571" /></p>
      </div>

      {/* Aperçu figé (décoratif, inerte) : une page de fiche entrevue dans l'ombre, sans rien de cliquable. */}
      <div className="peek" aria-hidden="true" inert>
        <div className="peek__who">
          <div className="peek__avatar" />
          <div>
            <div className="peek__name"><SiteText contentKey="vampire.text.01581" /></div>
            <div className="peek__line"><SiteText contentKey="vampire.text.01583" />2 · <CatalogText scope="vampire" value="Sang Vif" /></div>
          </div>
        </div>
        <div className="peek__thirst">
          <b><SiteText contentKey="vampire.text.03037" /></b>
          <span className="thirst-pips">{PEEK_PIPS.map((on, i) => <i key={i} className={on ? 'on' : undefined} />)}</span>
          <span>2 / 5</span>
        </div>
        <div className="peek__corrupt">
          <h4><SiteText contentKey="vampire.text.01220" /></h4>
          <p><SiteText contentKey="vampire.text.03042" /></p>
        </div>
      </div>
    </main>
  );
}
