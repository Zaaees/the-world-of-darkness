import React, { useCallback, useEffect, useState } from 'react';
import { displayText, siteText, useSiteContent } from '../content/store';
import SiteText from '../content/SiteText';
import { apiFetch } from '../api';
import { API_URL } from '../../config';
import { getClanDescription } from '../../data/clanDescriptions';
import WriteStatus from './WriteStatus';

const CAMPS = ['camarilla', 'anarch', 'neutre'];
const campLabel = camp => siteText(camp ? `vampire.camps.${camp}` : 'vampire.camps.none');

// Personnages (CAIN, cain v3) : rangées compactes, camp écrit en place avec accusé. En échec, le select revient à
// l'ancien camp et le message s'affiche sur la ligne, sans recharger la liste.
export default function CampsAdmin({ discordUser, guildId }) {
  useSiteContent();
  const [characters, setCharacters] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // Accusés d'écriture par personnage : { state, savedAt, detail, restored }
  const [writes, setWrites] = useState({});
  // Avis non bloquant : camp enregistré, mais la fiche Discord est restée telle quelle.
  const [notice, setNotice] = useState(null);

  const headers = useCallback((extra = {}) => ({
    ...extra,
    'X-Discord-User-ID': discordUser.id,
    'X-Discord-Guild-ID': guildId.toString(),
  }), [discordUser, guildId]);

  const load = useCallback(async () => {
    if (!discordUser || !guildId) return;
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/api/gm/characters`, { headers: headers() });
      const body = await response.json();
      if (body.success) setCharacters(body.characters || []);
      else setError(body.error || siteText('vampire.camps.admin.error'));
    } catch (err) {
      console.error(err);
      setError(siteText('vampire.camps.admin.error'));
    } finally {
      setLoading(false);
    }
  }, [discordUser, guildId, headers]);

  useEffect(() => { load(); }, [load]);

  const patchCamp = (id, camp) => setCharacters(prev => prev.map(c => (c.id === id ? { ...c, camp } : c)));
  const setWrite = (id, write) => setWrites(prev => ({ ...prev, [id]: write }));

  const changeCamp = async (character, value) => {
    const previous = character.camp || null;
    const camp = value || null;
    patchCamp(character.id, camp);
    setWrite(character.id, { state: 'saving' });
    setNotice(null);
    let detail = null;
    try {
      const response = await apiFetch(`${API_URL}/api/gm/characters/${character.id}/camp`, {
        method: 'PUT',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ camp }),
      });
      const body = await response.json();
      if (body.success) {
        if (body.camp !== undefined) patchCamp(character.id, body.camp || null);
        if (body.has_post && !body.refreshed) setNotice(siteText('vampire.camps.admin.notRefreshed'));
        setWrite(character.id, { state: 'saved', savedAt: new Date() });
        return;
      }
      detail = body.error || null;
    } catch (err) {
      console.error(err);
    }
    patchCamp(character.id, previous);
    setWrite(character.id, { state: 'error', detail, restored: campLabel(previous) });
  };

  const clanName = key => {
    // getClanDescription résout les alias (setite / setites, banu_haqim / assamites…).
    const clan = key ? getClanDescription(key) : null;
    return clan?.name ? displayText('vampire', clan.name) : key;
  };

  return (
    <section className="chars-wrap" aria-label={siteText('vampire.camps.admin.tab')}>
      {error && (
        <div className="alert" role="alert">
          <span className="err-ic" aria-hidden="true">!</span>
          <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
          <span className="alert__msg">{displayText('vampire', error)}</span>
          <button type="button" className="iconbtn alert__x" aria-label={siteText('vampire.text.03155')} title={siteText('vampire.text.03155')}
            onClick={() => setError(null)}>
            <span aria-hidden="true"><SiteText contentKey="vampire.text.00014" /></span>
          </button>
        </div>
      )}

      {notice && (
        <div className="notice" role="status">
          <p>{notice}</p>
          <button type="button" className="iconbtn alert__x" aria-label={siteText('vampire.text.03155')} title={siteText('vampire.text.03155')}
            onClick={() => setNotice(null)}>
            <span aria-hidden="true"><SiteText contentKey="vampire.text.00014" /></span>
          </button>
        </div>
      )}

      <p className="colhead">
        <span><SiteText contentKey="vampire.text.03147" /></span>
        <span><SiteText contentKey="vampire.camps.admin.camp" /></span>
      </p>

      {characters.length === 0 ? (
        loading
          ? <p className="loading"><span className="spinner" aria-hidden="true" /><SiteText contentKey="vampire.bonds.loading" /></p>
          : <p className="empty__line"><SiteText contentKey="vampire.camps.admin.empty" /></p>
      ) : (
        <ul className="chars">
          {characters.map(character => {
            const write = writes[character.id] || { state: 'idle' };
            return (
              <li key={character.id} className="char">
                <p className="char__name">{character.name}</p>
                <p className="char__meta">
                  <span className="nowrap">{clanName(character.clan)}</span>
                  <span className="sep" aria-hidden="true">·</span>
                  <span className="nowrap">{siteText('vampire.camps.admin.potency', { v0: character.blood_potency })}</span>
                </p>
                <div className="char__camp">
                  <label htmlFor={`camp-${character.id}`} className="sr-only"><SiteText contentKey="vampire.camps.admin.camp" /></label>
                  <select
                    id={`camp-${character.id}`}
                    className="input select"
                    aria-label={`${siteText('vampire.camps.admin.camp')} de ${character.name}`}
                    value={character.camp || ''}
                    aria-disabled={write.state === 'saving' || undefined}
                    aria-busy={write.state === 'saving' || undefined}
                    onChange={e => { if (write.state !== 'saving') changeCamp(character, e.target.value); }}
                  >
                    <option value="">{siteText('vampire.camps.none')}</option>
                    {CAMPS.map(camp => (
                      <option key={camp} value={camp}>{siteText(`vampire.camps.${camp}`)}</option>
                    ))}
                  </select>
                </div>
                {write.state !== 'idle' && (
                  <div className="char__ack">
                    <WriteStatus state={write.state} savedAt={write.savedAt} message={siteText('vampire.camps.admin.error')}>
                      {write.detail && ` ${write.detail}`}
                      {write.restored && ` ${siteText('vampire.text.03157', { v0: write.restored })}`}
                    </WriteStatus>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
