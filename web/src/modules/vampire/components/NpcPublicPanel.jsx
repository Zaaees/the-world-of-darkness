import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Eye, EyeOff, Lock, Unlink, Users } from 'lucide-react';
import SiteText from '../../../core/content/SiteText';
import { displayText, siteText, useSiteContent } from '../../../core/content/store';
import { apiFetch } from '../../../core/api';
import { API_URL } from '../../../config';
import InlineConfirm from '../../../core/components/InlineConfirm';
import WriteStatus from '../../../core/components/WriteStatus';

const CAMPS = ['camarilla', 'anarch', 'neutre'];
const MAX_TEXT = 1900;

// Panneau MJ « Fiche publique » d'un PNJ (cain v3) : ce que voient les joueurs dans le forum commun des personnages.
// Un seul rouge par état : non publié → « Publier dans le forum » ; publié → « Enregistrer » (qui met aussi le post à jour),
// « Publier » masqué ; post supprimé à la main → « Republier dans le forum ». Publié et à jour : replié par défaut.
// forum_sync « missing » n'est pas retenu par le serveur : l'état reste affiché jusqu'à une republication réussie
// (ou un retrait), même si un enregistrement suivant répond « ok ». forumSync ({ status, at }) : même retour,
// venu de l'enregistrement de la fiche privée. Le brouillon est local ; onUpdated n'est appelé qu'après le serveur.
export default function NpcPublicPanel({ npc, discordUser, guildId, onUpdated, forumSync = null }) {
  useSiteContent();
  const id = useId();
  const published = Boolean(npc.public_post_id);
  const [camp, setCamp] = useState(npc.camp || '');
  const [text, setText] = useState(npc.public_text || '');
  // Cochée si la valeur vaut 1 / true, ou si elle est absente.
  const [hidden, setHidden] = useState(npc.potency_hidden == null ? true : Boolean(Number(npc.potency_hidden)));
  const [busy, setBusy] = useState(null); // 'save' | 'publish' | 'unpublish'
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null); // heure du dernier enregistrement réussi
  const [syncFailed, setSyncFailed] = useState(false);
  // Post du forum disparu : retenu jusqu'à une republication réussie (ou un retrait), quel que soit le forum_sync suivant.
  const [postGone, setPostGone] = useState(false);
  // Dernier forumSync (venu de la fiche privée) déjà pris en compte : chaque nouveau retour est appliqué une fois,
  // pendant le rendu (ajustement d'état sur changement de prop, sans effet).
  const [seenSync, setSeenSync] = useState(null);
  if (forumSync && forumSync !== seenSync) {
    setSeenSync(forumSync);
    if (forumSync.status === 'missing') setPostGone(true);
    setSyncFailed(forumSync.status === 'failed');
  }
  const [folded, setFolded] = useState(() => published && forumSync?.status !== 'missing');
  const [confirming, setConfirming] = useState(false);
  const [unpublishError, setUnpublishError] = useState(null);
  const unpublishRef = useRef(null);
  const primaryRef = useRef(null);
  const pendingFocus = useRef(false);

  const missing = published && (postGone || (forumSync?.status === 'missing' && forumSync !== seenSync));
  // Un avertissement (post disparu, ou post non mis à jour) déplie la fiche pour être vu.
  const isFolded = folded && published && !missing && !syncFailed;
  const empty = !text.trim();

  // Après un retrait, le focus passe à « Publier dans le forum ».
  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    primaryRef.current?.focus();
  });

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

  const fields = () => ({ camp: camp || null, public_text: text, potency_hidden: hidden ? 1 : 0 });

  const save = async () => {
    if (busy || (published && empty)) return;
    setBusy('save');
    setError(null);
    try {
      const sent = fields();
      const body = await call('', 'PUT', sent);
      onUpdated(sent);
      setSaved(new Date());
      setSyncFailed(body.forum_sync === 'failed');
      if (body.forum_sync === 'missing') setPostGone(true);
    } catch (err) {
      console.error(err);
      setSaved(null);
      setError(err.message || siteText('vampire.npcPublic.error'));
    } finally {
      setBusy(null);
    }
  };

  // Un seul POST : le serveur enregistre les trois champs puis publie (ou recrée un post disparu) une fois.
  const publish = async () => {
    if (busy || empty) return;
    setBusy('publish');
    setError(null);
    try {
      const sent = fields();
      const body = await call('/public', 'POST', sent);
      onUpdated({ ...sent, public_post_id: String(body.public_post_id) });
      setPostGone(false);
      setSyncFailed(false);
      setSaved(null);
    } catch (err) {
      console.error(err);
      setError(err.message || siteText('vampire.npcPublic.error'));
    } finally {
      setBusy(null);
    }
  };

  const unpublish = async () => {
    if (busy) return;
    setBusy('unpublish');
    setUnpublishError(null);
    try {
      await call('/public', 'DELETE');
      setConfirming(false);
      setPostGone(false);
      setSyncFailed(false);
      setSaved(null);
      pendingFocus.current = true;
      onUpdated({ public_post_id: null });
    } catch (err) {
      console.error(err);
      setUnpublishError(err.message || siteText('vampire.npcPublic.error'));
    } finally {
      setBusy(null);
    }
  };

  const spinner = <span className="spinner spinner--ivory" aria-hidden="true" />;
  const publishLabel = missing ? 'vampire.text.03164' : 'vampire.npcPublic.publish';
  const publishButton = (
    <button ref={primaryRef} type="button" className="btn btn--primary" onClick={publish}
      aria-disabled={Boolean(busy) || empty || undefined} aria-busy={busy === 'publish' || undefined}
      aria-describedby={empty ? `${id}-why-pub` : undefined}>
      {busy === 'publish' ? <>{spinner}<SiteText contentKey="vampire.text.03165" /></> : <SiteText contentKey={publishLabel} />}
    </button>
  );
  const saveBlocked = published && empty;
  const saveButton = (
    <button type="button" className={`btn ${published && !missing ? 'btn--primary' : 'btn--outline'}`} onClick={save}
      aria-disabled={Boolean(busy) || saveBlocked || undefined} aria-busy={busy === 'save' || undefined}
      aria-describedby={saveBlocked ? `${id}-why-save` : undefined}>
      {busy === 'save' ? <>{spinner}<SiteText contentKey="vampire.text.01578" /></> : <SiteText contentKey="vampire.npcPublic.save" />}
    </button>
  );

  let mark = <span className="pubmark"><SiteText contentKey="vampire.text.03137" /></span>;
  if (missing) mark = <span className="pubmark pubmark--gone"><SiteText contentKey="vampire.text.03163" /></span>;
  else if (published) mark = <span className="pubmark pubmark--on"><SiteText contentKey="vampire.npcPublic.published" /></span>;

  return (
    <section className={`pub${isFolded ? ' is-folded' : ''}${confirming ? ' is-confirming' : ''}`} aria-labelledby={`${id}-t`}>
      <div className="pub__head">
        <div>
          <p className="pub__kicker"><Users className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.03154" /></p>
          <h2 className="pub__title" id={`${id}-t`}><SiteText contentKey="vampire.npcPublic.title" /></h2>
        </div>
        {mark}
      </div>

      {published && !missing && (
        <div className="pub__fold">
          {isFolded && text.trim() && <p className="pub__peek">{text}</p>}
          <button type="button" className="btn btn--outline pub__toggle" aria-expanded={!isFolded} aria-controls={`${id}-body`}
            onClick={() => setFolded(!isFolded)}>
            <ChevronDown className="ic" aria-hidden="true" />
            <SiteText contentKey={isFolded ? 'vampire.text.03152' : 'vampire.text.03153'} />
          </button>
        </div>
      )}

      {isFolded ? <div id={`${id}-body`} hidden /> : (
        <div className="pub__body" id={`${id}-body`}>
          <p className="pub__help"><SiteText contentKey="vampire.npcPublic.help" /></p>

          {error && (
            <p className="alert" role="alert">
              <span className="err-ic" aria-hidden="true">!</span>
              <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
              <span className="alert__msg">{displayText('vampire', error)}</span>
            </p>
          )}
          {missing && (
            <div className="notice" role="status"><AlertTriangle className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.03162" /></p></div>
          )}
          {!missing && syncFailed && (
            <div className="notice" role="status"><AlertTriangle className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.03161" /></p></div>
          )}

          <div className="pub__grid">
            <div className="field pub__text">
              <div className="field__row">
                <label htmlFor={`${id}-text`}><SiteText contentKey="vampire.npcPublic.text" /></label>
                <span className="count"><b>{text.length}</b>/{MAX_TEXT}</span>
              </div>
              <textarea id={`${id}-text`} className="input textarea" value={text} maxLength={MAX_TEXT} rows={7}
                disabled={Boolean(busy)} onChange={e => setText(e.target.value)} />
            </div>

            <div className="pub__side">
              <div className="field">
                <label htmlFor={`${id}-camp`}><SiteText contentKey="vampire.npcPublic.camp" /></label>
                <select id={`${id}-camp`} className="input select" value={camp} disabled={Boolean(busy)} onChange={e => setCamp(e.target.value)}>
                  <option value="">{siteText('vampire.camps.none')}</option>
                  {CAMPS.map(key => <option key={key} value={key}>{siteText(`vampire.camps.${key}`)}</option>)}
                </select>
              </div>

              <div className="toggle">
                <input id={`${id}-hidden`} type="checkbox" className="toggle__input" checked={hidden} disabled={Boolean(busy)}
                  aria-describedby={`${id}-hh`} onChange={e => setHidden(e.target.checked)} />
                <label htmlFor={`${id}-hidden`} className="toggle__row">
                  <span className="toggle__box" aria-hidden="true"><Check className="ic" /></span>
                  <span className="toggle__lbl">
                    {hidden ? <EyeOff className="ic" aria-hidden="true" /> : <Eye className="ic" aria-hidden="true" />}
                    <SiteText contentKey="vampire.npcPublic.hidden" />
                  </span>
                </label>
                <span className="toggle__help" id={`${id}-hh`} aria-live="polite">
                  <SiteText contentKey={hidden ? 'vampire.text.03150' : 'vampire.text.03151'} />
                </span>
              </div>

              <div className="pub__acts">
                {(!published || missing) && publishButton}
                {saveButton}
              </div>
              {empty && (!published || missing) && (
                <p className="why" id={`${id}-why-pub`}><Lock className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.03159" /></span></p>
              )}
              {saveBlocked && (
                <p className="why" id={`${id}-why-save`}><Lock className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.03160" /></span></p>
              )}
              {published && !missing && !saveBlocked && (
                <p className="why why--info"><SiteText contentKey="vampire.text.03148" /></p>
              )}
              {saved && <WriteStatus state="saved" savedAt={saved} />}
            </div>
          </div>

          {published && !missing && (
            <div className="pub__danger">
              {!confirming && (
                <button ref={unpublishRef} type="button" className="btn btn--alert" aria-expanded={false}
                  aria-disabled={Boolean(busy) || undefined}
                  onClick={() => { if (!busy) { setUnpublishError(null); setConfirming(true); } }}>
                  <Unlink className="ic" aria-hidden="true" /><SiteText contentKey="vampire.npcPublic.unpublish" />
                </button>
              )}
              {confirming && (
                <InlineConfirm
                  message={siteText('vampire.npcPublic.confirmUnpublish', { v0: npc.name })}
                  help={siteText('vampire.text.03149')}
                  confirmLabel={siteText('vampire.npcPublic.unpublish')}
                  confirmIcon={<Unlink className="ic" aria-hidden="true" />}
                  onConfirm={unpublish}
                  onCancel={() => { setConfirming(false); setUnpublishError(null); }}
                  returnFocusRef={unpublishRef}
                  busy={busy === 'unpublish'}
                  error={unpublishError}
                />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
