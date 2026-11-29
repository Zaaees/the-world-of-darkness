import SiteText from '../../../core/content/SiteText';
import { useSiteContent } from '../../../core/content/store';
import { useId, useState } from 'react';
import { BLOOD_ACTIONS, BLOOD_ACTION_CATEGORIES, SATURATION_THRESHOLDS, getActionPoints, getClanActions, normalizeClan } from '../../../data/bloodActions';
import { BLOOD_STAGES } from '../lib/bloodStages';
import { ActionCategory } from './BloodActions';
import BloodMemory from './BloodMemory';
import BloodStory from './BloodStory';
import VitaeProgress from './VitaeProgress';

// Catégories hors clan, dans l'ordre du catalogue.
const ACTION_CATEGORIES = Object.entries(BLOOD_ACTION_CATEGORIES)
  .filter(([id]) => id !== 'clan')
  .map(([id, category]) => ({ ...category, id, actions: BLOOD_ACTIONS.filter(action => action.category === id) }));

const pendingId = pending => (typeof pending === 'string' ? pending : pending?.action_id);

// Onglet Vitae (maquette vitae v7) : progression, votre sang, actions (voie du clan en premier), Mémoire du Sang.
// isNpc : pas de clé de rang pour un PNJ. Ni isMutating ni cooldowns ne sont montrés (journal, vitae tour 0).
export default function VitaeTab({ character, isNpc = false, submittingAction, onSubmitAction }) {
  useSiteContent();
  const headingId = useId();
  const history = character.history || [];
  const [loopOpen] = useState(() => history.length === 0);
  const level = Math.min(Math.max(character.bloodPotency || 1, 1), 5);
  const zenith = level >= 5;
  const stage = BLOOD_STAGES[level];
  const clanActions = getClanActions(character.clan || '');
  const completedActions = character.completedActions || [];
  const pendingActions = character.pendingActions || [];

  // Clé de rang : la voie de clan du rang courant ouvre le seuil ; les points s'accumulent en attendant.
  const keyId = `vitae_${normalizeClan(character.clan || '')}_${level}`;
  const rankKey = zenith || isNpc ? null : {
    done: history.some(h => h && h.reward && !h.refused && h.actionId === keyId),
    actionName: clanActions.find(action => action.id === keyId)?.name,
  };
  const pending = pendingActions.map(pendingId).map(id => BLOOD_ACTIONS.find(action => action.id === id))
    .filter(Boolean).map(action => ({ id: action.id, name: action.name, points: getActionPoints(action, level) }));

  const clanCategory = { id: 'clan', name: 'L’héritage de votre sang',
    description: zenith ? 'Votre puissance ne croît plus ; votre histoire continue.' : 'Des voies propres à votre lignée, enrichies à chaque niveau.',
    actions: zenith ? clanActions.filter(action => action.minBp === 5) : clanActions };
  const categoryProps = { character, completedActions, pendingActions, submittingAction, onSubmitAction };

  return (
    <div className="content vitae">
      <VitaeProgress level={level} points={character.saturationPoints} threshold={SATURATION_THRESHOLDS[level]}
        rankKey={rankKey} pending={pending} showLoop={!zenith} loopOpen={loopOpen} />
      <BloodStory stage={stage} clan={character.clan} zenith={zenith} />
      <section className="actions" id="actions" aria-labelledby={headingId}>
        <h2 className="h-block h-block--rule" id={headingId}><SiteText contentKey="vampire.text.01598" /></h2>
        <div className="cats">
          {zenith && <p className="note"><SiteText contentKey="vampire.text.01599" /></p>}
          <ActionCategory category={clanCategory} defaultOpen={zenith || Boolean(rankKey && !rankKey.done)} {...categoryProps} />
          {!zenith && ACTION_CATEGORIES.map(category => <ActionCategory key={category.id} category={category} {...categoryProps} />)}
        </div>
      </section>
      <BloodMemory history={history} />
    </div>
  );
}
