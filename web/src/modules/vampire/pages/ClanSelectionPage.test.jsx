import React from 'react';
import {fireEvent, render, screen, within} from '@testing-library/react';
import {beforeEach, describe, expect, it} from 'vitest';
import ClanSelection from './ClanSelectionPage';

beforeEach(() => localStorage.clear());

describe('Choix du clan', () => {
  it('« Choisis ton lignage », détail dans le panneau, « Continuer » en contour or', () => {
    render(<ClanSelection userId="1" guildId="2"/>);
    expect(screen.getByRole('heading', {level: 1, name: 'Choisis ton lignage'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', {name: 'Choisir Toreador'}));
    const panel = screen.getByRole('complementary', {name: 'Toreador'});
    expect(panel).toHaveClass('clansel__panel');
    expect(panel).toHaveTextContent('Spécificités');
    const go = screen.getByRole('button', {name: /Continuer vers l'Étreinte/});
    expect(go).toHaveClass('btn', 'btn--outline');
    expect(go).not.toHaveClass('btn--primary');
  });

  it('lit un autre clan sans perdre la sélection, puis le choisit depuis le panneau', () => {
    render(<ClanSelection userId="1" guildId="2"/>);
    fireEvent.click(screen.getByRole('radio', {name: 'Choisir Toreador'}));
    const ventrue = screen.getByRole('radio', {name: 'Choisir Ventrue'}).closest('li');
    fireEvent.click(within(ventrue).getByRole('button', {name: /Voir les détails/}));
    expect(screen.getByRole('complementary', {name: 'Ventrue'})).toBeInTheDocument();
    expect(screen.getByRole('radio', {name: 'Choisir Toreador'})).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', {name: 'Choisir Ventrue'}));
    expect(screen.getByRole('radio', {name: 'Choisir Ventrue'})).toHaveAttribute('aria-checked', 'true');
  });

  it('bloque « Confirmer l’Incarnation » en aria-disabled avec la raison écrite', () => {
    render(<ClanSelection userId="1" guildId="2"/>);
    fireEvent.click(screen.getByRole('radio', {name: 'Choisir Toreador'}));
    fireEvent.click(screen.getByRole('button', {name: /Continuer vers l'Étreinte/}));
    const confirm = screen.getByRole('button', {name: /Confirmer l'Incarnation/});
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(document.getElementById(confirm.getAttribute('aria-describedby'))).toHaveTextContent('Encore 3 réponses à compléter : au moins 10 caractères chacune.');
  });
});
