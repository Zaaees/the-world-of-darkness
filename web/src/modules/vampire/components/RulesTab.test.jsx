import React from 'react';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import RulesTab from './RulesTab';

describe('Règlement : Lien de sang', () => {
  it("décrit le Lien de sang dans la section Alimentation", () => {
    const {container} = render(<RulesTab setActiveTab={() => {}} />);
    const section = container.querySelector('#hunting');
    const text = section.textContent;
    expect(text).toContain('Le Lien de sang');
    expect(text).toContain("Boire le sang d'un vampire, c'est commencer à l'aimer.");
    expect(text).toContain('Chaque gorgée resserre le lien d\'un cran ; à la troisième, vous êtes lié');
    expect(text).toContain('Offrir mon sang');
    expect(text).toContain('Défier le lien');
    expect(text).toContain("Lié, vous n'avez qu'un maître : aucun autre sang");
    expect(text).toContain('Note : une goule de sang est liée au troisième stade dès sa création');
    expect(text).toContain('Au Zénith, boire un autre vampire vous nourrit sans vous lier.');
  });
});

// matchMedia piloté par le test : la largeur peut changer après le rendu (rotation, redimensionnement).
function mockMedia(initial) {
  let matches = initial;
  const listeners = new Set();
  window.matchMedia = query => ({
    media: query,
    get matches() { return matches; },
    addEventListener: (type, fn) => listeners.add(fn),
    removeEventListener: (type, fn) => listeners.delete(fn),
  });
  return next => act(() => { matches = next; listeners.forEach(fn => fn({matches: next})); });
}
const body = id => document.getElementById(`b-${id}`);

afterEach(() => { delete window.matchMedia; window.history.replaceState(null, '', '/'); });

describe('Règlement : sommaire et sections', () => {
  it("suit matchMedia dans les deux sens : tout ouvert sur ordinateur, accordéon sur mobile", () => {
    const setMobile = mockMedia(false);
    render(<RulesTab setActiveTab={() => {}} />);
    expect(body('tools')).toBeVisible();
    expect(body('beast')).toBeVisible();
    expect(screen.queryByRole('button', {name: /Vos Outils Narratifs/})).not.toBeInTheDocument();
    setMobile(true);
    // Mobile : une section ouverte au plus (la section courante reste ouverte au passage).
    expect(document.querySelectorAll('.sec__body:not([hidden])').length).toBeLessThanOrEqual(1);
    const toggle = screen.getByRole('button', {name: /Vos Outils Narratifs/});
    expect(toggle).toHaveAttribute('aria-controls', 'b-tools');
    if (toggle.getAttribute('aria-expanded') === 'true') fireEvent.click(toggle);
    expect(body('tools')).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(body('tools')).toBeVisible();
    expect(document.querySelectorAll('.sec__body:not([hidden])').length).toBe(1);
    setMobile(false);
    expect(body('tools')).toBeVisible();
    expect(body('beast')).toBeVisible();
  });

  it('ouvre la section de l’ancre au chargement et à chaque changement', () => {
    mockMedia(true);
    window.history.replaceState(null, '', '/#vitae');
    render(<RulesTab setActiveTab={() => {}} />);
    expect(body('vitae')).toBeVisible();
    expect(body('hunting')).not.toBeVisible();
    act(() => {
      window.history.replaceState(null, '', '/#hunting');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(body('hunting')).toBeVisible();
    expect(body('vitae')).not.toBeVisible();
  });

  it('dit « Puissance » et « Vitae » : ni BP, ni Rang n, ni réserve', () => {
    const {container} = render(<RulesTab setActiveTab={() => {}} />);
    const text = container.textContent;
    expect(text).not.toMatch(/\bBP\b/);
    expect(text).not.toMatch(/Rang \d/);
    expect(text).not.toMatch(/réserve/i);
    expect(text).toContain('Soif Croissante');
    expect(text).toContain('Puissance 4 (Sang Puissant)');
  });

  it('titre le tableau des paliers « Les Paliers de Puissance »', () => {
    render(<RulesTab setActiveTab={() => {}} />);
    expect(screen.getByRole('heading', {name: 'Les Paliers de Puissance'})).toBeInTheDocument();
  });

  // Laisse passer les requestAnimationFrame (land() pose le titre à la frame suivante).
  const frames = () => act(() => new Promise(resolve => setTimeout(resolve, 50)));

  it('ne saute pas à l’ancre quand la largeur franchit 760 px (rotation, redimensionnement)', async () => {
    const setMobile = mockMedia(false);
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    window.history.replaceState(null, '', '/#vitae');
    render(<RulesTab setActiveTab={() => {}} />);
    await frames();
    expect(scroll).toHaveBeenCalled(); // l'ancre du chargement est bien posée
    const other = screen.getAllByRole('link', {name: /Gestion de la Soif/})[0]; // lien du sommaire
    other.focus();
    scroll.mockClear();
    setMobile(true);
    await frames();
    setMobile(false);
    await frames();
    expect(scroll).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(other);
    delete Element.prototype.scrollIntoView;
  });

  it('garde le focus sur le bouton d’accordéon qui ouvre une section', async () => {
    mockMedia(true);
    render(<RulesTab setActiveTab={() => {}} />);
    const toggle = screen.getByRole('button', {name: /La Bête et la Frénésie/});
    toggle.focus();
    fireEvent.click(toggle);
    await frames();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toBe(toggle);
  });
});
