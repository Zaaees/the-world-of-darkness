// site-content: migrated
import SiteText from '../../../../../core/content/SiteText';
import React, { useMemo } from 'react';
import { useSiteContent } from '../../../../../core/content/store';
import { useGrimoireStore } from '../stores/useGrimoireStore';
import RitualCard from './RitualCard';

/**
 * RitualCatalog - Index des rituels (disciplines v7) : grille de cartes qui suit la page, sans cadre à hauteur fixe
 * (la grille virtualisée coupait le texte ; 93 rituels au plus). variant="list" : une colonne, à côté du lecteur.
 */
const RitualCatalog = ({ variant = 'grid' }) => {
    // selectFilteredRituals returns a new array reference each call: memoised on the store state
    const state = useGrimoireStore();
    const { values } = useSiteContent();
    const rituals = useMemo(() => state.selectFilteredRituals(state), [state, values]);

    if (rituals.length === 0) {
        return (
            <div className="rempty" data-testid="empty-state">
                <p className="rempty__t"><SiteText contentKey="vampire.text.01496" /></p>
                <p className="rempty__d"><SiteText contentKey="vampire.text.01497" /></p>
            </div>
        );
    }

    return (
        <ul className={`rcards${variant === 'list' ? ' rcards--list' : ''}`} data-testid="ritual-list">
            {rituals.map(ritual => (
                <li key={ritual.id}><RitualCard ritual={ritual} /></li>
            ))}
        </ul>
    );
};

export default RitualCatalog;
