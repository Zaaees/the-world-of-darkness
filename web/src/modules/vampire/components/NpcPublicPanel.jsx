import React, { useState } from 'react';
import SiteText from '../../../core/content/SiteText';
import { displayText, siteText, useSiteContent } from '../../../core/content/store';
import { apiFetch } from '../../../core/api';
import { API_URL } from '../../../config';

const CAMPS = ['camarilla', 'anarch', 'neutre'];
const MAX_TEXT = 1900;
const LABEL = 'block text-xs font-serif uppercase tracking-widest text-stone-500 mb-1';
const FIELD = 'w-full bg-stone-950 border border-stone-700 rounded p-2 text-stone-200 focus:border-red-800 focus:outline-none disabled:opacity-50';
const BUTTON = 'px-3 py-2 rounded border text-sm font-serif disabled:opacity-50 disabled:cursor-not-allowed';

// Panneau MJ : gère la fiche publique d'un PNJ dans le forum commun des personnages.
// Le brouillon est local ; onUpdated n'est appelé qu'après confirmation du serveur.
export default function NpcPublicPanel({ npc, discordUser, guildId, onUpdated }) {
    useSiteContent();
    const [camp, setCamp] = useState(npc.camp || '');
    const [text, setText] = useState(npc.public_text || '');
    // Cochée si la valeur vaut 1 / true, ou si elle est absente.
    const [hidden, setHidden] = useState(npc.potency_hidden == null ? true : Boolean(Number(npc.potency_hidden)));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    // public_post_id peut dépasser la précision des nombres JS : simple indicateur « publié ».
    const published = Boolean(npc.public_post_id);

    const headers = (extra = {}) => ({
        ...extra,
        'X-Discord-User-ID': discordUser.id,
        'X-Discord-Guild-ID': guildId.toString(),
    });

    // Appelle l'API ; lève une erreur portant le message du serveur si l'écriture est refusée.
    const call = async (path, method, payload) => {
        const options = { method, headers: headers(payload ? { 'Content-Type': 'application/json' } : {}) };
        if (payload) options.body = JSON.stringify(payload);
        const response = await apiFetch(`${API_URL}/api/gm/npcs/${npc.id}${path}`, options);
        const body = await response.json();
        if (!body.success) throw new Error(body.error || siteText('vampire.npcPublic.error'));
        return body;
    };

    const run = async action => {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (err) {
            console.error(err);
            setError(err.message || siteText('vampire.npcPublic.error'));
        } finally {
            setBusy(false);
        }
    };

    const fields = () => ({ camp: camp || null, public_text: text, potency_hidden: hidden ? 1 : 0 });

    const save = () => run(async () => {
        const saved = fields();
        await call('', 'PUT', saved);
        onUpdated(saved);
    });

    // Un seul POST : le serveur enregistre les trois champs puis publie une fois.
    const publish = () => run(async () => {
        const saved = fields();
        const body = await call('/public', 'POST', saved);
        onUpdated({ ...saved, public_post_id: String(body.public_post_id) });
    });

    const unpublish = () => {
        if (!window.confirm(siteText('vampire.npcPublic.confirmUnpublish', { v0: npc.name }))) return;
        run(async () => {
            await call('/public', 'DELETE');
            onUpdated({ public_post_id: null });
        });
    };

    const id = `npc-public-${npc.id}`;

    return (
        <section className="bg-stone-900/40 border border-stone-800 rounded p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-stone-200 uppercase tracking-widest text-sm"><SiteText contentKey="vampire.npcPublic.title" /></h2>
                {published && (
                    <span className="text-[10px] uppercase tracking-wider text-green-400 bg-green-900/30 border border-green-800 rounded px-2 py-0.5">
                        <SiteText contentKey="vampire.npcPublic.published" />
                    </span>
                )}
            </div>
            <p className="text-sm text-stone-500"><SiteText contentKey="vampire.npcPublic.help" /></p>

            {error && (
                <div className="bg-red-900/20 border border-red-800 text-red-300 p-3 rounded break-words" role="alert">
                    {displayText('vampire', error)}
                </div>
            )}

            <div>
                <label htmlFor={`${id}-camp`} className={LABEL}>{siteText('vampire.npcPublic.camp')}</label>
                <select id={`${id}-camp`} value={camp} disabled={busy} onChange={e => setCamp(e.target.value)} className={FIELD}>
                    <option value="">{siteText('vampire.camps.none')}</option>
                    {CAMPS.map(key => (
                        <option key={key} value={key}>{siteText(`vampire.camps.${key}`)}</option>
                    ))}
                </select>
            </div>

            <div>
                <div className="flex justify-between items-baseline">
                    <label htmlFor={`${id}-text`} className={LABEL}>{siteText('vampire.npcPublic.text')}</label>
                    <span className="text-xs text-stone-500">{`${text.length}/${MAX_TEXT}`}</span>
                </div>
                <textarea
                    id={`${id}-text`}
                    value={text}
                    maxLength={MAX_TEXT}
                    rows={6}
                    disabled={busy}
                    onChange={e => setText(e.target.value)}
                    className={FIELD}
                />
            </div>

            <div className="flex items-center gap-2">
                <input
                    id={`${id}-hidden`}
                    type="checkbox"
                    checked={hidden}
                    disabled={busy}
                    onChange={e => setHidden(e.target.checked)}
                    className="accent-red-700"
                />
                <label htmlFor={`${id}-hidden`} className="text-sm text-stone-300">{siteText('vampire.npcPublic.hidden')}</label>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {/* Publié : vider le texte laisserait l'ancien en ligne, il faut d'abord retirer la fiche. */}
                <button type="button" onClick={save} disabled={busy || (published && !text.trim())} className={`${BUTTON} border-stone-600 text-stone-200 hover:bg-stone-800`}>
                    <SiteText contentKey="vampire.npcPublic.save" />
                </button>
                <button type="button" onClick={publish} disabled={busy || !text.trim()} className={`${BUTTON} border-red-800 text-red-300 hover:bg-red-950/40`}>
                    <SiteText contentKey="vampire.npcPublic.publish" />
                </button>
                {published && (
                    <button type="button" onClick={unpublish} disabled={busy} className={`${BUTTON} border-stone-700 text-stone-400 hover:bg-stone-800`}>
                        <SiteText contentKey="vampire.npcPublic.unpublish" />
                    </button>
                )}
            </div>
        </section>
    );
}
