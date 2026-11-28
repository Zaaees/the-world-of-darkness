import CatalogText from '../../../../../core/content/CatalogText';
// site-content: migrated
import { siteText, displayText, useSiteContent } from '../../../../../core/content/store';
import SiteText from '../../../../../core/content/SiteText';
import React from 'react';
import { useGrimoireStore } from '../stores/useGrimoireStore';
import { getDisciplineName } from '../../../../../utils/translations';
import Sigil from '../../../components/Sigil';

// Carte de rituel (disciplines v7, scène 3) : sigle, nom, « Niveau n · Discipline ». Ouvre le lecteur ;
// la carte du rituel ouvert est marquée (is-active, aria-current).
const RitualCard = ({ ritual }) => {
    useSiteContent();
    const isActive = useGrimoireStore(state => state.selectedRitual?.id === ritual.id);
    return (
        <button
            type="button"
            className={`rcard${isActive ? ' is-active' : ''}`}
            aria-label={siteText("vampire.text.01494", { v0: displayText("vampire", ritual.name) })}
            aria-current={isActive ? 'true' : undefined}
            data-ritual-id={ritual.id}
            onClick={() => useGrimoireStore.getState().setSelectedRitual(ritual)}
        >
            <Sigil discipline={ritual.discipline} size="sm" />
            <span className="rcard__name"><CatalogText scope={"vampire"} value={ritual.name} /></span>
            <span className="rcard__meta">
                <span><SiteText contentKey="vampire.text.01495" /><CatalogText scope={"vampire"} value={ritual.level} /></span>
                {' · '}
                <span><CatalogText scope={"vampire"} value={getDisciplineName(ritual.discipline)} /></span>
            </span>
        </button>
    );
};

export default RitualCard;
