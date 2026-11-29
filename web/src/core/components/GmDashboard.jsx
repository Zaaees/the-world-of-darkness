// site-content: migrated
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Lock, Pencil, Plus, RefreshCw, Search, Share2, Trash2, User, X } from 'lucide-react';
import { siteText, displayText, useSiteContent, openContentEditor } from '../content/store';
import SiteText from '../content/SiteText';
import { apiFetch } from '../api';
import { CLAN_DESCRIPTIONS as CLANS, getClanDescription } from '../../data/clanDescriptions';
import { API_URL } from '../../config';
import BloodBondsAdmin from './BloodBondsAdmin';
import CampsAdmin from './CampsAdmin';
import InlineConfirm from './InlineConfirm';
import NpcFilters from './NpcFilters';
import { filterNpcs } from './filterNpcs';

const TABS = [
  ['list', 'vampire.text.00012'],
  ['create', 'vampire.text.00013'],
  ['bonds', 'vampire.bonds.admin.tab'],
  ['camps', 'vampire.camps.admin.tab'],
];
const NO_FILTERS = { query: '', publication: 'all', clan: '', sort: 'name' };

// Nom affiché d'un clan (« Ventrue », « Disciples de Set » pour setite / setites…), « Sans Clan » sans clan.
const clanName = key => {
  if (!key) return siteText('vampire.text.00023');
  const clan = getClanDescription(key);
  return clan?.name ? displayText('vampire', clan.name) : key;
};

// Lien vers la fiche d'un PNJ : un clic simple l'ouvre sur place ; Ctrl / Cmd / clic milieu gardent l'onglet neuf (?npc_id=).
const openOnClick = (event, open) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open();
};

