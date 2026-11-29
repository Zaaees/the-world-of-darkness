import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { displayText, siteText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import { readDraft, writeDraft, clearDraft } from '../../../core/drafts';
import { getOriginQuestions } from '../../../data/originQuestions';
import { apiFetch } from '../../../core/api';
import React, { useId, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, ChevronDown, Crown, Lock } from 'lucide-react';
import { getAllClans } from '../../../data/clanDescriptions';
import { API_URL } from '../../../config';
import StarterPackStep from '../components/StarterPackStep';
import { useMediaQuery } from '../lib/useMediaQuery';

const MIN_ANSWER = 10;

// Bandeau d'étapes : « Lignage » puis « L'Étreinte ».
function renderSteps(step) {
  return (
    <ol className="steps">
      <li className={step === 1 ? 'is-cur' : 'is-done'} aria-current={step === 1 ? 'step' : undefined}>
        <span className="steps__n">I</span><SiteText contentKey="vampire.text.03124" />
      </li>
      <li className={step === 2 ? 'is-cur' : undefined} aria-current={step === 2 ? 'step' : undefined}>
        <span className="steps__n">II</span><SiteText contentKey="vampire.text.01515" />
      </li>
    </ol>
  );
}

const errorLine = (error, className = '') => error && (
  <p className={`alert${className}`} role="alert">
    <span className="err-ic" aria-hidden="true">!</span>
    <span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
    <span><CatalogText scope={"vampire"} value={error} /></span>
  </p>
);

/**
 * Sélection de clan pour les nouveaux vampires (liens v5, scènes clan-1 et clan-2).
 * Affiché uniquement si l'utilisateur a le rôle Vampire mais pas encore de clan.
 */
export default function ClanSelection({ userId, guildId, onClanSelected }) {
  useSiteContent();
  const [selectedClan, setSelectedClan] = useState(null);
  const [readClan, setReadClan] = useState(null);
  const [step, setStep] = useState(1);
  const [starterPackAnswers, setStarterPackAnswers] = useState({ q1: '', q2: '', q3: '' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  // Sous 760 px, le détail d'un clan se déplie sous sa ligne ; au-delà, il vit dans le panneau collant.
  const compact = useMediaQuery('(max-width: 760px)');
  const titleId = useId();
  const finalId = useId();
  const whyId = useId();

  const clans = getAllClans();

  const handleSelectClan = (clan) => {
    setStarterPackAnswers(readDraft(`vampire:origin:${guildId}:${userId}:${clan.id}`) || {q1:'',q2:'',q3:'',questions:getOriginQuestions(clan.id)});
    setSelectedClan(clan);
    setReadClan(clan.id);
  };

  const remaining = ['q1', 'q2', 'q3'].filter(key => (starterPackAnswers[key] || '').trim().length < MIN_ANSWER).length;
  const canConfirm = remaining === 0;

  const handleConfirm = async () => {
    if (!selectedClan || !canConfirm || loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await apiFetch(`${API_URL}/api/vampire/clan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Discord-User-ID': userId,
          'X-Discord-Guild-ID': guildId,
        },
        body: JSON.stringify({
          clan: selectedClan.id,
          starter_pack_answers: { ...starterPackAnswers, questions: getOriginQuestions(selectedClan.id) }
        })
      });

      const data = await response.json();

      if (data.success) {
        clearDraft(`vampire:origin:${guildId}:${userId}:${selectedClan.id}`);
        // Succès! Appeler le callback avec la clé canonique stockée par le serveur
        // (ex. « setites » est enregistré sous « setite »).
        if (onClanSelected) {
          onClanSelected(data.clan || selectedClan.id);
        }
      } else {
        setError(data.error || siteText("vampire.text.02564"));
      }
    } catch (err) {
      console.error('Erreur lors de l\'enregistrement du clan:', err);
      setError(siteText("vampire.text.01514"));
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerChange = (key, val) => {
    const next = {...starterPackAnswers, [key]:val, questions: getOriginQuestions(selectedClan.id)};
    setStarterPackAnswers(next);
    writeDraft(`vampire:origin:${guildId}:${userId}:${selectedClan.id}`, next);
  };

  if (step === 2 && selectedClan) {
    return (
      <div className="clanpage">
        <div className="threshold threshold--mirror" aria-hidden="true" />
        <div className="content embrace">
          {renderSteps(2)}
          <div className="emb__grid">
            <div className="emb__main">
              <header className="emb__head">
                <p className="emb__clan">
                  <span className="caps"><CatalogText scope={"vampire"} value={selectedClan.name} /></span>
                  <span className="sep" aria-hidden="true">·</span>
                  <span className="caps caps--muted"><CatalogText scope={"vampire"} value={selectedClan.title} /></span>
                </p>
                <h1 className="h-display emb__title"><SiteText contentKey="vampire.text.01515" /></h1>
                <p className="emb__lead"><SiteText contentKey="vampire.text.01516" /></p>
                <p className="emb__quote"><CatalogText scope={"vampire"} value={selectedClan.quote} /></p>
              </header>
              <div className="notice notice--seal"><AlertTriangle className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.01526" /></p></div>
              <p className="emb__step"><SiteText contentKey="vampire.text.01517" /></p>

              <StarterPackStep
                selectedClan={selectedClan}
                answers={starterPackAnswers}
                onAnswerChange={handleAnswerChange}
              />

              <section className="final" aria-labelledby={finalId}>
                <div className="notice notice--final">
                  <AlertTriangle className="ic" aria-hidden="true" />
                  <div>
                    <p className="caps" id={finalId}><SiteText contentKey="vampire.text.01518" /></p>
                    <p><SiteText contentKey="vampire.text.01519" /><CatalogText scope={"vampire"} value={selectedClan.name} /><SiteText contentKey="vampire.text.01520" /></p>
                  </div>
                </div>
                {errorLine(error)}
                {!canConfirm && (
                  <p className="why" id={whyId}>
                    {remaining === 1 ? <SiteText contentKey="vampire.text.03126" /> : siteText("vampire.text.03125", { v1: remaining })}
                  </p>
                )}
                <div className="final__actions">
                  <button type="button" className="btn btn--outline" onClick={() => { setStep(1); window.scrollTo(0, 0); }}>
                    <ArrowLeft className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01521" />
                  </button>
                  <button type="button" onClick={handleConfirm}
                    className={`btn btn--primary${canConfirm ? '' : ' is-blocked'}`}
                    aria-disabled={!canConfirm || loading || undefined} aria-busy={loading || undefined}
                    aria-describedby={canConfirm ? undefined : whyId}>
                    {loading ? <span className="spinner spinner--sm" aria-hidden="true" /> : !canConfirm && <Lock className="ic" aria-hidden="true" />}
                    {loading ? <SiteText contentKey="vampire.text.01522" /> : <SiteText contentKey="vampire.text.01523" />}
                  </button>
                </div>
              </section>
            </div>

            <aside className="emb__aside" aria-label={displayText('vampire', selectedClan.name)}>
              <p className="caps"><CatalogText scope={"vampire"} value={selectedClan.title} /></p>
              <p className="emb__aname"><CatalogText scope={"vampire"} value={selectedClan.name} /></p>
              <blockquote className="emb__aquote"><CatalogText scope={"vampire"} value={selectedClan.quote} /></blockquote>
              <div className="emb__bane">
                <p className="caps bane__k"><SiteText contentKey="vampire.text.01530" /></p>
                <p className="emb__bane-n"><CatalogText scope={"vampire"} value={selectedClan.bane} /></p>
              </div>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  const panelClan = clans.find(clan => clan.id === readClan) || selectedClan;

  // Détail d'un clan : panneau (ordinateur) ou dépli sous la ligne (mobile).
  const details = (clan) => (
    <>
      <p className="caps"><CatalogText scope={"vampire"} value={clan.title} /></p>
      <h2 className="cdet__name"><CatalogText scope={"vampire"} value={clan.name} /></h2>
      <blockquote className="cdet__quote"><CatalogText scope={"vampire"} value={clan.quote} /></blockquote>
      <p className="cdet__desc"><CatalogText scope={"vampire"} value={clan.description} /></p>
      <h3 className="caps"><SiteText contentKey="vampire.text.01529" /></h3>
      <p className="cdet__spec whitespace-pre-line"><CatalogText scope={"vampire"} value={clan.specificities} /></p>
      <div className="card card--corrupt cdet__bane">
        <p className="caps bane__k"><SiteText contentKey="vampire.text.01530" /></p>
        <h3 className="h-block"><CatalogText scope={"vampire"} value={clan.bane} /></h3>
        <p><CatalogText scope={"vampire"} value={clan.baneDescription} /></p>
      </div>
      <div className="cdet__rp">
        <h3 className="caps"><SiteText contentKey="vampire.text.01531" /></h3>
        <p><CatalogText scope={"vampire"} value={clan.roleplay} /></p>
      </div>
      {selectedClan?.id !== clan.id && (
        <button type="button" className="btn btn--outline cdet__choose" onClick={() => handleSelectClan(clan)}>
          {siteText("vampire.text.01528", { v0: displayText('vampire', clan.name) })}
        </button>
      )}
    </>
  );

  return (
    <div className="clanpage">
      <div className="threshold threshold--passage" aria-hidden="true" />
      <div className="content clansel">
        {renderSteps(1)}
        <header className="clansel__head">
          <h1 className="h-display" id={titleId}><SiteText contentKey="vampire.text.01524" /></h1>
          <p className="clansel__lead"><SiteText contentKey="vampire.text.01525" /></p>
          <div className="notice notice--seal"><AlertTriangle className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.01526" /></p></div>
          <p className="clansel__step"><SiteText contentKey="vampire.text.01527" /></p>
        </header>

        <div className="clansel__grid">
          <ul className="clans" role="radiogroup" aria-labelledby={titleId}>
            {clans.map((clan) => {
              const isSelected = selectedClan?.id === clan.id;
              const isRead = readClan === clan.id;
              return (
                <li key={clan.id} className={`clan${isSelected ? ' is-sel' : ''}${isRead ? ' is-read' : ''}`}>
                  <div className="clan__pick" role="radio" aria-checked={isSelected} tabIndex={0}
                    aria-label={siteText("vampire.text.01528", { v0: displayText('vampire', clan.name) })}
                    onKeyDown={e => { if (e.target === e.currentTarget && ['Enter', ' '].includes(e.key)) { e.preventDefault(); handleSelectClan(clan); } }}
                    onClick={() => handleSelectClan(clan)}>
                    <span className="clan__mark" aria-hidden="true" />
                    <span className="clan__txt">
                      <span className="clan__name">
                        <CatalogText scope={"vampire"} value={clan.name} />
                        {clan.id === 'salubri' && <Crown className="glyph" aria-hidden="true" />}
                        {clan.id === 'baali' && <span className="glyph glyph--t" aria-hidden="true">†</span>}
                      </span>
                      <span className="clan__title"><CatalogText scope={"vampire"} value={clan.title} /></span>
                      <span className="clan__short"><CatalogText scope={"vampire"} value={clan.shortDesc} /></span>
                    </span>
                  </div>
                  <button type="button" className="clan__more" aria-expanded={isRead}
                    onClick={() => setReadClan(isRead ? null : clan.id)}>
                    <span className="clan__more-l">{isRead ? <SiteText contentKey="vampire.text.01532" /> : <SiteText contentKey="vampire.text.01533" />}</span>
                    <ChevronDown className="ic chev" aria-hidden="true" />
                  </button>
                  {compact && isRead && <div className="cdet cdet--inline">{details(clan)}</div>}
                </li>
              );
            })}
          </ul>
          {!compact && panelClan && (
            <aside className="clansel__panel" aria-label={displayText('vampire', panelClan.name)}>
              <div className="cdet">{details(panelClan)}</div>
            </aside>
          )}
        </div>
      </div>

      {selectedClan && (
        <div className="cbar" role="region" aria-label={displayText('vampire', selectedClan.name)}>
          <div className="cbar__in">
            <span className="cbar__mark" aria-hidden="true" />
            <div className="cbar__who">
              <p className="cbar__name"><CatalogText scope={"vampire"} value={selectedClan.name} /></p>
              <p className="cbar__title"><CatalogText scope={"vampire"} value={selectedClan.title} /></p>
            </div>
            <button type="button" className="btn btn--outline cbar__go" onClick={() => { setStep(2); window.scrollTo(0, 0); }}>
              <SiteText contentKey="vampire.text.01534" /><ArrowRight className="ic" aria-hidden="true" />
            </button>
          </div>
          {errorLine(error, ' cbar__err')}
        </div>
      )}
    </div>
  );
}
