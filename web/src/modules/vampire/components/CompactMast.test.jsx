import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CompactMast from './CompactMast';
import { updateContentState } from '../../../core/content/store';

const base = { name: 'Aurore de Vasconcelos', clan: 'toreador', potency: 2, stage: 'Sang Vif', player: 'Joueuse', vitae: 4, max: 8 };

afterEach(() => {
  cleanup();
  updateContentState({ editing: false, editableScopes: [], values: {} });
});

describe('CompactMast', () => {
  it('garde « Règlement » et « Déconnexion », chacun avec un aria-label', () => {
    const onRules = vi.fn();
    const onLogout = vi.fn();
    render(<CompactMast {...base} onRules={onRules} onLogout={onLogout} />);
    const rules = screen.getByRole('button', { name: 'Règlement' });
    const logout = screen.getByRole('button', { name: 'Déconnexion' });
    expect(rules).toHaveAttribute('aria-label', 'Règlement');
    expect(logout).toHaveAttribute('aria-label', 'Déconnexion');
    fireEvent.click(rules);
    fireEvent.click(logout);
    expect(onRules).toHaveBeenCalledTimes(1);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('laisse le stade « Sang Vif » dans le DOM, marqué .who__gen', () => {
    const { container } = render(<CompactMast {...base} />);
    const gen = container.querySelector('.who__line > .nowrap.who__gen');
    expect(gen).not.toBeNull();
    expect(gen).toHaveTextContent('Sang Vif');
    expect(container.querySelector('.who__line')).toHaveTextContent(/toreador.*Puissance 2.*Sang Vif/);
  });

  it("montre l'instrument Soif / Vitae du personnage en mode joueur", () => {
    render(<CompactMast {...base} />);
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', 'Soif 2 sur 5, Vitae 4 sur 8');
  });

  it('calcule la Vitae max depuis la Puissance quand elle manque', () => {
    render(<CompactMast {...base} vitae={9} max={null} potency={3} />);
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', 'Soif 1 sur 5, Vitae 9 sur 12');
  });

  it('garde un max de Vitae à 0 venu du serveur : Soif 5, sans le remplacer par la Puissance', () => {
    render(<CompactMast {...base} vitae={4} max={0} potency={3} />);
    const meter = screen.getByRole('meter');
    expect(meter).toHaveAttribute('aria-valuenow', '5');
    expect(meter.getAttribute('aria-valuetext')).toMatch(/^Soif 5 sur 5, Vitae 4 sur 0/);
  });

  it('en mode gm, ni instrument ni « Joué par »', () => {
    const { container } = render(<CompactMast {...base} mode="gm" name="Tableau de Bord MJ" />);
    expect(screen.queryByRole('meter')).toBeNull();
    expect(container).not.toHaveTextContent('Joué par');
    expect(container.querySelector('.mast')).toHaveClass('mast--compact', 'mast--gm');
    expect(screen.getByRole('button', { name: 'Règlement' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Déconnexion' })).toBeInTheDocument();
  });

  it('en mode npc, ni instrument ni « Joué par », avec la ligne « PNJ · clan »', () => {
    const { container } = render(<CompactMast {...base} mode="npc" />);
    expect(screen.queryByRole('meter')).toBeNull();
    expect(container).not.toHaveTextContent('Joué par');
    expect(container.querySelector('.mast')).toHaveClass('mast--gm', 'mast--npc');
    expect(container.querySelector('.who__line')).toHaveTextContent(/PNJ.*toreador.*Puissance 2/);
  });

  it('accueille des outils en plus (bouton MJ)', () => {
    render(<CompactMast {...base}><button type="button">MJ</button></CompactMast>);
    expect(screen.getByRole('button', { name: 'MJ' })).toBeInTheDocument();
  });

  it("garde le nom dans un seul élément clampé, même quand SiteText est en mode édition", () => {
    updateContentState({ editing: true, editableScopes: ['vampire'], values: {} });
    const { container, rerender } = render(<CompactMast {...base} name="" />);
    let names = container.querySelectorAll('.who__name');
    expect(names).toHaveLength(1);
    // Le nom de repli passe par SiteText : un span de plus, à l'intérieur du même élément clampé.
    expect(names[0].querySelector('[data-site-content-key]')).not.toBeNull();
    expect(names[0].children).toHaveLength(1);
    expect(names[0].firstElementChild.tagName).toBe('SPAN');
    // La ligne clan garde ses trois segments enfants directs malgré les span d'édition.
    const segments = container.querySelectorAll('.who__line > .nowrap');
    expect(segments).toHaveLength(3);
    expect(segments[2]).toHaveClass('who__gen');
    expect(segments[2].querySelector('[data-site-content-key]')).not.toBeNull();

    rerender(<CompactMast {...base} />);
    names = container.querySelectorAll('.who__name');
    expect(names).toHaveLength(1);
    expect(names[0].children).toHaveLength(0);
    expect(names[0]).toHaveTextContent('Aurore de Vasconcelos');
  });
});
