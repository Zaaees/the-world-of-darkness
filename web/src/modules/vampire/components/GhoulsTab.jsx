import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import React, { useId, useState } from 'react';
import { AlertTriangle, ArrowRight, DropletOff, Lock, Plus, Save, X } from 'lucide-react';

import ghoulCatalog from '../../../../../data/ghoul_disciplines.json';
import { normalizeClan } from '../../../data/bloodActions';
import { thirstFromVitae } from '../lib/thirst';
import GhoulCard from './GhoulCard';

const GHOUL_LIMITS = ghoulCatalog.limits;
const MIND_LIMITS = ghoulCatalog.mindLimits || {};
const GHOUL_COST = ghoulCatalog.bloodCost || 0;
// Clés canoniques du bot (setite, banu_haqim…) ; normalizeClan ramène les alias du site (setites, hecata…).
const CLAN_DISCIPLINES = ghoulCatalog.clans;
const PIPS = [0, 1, 2, 3, 4];
const EMPTY = { name: '', description: '', role: '', type: 'blood' };

// Marques du registre : une par place, pleines pour les places prises.
const marks = (count, max) => Array.from({ length: max }, (_, i) => <i key={i} className={i < count ? 'on' : undefined} />);

// Registre de goules (liens v5). vitae / maxVitae : Vitae du joueur (null pour un PNJ ou en mode Caïn : ni aperçu ni blocage).
export default function GhoulsTab({ ghouls = [], clan, bloodPotency, vitae = null, maxVitae = null, onUpdateGhouls }) {
  useSiteContent();
  const [editingGhoul, setEditingGhoul] = useState(null);
  const [creatingGhoul, setCreatingGhoul] = useState(false);
  const [newGhoul, setNewGhoul] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [nameError, setNameError] = useState(false);
  const [busy, setBusy] = useState(false);
  const formId = useId();

  const maxGhouls = GHOUL_LIMITS[bloodPotency] || 1;
  const maxMindGhouls = MIND_LIMITS[bloodPotency] || 0;

  // Compter uniquement les goules de sang pour la limite
  const bloodGhoulsCount = ghouls.filter(g => !g.type || g.type === 'blood').length;
  const mindGhoulsCount = ghouls.filter(g => g.type === 'mind').length;
  const bloodFull = bloodGhoulsCount >= maxGhouls;

  // Goules de l'esprit : Puissance >= 4 ET Domination dans le clan
  const clanDisciplines = CLAN_DISCIPLINES[normalizeClan(clan || '')] || [];
  const hasDominate = clanDisciplines.includes('Domination');
  const canCreateMindGhouls = bloodPotency >= 4 && hasDominate && mindGhoulsCount < maxMindGhouls;
  const canCreate = !bloodFull || canCreateMindGhouls;

  // Coût d'une goule de sang : aperçu avant création, blocage sous le coût (décision de Zaès).
  const isBlood = newGhoul.type === 'blood';
  const knowsVitae = vitae !== null && maxVitae !== null;
  const short = isBlood && knowsVitae && GHOUL_COST > 0 && vitae < GHOUL_COST;
  const after = knowsVitae ? Math.max(vitae - GHOUL_COST, 0) : null;
  const thirstNow = knowsVitae ? thirstFromVitae(vitae, maxVitae) : null;
  const thirstAfter = knowsVitae ? thirstFromVitae(after, maxVitae) : null;
  const showPreview = isBlood && knowsVitae && GHOUL_COST > 0 && !short && !bloodFull;
  const blocked = busy || short || (isBlood && bloodFull);
  const whyId = `${formId}-why`;

  const resetForm = () => {
    setCreatingGhoul(false);
    setNewGhoul(EMPTY);
    setError(null);
    setNameError(false);
  };

  const openForm = () => {
    setNewGhoul({ ...EMPTY, type: bloodFull && canCreateMindGhouls ? 'mind' : 'blood' });
    setError(null);
    setCreatingGhoul(true);
  };

  const save = async (list) => {
    try { await onUpdateGhouls(list); }
    catch (err) { setError(err.message || siteText("vampire.text.02561")); return false; }
    setError(null);
    return true;
  };

  const createGhoul = async () => {
    if (blocked) return;
    if (!newGhoul.name.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);

    const ghoulData = {
      id: `ghoul_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: newGhoul.name.trim(),
      description: newGhoul.description.trim() || null,
      role: newGhoul.role.trim() || null,
      status: 'actif',
      notes: '',
      created_at: Date.now(),
      type: newGhoul.type || 'blood'
    };

    setBusy(true);
    const ok = await save([...ghouls, ghoulData]);
    setBusy(false);
    if (ok) resetForm();
  };

  const updateGhoul = async (updatedGhoul) => {
    if (await save(ghouls.map(g => g.id === updatedGhoul.id ? updatedGhoul : g))) setEditingGhoul(null);
  };

  const releaseGhoul = (ghoulId) => save(ghouls.filter(g => g.id !== ghoulId));

  const alert = error && (
    <p className="alert" role="alert">
      <span className="err-ic" aria-hidden="true">!</span>
      <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
      <span><CatalogText scope={"vampire"} value={error} /></span>
    </p>
  );

  const kindOption = (type, titleKey, textKey, disabled) => (
    <label className={`kind${newGhoul.type === type ? ' is-on' : ''}${disabled ? ' is-off' : ''}`}>
      <input type="radio" name={`${formId}-type`} value={type} checked={newGhoul.type === type} disabled={disabled}
        onChange={() => setNewGhoul({ ...newGhoul, type })} />
      <span className={`kind__dot${type === 'mind' ? ' kind__dot--mind' : ''}`} aria-hidden="true" />
      <span className="kind__txt">
        <b><SiteText contentKey={titleKey} /></b>
        <span><SiteText contentKey={textKey} /></span>
        {disabled && <span className="kind__lim">{siteText("vampire.text.03110", { v1: bloodGhoulsCount, v2: maxGhouls })}</span>}
      </span>
    </label>
  );

  return (
    <section className="reg" aria-labelledby="reg-title">
      <header className="reg__head">
        <div className="reg__id">
          <h2 className="h-block h-block--rule" id="reg-title"><SiteText contentKey="vampire.text.01279" /></h2>
          <div className="tallies">
            <p className="tally">
              <span className="tally__lbl"><SiteText contentKey="vampire.text.01280" /><b>{bloodGhoulsCount} / {maxGhouls}</b></span>
              <span className="tmarks" aria-hidden="true">{marks(bloodGhoulsCount, maxGhouls)}</span>
            </p>
            {(mindGhoulsCount > 0 || maxMindGhouls > 0) && (
              <p className="tally">
                <span className="tally__lbl">{siteText("vampire.text.02988", { v0: mindGhoulsCount, v1: maxMindGhouls })}</span>
                <span className="tmarks tmarks--mind" aria-hidden="true">{marks(mindGhoulsCount, Math.max(maxMindGhouls, mindGhoulsCount))}</span>
              </p>
            )}
          </div>
          {GHOUL_COST > 0 && <p className="cost">{siteText("vampire.text.02987", { v0: GHOUL_COST })}</p>}
        </div>
        {canCreate && !creatingGhoul && (
          <button type="button" onClick={openForm} className="btn btn--outline reg__new">
            <Plus className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01282" />
          </button>
        )}
        {!canCreate && (
          <p className="reg__full"><Lock className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.01278" /></span></p>
        )}
      </header>

      {!creatingGhoul && alert}

      {creatingGhoul && (
        <section className="gform" aria-labelledby={`${formId}-t`}>
          <header className="gform__head">
            <h3 className="gform__title" id={`${formId}-t`}><SiteText contentKey="vampire.text.01284" /></h3>
            <button type="button" className="iconbtn" aria-label={siteText("vampire.text.01298")} onClick={resetForm}>
              <X className="ic" aria-hidden="true" />
            </button>
          </header>
          {alert}

          {canCreateMindGhouls && (
            <div className="kinds" role="radiogroup" aria-labelledby={`${formId}-t`}>
              {kindOption('blood', 'vampire.text.01285', 'vampire.text.01286', bloodFull)}
              {kindOption('mind', 'vampire.text.01287', 'vampire.text.01288', false)}
            </div>
          )}

          <div className={`field${nameError ? ' field--error' : ''}`}>
            <label htmlFor={`${formId}-name`}><SiteText contentKey="vampire.text.01289" /></label>
            <input id={`${formId}-name`} className="input" type="text" aria-required="true" value={newGhoul.name}
              aria-invalid={nameError || undefined} aria-describedby={nameError ? `${formId}-name-err` : undefined}
              onChange={(e) => setNewGhoul({ ...newGhoul, name: e.target.value })}
              placeholder={newGhoul.type === 'mind' ? siteText("vampire.text.01290") : siteText("vampire.text.01291")} />
            {nameError && (
              <p className="help help--err" id={`${formId}-name-err`}>
                <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span><SiteText contentKey="vampire.text.01277" />
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${formId}-role`}><SiteText contentKey="vampire.text.01292" /></label>
            <input id={`${formId}-role`} className="input" type="text" value={newGhoul.role}
              onChange={(e) => setNewGhoul({ ...newGhoul, role: e.target.value })} placeholder={siteText("vampire.text.01293")} />
          </div>
          <div className="field">
            <label htmlFor={`${formId}-desc`}><SiteText contentKey="vampire.text.01294" /></label>
            <textarea id={`${formId}-desc`} className="input" rows={3} value={newGhoul.description}
              onChange={(e) => setNewGhoul({ ...newGhoul, description: e.target.value })} placeholder={siteText("vampire.text.01295")} />
          </div>

          <div className="gform__cost">
            {!isBlood && (
              <p className="nocost"><DropletOff className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.03111" /></span></p>
            )}
            {showPreview && (
              <div className="conseq">
                <p className="conseq__line">
                  <span className="conseq__k"><SiteText contentKey="vampire.text.03109" /></span>{' '}
                  <span className="sr-only">{siteText("vampire.text.03040", { v1: vitae, v2: after, v3: thirstNow, v4: thirstAfter })}</span>
                  <span className="nowrap" aria-hidden="true">
                    {siteText("vampire.text.01593")} <b>{vitae}</b> <ArrowRight className="ic" /> <b>{after}</b> / {maxVitae}
                  </span>
                  <span className="nowrap" aria-hidden="true">
                    <span className="sep">·</span> {siteText("vampire.text.03037")} <b>{thirstNow}</b> <ArrowRight className="ic" /> <b className="conseq__to">{thirstAfter}</b>
                    {thirstAfter > thirstNow && <span className="conseq__up">+{thirstAfter - thirstNow}</span>}
                  </span>
                </p>
                <span className="thirst-pips conseq__pips" aria-hidden="true">
                  {PIPS.map(i => <i key={i} className={i < thirstNow ? 'on' : i < thirstAfter ? 'next' : undefined} />)}
                </span>
              </div>
            )}
            {showPreview && thirstAfter === 5 && (
              <div className="notice notice--frenzy" role="alert">
                <AlertTriangle className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.03112" /></p>
              </div>
            )}
            {short && (
              <div className="notice notice--short" id={whyId}>
                <Lock className="ic" aria-hidden="true" /><p>{siteText("vampire.text.03113", { v1: vitae })}</p>
              </div>
            )}
            <p className="gform__note">{isBlood ? <SiteText contentKey="vampire.text.01299" /> : <SiteText contentKey="vampire.text.01300" />}</p>
          </div>

          {isBlood && bloodFull && (
            <p className="why why--lock" id={whyId}><Lock className="ic" aria-hidden="true" /><span><SiteText contentKey="vampire.text.01278" /></span></p>
          )}
          {busy && <p className="why" id={whyId} role="status"><SiteText contentKey="vampire.text.01201" /></p>}

          <div className="gform__actions">
            <button type="button" onClick={createGhoul}
              className={`btn btn--primary${short || (isBlood && bloodFull) ? ' is-blocked' : ''}`}
              aria-disabled={blocked || undefined} aria-busy={busy || undefined} aria-describedby={blocked ? whyId : undefined}>
              {busy ? <span className="spinner spinner--sm" aria-hidden="true" />
                : blocked ? <Lock className="ic" aria-hidden="true" /> : <Save className="ic" aria-hidden="true" />}
              <SiteText contentKey="vampire.text.01296" />{newGhoul.type === 'mind' ? siteText("vampire.text.01287") : siteText("vampire.text.01297")}
            </button>
            <button type="button" onClick={resetForm} className="btn btn--outline"><SiteText contentKey="vampire.text.01298" /></button>
          </div>
        </section>
      )}

      <section className="about" aria-labelledby={`${formId}-about`}>
        <h3 className="caps" id={`${formId}-about`}><SiteText contentKey="vampire.text.01303" /></h3>
        <ul>
          <li><SiteText contentKey="vampire.text.01304" />{bloodPotency}): {maxGhouls}<SiteText contentKey="vampire.text.01305" /></li>
          <li><SiteText contentKey="vampire.text.01306" /></li>
          {canCreateMindGhouls && <li><SiteText contentKey="vampire.text.01307" /></li>}
        </ul>
      </section>

      {ghouls.length === 0 && !creatingGhoul ? (
        <div className="ghouls-empty">
          <p className="ghouls-empty__t"><SiteText contentKey="vampire.text.01301" /></p>
          <p><SiteText contentKey="vampire.text.01302" /></p>
        </div>
      ) : (
        <div className="ghouls">
          {ghouls.map((ghoul) => (
            <GhoulCard
              key={ghoul.id}
              ghoul={ghoul}
              isEditing={editingGhoul?.id === ghoul.id}
              onEdit={(g) => setEditingGhoul(g)}
              onSave={updateGhoul}
              onCancel={() => setEditingGhoul(null)}
              onRelease={releaseGhoul}
            />
          ))}
        </div>
      )}
    </section>
  );
}
