import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

// Un pli : sur ordinateur, un simple titre et son texte ; sous 760 px, le titre devient un bouton qui replie le texte.
export default function Fold({ level, className, compact, label, children }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const Heading = level;
  const shown = !compact || open;
  return (
    <div className={`fold${className ? ` ${className}` : ''}${compact && open ? ' is-open' : ''}`}>
      <Heading className="fold__h">
        {compact ? (
          <button type="button" className="fold__head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
            {label}
            <ChevronDown className="ic chev" aria-hidden="true" />
          </button>
        ) : <span className="fold__head">{label}</span>}
      </Heading>
      {shown && <div className="fold__body" id={bodyId}>{children}</div>}
    </div>
  );
}
