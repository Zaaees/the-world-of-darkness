import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Lock, Users } from 'lucide-react';
import CatalogText from '../../../core/content/CatalogText';
import SiteText from '../../../core/content/SiteText';
import { siteText, useSiteContent } from '../../../core/content/store';
import { apiFetch } from '../../../core/api';
import { API_URL } from '../../../config';
import { thirstFromVitae } from '../lib/thirst';

const PIPS = [0, 1, 2, 3, 4];

// Stade du lien : marques or de 1 à 3, le stade 3 plus lourd (liens v5). Le texte « Stade n » reste lu.
function renderStage(stage) {
  return (
    <span className={`stage${stage === 3 ? ' stage--3' : ''}`}>
      <span className="smarks" aria-hidden="true">{[1, 2, 3].map(n => <i key={n} className={n <= stage ? 'on' : undefined} />)}</span>
      <span>{siteText('vampire.bonds.stage', { v0: stage })}</span>
    </span>
  );
}

// Rendu d'une ligne (fonction simple, pas un composant : un composant par fichier).
// potency : Puissance du régnant, affichée sous son nom (PNJ, ou lien au stade 3 dont le défi coûte cette Puissance).
function renderBond(bond, name, npc, potency, details) {
  return (
    <li key={bond.id} className={`bond bond--${bond.stage}`}>
      <div className="bond__top">
        <span className="bond__name">
          {name}
          {(npc || potency != null) && (
            <span className="npc nowrap">
              {npc && <><SiteText contentKey="vampire.bonds.npc" />{potency != null && <span className="sep" aria-hidden="true">·</span>}</>}
              {potency != null && <span>{siteText('vampire.bonds.admin.rank', { v0: potency })}</span>}
            </span>
          )}
        </span>
        {renderStage(bond.stage)}
      </div>
      {details}
    </li>
  );
}

// Aperçu d'un défi (« Vitae 10 → 6 · Soif 2 → 3 ») : le coût est la Puissance du régnant (defy_cost du serveur).
function renderDefy(bond, vitae, maxVitae) {
  const cost = bond.defy_cost;
  const knowsVitae = vitae !== null && maxVitae !== null && typeof cost === 'number';
  const canPay = knowsVitae && vitae >= cost;
  const after = canPay ? vitae - cost : null;
  const thirstNow = knowsVitae ? thirstFromVitae(vitae, maxVitae) : null;
  const thirstAfter = canPay ? thirstFromVitae(after, maxVitae) : null;
  return (
    <div className="defy">
      <p className="defy__rule">{siteText('vampire.bonds.defy', { v0: bond.regnant_name, v1: cost })}</p>
      {canPay && (
        <div className="conseq">
          <p className="conseq__line">
            <span className="conseq__k"><SiteText contentKey="vampire.text.03114" /></span>{' '}
            <span className="sr-only">{siteText('vampire.text.03040', { v1: vitae, v2: after, v3: thirstNow, v4: thirstAfter })}</span>
            <span className="nowrap" aria-hidden="true">
              {siteText('vampire.text.01593')} <b>{vitae}</b> <ArrowRight className="ic" /> <b>{after}</b> / {maxVitae}
            </span>
            <span className="nowrap" aria-hidden="true">
              <span className="sep">·</span> {siteText('vampire.text.03037')} <b>{thirstNow}</b> <ArrowRight className="ic" /> <b className={thirstAfter > thirstNow ? 'conseq__to' : undefined}>{thirstAfter}</b>
              {thirstAfter > thirstNow && <span className="conseq__up">+{thirstAfter - thirstNow}</span>}
            </span>
          </p>
          <span className="thirst-pips conseq__pips" aria-hidden="true">
            {PIPS.map(i => <i key={i} className={i < thirstNow ? 'on' : i < thirstAfter ? 'next' : undefined} />)}
          </span>
        </div>
      )}
      {canPay && thirstAfter === 5 && (
        <div className="notice notice--frenzy" role="alert">
          <AlertTriangle className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.03117" /></p>
        </div>
      )}
      {knowsVitae && !canPay && (
        <>
          <div className="conseq conseq--low">
            <p className="conseq__line">
              <span className="conseq__k"><SiteText contentKey="vampire.text.03114" /></span>{' '}
              <span className="nowrap">{siteText('vampire.text.01593')} <b>{vitae}</b> / {maxVitae}</span>
            </p>
          </div>
          <div className="notice notice--short">
            <Lock className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.03098" /></p>
          </div>
        </>
      )}
      <p className="defy__help"><SiteText contentKey="vampire.text.03115" /></p>
    </div>
  );
}

