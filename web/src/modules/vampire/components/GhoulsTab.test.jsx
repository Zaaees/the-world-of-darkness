import React from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import GhoulsTab from './GhoulsTab';

const blood = (id, over) => ({id, name: `Goule ${id}`, type: 'blood', status: 'actif', ...over});

afterEach(() => vi.restoreAllMocks());

const openForm = name => {
  fireEvent.click(screen.getByRole('button', {name: /Nouvelle Goule/i}));
  if (name) fireEvent.change(screen.getByLabelText(/Nom/), {target: {value: name}});
};

describe('Registre de goules', () => {
  it('bloque « Créer Goule » sous 3 Vitae, raison liée, sans appel', () => {
    const save = vi.fn();
    render(<GhoulsTab clan="ventrue" bloodPotency={4} vitae={2} maxVitae={18} onUpdateGhouls={save}/>);
    openForm('Marcus');
    const create = screen.getByRole('button', {name: /^Créer Goule$/});
    expect(create).toHaveAttribute('aria-disabled', 'true');
    expect(create).not.toBeDisabled();
    const reason = document.getElementById(create.getAttribute('aria-describedby'));
    expect(reason).toHaveTextContent('Vitae insuffisante : lier une goule de sang coûte 3 Vitae, vous en avez 2. « Créer Goule » reste indisponible tant que votre Vitae est sous 3.');
    fireEvent.click(create);
    expect(save).not.toHaveBeenCalled();
  });

  it('montre la dépense avant de créer une goule de sang', () => {
    render(<GhoulsTab clan="ventrue" bloodPotency={4} vitae={10} maxVitae={18} onUpdateGhouls={vi.fn()}/>);
    openForm('Marcus');
    expect(screen.getByText('Après création :')).toBeInTheDocument();
    expect(screen.getByText('Vitae 10 → 7 · Soif 2 → 3')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: /^Créer Goule$/})).not.toHaveAttribute('aria-disabled');
  });

  it('prévient quand la goule viderait la Vitae', () => {
    render(<GhoulsTab clan="ventrue" bloodPotency={4} vitae={3} maxVitae={18} onUpdateGhouls={vi.fn()}/>);
    openForm('Marcus');
    expect(screen.getByRole('alert')).toHaveTextContent('Cette goule viderait votre Vitae : Soif 5, frénésie.');
  });

  it('remplace le bouton par 01278 quand la limite est atteinte sans goule de l’Esprit possible', () => {
    render(<GhoulsTab clan="toreador" bloodPotency={2} vitae={8} maxVitae={8} ghouls={[blood('a'), blood('b')]} onUpdateGhouls={vi.fn()}/>);
    expect(screen.queryByRole('button', {name: /Nouvelle Goule/i})).not.toBeInTheDocument();
    expect(screen.getByText('Limite de goules de sang atteinte')).toBeInTheDocument();
  });

  it('écrit la limite à côté du choix « Goule de Sang » quand l’Esprit reste possible', () => {
    const ghouls = [1, 2, 3, 4, 5].map(n => blood(String(n)));
    render(<GhoulsTab clan="ventrue" bloodPotency={4} vitae={10} maxVitae={18} ghouls={ghouls} onUpdateGhouls={vi.fn()}/>);
    openForm();
    expect(screen.getByText('Limite atteinte (5 / 5)')).toBeInTheDocument();
    expect(screen.getByText("Goule de l'Esprit : aucune Vitae versée.")).toBeInTheDocument();
  });

  it('libère une goule après une confirmation en ligne, sans window.confirm', () => {
    const confirm = vi.spyOn(window, 'confirm');
    const save = vi.fn().mockResolvedValue({});
    render(<GhoulsTab clan="ventrue" bloodPotency={4} ghouls={[blood('a', {name: 'Marcus'}), blood('b')]} onUpdateGhouls={save}/>);
    fireEvent.click(screen.getByRole('button', {name: 'Libérer Marcus'}));
    const group = screen.getByRole('group', {name: 'Êtes-vous sûr de vouloir libérer cette goule ?'});
    expect(group).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent('Annuler');
    fireEvent.click(screen.getByRole('button', {name: /^Libérer$/}));
    expect(save).toHaveBeenCalledWith([expect.objectContaining({id: 'b'})]);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('dit les limites avec « Puissance », sans « BP » ni « réserve »', () => {
    const {container} = render(<GhoulsTab clan="ventrue" bloodPotency={4} vitae={10} maxVitae={18} onUpdateGhouls={vi.fn()}/>);
    openForm();
    expect(container.textContent).not.toMatch(/\bBP\b|réserve/i);
    expect(container.textContent).toContain('Limitée par la Puissance');
    expect(container.textContent).not.toContain('Le sang versé à sa création ne vous est pas rendu');
  });
});
