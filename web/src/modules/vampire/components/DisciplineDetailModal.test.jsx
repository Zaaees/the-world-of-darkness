import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import DisciplineDetailModal from './DisciplineDetailModal';
import { updateContentState } from '../../../core/content/store';

afterEach(cleanup);

const presence = { id: 'presence', name: 'Présence' };
const auspex = { id: 'auspex', name: 'Auspex' };
const majesty = { id: 'presence-5-majesty', level: 5, name: 'Majesté', bloodCost: 9, duration: 'scene', description: 'Nul n’ose agir contre toi.' };
const passive = { id: 'fortitude-1-resilience', level: 1, name: 'Résilience', bloodCost: 0, duration: 'permanent', description: 'Ton corps encaisse.' };
const spiritsTouch = { id: 'auspex-3-spirits-touch', level: 3, name: "Toucher de l'Esprit", bloodCost: 3, duration: 'instant', description: 'Prends un objet entre tes mains.' };

describe('DisciplineDetailModal activation', () => {
  it('charges the power through the server and reports the spent Vitae', async () => {
    const onUse = vi.fn().mockResolvedValue({ cost: 9, vitae: 16 });
    render(<DisciplineDetailModal power={majesty} discipline={presence} onClose={() => {}} vitae={25} maxVitae={25} onUse={onUse} />);
    expect(screen.getByText('Vitae : 25 / 25')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Utiliser (9 Vitae)' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('9 Vitae versés'));
    expect(onUse).toHaveBeenCalledWith(majesty);
  });

  it('refuses to activate when the Vitae cannot pay, with the reason linked to the button', () => {
    const onUse = vi.fn();
    render(<DisciplineDetailModal power={majesty} discipline={presence} onClose={() => {}} vitae={8} maxVitae={25} onUse={onUse} />);
    const button = screen.getByRole('button', { name: 'Utiliser (9 Vitae)' });
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(onUse).not.toHaveBeenCalled();
  });

  it('keeps « Utiliser » aria-disabled at Vitae 0 and gives its reason', () => {
    const onUse = vi.fn();
    render(<DisciplineDetailModal power={spiritsTouch} discipline={auspex} onClose={() => {}} vitae={0} maxVitae={12} onUse={onUse} />);
    const button = screen.getByRole('button', { name: 'Utiliser (3 Vitae)' });
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    const reason = document.getElementById(button.getAttribute('aria-describedby'));
    expect(reason.textContent).toContain('Vitae insuffisante (0 / 12) : chassez avant d’activer ce pouvoir.');
    fireEvent.click(button);
    expect(onUse).not.toHaveBeenCalled();
  });

  it('previews the spend: Vitae 7 → 4 · Soif 2 → 3', () => {
    render(<DisciplineDetailModal power={spiritsTouch} discipline={auspex} onClose={() => {}} vitae={7} maxVitae={12} onUse={vi.fn()} />);
    expect(screen.getByText('Vitae 7 → 4 · Soif 2 → 3')).toBeTruthy();
    expect(screen.getByText('Votre panneau Discord suivra la dépense.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Utiliser (3 Vitae)' }).getAttribute('aria-disabled')).toBeNull();
  });

  it('warns with the gold frenzy alert when the spend leads to Soif 5', () => {
    render(<DisciplineDetailModal power={spiritsTouch} discipline={auspex} onClose={() => {}} vitae={3} maxVitae={12} onUse={vi.fn()} />);
    expect(screen.getByText('Vitae 3 → 0 · Soif 3 → 5')).toBeTruthy();
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Ce pouvoir viderait votre Vitae : Soif 5, frénésie.');
    // Traitement or (fiche v2) : bandeau .notice, jamais un second rouge à côté des marques de Soif.
    expect(alert.className).toContain('notice');
    expect(alert.className).toContain('notice--frenzy');
  });

  it('never says « Réserve »', () => {
    const { container } = render(<DisciplineDetailModal power={spiritsTouch} discipline={auspex} onClose={() => {}} vitae={2} maxVitae={12} onUse={vi.fn()} />);
    expect(container.textContent).not.toMatch(/Réserve/i);
    expect(screen.getByText('Vitae : 2 / 12')).toBeTruthy();
    expect(screen.getAllByText(/Vitae insuffisante \(2 \/ 12\)/).length).toBeGreaterThan(0);
  });

  it('heads the dialog with the discipline and the level', () => {
    render(<DisciplineDetailModal power={spiritsTouch} discipline={auspex} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog');
    expect(screen.getByText('Auspex · Niveau 3')).toBeTruthy();
    expect(dialog.getAttribute('aria-labelledby')).toBe(screen.getByRole('heading', { name: "Toucher de l'Esprit" }).id);
    expect(dialog.querySelector('.sigil[data-sigil="auspex"]')).toBeTruthy();
  });

  it('shows no activation for passive powers or when no Vitae is known', () => {
    const { unmount } = render(<DisciplineDetailModal power={passive} discipline={presence} onClose={() => {}} vitae={5} maxVitae={5} onUse={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Utiliser/ })).toBeNull();
    unmount();
    render(<DisciplineDetailModal power={majesty} discipline={presence} onClose={() => {}} />);
    expect(screen.queryByRole('button', { name: /Utiliser/ })).toBeNull();
    expect(screen.queryByText(/Vitae :/)).toBeNull();
    expect(screen.queryByText(/Après usage/)).toBeNull();
  });
});

describe('DisciplineDetailModal texts', () => {
  afterEach(() => updateContentState({ values: {} }));

  it('writes the cost through an editable text (03108), not a hard-coded « Vitae »', () => {
    updateContentState({ values: { 'vampire.text.03108': { value: '{v0} pts de sang' } } });
    render(<DisciplineDetailModal power={spiritsTouch} discipline={auspex} onClose={() => {}} />);
    expect(screen.getByText('3 pts de sang')).toBeTruthy();
  });
});
