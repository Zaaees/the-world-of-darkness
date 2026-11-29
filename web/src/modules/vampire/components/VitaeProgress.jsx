import CatalogText from '../../../core/content/CatalogText';
import SiteText from '../../../core/content/SiteText';
import { displayText, siteText, useSiteContent } from '../../../core/content/store';
import { useId } from 'react';
import { Check, ChevronDown, Clock, Crown, KeyRound, Lock, LockOpen } from 'lucide-react';
import { BLOOD_STAGES, STAGE_LEVELS } from '../lib/bloodStages';

// Tête de l'onglet Vitae (vitae v7) : Épaississement du Sang en or, rail des cinq stades, et un panneau
// « Où en est votre sang » qui résume l'état (clé de rang, actions en attente) sans jamais suggérer d'action.
// rankKey : null (PNJ, pas de clé) ou { done, actionName } ; pending : [{ id, name, points }].
export default function VitaeProgress({ level, points = 0, threshold, rankKey = null, pending = [], showLoop = false, loopOpen = false }) {
  useSiteContent();
  const gradientId = `vp-bar-${useId().replace(/[^\w-]/g, '')}`;
  const zenith = level >= 5;
  const next = BLOOD_STAGES[level + 1];
  const max = threshold || 100;
  const current = Math.max(0, Number(points) || 0);
  const percent = Math.min(100, (current / max) * 100);
  const remaining = Math.max(0, max - current);
  const closed = Boolean(rankKey && !rankKey.done);
  const nextTitle = next ? displayText('vampire', next.title) : siteText('vampire.text.01566');
  const valueText = rankKey
    ? siteText(closed ? 'vampire.text.03086' : 'vampire.text.03085', { v1: current, v2: max })
    : undefined;

  const rail = (
    <ol className="rail" aria-label={siteText('vampire.text.03087')}>
      {STAGE_LEVELS.map(n => (
        <li key={n} className={`rail__s rail__s--${n < level ? 'done' : n === level ? 'cur' : 'next'}`}
          aria-current={n === level ? 'step' : undefined}>
          <span className="rail__d" aria-hidden="true" />
          <span className="rail__n">{n}</span>
          <span className="rail__t"><CatalogText scope="vampire" value={BLOOD_STAGES[n].rank} /></span>
        </li>
      ))}
    </ol>
  );

  return (
    <div className={`hero${zenith ? ' hero--zenith' : ''}`}>
      {zenith ? (
        <div className="prog prog--zenith">
          <span className="zenith__ic"><Crown className="ic" aria-hidden="true" /></span>
          <p className="prog__zt"><SiteText contentKey="vampire.text.01561" /></p>
          <p className="prog__zd"><SiteText contentKey="vampire.text.01562" /></p>
          {rail}
        </div>
      ) : (
        <div className="prog">
          <div className="prog__top">
            <p className="caps prog__label"><SiteText contentKey="vampire.text.01563" /></p>
            <p className="legend"><SiteText contentKey="vampire.text.03058" /></p>
          </div>
          <p className="prog__value"><b>{current}</b> <span>/ {max}</span></p>
          <div className={`bar${closed ? ' bar--blocked' : ''}`} role="progressbar" aria-label={siteText('vampire.text.01563')}
            aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(current, max)} aria-valuetext={valueText}>
            <svg className="bar__fill" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <defs><linearGradient id={gradientId}><stop offset="0" /><stop offset="1" /></linearGradient></defs>
              <rect width={percent} height="10" fill={`url(#${gradientId})`} />
            </svg>
            {rankKey && <span className={`gate gate--${closed ? 'closed' : 'open'}`}>
              {closed ? <Lock className="ic" aria-hidden="true" /> : <LockOpen className="ic" aria-hidden="true" />}
            </span>}
          </div>
          <p className="prog__under">
            <span><SiteText contentKey="vampire.text.01565" /><b>{next ? <CatalogText scope="vampire" value={next.title} /> : nextTitle}</b></span>
            {rankKey && <span className={`prog__gate${closed ? ' prog__gate--closed' : ''}`}>
              <SiteText contentKey={closed ? 'vampire.text.03065' : 'vampire.text.03064'} />
            </span>}
          </p>
          {rail}
        </div>
      )}

      <a className="jump" href="#actions"><SiteText contentKey="vampire.text.03059" /><ChevronDown className="ic" aria-hidden="true" /></a>

      <aside className="now" aria-label={siteText('vampire.text.03060')}>
        <p className="caps now__kicker"><SiteText contentKey="vampire.text.03060" /></p>
        <p className="now__lead">
          {zenith ? siteText('vampire.text.03063')
            : closed ? siteText(remaining === 1 ? 'vampire.text.03090' : 'vampire.text.03062', { v1: remaining, v2: max })
              : siteText(remaining === 1 ? 'vampire.text.03089' : 'vampire.text.03061', { v1: remaining, v2: nextTitle })}
        </p>
        {!zenith && rankKey && (
          <div className={`key key--${closed ? 'missing' : 'done'}`}>
            <span className="key__node">{closed ? <KeyRound className="ic" aria-hidden="true" /> : <Check className="ic" aria-hidden="true" />}</span>
            <div>
              {closed ? (
                <p className="key__rule">
                  <SiteText contentKey="vampire.text.03068" /> <b>{next ? <CatalogText scope="vampire" value={next.title} /> : nextTitle}</b>
                  {rankKey.actionName && <> · <SiteText contentKey="vampire.text.03069" /> <b>« <CatalogText scope="vampire" value={rankKey.actionName} /> »</b></>}
                </p>
              ) : rankKey.actionName && (
                <p className="key__rule">
                  <SiteText contentKey="vampire.text.03066" /> « <CatalogText scope="vampire" value={rankKey.actionName} /> » · {siteText('vampire.text.03067', { v1: level })}
                </p>
              )}
              <p className="key__line">{siteText(closed ? 'vampire.text.02990' : 'vampire.text.02989', { v0: level })}</p>
            </div>
          </div>
        )}
        <div className="pend">
          <p className="caps caps--muted"><SiteText contentKey="vampire.text.01203" />{pending.length > 0 && ` · ${pending.length}`}</p>
          {pending.length > 0 ? (
            <ul>
              {pending.map(action => (
                <li key={action.id}>
                  <Clock className="ic" aria-hidden="true" />
                  <span><CatalogText scope="vampire" value={action.name} /></span>
                  {action.points > 0 && <span className="pend__pts">+{action.points}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="pend__none"><SiteText contentKey="vampire.text.03070" /></p>
          )}
        </div>
      </aside>

      {showLoop && (
        <details className="loop-wrap" open={loopOpen}>
          <summary className="loop__sum"><span className="caps caps--muted"><SiteText contentKey="vampire.text.03071" /></span></summary>
          <ol className="loop">
            {['vampire.text.03072', 'vampire.text.03073', 'vampire.text.03074', 'vampire.text.03075'].map((key, i) => (
              <li key={key}><span className="loop__n">{i + 1}</span><span><SiteText contentKey={key} /></span></li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