// Tableau de bord MJ (cain v3). Le titre « Tableau de Bord MJ » est porté par l'en-tête compact (CompactMast mode="gm") :
// ici, les onglets collants, puis le contenu de l'onglet ; « Éditer les textes du site » en lien discret au pied.
export default function GmDashboard({ discordUser, guildId, onSelectNpc }) {
  useSiteContent();
  const id = useId();
  const [activeTab, setActiveTab] = useState('list');
  const [npcs, setNpcs] = useState(null); // null : premier chargement pas encore reçu
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [announce, setAnnounce] = useState(null);

  // Suppression : confirmation en ligne sur la carte, erreur affichée sur place.
  const [confirmId, setConfirmId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const links = useRef(new Map());
  const trashes = useRef(new Map());
  const cainRef = useRef(null);
  const pendingFocus = useRef(null);
  const tabRefs = useRef(new Map());

  // Création
  const [newName, setNewName] = useState('');
  const [newClan, setNewClan] = useState('');
  const [newPotency, setNewPotency] = useState('1');
  const [creating, setCreating] = useState(false);

  const headers = useCallback((extra = {}) => ({
    ...extra,
    'X-Discord-User-ID': discordUser.id,
    'X-Discord-Guild-ID': guildId.toString(),
  }), [discordUser, guildId]);

  const fetchNpcs = useCallback(async () => {
    if (!discordUser || !guildId) return;
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/api/gm/npcs`, { headers: headers() });
      const data = await response.json();
      if (data.success) setNpcs(data.npcs || []);
      else setError(data.error);
    } catch (err) {
      setError(siteText('vampire.text.00004'));
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [discordUser, guildId, headers]);

  useEffect(() => { fetchNpcs(); }, [fetchNpcs]);

  // Après une suppression, le focus passe à la carte suivante (ou à la carte Caïn s'il n'en reste aucune).
  useEffect(() => {
    if (pendingFocus.current === null) return;
    const target = links.current.get(pendingFocus.current) || cainRef.current;
    pendingFocus.current = null;
    target?.focus();
  });

  const clans = useMemo(
    () => Object.entries(CLANS || {}).map(([key, clan]) => [key, displayText('vampire', clan.name)]),
    [],
  );
  const visible = useMemo(() => filterNpcs(npcs || [], filters, clanName), [npcs, filters]);
  const filtered = filters.query.trim() !== '' || filters.publication !== 'all' || filters.clan !== '';

  const handleCreateNpc = async event => {
    event.preventDefault();
    if (creating || !newName.trim() || !newClan) return;
    const potency = Math.min(10, Math.max(1, parseInt(newPotency, 10) || 1));
    setCreating(true);
    try {
      const response = await apiFetch(`${API_URL}/api/gm/npcs`, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name: newName.trim(), clan: newClan, blood_potency: potency, status: 'private' }),
      });
      const data = await response.json();
      if (!data.success) {
        setError(data.error || siteText('vampire.text.00005'));
        return;
      }
      setError(null);
      // La fiche du nouveau PNJ s'ouvre aussitôt (décision de Zaès) : sa fiche publique s'y rédige.
      onSelectNpc({
        id: String(data.npc_id), name: newName.trim(), clan: newClan, blood_potency: potency, status: 'private',
        description: '', image_url: '', disciplines: {}, rituals: [],
        camp: null, public_text: '', potency_hidden: 1, public_post_id: null, forum_post_id: null,
      }, { created: true });
    } catch (err) {
      setError(siteText('vampire.text.00005'));
      console.error(err);
    } finally {
      setCreating(false);
    }
  };

  const closeConfirm = () => {
    setConfirmId(null);
    setDeleteError(null);
  };

  const handleDeleteNpc = async npc => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await apiFetch(`${API_URL}/api/gm/npcs/${npc.id}`, { method: 'DELETE', headers: headers() });
      const data = await response.json();
      if (!data.success) {
        setDeleteError(`${siteText('vampire.text.00006')}${data.error ? ` : ${data.error}` : ''}`);
        return;
      }
      const index = visible.findIndex(n => n.id === npc.id);
      const next = visible[index + 1] || visible[index - 1] || null;
      pendingFocus.current = next ? next.id : '';
      setConfirmId(null);
      setNpcs(prev => (prev || []).filter(n => n.id !== npc.id));
      setAnnounce(siteText('vampire.text.03138', { v0: npc.name }));
    } catch (err) {
      console.error(err);
      setDeleteError(siteText('vampire.text.00006'));
    } finally {
      setDeleting(false);
    }
  };

  const changeFilters = patch => setFilters(prev => ({ ...prev, ...patch }));

  const selectTab = key => {
    setActiveTab(key);
    tabRefs.current.get(key)?.focus();
  };
  const onTabKeyDown = event => {
    const index = TABS.findIndex(([key]) => key === activeTab);
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    selectTab(TABS[(moves[event.key] + TABS.length) % TABS.length][0]);
  };

  const openCain = () => onSelectNpc({
    id: 'cain_legendary',
    name: siteText('vampire.text.00007'),
    clan: 'La Créature',
    blood_potency: 10,
    description: siteText('vampire.text.00008'),
    disciplines: {},
    rituals: [],
  });

  const cainCard = (
    <a ref={cainRef} className="cain-card" href="?npc_id=cain_legendary" onClick={e => openOnClick(e, openCain)}>
      <span className="cain-card__txt">
        <span className="cain-card__name"><SiteText contentKey="vampire.text.00007" /></span>
        <span className="cain-card__sub"><SiteText contentKey="vampire.text.00020" /></span>
      </span>
      <ArrowRight className="ic cain-card__go" aria-hidden="true" />
    </a>
  );

  const npcCard = npc => {
    const nameId = `${id}-npc-${npc.id}`;
    const confirming = confirmId === npc.id;
    const trashLabel = siteText('vampire.text.00022');
    return (
      <article key={npc.id} className={`npc${confirming ? ' is-confirm' : ''}`} aria-labelledby={nameId}>
        <div className="npc__row">
          <a className="npc__open" href={`?npc_id=${encodeURIComponent(npc.id)}`}
            ref={el => { if (el) links.current.set(npc.id, el); else links.current.delete(npc.id); }}
            onClick={e => openOnClick(e, () => onSelectNpc(npc))}>
            {npc.image_url
              ? <img className="npc__av" src={npc.image_url} alt="" />
              : <span className="npc__av" aria-hidden="true"><User className="ic" /></span>}
            <span className="npc__body">
              <span className="npc__name" id={nameId}>{npc.name}</span>
              <span className="npc__meta">
                <span className="nowrap">{clanName(npc.clan)}</span>
                <span className="sep" aria-hidden="true">·</span>
                <span className="nowrap">{`${siteText('vampire.text.00024').trim()} ${npc.blood_potency ?? 1}`}</span>
              </span>
              <span className="npc__marks">
                {npc.public_post_id
                  ? <span className="pubmark pubmark--on"><SiteText contentKey="vampire.npcPublic.published" /></span>
                  : <span className="pubmark"><SiteText contentKey="vampire.text.03137" /></span>}
                {npc.status === 'public' && (
                  <span className="npc__share"><Share2 className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.00021" /></span>
                )}
              </span>
              <span className="npc__desc">
                {npc.description || <em className="npc__none"><SiteText contentKey="vampire.text.00025" /></em>}
              </span>
            </span>
          </a>
          <div className="npc__side">
            <button type="button" className="iconbtn iconbtn--del" aria-label={`${trashLabel} : ${npc.name}`} title={trashLabel}
              aria-expanded={confirming}
              ref={el => { if (el) trashes.current.set(npc.id, el); else trashes.current.delete(npc.id); }}
              onClick={() => { setDeleteError(null); setConfirmId(confirming ? null : npc.id); }}>
              <Trash2 className="ic" aria-hidden="true" />
            </button>
          </div>
        </div>
        {confirming && (
          <InlineConfirm
            message={siteText('vampire.text.02553', { v0: npc.name })}
            confirmLabel={trashLabel}
            confirmIcon={<Trash2 className="ic" aria-hidden="true" />}
            onConfirm={() => handleDeleteNpc(npc)}
            onCancel={closeConfirm}
            returnFocusRef={{ get current() { return trashes.current.get(npc.id); } }}
            busy={deleting}
            error={deleteError}
          />
        )}
      </article>
    );
  };

  const tabId = key => `${id}-tab-${key}`;

  return (
    <div className="cain">
      <nav className="tabs tabs--gm" aria-label={siteText('vampire.text.00009')}>
        <div className="tabs__inner" role="tablist" onKeyDown={onTabKeyDown}>
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" className="tab" id={tabId(key)}
              aria-selected={activeTab === key} aria-controls={`${id}-panel`} tabIndex={activeTab === key ? 0 : -1}
              ref={el => { if (el) tabRefs.current.set(key, el); else tabRefs.current.delete(key); }}
              onClick={() => setActiveTab(key)}>
              <SiteText contentKey={label} />
            </button>
          ))}
        </div>
      </nav>

      <main className="content">
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={tabId(activeTab)}>
        <p className="lede"><SiteText contentKey="vampire.text.00010" /></p>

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

        {activeTab === 'list' && (
          <>
            <div className="search">
              <label className="sr-only" htmlFor={`${id}-q`}><SiteText contentKey="vampire.text.00015" /></label>
              <div className="search__field">
                <Search className="ic" aria-hidden="true" />
                <input id={`${id}-q`} className="input" type="search" placeholder={siteText('vampire.text.00015')}
                  value={filters.query} onChange={e => changeFilters({ query: e.target.value })} />
              </div>
              <button type="button" className={`iconbtn iconbtn--box${loading ? ' is-busy' : ''}`} aria-busy={loading || undefined}
                aria-label={siteText('vampire.text.00016')} title={siteText('vampire.text.00016')} onClick={fetchNpcs}>
                <RefreshCw className="ic" aria-hidden="true" />
              </button>
            </div>

            <NpcFilters value={filters} onChange={changeFilters} clans={clans} count={visible.length} />

            <div className="announce" role="status">
              {announce && (
                <div className="notice notice--done"><Check className="ic" aria-hidden="true" /><p>{announce}</p></div>
              )}
            </div>

            {npcs === null && loading && (
              <p className="loading"><span className="spinner" aria-hidden="true" /><SiteText contentKey="vampire.text.00017" /></p>
            )}
            {/* La carte Caïn est toujours là, même si la liste n'a pas pu être chargée. */}
            <div className="npcs">
              {cainCard}
              {visible.map(npcCard)}
            </div>
            {npcs !== null && (
              <>
                {npcs.length === 0 ? (
                  <div className="nolist">
                    <p className="nolist__t"><SiteText contentKey="vampire.text.00018" /></p>
                    <button type="button" className="btn btn--primary" onClick={() => setActiveTab('create')}>
                      <Plus className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.00019" />
                    </button>
                  </div>
                ) : visible.length === 0 && filtered && (
                  <div className="nolist">
                    <p className="nolist__t"><SiteText contentKey="vampire.text.03139" /></p>
                    <button type="button" className="btn btn--link btn--reset" onClick={() => setFilters(NO_FILTERS)}>
                      <X className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.03140" />
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'bonds' && <BloodBondsAdmin discordUser={discordUser} guildId={guildId} />}
        {activeTab === 'camps' && <CampsAdmin discordUser={discordUser} guildId={guildId} />}

        {activeTab === 'create' && (
          <form onSubmit={handleCreateNpc} className="panel cform" aria-labelledby={`${id}-create-t`} aria-busy={creating || undefined}>
            <h2 className="panel__title" id={`${id}-create-t`}><SiteText contentKey="vampire.text.00026" /></h2>
            <div className="cform__grid">
              <div className="field">
                <label htmlFor={`${id}-name`} className="is-req"><SiteText contentKey="vampire.text.00027" /></label>
                <input id={`${id}-name`} className="input" type="text" value={newName} required disabled={creating}
                  placeholder={siteText('vampire.text.00028')} onChange={e => setNewName(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor={`${id}-clan`} className="is-req"><SiteText contentKey="vampire.text.00029" /></label>
                <select id={`${id}-clan`} className="input select" value={newClan} required disabled={creating}
                  onChange={e => setNewClan(e.target.value)}>
                  <option value="">{siteText('vampire.text.00030')}</option>
                  {clans.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor={`${id}-potency`}><SiteText contentKey="vampire.text.00031" /></label>
                <input id={`${id}-potency`} className="input input--num" type="number" min="1" max="10" value={newPotency}
                  disabled={creating} onChange={e => setNewPotency(e.target.value)} />
              </div>
            </div>
            <div className="cform__foot">
              <p className="help cform__help"><Lock className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.03141" /></span></p>
              <div className="cform__actions">
                <button type="button" className="btn btn--outline" aria-disabled={creating || undefined}
                  onClick={() => { if (!creating) setActiveTab('list'); }}>
                  <SiteText contentKey="vampire.text.00032" />
                </button>
                <button type="submit" className="btn btn--primary" aria-disabled={creating || undefined} aria-busy={creating || undefined}>
                  {creating && <span className="spinner spinner--ivory" aria-hidden="true" />}<SiteText contentKey="vampire.text.00033" />
                </button>
              </div>
            </div>
          </form>
        )}
        </div>
      </main>

      <div className="sitetools">
        <div className="sitetools__in">
          <button type="button" className="btn btn--link btn--edit" onClick={() => openContentEditor()}>
            <Pencil className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.00011" />
          </button>
        </div>
      </div>
    </div>
  );
}
