import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { useSiteContent, siteText } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import { apiFetch } from '../../../core/api';
import React, { useState, useEffect, useRef } from 'react';
import { BookOpen, ListFilter } from 'lucide-react';
import { getAllRituals } from '../../../data/rituals';
import { getAvailableDisciplines } from '../../../data/disciplines';
import { useGrimoireStore } from '../features/rituals/stores/useGrimoireStore';
import RitualCatalog from '../features/rituals/components/RitualCatalog';
import SearchInput from '../features/rituals/components/SearchInput'; // Direct usage
import RitualReader from '../features/rituals/components/RitualReader';
import AnimatedView from '../features/rituals/components/AnimatedView';
import MobileFilterDrawer from '../features/rituals/components/MobileFilterDrawer';
import FilterContent from '../features/rituals/components/FilterContent'; // Use directly for mobile or modal if needed

import { API_URL } from '../../../config';

export default function RitualsTab({ userId, guildId, isCainMode, isGm = false, character }) {
    useSiteContent();
    // We use the store for rituals state
    const updateCharacterRituals = useGrimoireStore(state => state.updateCharacterRituals);
    const selectedRitual = useGrimoireStore(state => state.selectedRitual);
    const setSelectedRitual = useGrimoireStore(state => state.setSelectedRitual);
    const setRituals = useGrimoireStore(state => state.setRituals);
    const setViewMode = useGrimoireStore(state => state.setViewMode);
    const setCanViewLibrary = useGrimoireStore(state => state.setCanViewLibrary);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
    const rootRef = useRef(null);
    const lastOpenedRef = useRef(null);
    const selectedId = selectedRitual?.id ?? null;

    // Ouvrir ou fermer un rituel remplace l'index par le lecteur (et inversement) : la carte cliquée disparaît.
    // À l'ouverture, le focus va au titre du lecteur ; à la fermeture, il revient à la carte de ce rituel,
    // ou au champ de recherche si elle n'est plus affichée.
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        if (selectedId !== null) {
            // Seulement à l'ouverture (index → lecteur). En passant d'un rituel à l'autre depuis la liste latérale,
            // l'ancien lecteur est encore monté pendant son animation de sortie : le focus reste sur la carte cliquée.
            const opening = lastOpenedRef.current === null;
            lastOpenedRef.current = selectedId;
            if (opening) root.querySelector('.reader__title')?.focus();
            return;
        }
        if (lastOpenedRef.current === null) return;
        const openedId = String(lastOpenedRef.current);
        lastOpenedRef.current = null;
        const card = [...root.querySelectorAll('button.rcard')].find(b => b.dataset.ritualId === openedId);
        (card || root.querySelector('.search__in'))?.focus();
    }, [selectedId]);

    useEffect(() => {
        const fetchRituals = async () => {
            console.log('RitualsTab: fetchRituals started');
            try {
                // Check if it's an NPC (UUID id)
                const isNpc = character && (typeof character.id === 'string' && character.id.length > 20);

                // ALWAYS load the full database first (Master List)
                // This ensures "GM Mode" always has access to everything
                // Fix: Ensure we filter out any nulls that might have crept in
                const rawRituals = getAllRituals();
                console.log('RitualsTab: getAllRituals result type:', typeof rawRituals, Array.isArray(rawRituals));

                if (!rawRituals || !Array.isArray(rawRituals)) {
                    console.error('RitualsTab: getAllRituals returned null/undefined or invalid type!', rawRituals);
                    setRituals([]);
                    return;
                }

                const allRituals = rawRituals.filter(r => r && typeof r === 'object' && r.id);
                console.log(`RitualsTab: Valid rituals loaded: ${allRituals.length}/${rawRituals.length}`);

                // Enforce View Mode based on permission: only GMs and Caïn may open the library.
                // This ensures the filtering logic in the store knows the context
                setCanViewLibrary(Boolean(isCainMode || isGm));
                setViewMode(isCainMode ? 'GM' : 'PLAYER');

                setRituals(allRituals);

                // 1. GM Mode (God Mode) - Excluding NPC view
                if (isCainMode && !isNpc) {
                    setLoading(false);
                    return;
                }

                // 2. NPC Logic
                if (isNpc) {
                    let userRitualIds = [];

                    // a. Manual Rituals (stored as IDs)
                    if (character.rituals && Array.isArray(character.rituals)) {
                        userRitualIds = [...character.rituals];
                    }

                    // b. Auto-unlock for Clans based on Blood Potency
                    const clanName = (character.clan || '').toLowerCase();
                    const bloodPotency = character.bloodPotency || 1;
                    const availableDiscs = getAvailableDisciplines(clanName, bloodPotency) || [];

                    // Tremere -> Thaumaturgy
                    const thaumInfo = availableDiscs.find(d => d.id === 'thaumaturgy');
                    if (thaumInfo) {
                        const thaumLevel = thaumInfo.maxLevel;
                        const autoRituals = allRituals.filter(r => r.discipline === 'thaumaturgy' && r.level <= thaumLevel);
                        autoRituals.forEach(r => {
                            if (!userRitualIds.includes(r.id)) userRitualIds.push(r.id);
                        });
                    }

                    // Giovanni/Hecata -> Necromancy
                    const necroInfo = availableDiscs.find(d => d.id === 'necromancy');
                    if (necroInfo) {
                        const necroLevel = necroInfo.maxLevel;
                        const autoRituals = allRituals.filter(r => r.discipline === 'necromancy' && r.level <= necroLevel);
                        autoRituals.forEach(r => {
                            if (!userRitualIds.includes(r.id)) userRitualIds.push(r.id);
                        });
                    }

                    // Update the Store's "Active Character" knowledge
                    updateCharacterRituals(userRitualIds);
                    setLoading(false);
                    return;
                }

                // 3. Player Logic (Fetch from API)
                try {
                    const response = await apiFetch(`${API_URL}/api/rituals`, {
                        headers: {
                            'X-Discord-User-ID': userId,
                            'X-Discord-Guild-ID': guildId,
                        }
                    });

                    if (response.ok) {
                        const data = await response.json();
                        // API returns list of IDs
                        const ritualIds = data.rituals || [];

                        updateCharacterRituals(ritualIds);
                    } else {
                        console.error('Failed to fetch rituals');
                        setError(siteText("vampire.text.01315"));
                    }
                } catch (err) {
                    console.error('Error fetching rituals:', err);
                    setError(siteText("vampire.text.02563"));
                }
            } catch (fatalErr) {
                console.error('RitualsTab: Fatal error in fetchRituals', fatalErr);
                setError(siteText("vampire.text.01316"));
            } finally {
                setLoading(false);
            }
        };

        fetchRituals();
    }, [userId, guildId, isCainMode, isGm, character, setRituals, updateCharacterRituals, setViewMode, setCanViewLibrary]);

    const header = (
        <div className="ghead">
            <h2 className="h-page"><BookOpen className="ic ghead__ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01318" /></h2>
            <p className="ghead__quote"><SiteText contentKey="vampire.text.01319" /></p>
        </div>
    );

    // Grimoire (disciplines v7, scènes 3 et 4) : index (recherche unique, filtres à gauche ou dans le tiroir mobile)
    // puis lecteur à côté de la liste ; la page défile, aucun cadre à hauteur fixe.
    return (
        <div className="grimoire" ref={rootRef}>
            <div className={`band band--altar${selectedRitual ? ' band--thin' : ''}`} aria-hidden="true" />
            <div className="content content--overlap">
                {header}
                {loading ? (
                    <p className="loading" role="status"><span className="spinner" aria-hidden="true" /><SiteText contentKey="vampire.text.01317" /></p>
                ) : error ? (
                    <p className="fb fb--err" role="alert">
                        <span className="err-ic" aria-hidden="true">!</span><span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
                        <span className="fb__t"><CatalogText scope={"vampire"} value={error} /></span>
                    </p>
                ) : selectedRitual ? (
                    <div className="gread">
                        <aside className="gread__list" aria-label={siteText("vampire.text.03107")}>
                            <SearchInput />
                            <RitualCatalog variant="list" />
                        </aside>
                        <AnimatedView viewKey={`reader-${selectedRitual.id}`} variant="fade" className="gread__reader">
                            <RitualReader ritual={selectedRitual} onClose={() => setSelectedRitual(null)} />
                        </AnimatedView>
                    </div>
                ) : (
                    <>
                        <div className="gbar">
                            <SearchInput />
                            <button type="button" className="btn btn--outline gbar__filters" aria-haspopup="dialog" onClick={() => setIsFilterDrawerOpen(true)}>
                                <ListFilter className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01487" />
                            </button>
                        </div>
                        <div className="glayout">
                            <aside className="gfilters" aria-label={siteText("vampire.text.01487")}>
                                <FilterContent showSearch={false} />
                            </aside>
                            <RitualCatalog />
                        </div>
                    </>
                )}
            </div>

            <MobileFilterDrawer
                isOpen={isFilterDrawerOpen}
                onClose={() => setIsFilterDrawerOpen(false)}
            />
        </div>
    );
}
