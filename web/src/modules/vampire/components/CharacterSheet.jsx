import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import { readDraft, writeDraft, clearDraft } from '../../../core/drafts';
import { apiFetch } from '../../../core/api';

import React, { useState, useEffect, useRef } from 'react';
import { Save, Pencil, AlertTriangle, Check, RefreshCw, BookOpen, Image as ImageIcon, X, ChevronDown } from 'lucide-react';
import { getClanDescription } from '../../../data/clanDescriptions';
import StarterPackDisplay from './StarterPackDisplay';

import { API_URL } from '../../../config';

const EMPTY_SHEET = {
  name: '', age: '', sex: '', physical_desc: '', mental_desc_pre: '', mental_desc_post: '', history: '', image_url: '',
  starter_pack_answers: null,
};
// Les valeurs nulles de l'API deviennent des chaînes vides (champs contrôlés), sauf les réponses de l'Éveil.
const normalize = data => Object.fromEntries(Object.entries({ ...EMPTY_SHEET, ...data })
  .map(([key, value]) => [key, value ?? (key === 'starter_pack_answers' ? null : '')]));
const pickSheet = data => normalize(Object.fromEntries(Object.keys(EMPTY_SHEET).map(key => [key, data?.[key]])));
const clock = date => date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// Onglet Fiche (maquette refonte/pages/fiche/versions/v7.html) : lecture, édition, fiche inexistante.
// Le brouillon (core/drafts.js) s'écrit à chaque frappe ; « Fermer sans enregistrer » revient en lecture sans le toucher.
// onEditingChange(bool) : SheetPage montre l'en-tête compact pendant l'édition.
export default function CharacterSheet({ userId, guildId, onUpdate, initialData, onSave, draftId, onEditingChange }) {
  useSiteContent();
  const draftKey = `vampire:sheet:${draftId || `${guildId}:${userId}`}`;
  const draftTimeKey = `${draftKey}:at`;
  const [notice, setNotice] = useState(null);
  const [needsSync, setNeedsSync] = useState(false);
  const [loading, setLoading] = useState(!initialData);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [nameMissing, setNameMissing] = useState(false);
  const [exists, setExists] = useState(Boolean(initialData));
  const [isEditing, setIsEditing] = useState(Boolean(readDraft(draftKey)) || !initialData); // Mode lecture par défaut si on a des données (PNJ), sinon édition (chargement joueur)
  const [draftAt, setDraftAt] = useState(() => {
    if (!readDraft(draftKey)) return null;
    const at = readDraft(draftTimeKey);
    return at ? new Date(at) : 'unknown';
  });

  const [clanId, setClanId] = useState(initialData?.clan || null); // Le clan peut être passé
  // Dernière version enregistrée (lecture) et copie de travail (édition, brouillon fusionné par-dessus).
  const [savedData, setSavedData] = useState(() => pickSheet(initialData));
  const [sheetData, setSheetData] = useState(() => normalize({ ...pickSheet(initialData), ...readDraft(draftKey) }));
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sideAtEnd, setSideAtEnd] = useState(false);
  const focusAfterOpen = useRef(null);

  // Charger les données (seulement si pas d'initialData)
  useEffect(() => {
    if (initialData) return;

    const loadData = async () => {
      setLoading(true);
      try {
        // 1. Récupérer le profil pour avoir le clan
        const profileResponse = await apiFetch(`${API_URL}/api/vampire/profile`, {
          headers: {
            'X-Discord-User-ID': userId,
            'X-Discord-Guild-ID': guildId,
          }
        });
        const profileData = await profileResponse.json();

        if (profileData.success && profileData.clan) {
          setClanId(profileData.clan);
        } else {
          setError(siteText("vampire.text.01205"));
          setLoading(false);
          return;
        }

        // 2. Récupérer la fiche
        const sheetResponse = await apiFetch(`${API_URL}/api/character-sheet`, {
          headers: {
            'X-Discord-User-ID': userId,
            'X-Discord-Guild-ID': guildId,
          }
        });
        const sheetRes = await sheetResponse.json();

        if (sheetRes.success && sheetRes.exists) {
          const draft = readDraft(draftKey);
          setSavedData(normalize(sheetRes.data));
          setSheetData(normalize({ ...sheetRes.data, ...draft }));
          setExists(true);
          setIsEditing(Boolean(draft));
        } else {
          setIsEditing(true); // Pas de fiche -> Mode édition direct
        }
      } catch (err) {
        console.error("Erreur chargement fiche:", err);
        setError(siteText("vampire.text.01206"));
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [userId, guildId, initialData, draftKey]);

  useEffect(() => { onEditingChange?.(!loading && isEditing); }, [onEditingChange, loading, isEditing]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);

  // « Compléter » / « Ajouter une image » : le champ visé reçoit le focus une fois le formulaire affiché.
  useEffect(() => {
    if (!isEditing || !focusAfterOpen.current) return;
    document.getElementById(focusAfterOpen.current)?.focus();
    focusAfterOpen.current = null;
  }, [isEditing]);

  const keepDraft = next => {
    const now = new Date();
    writeDraft(draftKey, next);
    writeDraft(draftTimeKey, now.toISOString());
    setDraftAt(now);
  };

  const dropDraft = () => {
    clearDraft(draftKey);
    clearDraft(draftTimeKey);
    setDraftAt(null);
  };

  const openEditor = (focusId = null) => {
    focusAfterOpen.current = focusId;
    setSheetData(normalize({ ...savedData, ...readDraft(draftKey) }));
    // L'avis (et son bouton de renvoi) reste jusqu'à la prochaine sauvegarde, qui le remplace.
    setError(null);
    setIsEditing(true);
  };

  // Fermer sans enregistrer : retour à la version enregistrée ; le brouillon reste sur l'appareil, aucun appel.
  const closeEditor = () => {
    setSheetData(savedData);
    setNameMissing(false);
    setError(null);
    setIsEditing(false);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const next = { ...sheetData, [name]: value };
    setSheetData(next);
    keepDraft(next);
    if (name === 'name' && value.trim()) setNameMissing(false);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!(sheetData.name || '').trim()) {
      setNameMissing(true);
      document.getElementById('sheet-name')?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (onSave) {
        // En mode PNJ/Admin, on délègue la sauvegarde
        await onSave(sheetData);
        if (onUpdate && sheetData.name) {
          onUpdate({ name: sheetData.name });
        }
        dropDraft();
        setSavedData(sheetData);
        setExists(true);
        setIsEditing(false);
      } else {
        // Mode Joueur standard
        const response = await apiFetch(`${API_URL}/api/character-sheet`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Discord-User-ID': userId,
            'X-Discord-Guild-ID': guildId,
          },
          body: JSON.stringify(sheetData)
        });
        const data = await response.json();

        if (data.success) {
          dropDraft();
          setSavedData(sheetData);
          setExists(true);
          const nameFailed = data.name_synced === false;
          setNeedsSync(!data.published || nameFailed);
          setNotice(nameFailed ? { key: "vampire.text.02477", retryKey: "vampire.text.03043" }
            : data.published ? { key: "vampire.text.02557", ok: true }
              : { key: "vampire.text.02558", retryKey: "vampire.text.01212" });
          setIsEditing(false);
          if (onUpdate && sheetData.name) {
            onUpdate({ name: sheetData.name });
          }
        } else {
          setError(data.error || siteText("vampire.text.02559"));
        }
      }
    } catch (err) {
      console.error("Erreur sauvegarde:", err);
      setError(siteText("vampire.text.01208"));
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingImage(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await apiFetch(`${API_URL}/api/upload`, {
        method: 'POST',
        headers: {
          'X-Discord-User-ID': userId,
          'X-Discord-Guild-ID': guildId,
        },
        body: formData
      });

      const data = await response.json();

      if (data.success && data.url) {
        const next = { ...sheetData, image_url: data.url };
        setSheetData(next);
        keepDraft(next);
      } else {
        setError(data.error || siteText("vampire.text.02560"));
      }
    } catch (err) {
      console.error("Erreur upload:", err);
      setError(siteText("vampire.text.01209"));
    } finally {
      setUploadingImage(false);
    }
  };

  // Colonne de l'Éveil (édition, desktop) : l'indice « Faire défiler » disparaît en bas de la liste.
  const measureSide = el => {
    if (el) setSideAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
  };

  const errorAlert = error && (
    <div className="alert" role="alert">
      <span className="err-ic" aria-hidden="true">!</span>
      <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
      <CatalogText scope={"vampire"} value={error} />
    </div>
  );

  if (loading) {
    return (
      <div className="fiche">
        <div className="content">
          <div className="loading" role="status">
            <span className="spinner" aria-hidden="true" />
            <SiteText contentKey="vampire.text.03057" />
          </div>
        </div>
      </div>
    );
  }

  const clanInfo = getClanDescription(clanId);
  const answers = sheetData.starter_pack_answers;
  const hasAwakening = Boolean(answers && (answers.q1 || answers.q2 || answers.q3));

  // --- MODE VUE ---
  if (!isEditing) {
    // Champ vide : « Non renseigné » + « Compléter », qui ouvre l'édition sur ce champ.
    const filled = (value, field) => value || (
      <span className="empty">
        <SiteText contentKey="vampire.text.01243" />
        <button type="button" className="link-gold" onClick={() => openEditor(`sheet-${field}`)}>
          <SiteText contentKey="vampire.text.03046" />
        </button>
      </span>
    );
    const initial = ((sheetData.name || '').match(/\p{L}/u)?.[0] || '').toUpperCase();

    return (
      <div className="fiche">
        <div className="content">
          <div className="content__head">
            <h2 className="caps caps--muted m-0"><SiteText contentKey="vampire.text.01210" /></h2>
            <button type="button" className="btn btn--outline" onClick={() => openEditor()}>
              <Pencil className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01211" />
            </button>
          </div>

          {errorAlert && <div className="mb-[26px]">{errorAlert}</div>}
          {notice && (
            <div className={`notice${notice.ok ? ' notice--ok' : ''}`} role="status">
              {notice.ok ? <Check className="ic" aria-hidden="true" /> : <AlertTriangle className="ic" aria-hidden="true" />}
              <p><SiteText contentKey={notice.key} /></p>
              {needsSync && notice.retryKey && (
                <button type="button" className="btn btn--outline" onClick={handleSave} aria-busy={saving || undefined}>
                  <RefreshCw className="ic" aria-hidden="true" /><SiteText contentKey={notice.retryKey} />
                </button>
              )}
            </div>
          )}
          {!sheetData.history && (
            <p className="notice notice--ok">
              <BookOpen className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01213" />
            </p>
          )}

          {/* Identité : portrait + faits ; le nom est déjà dans l'en-tête (lu ici par les lecteurs d'écran) */}
          <section className="identity" aria-label={siteText("vampire.text.01214")}>
            <figure className="portrait m-0" aria-hidden={sheetData.image_url ? undefined : 'true'}>
              {sheetData.image_url
                ? <img className="portrait__img" src={sheetData.image_url} alt={sheetData.name || siteText("vampire.text.01214")} />
                : <span className="portrait__initial">{initial}</span>}
            </figure>
            <div>
              <p className="sr-only"><SiteText contentKey="vampire.text.01215" /> : {sheetData.name || '-'}</p>
              <dl className="facts">
                <div><dt><SiteText contentKey="vampire.text.01216" /></dt><dd>{filled(sheetData.age, 'age')}</dd></div>
                <div><dt><SiteText contentKey="vampire.text.01217" /></dt><dd>{filled(sheetData.sex, 'sex')}</dd></div>
              </dl>
              {!sheetData.image_url && (
                <p className="identity__nophoto">
                  <span><SiteText contentKey="vampire.text.03044" /></span>
                  <span aria-hidden="true">·</span>
                  <button type="button" className="link-gold" onClick={() => openEditor('sheet-image')}>
                    <SiteText contentKey="vampire.text.03045" />
                  </button>
                </p>
              )}
            </div>
          </section>

          <section className="chapter chapter--flip">
            <div className="chapter__img chapter__img--mirror" aria-hidden="true" />
            <div className="chapter__body">
              <h3 className="h-block h-block--rule"><SiteText contentKey="vampire.text.01218" /></h3>
              <p className="prose">{filled(sheetData.physical_desc, 'physical_desc')}</p>
            </div>
          </section>

          {/* Mentalités : avant → L'Étreinte → après (la Corrompue seule en rouge) */}
          <section className="passage" aria-label={siteText("vampire.text.03050")}>
            <div className="passage__before">
              <h3 className="h-block h-block--rule"><SiteText contentKey="vampire.text.01219" /></h3>
              <p className="prose">{filled(sheetData.mental_desc_pre, 'mental_desc_pre')}</p>
            </div>
            <div className="hinge" aria-hidden="true">
              <span className="hinge__mark" /><span className="hinge__label"><SiteText contentKey="vampire.text.03047" /></span><span className="hinge__mark" />
            </div>
            <div className="passage__after card--corrupt">
              <h3 className="h-block"><SiteText contentKey="vampire.text.01220" /></h3>
              <p className="prose">{filled(sheetData.mental_desc_post, 'mental_desc_post')}</p>
            </div>
          </section>

          <section className="chapter">
            <div className="chapter__img chapter__img--archive" aria-hidden="true" />
            <div className="chapter__body">
              <h3 className="h-block h-block--rule"><SiteText contentKey="vampire.text.01221" /></h3>
              <p className="prose">{filled(sheetData.history, 'history')}</p>
            </div>
          </section>

          {/* L'Éveil de votre Sang : après l'Histoire, fermé par défaut */}
          <StarterPackDisplay answers={answers} clanId={clanId} />
        </div>
      </div>
    );
  }

  // --- MODE ÉDITION ---
  const optional = !exists && <span className="opt"><SiteText contentKey="vampire.text.03053" /></span>;
  const draftText = draftAt
    ? siteText("vampire.text.03054", { v1: draftAt instanceof Date ? clock(draftAt) : '' }).replace(/\s*·\s*$/, '')
    : !exists ? siteText("vampire.text.03055") : '';

  return (
    <div className="fiche">
      <div className="content">
        {exists ? (
          <div className="edit-head">
            <h2 className="h-page-lg"><SiteText contentKey="vampire.text.01222" /></h2>
            <p><SiteText contentKey="vampire.text.01223" /></p>
            <p className="req"><SiteText contentKey="vampire.text.03048" /></p>
          </div>
        ) : (
          <div className="welcome">
            <span className="caps"><SiteText contentKey="vampire.text.01210" /></span>
            <h2 className="emerge"><SiteText contentKey="vampire.text.01222" /></h2>
            <p className="lead"><SiteText contentKey="vampire.text.01223" /></p>
            <p className="req"><SiteText contentKey="vampire.text.03049" /></p>
          </div>
        )}

        {errorAlert && <div className="mb-[26px]">{errorAlert}</div>}

        <form id="sheet-form" noValidate onSubmit={e => e.preventDefault()}>
          {/* I. Identité + portrait (vignette facultative) */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__num">I</span><h3 className="fsec__title"><SiteText contentKey="vampire.text.01214" /></h3></div>
            <div className="id-grid">
              <div className="thumb-wrap">
                {sheetData.image_url ? (
                  <div className="thumb-set">
                    <div className="thumb thumb--img"><img src={sheetData.image_url} alt={siteText("vampire.text.01224")} /></div>
                    <div className="img-actions">
                      <label className="btn btn--outline">
                        <ImageIcon className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01225" />
                        <input id="sheet-image" type="file" accept="image/*" onChange={handleImageUpload} className="sr-only" disabled={uploadingImage} />
                      </label>
                      <button type="button" className="btn btn--link btn--plain"
                        onClick={() => setSheetData(prev => ({ ...prev, image_url: '' }))}>
                        <SiteText contentKey="vampire.text.01226" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className={`thumb${uploadingImage ? ' thumb--busy' : ''}`}>
                    {uploadingImage ? <span className="spinner" aria-hidden="true" /> : <ImageIcon className="ic" aria-hidden="true" />}
                    <b>{uploadingImage ? siteText("vampire.text.01227") : siteText("vampire.text.01228")}</b>
                    <input id="sheet-image" type="file" accept="image/*" onChange={handleImageUpload} className="sr-only" disabled={uploadingImage} />
                  </label>
                )}
                <p className="help"><SiteText contentKey="vampire.text.01229" /></p>
              </div>
              <div className="id-fields">
                <div className={`field${nameMissing ? ' field--error' : ''}`}>
                  <label htmlFor="sheet-name" className="is-req"><SiteText contentKey="vampire.text.01230" /></label>
                  <input
                    type="text" className="input"
                    id="sheet-name" name="name"
                    value={sheetData.name}
                    onChange={handleChange}
                    required aria-required="true"
                    aria-invalid={nameMissing || undefined}
                    aria-describedby={nameMissing ? 'sheet-name-error' : undefined}
                    placeholder={siteText("vampire.text.01231")}
                  />
                  {nameMissing && (
                    <p className="field__error" id="sheet-name-error">
                      <span className="err-ic" aria-hidden="true">!</span>
                      <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
                      <SiteText contentKey="vampire.text.01207" />
                    </p>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="sheet-age"><SiteText contentKey="vampire.text.01216" />{optional}</label>
                  <input type="text" className="input" id="sheet-age" name="age" value={sheetData.age} onChange={handleChange}
                    placeholder={siteText("vampire.text.01232")} />
                </div>
                <div className="field">
                  <label htmlFor="sheet-sex"><SiteText contentKey="vampire.text.01217" />{optional}</label>
                  <input type="text" className="input" id="sheet-sex" name="sex" value={sheetData.sex} onChange={handleChange}
                    placeholder={siteText("vampire.text.01233")} />
                </div>
              </div>
            </div>
          </section>

          {/* II. Description Physique */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__num">II</span><h3 className="fsec__title"><SiteText contentKey="vampire.text.01218" /></h3></div>
            <div className="field">
              <label className="sr-only" htmlFor="sheet-physical_desc"><SiteText contentKey="vampire.text.01218" /></label>
              <textarea className="textarea" id="sheet-physical_desc" name="physical_desc" rows={5}
                value={sheetData.physical_desc} onChange={handleChange} placeholder={siteText("vampire.text.01234")} />
            </div>
          </section>

          {/* III. Mentalités en vis-à-vis, charnière « L'Étreinte » */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__num">III</span><h3 className="fsec__title"><SiteText contentKey="vampire.text.03050" /></h3></div>
            <div className="passage passage--edit">
              <div className="passage__before">
                <div className="field">
                  <label htmlFor="sheet-mental_desc_pre"><SiteText contentKey="vampire.text.01219" /></label>
                  <textarea className="textarea" id="sheet-mental_desc_pre" name="mental_desc_pre" rows={6}
                    value={sheetData.mental_desc_pre} onChange={handleChange} placeholder={siteText("vampire.text.01235")} />
                </div>
              </div>
              <div className="hinge" aria-hidden="true">
                <span className="hinge__mark" /><span className="hinge__label"><SiteText contentKey="vampire.text.03047" /></span><span className="hinge__mark" />
              </div>
              <div className="passage__after">
                <div className="field field--corrupt">
                  <label htmlFor="sheet-mental_desc_post"><SiteText contentKey="vampire.text.01236" /></label>
                  <textarea className="textarea" id="sheet-mental_desc_post" name="mental_desc_post" rows={6}
                    value={sheetData.mental_desc_post} onChange={handleChange}
                    aria-describedby="sheet-mental_desc_post-help" placeholder={siteText("vampire.text.01237")} />
                  <p className="help" id="sheet-mental_desc_post-help"><SiteText contentKey="vampire.text.01238" /></p>
                  {/* Le long texte du clan quitte le placeholder pour une aide dépliable */}
                  {clanInfo?.transformationDescription && (
                    <details className="example">
                      <summary><SiteText contentKey="vampire.text.03051" /></summary>
                      <p><CatalogText scope={"vampire"} value={clanInfo.transformationDescription} /></p>
                    </details>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* IV. Histoire + L'Éveil de votre Sang (colonne collante desktop, dépliable au-dessus du champ sur mobile) */}
          <section className="fsec">
            <div className="fsec__head"><span className="fsec__num">IV</span><h3 className="fsec__title"><SiteText contentKey="vampire.text.01221" /></h3></div>
            <div className={`story-grid${hasAwakening ? '' : ' story-grid--solo'}`}>
              <div>
                {hasAwakening && (
                  <details className="awaken-mobile example">
                    <summary><SiteText contentKey="vampire.text.01240" /></summary>
                    <StarterPackDisplay answers={answers} clanId={clanId} variant="list" />
                  </details>
                )}
                <div className="field">
                  <label className="sr-only" htmlFor="sheet-history"><SiteText contentKey="vampire.text.01221" /></label>
                  <textarea className="textarea" id="sheet-history" name="history" rows={6}
                    value={sheetData.history} onChange={handleChange} placeholder={siteText("vampire.text.01239")} />
                </div>
              </div>
              {hasAwakening && (
                <div className={`story-wrap${sideAtEnd ? ' at-end' : ''}`}>
                  <aside className="story-side" tabIndex={0} aria-label={siteText("vampire.text.01240")}
                    ref={measureSide} onScroll={e => measureSide(e.currentTarget)}>
                    <h4><SiteText contentKey="vampire.text.01240" /></h4>
                    <StarterPackDisplay answers={answers} clanId={clanId} variant="list" />
                  </aside>
                  <div className="story-fade" aria-hidden="true">
                    <SiteText contentKey="vampire.text.03052" /><ChevronDown className="ic" />
                  </div>
                </div>
              )}
            </div>
          </section>
        </form>
      </div>

      {/* Barre d'action collante : état du brouillon, « Fermer sans enregistrer » (fiche existante), Sauvegarder (seul rouge) */}
      <div className="actionbar">
        <div className="actionbar__inner">
          <p className={`draft${draftAt ? '' : exists ? ' draft--empty' : ' draft--none'}`} role="status">{draftText}</p>
          {exists && (
            <>
              <button type="button" className="btn-close" onClick={closeEditor}><SiteText contentKey="vampire.text.03056" /></button>
              <button type="button" className="btn-close-ic" aria-label={siteText("vampire.text.03056")} onClick={closeEditor}>
                <X className="ic" aria-hidden="true" />
              </button>
            </>
          )}
          <button type="button" className="btn btn--primary" onClick={handleSave} aria-busy={saving || undefined}>
            {saving ? (
              <><span className="spinner spinner--sm" aria-hidden="true" /><SiteText contentKey="vampire.text.01241" /></>
            ) : (
              <><Save className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01242" /></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
