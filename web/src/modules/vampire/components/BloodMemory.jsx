import SiteText from '../../../core/content/SiteText';
import { useSiteContent } from '../../../core/content/store';
import { useState } from 'react';
import { BookOpen, Check, ChevronDown, Clock, Crown, X } from 'lucide-react';

// Mémoire du Sang (vitae v7) : accordion du socle ; replié, il montre le dernier événement.
// Ouvert, le plus récent en haut ; points d'action et montées de niveau en or (décision de Zaès).
const kindOf = entry => (entry.refused ? 'refused' : entry.type === 'levelup' ? 'levelup' : entry.type === 'pending' ? 'pending' : 'action');
const ICONS = { refused: X, levelup: Crown, pending: Clock, action: Check };
const dateOf = entry => new Date(entry.date).toLocaleDateString();

export default function BloodMemory({ history = [] }) {
  useSiteContent();
  const [open, setOpen] = useState(false);
  const entries = [...history].filter(Boolean).reverse();
  const last = entries[0];
  return (
    <section className="memory">
      <button type="button" className="accordion memory__head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <BookOpen className="ic" aria-hidden="true" />
        <span className="memory__txt">
          <span><SiteText contentKey="vampire.text.01600" /></span>
          {!open && last && <span className="memory__last"><SiteText contentKey="vampire.text.03081" /> {last.text} · {dateOf(last)}</span>}
        </span>
        <ChevronDown className="ic chev" aria-hidden="true" />
      </button>
      {open && (entries.length > 0 ? (
        <ul className="hist">
          {entries.map((entry, i) => {
            const kind = kindOf(entry);
            const Icon = ICONS[kind];
            return (
              <li key={entry.submissionId || i} className={`h h--${kind}`}>
                <span className="h__ic"><Icon className="ic" aria-hidden="true" /></span>
                <span className="h__txt">{entry.text}</span>
                <time dateTime={entry.date}>{dateOf(entry)}</time>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="hist-empty"><SiteText contentKey="vampire.text.01601" /></p>
      ))}
    </section>
  );
}
