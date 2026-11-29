import React from 'react';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import GmDashboard from './GmDashboard';
import {apiFetch} from '../api';

vi.mock('../api');
vi.mock('./BloodBondsAdmin', () => ({default: () => <div data-testid="bonds-admin" />}));
vi.mock('./CampsAdmin', () => ({default: () => <div data-testid="camps-admin" />}));

const user = {id: '1'};
const npc = over => ({id: 'npc_a', name: 'Marcus', clan: 'ventrue', blood_potency: 5, status: 'private',
  public_post_id: null, description: 'Prince de la ville.', image_url: '', ...over});
const NPCS = [
  npc(),
  npc({id: 'npc_b', name: 'Élise', clan: 'toreador', blood_potency: 2, public_post_id: '300000000000000005', status: 'public'}),
  npc({id: 'npc_c', name: 'Victor', clan: 'brujah', blood_potency: 3}),
];

// GET renvoie la liste courante ; les écritures renvoient `other`.
function serve({npcs = NPCS, other = {success: true}} = {}) {
  let current = [...npcs];
  apiFetch.mockImplementation(async (url, options = {}) => {
    const method = options.method || 'GET';
    if (method === 'DELETE' && other.success) current = current.filter(n => !url.endsWith(`/${n.id}`));
    return {json: async () => (method === 'GET' ? {success: true, npcs: current} : other)};
  });
}
const callsOf = method => apiFetch.mock.calls.filter(([, o]) => (o?.method || 'GET') === method);
const cardOf = name => screen.getByRole('article', {name});