// vitae / maxVitae : Vitae du joueur connecté, pour l'aperçu du défi (null : pas d'aperçu).
export default function BloodBondsSection({ discordUserId, guildId, vitae = null, maxVitae = null }) {
  useSiteContent();
  const [state, setState] = useState({ status: 'loading', boundTo: [], drankFromMe: [], error: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await apiFetch(`${API_URL}/api/vampire/bonds`, {
          headers: { 'X-Discord-User-ID': discordUserId, 'X-Discord-Guild-ID': guildId },
        });
        const data = await response.json();
        if (cancelled) return;
        if (data.success) {
          setState({ status: 'ready', boundTo: data.bound_to || [], drankFromMe: data.drank_from_me || [], error: null });
        } else {
          setState({ status: 'error', boundTo: [], drankFromMe: [], error: data.error || '' });
        }
      } catch (err) {
        if (!cancelled) setState({ status: 'error', boundTo: [], drankFromMe: [], error: err.message || '' });
      }
    })();
    return () => { cancelled = true; };
  }, [discordUserId, guildId]);

  const { status, boundTo, drankFromMe, error } = state;
  const empty = status === 'ready' && boundTo.length === 0 && drankFromMe.length === 0;

  return (
    <aside className="bonds" aria-labelledby="bonds-title">
      <h2 className="h-block h-block--rule" id="bonds-title"><SiteText contentKey="vampire.bonds.title" /></h2>

      {status === 'loading' && (
        <p className="bonds__msg"><span className="spinner spinner--sm" aria-hidden="true" /><SiteText contentKey="vampire.bonds.loading" /></p>
      )}

      {status === 'error' && (
        <p className="alert" role="alert">
          <span className="err-ic" aria-hidden="true">!</span>
          <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
          <span><CatalogText scope="vampire" value={error} /></span>
        </p>
      )}

      {empty && <p className="bonds__empty"><SiteText contentKey="vampire.bonds.empty" /></p>}

      {boundTo.length > 0 && (
        <>
          <h3 className="caps bonds__grp"><SiteText contentKey="vampire.bonds.boundTo" /></h3>
          <ul className="bonds__list">
            {boundTo.map((bond) => {
              const npc = bond.regnant_kind === 'npc';
              const potency = npc || bond.stage === 3 ? bond.defy_cost ?? bond.regnant_potency ?? null : null;
              return renderBond(bond, bond.regnant_name, npc, potency, (
                <>
                  <p className="bond__line">{siteText(`vampire.bonds.stage${bond.stage}`, { v0: bond.regnant_name })}</p>
                  {bond.stage === 3 && renderDefy(bond, vitae, maxVitae)}
                </>
              ));
            })}
          </ul>
        </>
      )}

      {drankFromMe.length > 0 && (
        <>
          <h3 className="caps bonds__grp"><SiteText contentKey="vampire.bonds.drankFromMe" /></h3>
          <ul className="bonds__list">
            {drankFromMe.map((bond) => renderBond(bond, bond.thrall_name, false, null, null))}
          </ul>
        </>
      )}

      {status === 'ready' && (
        <p className="bonds__mj"><Users className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.03116" /></span></p>
      )}
    </aside>
  );
}
