import React, { useCallback, useEffect, useState } from 'react';
import { displayText, siteText, useSiteContent } from '../content/store';
import SiteText from '../content/SiteText';
import { apiFetch } from '../api';
import { API_URL } from '../../config';
import { getClanDescription } from '../../data/clanDescriptions';

const CAMPS = ['camarilla', 'anarch', 'neutre'];
const LABEL = 'block text-xs font-serif uppercase tracking-widest text-stone-500 mb-1';
const FIELD = 'w-full bg-stone-950 border border-stone-700 rounded p-2 text-stone-200 focus:border-red-800 focus:outline-none disabled:opacity-50';

export default function CampsAdmin({ discordUser, guildId }) {
    useSiteContent();
    const [characters, setCharacters] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [savingId, setSavingId] = useState(null);
    // Avis non bloquant : camp enregistré, mais la fiche Discord est restée telle quelle.
    const [notice, setNotice] = useState(null);

    const headers = useCallback((extra = {}) => ({
        ...extra,
        'X-Discord-User-ID': discordUser.id,
        'X-Discord-Guild-ID': guildId.toString(),
    }), [discordUser, guildId]);

    // Retourne true si la liste a été rechargée avec succès.
    const load = useCallback(async () => {
        if (!discordUser || !guildId) return false;
        setLoading(true);
        try {
            const response = await apiFetch(`${API_URL}/api/gm/characters`, { headers: headers() });
            const body = await response.json();
            if (body.success) {
                setCharacters(body.characters || []);
                return true;
            }
            setError(body.error || siteText('vampire.camps.admin.error'));
        } catch (err) {
            console.error(err);
            setError(siteText('vampire.camps.admin.error'));
        } finally {
            setLoading(false);
        }
        return false;
    }, [discordUser, guildId, headers]);

    useEffect(() => { load(); }, [load]);

    // Enregistre le camp d'un personnage, puis recharge la liste (aussi en cas d'échec).
    const changeCamp = async (id, value) => {
        setSavingId(id);
        setNotice(null);
        let failure = null;
        try {
            const response = await apiFetch(`${API_URL}/api/gm/characters/${id}/camp`, {
                method: 'PUT',
                headers: headers({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ camp: value || null }),
            });
            const body = await response.json();
            if (!body.success) failure = body.error || siteText('vampire.camps.admin.error');
            else if (body.has_post && !body.refreshed) setNotice(siteText('vampire.camps.admin.notRefreshed'));
        } catch (err) {
            console.error(err);
            failure = siteText('vampire.camps.admin.error');
        }
        const reloaded = await load();
        // Un échec d'écriture prime ; sinon on efface l'erreur précédente (sauf si le rechargement a échoué).
        if (failure) setError(failure);
        else if (reloaded) setError(null);
        setSavingId(null);
    };

    const clanName = key => {
        // getClanDescription résout les alias (setite / setites, banu_haqim / assamites…).
        const clan = key ? getClanDescription(key) : null;
        return clan?.name ? displayText('vampire', clan.name) : key;
    };

    return (
        <div className="space-y-6">
            {error && (
                <div className="bg-red-900/20 border border-red-800 text-red-300 p-4 rounded flex justify-between items-center gap-3">
                    <span className="min-w-0 break-words">{displayText('vampire', error)}</span>
                    <button type="button" onClick={() => setError(null)} className="text-red-400 hover:text-red-200"><SiteText contentKey="vampire.text.00014" /></button>
                </div>
            )}

            {notice && (
                <div className="bg-amber-900/20 border border-amber-800 text-amber-200 p-4 rounded flex justify-between items-center gap-3" role="status">
                    <span className="min-w-0 break-words">{notice}</span>
                    <button type="button" onClick={() => setNotice(null)} className="text-amber-400 hover:text-amber-200"><SiteText contentKey="vampire.text.00014" /></button>
                </div>
            )}

            {characters.length === 0 ? (
                <div className="text-center py-12 border border-stone-800 border-dashed rounded bg-stone-900/20 text-stone-500">
                    {loading ? <SiteText contentKey="vampire.bonds.loading" /> : <SiteText contentKey="vampire.camps.admin.empty" />}
                </div>
            ) : (
                <ul className="space-y-3">
                    {characters.map(character => (
                        <li key={character.id} className="bg-stone-900/40 border border-stone-800 rounded p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div className="min-w-0 break-words font-serif text-stone-200 flex flex-col gap-1 md:flex-row md:items-baseline md:gap-3">
                                <span>{character.name}</span>
                                <span className="text-xs uppercase tracking-wider text-stone-500">{clanName(character.clan)}</span>
                                <span className="text-xs text-stone-500">
                                    {siteText('vampire.camps.admin.potency', { v0: character.blood_potency })}
                                </span>
                            </div>
                            <div className="w-full md:w-56">
                                <label htmlFor={`camp-${character.id}`} className={LABEL}><SiteText contentKey="vampire.camps.admin.camp" /></label>
                                <select
                                    id={`camp-${character.id}`}
                                    aria-label={`${siteText('vampire.camps.admin.camp')} de ${character.name}`}
                                    value={character.camp || ''}
                                    disabled={savingId === character.id}
                                    onChange={e => changeCamp(character.id, e.target.value)}
                                    className={FIELD}
                                >
                                    <option value="">{siteText('vampire.camps.none')}</option>
                                    {CAMPS.map(camp => (
                                        <option key={camp} value={camp}>{siteText(`vampire.camps.${camp}`)}</option>
                                    ))}
                                </select>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
