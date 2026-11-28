import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import { useId, useState } from 'react';
import { ChevronDown, Clock, Send, Skull } from 'lucide-react';
import { getActionPoints, isActionVisible, isActionCompleted } from '../../../data/bloodActions';
import CategoryIcon from './CategoryIcon';

const pendingId = pending => (typeof pending === 'string' ? pending : pending?.action_id);

// Carte d'action (vitae v7) : points en or, « Pistes » repliées, « Soumettre au MJ » en contour or.
// Indisponible : aria-disabled (jamais disabled natif), la raison est liée par aria-describedby.
export function ActionButton({ action, isDisabled, isPending, isCompleted, isSubmitting, onSubmit }) {
  useSiteContent();
  const chipId = useId();
  const terminal = action.points === 0;
  const unavailable = isDisabled || terminal || isPending || isCompleted || isSubmitting;
  return (
    <article className={`act${isPending ? ' act--pending' : ''}`}>
      <header className="act__head">
        <h4 className="act__name"><CatalogText scope={"vampire"} value={action.name} /></h4>
        <span className={`act__pts${terminal ? ' act__pts--legacy' : ''}`}>{terminal ? siteText("vampire.text.01199") : `+${action.points}`}</span>
      </header>
      {isPending && <span className="chip" id={chipId}><Clock className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01203" /></span>}
      <p className="act__desc"><CatalogText scope={"vampire"} value={action.description} /></p>
      <details className="hints">
        <summary><SiteText contentKey="vampire.text.01200" /></summary>
        <ul>{action.hints.map(hint => <li key={hint}><CatalogText scope={"vampire"} value={hint} /></li>)}</ul>
      </details>
      {!terminal && <div className="act__foot">
        <button type="button" className="btn btn--outline btn--sm"
          aria-disabled={unavailable ? 'true' : undefined} aria-busy={isSubmitting ? 'true' : undefined}
          aria-describedby={isPending ? chipId : undefined}
          onClick={() => { if (!unavailable) onSubmit(action); }}>
          {isSubmitting ? <span className="spinner" aria-hidden="true" /> : isPending ? <Clock className="ic" aria-hidden="true" /> : !isCompleted && <Send className="ic" aria-hidden="true" />}
          {isSubmitting ? siteText("vampire.text.01201") : isCompleted ? siteText("vampire.text.01202") : isPending ? siteText("vampire.text.01203") : siteText("vampire.text.01204")}
        </button>
      </div>}
    </article>
  );
}

// Catégorie repliable : fermée, elle montre ses actions disponibles et en attente.
export function ActionCategory({ category, character, completedActions = [], pendingActions = [], submittingAction, onSubmitAction, defaultOpen = false }) {
  useSiteContent();
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const nameId = useId();
  const descId = useId();
  const countsId = useId();
  const level = character.bloodPotency || 1;
  const actions = category.actions
    .filter(action => isActionVisible(action, level) && !isActionCompleted(action, completedActions))
    .map(action => ({ ...action, points: getActionPoints(action, level) }));
  if (!actions.length) return null;
  const isPending = action => pendingActions.some(pending => pendingId(pending) === action.id);
  const pendingCount = actions.filter(isPending).length;
  const available = actions.length - pendingCount;
  const legacy = actions.every(action => action.points === 0);
  const id = category.id || 'clan';
  return <section className={`cat cat--${id}`}>
    <h3 className="cat__h">
      <button type="button" className="cat__head" aria-expanded={isOpen} aria-labelledby={nameId}
        aria-describedby={category.description ? `${descId} ${countsId}` : countsId} onClick={() => setIsOpen(!isOpen)}>
        <span className="cat__ic"><CategoryIcon id={id} /></span>
        <span className="cat__txt">
          <span className="cat__name" id={nameId}><CatalogText scope={"vampire"} value={category.name} /></span>
          {category.description && <span className="cat__desc" id={descId}><CatalogText scope={"vampire"} value={category.description} /></span>}
        </span>
        <span className="cat__counts" id={countsId}>
          {legacy ? (
            <span className="count">{actions.length === 1 ? siteText("vampire.text.03079") : siteText("vampire.text.03080", { v1: actions.length })}</span>
          ) : available > 0 && (
            <span className="count">{available === 1 ? siteText("vampire.text.03077") : siteText("vampire.text.03076", { v1: available })}</span>
          )}
          {pendingCount > 0 && <span className="count count--pending"><Clock className="ic" aria-hidden="true" />{siteText("vampire.text.03078", { v1: pendingCount })}</span>}
        </span>
        <ChevronDown className="ic chev" aria-hidden="true" />
      </button>
    </h3>
    {isOpen && <div className="cat__body">
      {category.warning && <p className="warn"><Skull className="ic" aria-hidden="true" /><span><CatalogText scope="vampire" value={category.warning} /></span></p>}
      <div className="acts">
        {actions.map(action => <ActionButton key={action.id}
          action={action} isDisabled={level >= 5}
          isPending={isPending(action)}
          isCompleted={false} isSubmitting={submittingAction === action.id} onSubmit={onSubmitAction} />)}
      </div>
    </div>}
  </section>;
}
