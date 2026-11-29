import React from 'react';
import { Check } from 'lucide-react';
import SiteText from '../content/SiteText';
import { siteText, useSiteContent } from '../content/store';

const pad = n => String(n).padStart(2, '0');
const timeOf = date => (date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : '');
const NBSP = String.fromCharCode(160);

// Accusé d'une écriture en place (cain v3 : stade, camp, Enregistrer) :
// idle → rien ; saving → « Sauvegarde en cours... » (01578) ; saved → « Sauvegardé à HH:MM » (01579, heure après une espace insécable) ;
// error → libellé « Erreur » + message (children s'ajoute après, ex. « « Stade 2 » rétabli. »).
export default function WriteStatus({ state = 'idle', savedAt = null, message = null, children = null }) {
  useSiteContent();
  if (state === 'saving') {
    return (
      <span className="ack ack--busy" role="status">
        <span className="spinner spinner--sm" aria-hidden="true" /><SiteText contentKey="vampire.text.01578" />
      </span>
    );
  }
  if (state === 'saved') {
    return (
      <span className="ack ack--ok" role="status">
        <Check className="ic" aria-hidden="true" />{`${siteText('vampire.text.01579').trim()}${NBSP}${timeOf(savedAt)}`}
      </span>
    );
  }
  if (state === 'error') {
    return (
      <span className="ack ack--err" role="alert">
        <span className="err-ic" aria-hidden="true">!</span>
        <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
        <span>{message}{children}</span>
      </span>
    );
  }
  return null;
}
