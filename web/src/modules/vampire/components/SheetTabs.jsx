import React from 'react';
import { siteText, useSiteContent } from '../../../core/content/store';

// Onglets de la fiche (socle §8) : 16 px, 56 px de haut, 44 px de large au moins ; l'onglet actif en ivoire gras
// avec un filet or. Sur mobile, seule la rangée d'onglets défile horizontalement.
// tabs : [{ id, label }] (label passé par SiteText).
export default function SheetTabs({ tabs, active, onChange }) {
  useSiteContent();
  return (
    <nav className="tabs" aria-label={siteText('vampire.text.03041')}>
      <div className="tabs__inner" role="tablist">
        {tabs.map(tab => (
          <button key={tab.id} type="button" className="tab" role="tab" aria-selected={tab.id === active}
            onClick={() => onChange(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
