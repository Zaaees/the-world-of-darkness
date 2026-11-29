import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor, act } from '@testing-library/react';
import { afterEach } from 'vitest';
import { Droplet } from 'lucide-react';
import { ActionButton, ActionCategory } from './BloodActions';
import VitaeTab from './VitaeTab';
import SceneSubmission from './SceneSubmission';
import BloodStory from './BloodStory';
import { BLOOD_STAGES } from '../lib/bloodStages';
import { BLOOD_ACTIONS, BLOOD_ACTION_CATEGORIES, getClanActions, getActionPoints, isActionCompleted } from '../../../data/bloodActions';

afterEach(cleanup);
describe('Vitae actions', () => {
  it('shows the irreversible warning and submits an eight point act for MJ review', () => {
    const onSubmit = vi.fn();
    render(<ActionCategory category={{ ...BLOOD_ACTION_CATEGORIES.irreversible, icon: Droplet,
      actions: BLOOD_ACTIONS.filter(action => action.category === 'irreversible') }}
      character={{ bloodPotency: 1 }} onSubmitAction={onSubmit} />);
    expect(screen.queryByText(BLOOD_ACTION_CATEGORIES.irreversible.warning)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Les actes sans retour/ }));
    expect(screen.getByText(BLOOD_ACTION_CATEGORIES.irreversible.warning)).toBeTruthy();
    expect(screen.getByText('Donner la nuit')).toBeTruthy();
    expect(screen.getByText('Boire l’âme')).toBeTruthy();
    expect(screen.getAllByText('+8')).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'Soumettre au MJ' })[0]);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ id: 'vitae_embrace', points: 8 }));
  });
  it('keeps guidance independent from submitting and sends the displayed value', () => {
    const action = getClanActions('nosferatu')[1];
    const onSubmit = vi.fn();
    render(<ActionButton action={{ ...action, points: getActionPoints(action, 3) }} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByText('Pistes pour votre récit'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('+4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Soumettre au MJ' }));
    expect(onSubmit.mock.calls[0][0].points).toBe(4);
  });
  it('shows inherited lower level actions without cooldowns and hides locked levels', () => {
    const actions = getClanActions('Hecata');
    render(<ActionCategory category={{ name: 'Clan', actions, icon: Droplet }} character={{ bloodPotency: 2 }}
      cooldowns={{ [actions[0].id]: '2099-01-01' }} onSubmitAction={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clan' }));
    expect(screen.getAllByRole('button', { name: 'Soumettre au MJ' })).toHaveLength(2);
    expect(screen.queryByText(actions[2].name)).toBeNull();
  });
  it('keeps level five guidance readable without a submission button', () => {
    render(<ActionButton action={getClanActions('salubri')[4]} onSubmit={vi.fn()} />);
    expect(screen.getByText('Héritage')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('preserves legacy one-time completion', () => {
    expect(isActionCompleted({ id: 'new', category: 'unique', legacyCompletedIds: ['old'] }, ['old'])).toBe(true);
    expect(isActionCompleted({ id: 'repeat', category: 'clan' }, ['repeat'])).toBe(false);
  });
});

// Onglet Vitae (maquette vitae v7) : la page résume l'état, elle ne suggère jamais d'action (décision de Zaès).
const keyDone = { actionId: 'vitae_toreador_2', type: 'action', text: 'Le prix de la muse', date: '2026-11-12T21:00:00.000Z',
  reward: { mutated: false, old_bp: 2, new_bp: 2, new_saturation: 25, points_added: 25, blocked_by_key: null } };
const toreador = over => ({ name: 'X', clan: 'toreador', bloodPotency: 2, saturationPoints: 41, history: [],
  completedActions: [], pendingActions: [], ...over });
const renderTab = (character, props = {}) => render(<VitaeTab character={character} submittingAction={null}
  onSubmitAction={vi.fn()} {...props} />);

describe('Vitae tab', () => {
  it('never recommends an action nor offers a button in the state panel', () => {
    renderTab(toreador({ bloodPotency: 3, saturationPoints: 112 }));
    const panel = screen.getByRole('complementary', { name: 'Où en est votre sang' });
    expect(within(panel).queryAllByRole('button')).toHaveLength(0);
    expect(within(panel).queryAllByRole('link')).toHaveLength(0);
    expect(screen.queryByText(/Étape recommandée/i)).toBeNull();
    expect(screen.queryByText(/Que faire maintenant/i)).toBeNull();
  });

  it('reads the closed gate on the progress bar when the rank key is missing', () => {
    renderTab(toreador({ bloodPotency: 3, saturationPoints: 112 }));
    const bar = screen.getByRole('progressbar', { name: 'Épaississement du Sang' });
    expect(bar).toHaveAttribute('aria-valuenow', '112');
    expect(bar).toHaveAttribute('aria-valuemax', '120');
    expect(bar).toHaveAttribute('aria-valuetext', '112 sur 120, seuil fermé : au-delà de 120, les points attendent');
    expect(screen.getByText('Seuil fermé')).toBeTruthy();
    expect(screen.getByText('8 points avant le seuil de 120.')).toBeTruthy();
  });

  it('reads the open gate once the rank key is accomplished', () => {
    renderTab(toreador({ history: [keyDone] }));
    expect(screen.getByRole('progressbar', { name: 'Épaississement du Sang' }))
      .toHaveAttribute('aria-valuetext', '41 sur 60, seuil ouvert');
    expect(screen.getByText('Seuil ouvert')).toBeTruthy();
    expect(screen.getByText('19 points avant Sang Fort (Niveau 3).')).toBeTruthy();
  });

  it('keeps naming the action that accomplishes the rank key', () => {
    renderTab(toreador({ bloodPotency: 3, saturationPoints: 112 }));
    const panel = screen.getByRole('complementary', { name: 'Où en est votre sang' });
    expect(within(panel).getByText(/Sauver la dernière beauté/)).toBeTruthy();
    expect(within(panel).getByText(/Clé de rang 3 manquante/)).toBeTruthy();
    cleanup();
    renderTab(toreador({ history: [keyDone] }));
    const done = screen.getByRole('complementary', { name: 'Où en est votre sang' });
    expect(within(done).getByText(/Le prix de la muse/)).toBeTruthy();
    expect(within(done).getByText(/voie du clan, rang 2/)).toBeTruthy();
  });

  it('summarises pending actions without suggesting anything', () => {
    renderTab(toreador({ pendingActions: ['vitae_masquerade'] }));
    const panel = screen.getByRole('complementary', { name: 'Où en est votre sang' });
    expect(within(panel).getByText('Recoudre le voile')).toBeTruthy();
    cleanup();
    renderTab(toreador());
    expect(screen.getByText("Rien en attente pour l'instant.")).toBeTruthy();
  });

  it('shows the rail of the five stages with the current one', () => {
    renderTab(toreador());
    const rail = screen.getByRole('list', { name: 'Stades du sang' });
    const steps = within(rail).getAllByRole('listitem');
    expect(steps).toHaveLength(5);
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
  });

  it('shows the Zenith without gauge nor rank key, and the legacy clan path open', () => {
    renderTab(toreador({ bloodPotency: 5, saturationPoints: 0 }));
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('Zénith Atteint')).toBeTruthy();
    expect(screen.getByText('Plus de points à gagner ni de clé de rang.')).toBeTruthy();
    expect(screen.queryByText(/Clé de rang/)).toBeNull();
    expect(screen.getByText('L’œuvre vous échappe')).toBeTruthy();
    expect(screen.getByText('1 héritage')).toBeTruthy();
  });

  it('counts available and pending actions on a closed category, and shows the last event of the memory', () => {
    renderTab(toreador({ pendingActions: ['vitae_masquerade'], history: [keyDone,
      { text: 'Action soumise: Recoudre le voile', impact: 5, date: '2026-11-17T21:00:00.000Z', type: 'pending' }] }));
    const general = screen.getByRole('button', { name: /Les épreuves de la nuit/ });
    expect(general).toHaveAttribute('aria-expanded', 'false');
    expect(within(general.closest('section')).getByText('1 en attente')).toBeTruthy();
    expect(screen.getByText(/Dernier événement/)).toBeTruthy();
    expect(screen.getByText(/Action soumise: Recoudre le voile/)).toBeTruthy();
  });
});

describe('Scene submission dialog', () => {
  it('recalls the action, explains the Discord link and keeps the server error on the field', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('Indiquez un lien de scène Discord de ce serveur.'));
    render(<SceneSubmission action={{ name: 'Le prix de la muse', points: 5, description: 'Une description.' }}
      onClose={vi.fn()} onSubmit={onSubmit} />);
    const dialog = screen.getByRole('dialog', { name: 'Le prix de la muse' });
    expect(within(dialog).getByText('+5')).toBeTruthy();
    expect(within(dialog).getByText('Une description.')).toBeTruthy();
    const link = screen.getByLabelText('Lien de la scène Discord');
    expect(link).toHaveAccessibleDescription(/Format : https:\/\/discord.com\/channels/);
    fireEvent.change(link, { target: { value: 'https://discord.com/channels/1/2' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer au MJ/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Indiquez un lien de scène Discord de ce serveur.');
    expect(link).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeTruthy();
  });

  it('marks the buttons unavailable while sending, without native disabled', async () => {
    let resolve;
    const onSubmit = vi.fn(() => new Promise(r => { resolve = r; }));
    render(<SceneSubmission action={{ name: 'Une épreuve' }} onClose={vi.fn()} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Lien de la scène Discord'), { target: { value: 'https://discord.com/channels/1/2' } });
    fireEvent.click(screen.getByRole('button', { name: /Envoyer au MJ/ }));
    const sending = await screen.findByRole('button', { name: /Envoi/ });
    expect(sending).toHaveAttribute('aria-disabled', 'true');
    expect(sending).not.toBeDisabled();
    fireEvent.click(sending);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    resolve();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});

// matchMedia simulé : une seule largeur à la fois, les abonnés sont prévenus quand elle change.
function mockWidth(compact) {
  const listeners = new Set();
  const state = { compact };
  window.matchMedia = vi.fn(query => ({
    get matches() { return query === '(max-width: 760px)' ? state.compact : false; },
    media: query,
    addEventListener: (_type, fn) => listeners.add(fn),
    removeEventListener: (_type, fn) => listeners.delete(fn),
  }));
  return next => act(() => { state.compact = next; listeners.forEach(fn => fn()); });
}

describe('Blood story folds', () => {
  afterEach(() => { delete window.matchMedia; });

  it('shows plain headings with their text above 760 px', () => {
    mockWidth(false);
    render(<BloodStory stage={BLOOD_STAGES[2]} clan="toreador" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Sang Vif (Niveau 2)' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: /Malédiction du Clan/ })).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText(/Le sang commence à s'épaissir/)).toBeTruthy();
  });

  it('turns the headings into toggles under 760 px, and back when the width changes', () => {
    const setCompact = mockWidth(true);
    render(<BloodStory stage={BLOOD_STAGES[2]} clan="toreador" />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Sang Vif (Niveau 2)' });
    const toggle = within(heading).getByRole('button');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Le sang commence à s'épaissir/)).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Le sang commence à s'épaissir/)).toBeTruthy();
    expect(within(screen.getByRole('heading', { level: 3 })).getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    setCompact(false);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText(/Les Toreador sont esclaves/)).toBeTruthy();
  });
});

describe('Vitae lead with a single point left', () => {
  it('uses the singular before the next stage and before the closed gate', () => {
    renderTab(toreador({ saturationPoints: 59, history: [keyDone] }));
    expect(screen.getByText('1 point avant Sang Fort (Niveau 3).')).toBeTruthy();
    cleanup();
    renderTab(toreador({ bloodPotency: 3, saturationPoints: 119 }));
    expect(screen.getByText('1 point avant le seuil de 120.')).toBeTruthy();
  });
});
