// site-content: migrated
import { siteText, useSiteContent } from '../../../../../core/content/store';
import React, { useState, useEffect, useId } from 'react';
import { Search, X } from 'lucide-react';
import { useGrimoireStore } from '../stores/useGrimoireStore';

// Recherche du Grimoire (disciplines v7, scène 3) : une seule par écran, libellé lu (« Recherche »), effacement en 44 × 44.
export default function SearchInput() {
    useSiteContent();
    const inputId = useId();
    const setSearchQuery = useGrimoireStore(state => state.setSearchQuery);
    const initialQuery = useGrimoireStore(state => state.searchQuery);

    // Local state for immediate UI feedback
    const [localQuery, setLocalQuery] = useState(initialQuery);

    // Sync local state if store changes externally (e.g. reset filters)
    useEffect(() => {
        setLocalQuery(initialQuery);
    }, [initialQuery]);

    // Debounce logic
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchQuery(localQuery);
        }, 300); // 300ms debounce

        return () => clearTimeout(timer);
    }, [localQuery, setSearchQuery]);

    const handleClear = () => {
        setLocalQuery('');
        setSearchQuery('');
    };

    return (
        <div className="search">
            <label className="sr-only" htmlFor={inputId}>{siteText("vampire.text.01483")}</label>
            <Search className="ic" aria-hidden="true" />
            <input
                id={inputId}
                type="search"
                className="input search__in"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder={siteText("vampire.text.01507")}
            />
            {localQuery && (
                <button type="button" className="search__x" onClick={handleClear} aria-label={siteText("vampire.text.01508")}>
                    <X className="ic" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
