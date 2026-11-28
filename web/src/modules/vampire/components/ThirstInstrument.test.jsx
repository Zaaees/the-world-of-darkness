import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ThirstInstrument from './ThirstInstrument';

describe('ThirstInstrument', () => {
  it('expose un role meter avec une lecture Soif / Vitae', () => {
    render(<ThirstInstrument vitae={7} max={12} variant="mast" />);
    const meter = screen.getByRole('meter');
    expect(meter).toHaveAttribute('aria-valuetext', 'Soif 2 sur 5, Vitae 7 sur 12');
    expect(meter).toHaveAttribute('aria-valuenow', '2');
    expect(meter.querySelectorAll('.thirst-pips i.on')).toHaveLength(2);
  });

  it('affiche « frénésie » à Vitae 0', () => {
    render(<ThirstInstrument vitae={0} max={8} variant="mast" />);
    const meter = screen.getByRole('meter');
    expect(screen.getByText('frénésie')).toBeInTheDocument();
    expect(meter.getAttribute('aria-valuetext')).toMatch(/, frénésie$/);
    expect(meter).toHaveClass('thirst--frenzy');
  });

  it("n'affiche pas « frénésie » hors Soif 5", () => {
    render(<ThirstInstrument vitae={4} max={8} variant="inline" />);
    expect(screen.queryByText('frénésie')).toBeNull();
  });

  it("montre l'aperçu d'une dépense", () => {
    const { container } = render(<ThirstInstrument vitae={7} max={12} preview={4} variant="inline" />);
    expect(screen.getByText('Vitae 7 → 4 · Soif 2 → 3')).toBeInTheDocument();
    expect(container.querySelectorAll('.thirst-pips i.next')).toHaveLength(1);
  });
});
