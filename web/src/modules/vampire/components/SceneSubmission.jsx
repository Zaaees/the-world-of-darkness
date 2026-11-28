import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import { useEffect, useId, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';

// Fenêtre « Soumettre » (vitae v7) : rappel de l'action, aide sur le lien de scène par appareil,
// « Envoyer au MJ » seul bouton rouge. Échap, piège de tabulation et retour du focus conservés.
// Pendant l'envoi, les boutons passent en aria-disabled (jamais disabled natif) et ignorent les clics.
export default function SceneSubmission({ action, onClose, onSubmit }) {
  useSiteContent();
  const dialog = useRef(null);
  const titleId = useId();
  const helpId = useId();
  const [values, setValues] = useState({ sceneLink: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector('input')?.focus();
    return () => previous?.focus();
  }, []);
  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try { await onSubmit(values); onClose(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  const close = () => { if (!busy) onClose(); };
  const keys = e => {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll('input,textarea,button')];
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const unavailable = busy ? 'true' : undefined;
  return <div className="overlay">
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={keys} className="dialog">
      <button type="button" className="dialog__x" aria-label={siteText("vampire.text.01248")} aria-disabled={unavailable} onClick={close}>
        <X className="ic" aria-hidden="true" />
      </button>
      <p className="caps"><SiteText contentKey="vampire.text.01472" /></p>
      <h2 id={titleId} className="dialog__title"><CatalogText scope={"vampire"} value={action.name} /></h2>
      {(action.points > 0 || action.description) && <div className="recap">
        {action.points > 0 && <span className="act__pts">+{action.points}</span>}
        {action.description && <p><CatalogText scope={"vampire"} value={action.description} /></p>}
      </div>}
      <form onSubmit={submit} className="dialog__form">
        <div className={`field${error ? ' field--error' : ''}`}>
          <label htmlFor="scene-sceneLink"><CatalogText scope="vampire" value="Lien de la scène Discord" /></label>
          <input id="scene-sceneLink" className="input" type="url" required value={values.sceneLink}
            aria-describedby={helpId} aria-invalid={error ? 'true' : undefined}
            onChange={e => setValues({ sceneLink: e.target.value })} />
          <p className="help" id={helpId}>
            <span className="help--pc"><SiteText contentKey="vampire.text.03082" /></span>
            <span className="help--touch"><SiteText contentKey="vampire.text.03083" /></span>
            {' '}<SiteText contentKey="vampire.text.03084" />
          </p>
        </div>
        {error && <p className="alert" role="alert">
          <span className="err-ic" aria-hidden="true">!</span>
          <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
          <CatalogText scope={"vampire"} value={error} />
        </p>}
        <div className="dialog__actions">
          <button type="button" className="btn btn--outline" aria-disabled={unavailable} onClick={close}><SiteText contentKey="vampire.text.01474" /></button>
          <button type="submit" className="btn btn--primary" aria-disabled={unavailable} aria-busy={unavailable}>
            {busy ? <span className="spinner spinner--ivory" aria-hidden="true" /> : <Send className="ic" aria-hidden="true" />}
            {busy ? siteText("vampire.text.01475") : siteText("vampire.text.01476")}
          </button>
        </div>
      </form>
    </section>
  </div>;
}
