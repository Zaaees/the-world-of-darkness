import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Check, Plus, Trash2, Unlink } from 'lucide-react';
import { displayText, siteText, useSiteContent } from '../content/store';
import SiteText from '../content/SiteText';
import { apiFetch } from '../api';
import { API_URL } from '../../config';
import InlineConfirm from './InlineConfirm';
import WriteStatus from './WriteStatus';

const STAGES = [1, 2, 3];
const RANKS = [1, 2, 3, 4, 5];

// Marques de stade (langage de liens v5) : 1 à 3, le stade 3 plus lourd.
const stageMarks = stage => (
    <span className={`smarks${stage === 3 ? ' smarks--3' : ''}`} aria-hidden="true">
      {STAGES.map(s => <i key={s} className={s <= stage ? 'on' : undefined} />)}
    </span>
);

// Liens de sang (CAIN, cain v3) : liste et formulaire côte à côte (desktop). Le stade s'écrit en place, avec accusé ;
// en échec, le select revient à l'ancien stade et le message s'affiche sur la ligne, sans recharger la liste.
// « Effacer » passe par une confirmation en ligne ; après coup, une annonce et le focus sur le lien suivant.
export default function BloodBondsAdmin({ discordUser, guildId }) {
  useSiteContent();
  const id = useId();
  const [data, setData] = useState({ bonds: [], vampires: [], npcs: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [thrallId, setThrallId] = useState('');
  const [mode, setMode] = useState('registry'); // 'registry' | 'free'
  const [npcId, setNpcId] = useState('');
  const [npcName, setNpcName] = useState('');
  const [potency, setPotency] = useState(1);
  const [stage, setStage] = useState(1);
  // Accusés d'écriture du stade, par lien : { state, savedAt, message, detail, restored }
  const [writes, setWrites] = useState({});
  const [confirmId, setConfirmId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [announce, setAnnounce] = useState(null);
  const delButtons = useRef(new Map());
  const listRef = useRef(null);
  const pendingFocus = useRef(null);

  const headers = useCallback((extra = {}) => ({
    ...extra,
    'X-Discord-User-ID': discordUser.id,
    'X-Discord-Guild-ID': guildId.toString(),
  }), [discordUser, guildId]);

  const load = useCallback(async () => {
    if (!discordUser || !guildId) return;
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/api/gm/bonds`, { headers: headers() });
      const body = await response.json();
      if (body.success) {
        setData({ bonds: body.bonds || [], vampires: body.vampires || [], npcs: body.npcs || [] });
      } else {
        setError(body.error);
      }
    } catch (err) {
      console.error(err);
      setError(siteText('vampire.bonds.admin.loadError'));
    } finally {
      setLoading(false);
    }
  }, [discordUser, guildId, headers]);

  useEffect(() => { load(); }, [load]);

  // Après un effacement : focus sur « Effacer » du lien suivant, ou sur la liste s'il n'en reste aucun.
  useEffect(() => {
    if (pendingFocus.current === null) return;
    const target = delButtons.current.get(pendingFocus.current) || listRef.current;
    pendingFocus.current = null;
    target?.focus();
  });

  // Appelle l'API ; renvoie le corps, ou lève une erreur portant le message du serveur.
  const call = async (path, method, payload) => {
    const response = await apiFetch(`${API_URL}/api/gm/bonds${path}`, {
      method,
      headers: headers(payload ? { 'Content-Type': 'application/json' } : {}),
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const body = await response.json();
    if (!body.success) {
      const failure = new Error(body.error || '');
      failure.server = true;
      throw failure;
    }
    return body;
  };

  const patchBond = (bondId, fields) => setData(prev => ({
    ...prev, bonds: prev.bonds.map(b => (b.id === bondId ? { ...b, ...fields } : b)),
  }));
  const setWrite = (bondId, write) => setWrites(prev => ({ ...prev, [bondId]: write }));

  const changeStage = async (bond, value) => {
    const previous = bond.stage;
    patchBond(bond.id, { stage: value });
    setWrite(bond.id, { state: 'saving' });
    try {
      const body = await call(`/${bond.id}`, 'PUT', { stage: value });
      if (body.bond) patchBond(bond.id, body.bond);
      setWrite(bond.id, { state: 'saved', savedAt: new Date() });
    } catch (err) {
      console.error(err);
      patchBond(bond.id, { stage: previous });
      setWrite(bond.id, {
        state: 'error',
        detail: err.server && err.message ? err.message : null,
        restored: siteText('vampire.bonds.stage', { v0: previous }),
      });
    }
  };

  const deleteBond = async bond => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await call(`/${bond.id}`, 'DELETE');
      const index = data.bonds.findIndex(b => b.id === bond.id);
      const next = data.bonds[index + 1] || data.bonds[index - 1] || null;
      pendingFocus.current = next ? next.id : '';
      setConfirmId(null);
      setData(prev => ({ ...prev, bonds: prev.bonds.filter(b => b.id !== bond.id) }));
      setAnnounce(siteText('vampire.text.03145', { v0: `${bond.thrall_name} → ${bond.regnant_name}` }));
    } catch (err) {
      console.error(err);
      setDeleteError(siteText('vampire.text.03158'));
    } finally {
      setDeleting(false);
    }
  };

  const handleCreate = async e => {
    e.preventDefault();
    if (saving || !thrallId) return;
    const payload = mode === 'registry'
      ? { thrallId, npcId, stage }
      : { thrallId, npcName: npcName.trim(), potency, stage };
    if (mode === 'registry' ? !npcId : !payload.npcName) return;
    setSaving(true);
    try {
      await call('', 'POST', payload);
      setError(null);
      setNpcId('');
      setNpcName('');
      await load();
    } catch (err) {
      console.error(err);
      setError(err.server && err.message ? err.message : siteText('vampire.bonds.admin.loadError'));
    } finally {
      setSaving(false);
    }
  };

  const stageOptions = STAGES.map(s => (
    <option key={s} value={s}>{siteText('vampire.bonds.stage', { v0: s })}</option>
  ));

  return (
    <div className="bgrid">
      <section className="bgrid__list" aria-label={siteText('vampire.bonds.admin.tab')} ref={listRef} tabIndex={-1}>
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
        <p className="colhead">
          <span><SiteText contentKey="vampire.text.03143" /></span>
          <span><SiteText contentKey="vampire.bonds.admin.stageLabel" /></span>
        </p>
        <div className="announce" role="status">
          {announce && <div className="notice notice--done"><Check className="ic" aria-hidden="true" /><p>{announce}</p></div>}
        </div>

        {data.bonds.length === 0 ? (
          loading
            ? <p className="loading"><span className="spinner" aria-hidden="true" /><SiteText contentKey="vampire.bonds.loading" /></p>
            : <p className="empty__line"><SiteText contentKey="vampire.bonds.admin.empty" /></p>
        ) : (
          <ul className="bonds">
            {data.bonds.map(bond => {
              const confirming = confirmId === bond.id;
              const write = writes[bond.id] || { state: 'idle' };
              const kind = bond.regnant_kind === 'npc'
                ? <SiteText contentKey="vampire.bonds.npc" />
                : <SiteText contentKey="vampire.bonds.admin.player" />;
              return (
                <li key={bond.id} className={`bond bond--s${bond.stage}${confirming ? ' is-confirm' : ''}`}>
                  <div className="bond__who">
                    <p className="bond__names">
                      <span className="nowrap">{bond.thrall_name}</span>
                      <span className="bond__arrow"><ArrowRight className="ic" aria-hidden="true" /><span className="sr-only">→</span></span>
                      <span className="nowrap">{bond.regnant_name}</span>
                    </p>
                    <p className="bond__meta">
                      <span>{kind}</span><span className="sep" aria-hidden="true">·</span>
                      <span>{siteText('vampire.bonds.admin.rank', { v0: bond.defy_cost })}</span>
                    </p>
                  </div>
                  <div className="bond__stage">
                    {stageMarks(bond.stage)}
                    <label htmlFor={`bond-stage-${bond.id}`} className="sr-only"><SiteText contentKey="vampire.bonds.admin.stageLabel" /></label>
                    <select
                      id={`bond-stage-${bond.id}`}
                      className="input select select--stage"
                      value={bond.stage}
                      aria-disabled={write.state === 'saving' || undefined}
                      aria-busy={write.state === 'saving' || undefined}
                      onChange={e => { if (write.state !== 'saving') changeStage(bond, parseInt(e.target.value, 10)); }}
                    >
                      {stageOptions}
                    </select>
                  </div>
                  <div className="bond__del">
                    <button
                      type="button"
                      className="btn btn--link btn--del"
                      aria-expanded={confirming}
                      ref={el => { if (el) delButtons.current.set(bond.id, el); else delButtons.current.delete(bond.id); }}
                      onClick={() => { setDeleteError(null); setConfirmId(confirming ? null : bond.id); }}
                    >
                      <Trash2 className="ic" aria-hidden="true" /><SiteText contentKey="vampire.bonds.admin.delete" />
                    </button>
                  </div>
                  {write.state !== 'idle' && (
                    <div className="bond__ack">
                      <WriteStatus state={write.state} savedAt={write.savedAt} message={siteText('vampire.text.03156')}>
                        {write.detail && ` ${write.detail}`}
                        {write.restored && ` ${siteText('vampire.text.03157', { v0: write.restored })}`}
                      </WriteStatus>
                    </div>
                  )}
                  {confirming && (
                    <InlineConfirm
                      object={<>
                        <span className="nowrap">{bond.thrall_name}</span> <ArrowRight className="ic" aria-hidden="true" /> <span className="nowrap">{bond.regnant_name}</span>
                        <span className="sep" aria-hidden="true">·</span>{stageMarks(bond.stage)}
                        <span>{siteText('vampire.bonds.stage', { v0: bond.stage })}</span>
                      </>}
                      message={siteText('vampire.bonds.admin.confirmDelete')}
                      help={siteText('vampire.text.03144')}
                      confirmLabel={siteText('vampire.bonds.admin.delete')}
                      confirmIcon={<Unlink className="ic" aria-hidden="true" />}
                      onConfirm={() => deleteBond(bond)}
                      onCancel={() => { setConfirmId(null); setDeleteError(null); }}
                      returnFocusRef={{ get current() { return delButtons.current.get(bond.id); } }}
                      busy={deleting}
                      error={deleteError}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside className="bgrid__form">
        <form onSubmit={handleCreate} className="panel bform" aria-labelledby={`${id}-form-t`}>
          <h2 className="panel__title" id={`${id}-form-t`}><SiteText contentKey="vampire.bonds.admin.formTitle" /></h2>
          <div className="field">
            <label htmlFor="bond-thrall" className="is-req"><SiteText contentKey="vampire.bonds.admin.thrall" /></label>
            <select id="bond-thrall" className="input select" value={thrallId} onChange={e => setThrallId(e.target.value)} required>
              <option value="">{siteText('vampire.bonds.admin.choose')}</option>
              {data.vampires.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>

          <fieldset className="seg">
            <legend className="sr-only"><SiteText contentKey="vampire.text.03146" /></legend>
            <label className="seg__opt">
              <input type="radio" name={`${id}-mode`} checked={mode === 'registry'} onChange={() => setMode('registry')} />
              <span><SiteText contentKey="vampire.bonds.admin.fromRegistry" /></span>
            </label>
            <label className="seg__opt">
              <input type="radio" name={`${id}-mode`} checked={mode === 'free'} onChange={() => setMode('free')} />
              <span><SiteText contentKey="vampire.bonds.admin.freeName" /></span>
            </label>
          </fieldset>

          {mode === 'registry' ? (
            <div className="field">
              <select aria-label={siteText('vampire.bonds.admin.fromRegistry')} className="input select" value={npcId} onChange={e => setNpcId(e.target.value)} required>
                <option value="">{siteText('vampire.bonds.admin.choose')}</option>
                {data.npcs.map(n => (
                  <option key={n.id} value={n.id}>{`${n.name} (${siteText('vampire.bonds.admin.rank', { v0: n.blood_potency })})`}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="bform__free">
              <div className="field">
                <label htmlFor="bond-npc-name"><SiteText contentKey="vampire.bonds.admin.npcName" /></label>
                <input id="bond-npc-name" className="input" type="text" value={npcName} onChange={e => setNpcName(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="bond-potency"><SiteText contentKey="vampire.bonds.admin.potency" /></label>
                <select id="bond-potency" className="input select" value={potency} onChange={e => setPotency(parseInt(e.target.value, 10))}>
                  {RANKS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="bond-new-stage"><SiteText contentKey="vampire.bonds.admin.stageLabel" /></label>
            <select id="bond-new-stage" className="input select" value={stage} onChange={e => setStage(parseInt(e.target.value, 10))}>
              {stageOptions}
            </select>
          </div>

          <button type="submit" className="btn btn--primary" aria-disabled={saving || undefined} aria-busy={saving || undefined}>
            {saving ? <span className="spinner spinner--ivory" aria-hidden="true" /> : <Plus className="ic" aria-hidden="true" />}
            <SiteText contentKey="vampire.bonds.admin.submit" />
          </button>
        </form>
      </aside>
    </div>
  );
}