beforeEach(() => {
  apiFetch.mockReset();
  vi.spyOn(window, 'confirm');
  vi.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  expect(window.confirm).not.toHaveBeenCalled();
  expect(window.alert).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('Tableau de bord MJ (CAIN)', () => {
  it('garde le repère main, avec le panneau d’onglet à l’intérieur', async () => {
    serve();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    const main = screen.getByRole('main');
    const panel = within(main).getByRole('tabpanel');
    expect(main).not.toHaveAttribute('role');
    expect(panel.id).toBe(screen.getByRole('tab', {name: 'Liste PNJ'}).getAttribute('aria-controls'));
    expect(panel).toHaveAttribute('aria-labelledby', screen.getByRole('tab', {name: 'Liste PNJ'}).id);
  });

  it('n’affiche plus de second titre « Tableau de Bord MJ » (porté par l’en-tête)', async () => {
    serve();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    expect(screen.queryByRole('heading', {name: 'Tableau de Bord MJ'})).toBeNull();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getByRole('tab', {name: 'Liste PNJ'})).toHaveAttribute('aria-selected', 'true');
  });

  it('montre la carte Caïn une seule fois, le clan par son nom et la Puissance', async () => {
    serve();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    expect(screen.getAllByText('Caïn')).toHaveLength(1);
    expect(screen.getByText('Le Premier Vampire')).toBeInTheDocument();
    const card = cardOf('Marcus');
    expect(within(card).getByText('Ventrue')).toBeInTheDocument();
    expect(within(card).getByText('Puissance 5')).toBeInTheDocument();
    expect(within(card).getByText('Privé')).toBeInTheDocument();
    const elise = cardOf('Élise');
    expect(within(elise).getByText('Publié dans le forum')).toBeInTheDocument();
    expect(within(elise).getByText('Fiche complète sur Discord (salon des PNJ)')).toBeInTheDocument();
    expect(screen.getByText('3 PNJ')).toBeInTheDocument();
  });

  it('cherche sur le nom affiché du clan et filtre publié / privé', async () => {
    serve();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    fireEvent.change(screen.getByRole('searchbox'), {target: {value: 'Ventrue'}});
    expect(screen.getByText('Marcus')).toBeInTheDocument();
    expect(screen.queryByText('Élise')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), {target: {value: ''}});
    fireEvent.click(screen.getByRole('radio', {name: 'Publiés'}));
    expect(screen.getByText('Élise')).toBeInTheDocument();
    expect(screen.queryByText('Marcus')).toBeNull();
    expect(screen.getByText('1 PNJ')).toBeInTheDocument();
  });

  it('trie par Puissance décroissante', async () => {
    serve();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    fireEvent.change(screen.getByRole('combobox', {name: 'Trier par'}), {target: {value: 'potency-desc'}});
    expect(screen.getAllByRole('article').map(a => a.getAttribute('aria-label') || a.textContent))
      .toEqual([expect.stringContaining('Marcus'), expect.stringContaining('Victor'), expect.stringContaining('Élise')]);
  });

  it('recherche sans résultat : message distinct, bouton d’effacement, Caïn toujours là', async () => {
    serve();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    fireEvent.click(screen.getByRole('radio', {name: 'Publiés'}));
    fireEvent.change(screen.getByRole('searchbox'), {target: {value: 'zzz'}});
    expect(screen.getByText('Aucun PNJ ne correspond à cette recherche.')).toBeInTheDocument();
    expect(screen.queryByText('Aucun PNJ trouvé.')).toBeNull();
    expect(screen.getByText('Caïn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Effacer la recherche et les filtres'}));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('radio', {name: 'Tous'})).toBeChecked();
    expect(screen.getByText('Marcus')).toBeInTheDocument();
  });

  it('liste impossible à charger : l’erreur s’affiche et la carte Caïn reste', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    apiFetch.mockRejectedValue(new Error('réseau'));
    const onSelectNpc = vi.fn();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={onSelectNpc}/>);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    const cain = screen.getByRole('link', {name: /Caïn/});
    fireEvent.click(cain);
    expect(onSelectNpc).toHaveBeenCalledWith(expect.objectContaining({id: 'cain_legendary'}));
  });

  it('liste vraiment vide : « Aucun PNJ trouvé. », Caïn reste', async () => {
    serve({npcs: []});
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    expect(await screen.findByText('Aucun PNJ trouvé.')).toBeInTheDocument();
    expect(screen.getByText('Caïn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Créer votre premier PNJ'}));
    expect(screen.getByRole('tab', {name: 'Créer PNJ'})).toHaveAttribute('aria-selected', 'true');
  });

  it('ouvre un PNJ ou Caïn depuis sa carte', async () => {
    serve(); const onSelectNpc = vi.fn();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={onSelectNpc}/>);
    await screen.findByText('Marcus');
    fireEvent.click(within(cardOf('Marcus')).getByRole('link'));
    expect(onSelectNpc).toHaveBeenLastCalledWith(expect.objectContaining({id: 'npc_a'}));
    fireEvent.click(screen.getByRole('link', {name: /Caïn/}));
    expect(onSelectNpc).toHaveBeenLastCalledWith(expect.objectContaining({id: 'cain_legendary', blood_potency: 10}));
  });

  it('supprime après confirmation en ligne, annonce, puis donne le focus à la carte suivante', async () => {
    serve();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    // Ordre par nom : Élise, Marcus, Victor.
    const trash = within(cardOf('Marcus')).getByRole('button', {name: 'Supprimer définitivement : Marcus'});
    fireEvent.click(trash);
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Êtes-vous sûr de vouloir supprimer Marcus ? Cette action est irréversible (registres, site, discord).');
    expect(within(dialog).getByRole('button', {name: 'Annuler'})).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', {name: 'Supprimer définitivement'}));
    await waitFor(() => expect(callsOf('DELETE')).toHaveLength(1));
    expect(callsOf('DELETE')[0][0]).toMatch(/\/api\/gm\/npcs\/npc_a$/);
    await waitFor(() => expect(screen.queryByText('Marcus')).toBeNull());
    expect(screen.getByText('PNJ supprimé : Marcus.').closest('[role="status"]')).toBeInTheDocument();
    await waitFor(() => expect(within(cardOf('Victor')).getByRole('link')).toHaveFocus());
  });

  it('affiche l’échec d’une suppression dans la confirmation, sans alert()', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    serve({other: {success: false, error: 'Accès refusé : rôle MJ requis'}});
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={() => {}}/>);
    await screen.findByText('Marcus');
    fireEvent.click(within(cardOf('Marcus')).getByRole('button', {name: /Supprimer définitivement/}));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: 'Supprimer définitivement'}));
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert'))
      .toHaveTextContent('Erreur lors de la suppression : Accès refusé : rôle MJ requis');
    expect(screen.getByText('Marcus')).toBeInTheDocument();
  });

  it('crée un PNJ (Puissance jusqu’à 10) puis ouvre aussitôt sa fiche', async () => {
    serve({other: {success: true, npc_id: 'npc_new'}}); const onSelectNpc = vi.fn();
    render(<GmDashboard discordUser={user} guildId="99" onSelectNpc={onSelectNpc}/>);
    await screen.findByText('Marcus');
    fireEvent.click(screen.getByRole('tab', {name: 'Créer PNJ'}));
    expect(screen.getByText("Le PNJ est créé privé. Sa fiche s'ouvre aussitôt : sa fiche publique s'y rédige et s'y publie.")).toBeInTheDocument();
    const potency = screen.getByLabelText('Puissance du Sang (Maximum 10)');
    expect(potency).toHaveAttribute('max', '10');
    fireEvent.change(screen.getByLabelText(/Nom du PNJ/), {target: {value: 'Anton'}});
    fireEvent.change(screen.getByLabelText(/^Clan/), {target: {value: 'gangrel'}});
    fireEvent.change(potency, {target: {value: '7'}});
    fireEvent.click(screen.getByRole('button', {name: 'Créer'}));
    await waitFor(() => expect(callsOf('POST')).toHaveLength(1));
    expect(JSON.parse(callsOf('POST')[0][1].body)).toEqual({name: 'Anton', clan: 'gangrel', blood_potency: 7, status: 'private'});
    await waitFor(() => expect(onSelectNpc).toHaveBeenCalledWith(
      expect.objectContaining({id: 'npc_new', name: 'Anton', clan: 'gangrel', blood_potency: 7, status: 'private'}),
      {created: true}));
  });
});
