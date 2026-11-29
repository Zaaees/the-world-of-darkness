import React from 'react';
import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import WriteStatus from './WriteStatus';

describe('WriteStatus', () => {
  it('ne dit rien au repos', () => {
    const {container} = render(<WriteStatus state="idle" />);
    expect(container).toHaveTextContent('');
  });

  it('annonce l’écriture en cours', () => {
    render(<WriteStatus state="saving" />);
    expect(screen.getByRole('status')).toHaveTextContent('Sauvegarde en cours...');
  });

  it('annonce l’heure de sauvegarde (HH:MM)', () => {
    render(<WriteStatus state="saved" savedAt={new Date(2026, 10, 28, 9, 5)} />);
    expect(screen.getByRole('status').textContent).toBe('Sauvegardé à 09:05');
  });

  it('affiche une erreur en alerte', () => {
    render(<WriteStatus state="error" message="Le stade n'a pas pu être enregistré." />);
    expect(screen.getByRole('alert')).toHaveTextContent("ErreurLe stade n'a pas pu être enregistré.");
  });
});
