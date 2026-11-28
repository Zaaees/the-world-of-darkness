import React, { useEffect, useRef } from 'react';
import { siteText, useSiteContent } from '../../../core/content/store';

// Onglets de la fiche (socle §8) : 16 px, 56 px de haut, 44 px de large au moins ; l'onglet actif en ivoire gras
// avec un filet or. Sur mobile, seule la rangée d'onglets défile horizontalement : un fondu et un chevron or signalent
// les onglets restants, et disparaissent au bout de la rangée (data-end, disciplines v7).
// tabs : [{ id, label }] (label passé par SiteText).
export default function SheetTabs({ tabs, active, onChange }) {
  useSiteContent();
  const navRef = useRef(null);
  const rowRef = useRef(null);
  const count = tabs.length;

  useEffect(() => {
    const nav = navRef.current;
    const row = rowRef.current;
    if (!nav || !row) return undefined;
    const update = () => {
      if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 4) nav.dataset.end = '';
      else delete nav.dataset.end;
    };
    update();
    row.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      row.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [count]);

  return (
    <nav className="tabs" aria-label={siteText('vampire.text.03041')} ref={navRef}>
      <div className="tabs__inner" role="tablist" ref={rowRef}>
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
