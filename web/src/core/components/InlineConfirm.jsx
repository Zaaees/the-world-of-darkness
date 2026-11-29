import React, { useEffect, useId, useRef } from 'react';
import SiteText from '../content/SiteText';
import { useSiteContent } from '../content/store';

// Confirmation destructive en ligne (cain v3) : remplace window.confirm. Nomme l'objet et l'effet, focus sur « Annuler »
// à l'ouverture ; Échap et « Annuler » ferment et rendent le focus au déclencheur (returnFocusRef). Surface neutre,
// filet or : le rouge ne porte que le bouton de confirmation. L'erreur d'écriture s'affiche ici, sur place.
// busy : boutons indisponibles (aria-disabled, jamais disabled natif), le bouton de confirmation montre l'attente.
export default function InlineConfirm({
  message, help, object, confirmLabel, confirmIcon, onConfirm, onCancel, returnFocusRef, busy = false, error = null,
}) {
  useSiteContent();
  const id = useId();
  const cancelRef = useRef(null);

  useEffect(() => { cancelRef.current?.focus(); }, []);

  const close = () => {
    if (busy) return;
    onCancel();
    // Le déclencheur réapparaît au rendu suivant (il peut être masqué pendant la confirmation).
    setTimeout(() => returnFocusRef?.current?.focus(), 0);
    returnFocusRef?.current?.focus();
  };

  const onKeyDown = event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close();
  };

  return (
    <div className="confirm" role="alertdialog" aria-labelledby={`${id}-q`} aria-describedby={help ? `${id}-h` : undefined}
      onKeyDown={onKeyDown}>
      {object && <p className="confirm__obj">{object}</p>}
      <p className="confirm__q" id={`${id}-q`}>{message}</p>
      {help && <p className="help" id={`${id}-h`}>{help}</p>}
      {error && (
        <p className="confirm__err" role="alert">
          <span className="err-ic" aria-hidden="true">!</span>
          <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
          <span>{error}</span>
        </p>
      )}
      <div className="confirm__actions">
        <button ref={cancelRef} type="button" className="btn btn--outline" aria-disabled={busy || undefined} onClick={close}>
          <SiteText contentKey="vampire.text.00032" />
        </button>
        <button type="button" className="btn btn--danger" aria-disabled={busy || undefined} aria-busy={busy || undefined}
          onClick={() => { if (!busy) onConfirm(); }}>
          {busy ? <span className="spinner spinner--ivory" aria-hidden="true" /> : confirmIcon}
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
