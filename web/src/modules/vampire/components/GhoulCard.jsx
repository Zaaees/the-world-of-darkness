import React, { useEffect, useId, useRef, useState } from 'react';
import { Pencil, Save, Unlink } from 'lucide-react';
import CatalogText from '../../../core/content/CatalogText';
import SiteText from '../../../core/content/SiteText';
import { siteText, useSiteContent } from '../../../core/content/store';

// Carte d'une goule (liens v5) : lecture, édition en ligne, libération confirmée sur la carte (texte 02562),
// à la place de window.confirm().
export default function GhoulCard({ ghoul, isEditing, onEdit, onSave, onCancel, onRelease }) {
  useSiteContent();
  const [edited, setEdited] = useState(ghoul);
  const [confirming, setConfirming] = useState(false);
  const titleId = useId();
  const fieldId = useId();
  const cancelRef = useRef(null);
  const releaseRef = useRef(null);
  const wasConfirming = useRef(false);
  const isMind = ghoul.type === 'mind';

  useEffect(() => { setEdited(ghoul); }, [ghoul]);
  // Ouverture de la confirmation : focus sur « Annuler » ; fermeture : retour sur « Libérer ».
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
    else if (wasConfirming.current) releaseRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  const kind = isMind && <p className="ghoul__kind"><SiteText contentKey="vampire.text.01287" /></p>;

  if (isEditing) {
    const field = (name, labelKey, rows) => (
      <div className="field">
        <label htmlFor={`${fieldId}-${name}`}><SiteText contentKey={labelKey} /></label>
        {rows ? (
          <textarea id={`${fieldId}-${name}`} className="input" rows={rows} value={edited[name] || ''}
            onChange={e => setEdited({ ...edited, [name]: e.target.value })} />
        ) : (
          <input id={`${fieldId}-${name}`} className="input" type="text" value={edited[name] || ''}
            onChange={e => setEdited({ ...edited, [name]: e.target.value })} />
        )}
      </div>
    );
    return (
      <article className={`ghoul ghoul--edit${isMind ? ' ghoul--mind' : ''}`} aria-labelledby={titleId}>
        {kind}
        <h3 className="sr-only" id={titleId}>{ghoul.name}</h3>
        {field('name', 'vampire.text.01308')}
        {field('role', 'vampire.text.01292')}
        {field('description', 'vampire.text.01294', 3)}
        {field('notes', 'vampire.text.01309', 2)}
        <div className="ghoul__foot">
          <button type="button" className="btn btn--gold" onClick={() => onSave(edited)}>
            <Save className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01310" />
          </button>
          <button type="button" className="btn btn--outline" onClick={onCancel}><SiteText contentKey="vampire.text.01298" /></button>
        </div>
      </article>
    );
  }

  return (
    <article className={`ghoul${isMind ? ' ghoul--mind' : ''}${confirming ? ' is-confirm' : ''}`} aria-labelledby={titleId}>
      {kind}
      <header className="ghoul__head">
        <h3 className="ghoul__name" id={titleId}>{ghoul.name}</h3>
        {ghoul.role && <p className="ghoul__role">{ghoul.role}</p>}
      </header>
      {ghoul.description && <p className="ghoul__desc">{ghoul.description}</p>}
      <p className={`ghoul__bond${isMind ? ' ghoul__bond--mind' : ''}`}>
        {isMind
          ? <span className="dash" aria-hidden="true" />
          : <span className="smarks smarks--sm" aria-hidden="true"><i className="on" /><i className="on" /><i className="on" /></span>}
        <SiteText contentKey={isMind ? 'vampire.bonds.ghoulMind' : 'vampire.bonds.ghoulBound'} />
      </p>
      <p className="ghoul__meta">
        {!isMind && ghoul.discipline_name && ghoul.discipline_power && (
          <span className="ghoul__disc">
            <b><CatalogText scope="vampire" value={ghoul.discipline_name} /></b>
            <span className="sep" aria-hidden="true">·</span>
            <CatalogText scope="vampire" value={ghoul.discipline_power} />
          </span>
        )}
        {isMind && <span className="ghoul__disc ghoul__disc--none"><SiteText contentKey="vampire.text.01313" /></span>}
        <span className="ghoul__status capitalize"><span className="lz" aria-hidden="true" />{ghoul.status || siteText('vampire.text.01314')}</span>
      </p>
      {ghoul.notes && <p className="ghoul__notes">{ghoul.notes}</p>}
      {confirming ? (
        <div className="release" role="group" aria-labelledby={`${titleId}-q`}>
          <p className="release__q" id={`${titleId}-q`}><SiteText contentKey="vampire.text.02562" /></p>
          <div className="release__actions">
            <button type="button" ref={cancelRef} className="btn btn--outline" onClick={() => setConfirming(false)}>
              <SiteText contentKey="vampire.text.01298" />
            </button>
            <button type="button" className="btn btn--release" onClick={() => onRelease(ghoul.id)}>
              <Unlink className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01312" />
            </button>
          </div>
        </div>
      ) : (
        <div className="ghoul__foot">
          <button type="button" className="btn btn--outline btn--sm" aria-label={`${siteText('vampire.text.01311')} ${ghoul.name}`} onClick={() => onEdit(ghoul)}>
            <Pencil className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.01311" /></span>
          </button>
          <button type="button" ref={releaseRef} className="btn btn--link btn--free" aria-label={`${siteText('vampire.text.01312')} ${ghoul.name}`} onClick={() => setConfirming(true)}>
            <Unlink className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.01312" /></span>
          </button>
        </div>
      )}
    </article>
  );
}
