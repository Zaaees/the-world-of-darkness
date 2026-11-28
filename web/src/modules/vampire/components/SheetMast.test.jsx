import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SheetMast from './SheetMast';

const base = { name: 'Aurore', clan: 'toreador', potency: 2, stage: 'Sang Vif', player: 'Joueuse' };

describe('SheetMast', () => {
  it("calcule la Vitae max depuis la Puissance seulement quand elle manque", () => {
    render(<SheetMast {...base} vitae={6} max={null} potency={3} />);
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', 'Soif 2 sur 5, Vitae 6 sur 12');
  });

  it('garde un max de Vitae à 0 venu du serveur : Soif 5', () => {
    render(<SheetMast {...base} vitae={4} max={0} />);
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '5');
  });

  it("n'affiche pas d'instrument tant que la Vitae n'est pas connue", () => {
    render(<SheetMast {...base} vitae={null} max={8} />);
    expect(screen.queryByRole('meter')).toBeNull();
  });
});
