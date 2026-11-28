// site-content: migrated
import { useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import { Check } from 'lucide-react';
import { getOriginQuestionEntries } from '../../../data/originQuestions';

// L'Éveil de votre Sang (liens v5, scène clan-2) : trois réponses libres, compteur en direct (minimum 10 caractères).
export default function StarterPackStep({ selectedClan, answers, onAnswerChange }) {
  useSiteContent();
  const questions = getOriginQuestionEntries(selectedClan.id);
  return (
    <section className="origin" aria-labelledby="origin-title">
      <h2 className="h-block h-block--rule" id="origin-title"><SiteText contentKey="vampire.text.01478" /></h2>
      <p className="origin__intro"><SiteText contentKey="vampire.text.01479" /></p>
      {questions.map((question, index) => {
        const id = `origin-q${index + 1}`;
        const length = (answers[`q${index + 1}`] || '').trim().length;
        const ok = length >= 10;
        return (
          <div key={index} className={`q${ok ? ' is-ok' : ''}`}>
            <div className="q__label">
              <span className="q__n" aria-hidden="true">{index + 1}</span>
              <label htmlFor={id}><SiteText {...question} /></label>
            </div>
            <textarea id={id} className="input q__area" value={answers[`q${index + 1}`] || ''}
              onChange={e => onAnswerChange(`q${index + 1}`, e.target.value)}
              minLength={10} maxLength={6000} rows={5} aria-describedby={`${id}-count`} />
            <p className="q__count" id={`${id}-count`}>
              {ok && <Check className="ic" aria-hidden="true" />}<b>{length}</b><SiteText contentKey="vampire.text.01480" />
            </p>
          </div>
        );
      })}
    </section>
  );
}
