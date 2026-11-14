import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import NpcPublicPanel from './NpcPublicPanel';
import {apiFetch} from '../../../core/api';

vi.mock('../../../core/api');

const user = {id: '1'};
const npc = over => ({id: 'npc_a', name: 'Larsen', camp: null, public_text: '', potency_hidden: 1, public_post_id: null, ...over});

// Réponse unique pour toutes les méthodes (PUT, POST, DELETE).
function serve({other = {success: true}} = {}) {
  apiFetch.mockImplementation(async () => ({json: async () => other}));
}
const callsOf = method => apiFetch.mock.calls.filter(([, o]) => (o?.method || 'GET') === method);

beforeEach(() => apiFetch.mockReset());
afterEach(() => vi.restoreAllMocks());

describe('Panneau public d’un PNJ', () => {
  it('enregistre le camp, le texte et la Puissance cachée', async () => {
    serve(); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={npc()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    fireEvent.change(screen.getByLabelText('Camp'), {target: {value: 'neutre'}});
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: 'Il anime une radio.'}});
    fireEvent.click(screen.getByLabelText('Puissance cachée'));
    fireEvent.click(screen.getByText('Enregistrer'));
    await waitFor(() => expect(callsOf('PUT')).toHaveLength(1));
    expect(JSON.parse(callsOf('PUT')[0][1].body)).toEqual({camp: 'neutre', public_text: 'Il anime une radio.', potency_hidden: 0});
    expect(callsOf('PUT')[0][1].headers).toMatchObject({'X-Discord-User-ID': '1', 'X-Discord-Guild-ID': '99', 'Content-Type': 'application/json'});
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({camp: 'neutre', public_text: 'Il anime une radio.', potency_hidden: 0}));
  });

  it('ne publie pas sans texte, puis publie', async () => {
    serve({other: {success: true, public_post_id: '777'}}); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={npc()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    expect(screen.getByText('Publier dans le forum')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Camp'), {target: {value: 'anarch'}});
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: 'Texte.'}});
    fireEvent.click(screen.getByText('Publier dans le forum'));
    await waitFor(() => expect(callsOf('POST')).toHaveLength(1));
    const [url, options] = callsOf('POST')[0];
    expect(url).toContain('/api/gm/npcs/npc_a/public');
    expect(JSON.parse(options.body)).toEqual({camp: 'anarch', public_text: 'Texte.', potency_hidden: 1});
    expect(options.headers).toMatchObject({'Content-Type': 'application/json'});
    expect(callsOf('PUT')).toHaveLength(0);
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({camp: 'anarch', public_text: 'Texte.', potency_hidden: 1, public_post_id: '777'}));
  });

  it('interdit d’enregistrer un texte vide tant que la fiche est publiée', () => {
    render(<NpcPublicPanel npc={npc({public_text: 'Trop révélateur.', public_post_id: '777'})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    expect(screen.getByText('Enregistrer')).not.toBeDisabled();
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: '   '}});
    expect(screen.getByText('Enregistrer')).toBeDisabled();
  });

  it('permet de vider le texte d’un PNJ non publié', () => {
    render(<NpcPublicPanel npc={npc({public_text: 'abc'})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: ''}});
    expect(screen.getByText('Enregistrer')).not.toBeDisabled();
  });

  it('retire du forum après confirmation', async () => {
    serve(); vi.spyOn(window, 'confirm').mockReturnValue(true); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={npc({public_text: 't', public_post_id: '777'})} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    expect(screen.getByText('Publié dans le forum')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retirer du forum'));
    expect(window.confirm).toHaveBeenCalledWith('Retirer Larsen du forum des personnages ?');
    await waitFor(() => expect(callsOf('DELETE')).toHaveLength(1));
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({public_post_id: null}));
  });

  it('ne retire rien sans confirmation', () => {
    serve(); vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<NpcPublicPanel npc={npc({public_text: 't', public_post_id: 777})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    fireEvent.click(screen.getByText('Retirer du forum'));
    expect(callsOf('DELETE')).toHaveLength(0);
  });

  it('compte les caractères et cache « Retirer » tant que rien n’est publié', () => {
    render(<NpcPublicPanel npc={npc({public_text: 'abc'})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    expect(screen.getByText('3/1900')).toBeInTheDocument();
    expect(screen.getByLabelText('Texte public')).toHaveAttribute('maxlength', '1900');
    expect(screen.queryByText('Retirer du forum')).toBeNull();
  });

  it("affiche l'erreur du serveur sans notifier", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    serve({other: {success: false, error: 'Texte public requis.'}}); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={npc({public_text: 'x'})} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    fireEvent.click(screen.getByText('Enregistrer'));
    expect(await screen.findByText('Texte public requis.')).toBeInTheDocument();
    expect(onUpdated).not.toHaveBeenCalled();
  });
});
