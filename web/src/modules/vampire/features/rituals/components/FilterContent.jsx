import CatalogText from '../../../../../core/content/CatalogText';
import { siteText, useSiteContent } from '../../../../../core/content/store';
// site-content: migrated
import SiteText from '../../../../../core/content/SiteText';
import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGrimoireStore } from '../stores/useGrimoireStore';
import { getDisciplineName } from '../../../../../utils/translations';
import Sigil from '../../../components/Sigil';
import SearchInput from './SearchInput';

// Levels remain static for now (1-5 is standard V20/V5 rule)
const LEVELS = [1, 2, 3, 4, 5];

/**
 * FilterContent - Extracted filter UI for reuse in both desktop sidebar and mobile drawer.
 * Socle (disciplines v7) : bascule Grimoire / Bibliothèque en segments, puces de discipline à sigle et compte (compte posé en CSS depuis data-n),
 * puces de niveau (vue MJ). Une seule recherche par écran : l'onglet la place au-dessus, d'où showSearch={false}.
 * @param {Object} props
 * @param {() => void} [props.onFilterChange] - Optional callback invoked when any filter changes (for auto-close on mobile)
 * @param {boolean} [props.showSearch=true] - Show the search field inside the filters
 */
export default function FilterContent({ onFilterChange, showSearch = true }) {
    useSiteContent();
    // Consolidated store access with useShallow to prevent unnecessary re-renders
    const { rituals, filters, addFilter, removeFilter, clearFilters, viewMode, toggleViewMode, canViewLibrary, owned } = useGrimoireStore(
        useShallow(state => ({
            rituals: state.rituals,
            filters: state.filters,
            addFilter: state.addFilter,
            removeFilter: state.removeFilter,
            clearFilters: state.clearFilters,
            viewMode: state.viewMode,
            toggleViewMode: state.toggleViewMode,
            canViewLibrary: state.canViewLibrary,
            owned: state.activeCharacter?.rituals,
        }))
    );

    // Disciplines des rituels visibles dans la vue (rituels connus en vue Joueur), avec leur nombre.
    const disciplineCounts = useMemo(() => {
        const ownedIds = owned || [];
        const visible = viewMode === 'PLAYER' ? rituals.filter(r => ownedIds.includes(r.id)) : rituals;
        const source = visible.length > 0 ? visible : rituals;
        const counts = new Map();
        source.forEach(r => counts.set(r.discipline, (counts.get(r.discipline) || 0) + 1));
        return [...counts.entries()].sort(([a], [b]) => String(a).localeCompare(String(b)));
    }, [rituals, viewMode, owned]);

    const toggleDiscipline = (disc) => {
        if (filters.disciplines.includes(disc)) {
            removeFilter('disciplines', disc);
        } else {
            addFilter('disciplines', disc);
        }
        onFilterChange?.();
    };

    const toggleLevel = (lvl) => {
        if (filters.levels.includes(lvl)) {
            removeFilter('levels', lvl);
        } else {
            addFilter('levels', lvl);
        }
        onFilterChange?.();
    };

    const handleClearFilters = () => {
        clearFilters();
        onFilterChange?.();
    };

    const hasActiveFilters = filters.disciplines.length > 0 || filters.levels.length > 0;

    return (
        <div className="gfilters__body">
            {/* View Mode Toggle - GMs and Caïn mode only */}
            {canViewLibrary && (
                <div className="seg" role="group" aria-label={siteText("vampire.text.03106")}>
                    <button type="button" className="seg__b" aria-pressed={viewMode === 'PLAYER'} onClick={toggleViewMode}>
                        <SiteText contentKey="vampire.text.01481" />
                    </button>
                    <button type="button" className="seg__b" aria-pressed={viewMode === 'GM'} onClick={toggleViewMode}>
                        <SiteText contentKey="vampire.text.01482" />
                    </button>
                </div>
            )}

            {showSearch && (
                <div className="fgrp">
                    <p className="caps caps--muted"><SiteText contentKey="vampire.text.01483" /></p>
                    <SearchInput />
                </div>
            )}

            <div className="fgrp">
                <p className="caps caps--muted fgrp__h">
                    <span><SiteText contentKey="vampire.text.01485" /></span>
                    {hasActiveFilters && (
                        <button type="button" className="btn-clear" onClick={handleClearFilters}><SiteText contentKey="vampire.text.01484" /></button>
                    )}
                </p>
                <div className="fchips">
                    {disciplineCounts.map(([disc, count]) => {
                        const isActive = filters.disciplines.includes(disc);
                        return (
                            <label key={disc} className={`fchip min-h-[44px]${isActive ? ' is-on' : ''}`}>
                                <input type="checkbox" className="sr-only" checked={isActive} onChange={() => toggleDiscipline(disc)} />
                                <Sigil discipline={disc} size="xs" />
                                <span><CatalogText scope={"vampire"} value={getDisciplineName(disc)} /></span>
                                <span className="fchip__n" data-n={count} />
                            </label>
                        );
                    })}
                </div>
            </div>

            {/* Levels Section - Only visible for GMs */}
            {viewMode === 'GM' && (
                <div className="fgrp">
                    <p className="caps caps--muted"><SiteText contentKey="vampire.text.01486" /></p>
                    <div className="fchips">
                        {LEVELS.map(lvl => (
                            <button key={lvl} type="button" className="fchip fchip--lvl w-11 h-11"
                                aria-pressed={filters.levels.includes(lvl)} onClick={() => toggleLevel(lvl)}>
                                {lvl}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
