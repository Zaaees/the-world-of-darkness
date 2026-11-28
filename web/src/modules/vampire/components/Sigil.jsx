import React from 'react';
import { SIGILS } from '../lib/sigils';

// Sigle de discipline (disciplines v7) : décoratif, toujours aria-hidden ; le nom de la discipline est écrit à côté.
// size : 'xs' (22 px, sans losange) · 'sm' (36) · undefined (44) · 'lg' (64) · 'xl' (76). Discipline inconnue : losange seul.
export default function Sigil({ discipline, size, dim = false }) {
  const elements = SIGILS[String(discipline || '').toLowerCase()] || [];
  const className = ['sigil', size && `sigil--${size}`, dim && 'sigil--dim'].filter(Boolean).join(' ');
  return (
    <span className={className} aria-hidden="true" data-sigil={String(discipline || '').toLowerCase() || undefined}>
      <svg viewBox="0 0 24 24" focusable="false">
        {elements.map(([tag, attrs], i) => React.createElement(tag, { key: i, ...attrs }))}
      </svg>
    </span>
  );
}
