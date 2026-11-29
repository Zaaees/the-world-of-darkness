import React from 'react';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import NpcPublicPanel from './NpcPublicPanel';
import {apiFetch} from '../../../core/api';

vi.mock('../../../core/api');

const user = {id: '1'};
const npc = over => ({id: 'npc_a', name: 'Larsen', camp: null, public_text: '', potency_hidden: 1, public_post_id: null, ...over});
const published = over => npc({public_text: 'Il anime une radio.', public_post_id: '777', camp: 'camarilla', ...over});

// Réponses par méthode (PUT, POST, DELETE).
function serve(byMethod = {}) {
  apiFetch.mockImplementation(async (url, options = {}) => ({
    json: async () => byMethod[options.method] || {success: true},
  }));
}
const callsOf = method => apiFetch.mock.calls.filter(([, o]) => (o?.method || 'GET') === method);
const unfold = () => fireEvent.click(screen.getByRole('button', {name: 'Déplier la fiche publique'}));

beforeEach(() => {
  apiFetch.mockReset();
  vi.spyOn(window, 'confirm');
});
afterEach(() => {
  expect(window.confirm).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('Panneau public d’un PNJ', () => {
  it('non publié : « Publier dans le forum » est l’action principale, « Privé » est dit', () => {
    render(<NpcPublicPanel npc={npc({public_text: 'Texte.'})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    expect(screen.getByText('Ce que voient les joueurs')).toBeInTheDocument();
    expect(screen.getByText('Privé')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Publier dans le forum'})).toHaveClass('btn--primary');
    expect(screen.getByRole('button', {name: 'Enregistrer'})).not.toHaveClass('btn--primary');
    expect(screen.queryByRole('button', {name: 'Retirer du forum'})).toBeNull();
    expect(screen.queryByRole('button', {name: /fiche publique/})).toBeNull();
  });

  it('enregistre le camp, le texte et la Puissance cachée', async () => {
    serve({PUT: {success: true, forum_sync: 'none'}}); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={npc()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    fireEvent.change(screen.getByLabelText('Camp'), {target: {value: 'neutre'}});
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: 'Il anime une radio.'}});
    fireEvent.click(screen.getByLabelText('Puissance cachée'));
    fireEvent.click(screen.getByRole('button', {name: 'Enregistrer'}));
    await waitFor(() => expect(callsOf('PUT')).toHaveLength(1));
    expect(JSON.parse(callsOf('PUT')[0][1].body)).toEqual({camp: 'neutre', public_text: 'Il anime une radio.', potency_hidden: 0});
    expect(callsOf('PUT')[0][1].headers).toMatchObject({'X-Discord-User-ID': '1', 'X-Discord-Guild-ID': '99', 'Content-Type': 'application/json'});
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({camp: 'neutre', public_text: 'Il anime une radio.', potency_hidden: 0}));
    expect(await screen.findByText(/^Sauvegardé à/)).toBeInTheDocument();
  });

  it('l’aide de « Puissance cachée » suit la case, en aria-live', () => {
    render(<NpcPublicPanel npc={npc()} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    const box = screen.getByLabelText('Puissance cachée');
    expect(box).toBeChecked();
    expect(box).toHaveAccessibleDescription('Les joueurs ne voient pas la Puissance de ce PNJ dans le forum.');
    const help = screen.getByText('Les joueurs ne voient pas la Puissance de ce PNJ dans le forum.');
    expect(help).toHaveAttribute('aria-live', 'polite');
    fireEvent.click(box);
    expect(help).toHaveTextContent('Les joueurs verront la Puissance de ce PNJ dans le forum.');
  });

  it('ne publie pas sans texte (raison écrite), puis publie', async () => {
    serve({POST: {success: true, public_post_id: '777'}}); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={npc()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    const publish = screen.getByRole('button', {name: 'Publier dans le forum'});
    expect(publish).toHaveAttribute('aria-disabled', 'true');
    expect(publish).toHaveAccessibleDescription('Écrivez un texte public pour publier.');
    fireEvent.click(publish);
    expect(callsOf('POST')).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Camp'), {target: {value: 'anarch'}});
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: 'Texte.'}});
    expect(publish).not.toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(publish);
    await waitFor(() => expect(callsOf('POST')).toHaveLength(1));
    const [url, options] = callsOf('POST')[0];
    expect(url).toContain('/api/gm/npcs/npc_a/public');
    expect(JSON.parse(options.body)).toEqual({camp: 'anarch', public_text: 'Texte.', potency_hidden: 1});
    expect(callsOf('PUT')).toHaveLength(0);
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({camp: 'anarch', public_text: 'Texte.', potency_hidden: 1, public_post_id: '777'}));
  });

  it('publié et à jour : fiche publique repliée, avec aria-expanded', () => {
    render(<NpcPublicPanel npc={published()} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    expect(screen.getByText('Publié dans le forum')).toBeInTheDocument();
    const toggle = screen.getByRole('button', {name: 'Déplier la fiche publique'});
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Texte public')).toBeNull();
    expect(document.getElementById(toggle.getAttribute('aria-controls'))).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAccessibleName('Replier la fiche publique');
    expect(screen.getByLabelText('Texte public')).toBeVisible();
  });

  it('publié : « Enregistrer » est l’action principale et « Publier » est masqué', () => {
    render(<NpcPublicPanel npc={published()} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    unfold();
    expect(screen.getByRole('button', {name: 'Enregistrer'})).toHaveClass('btn--primary');
    expect(screen.queryByRole('button', {name: 'Publier dans le forum'})).toBeNull();
    expect(screen.getByText('Enregistrer met aussi à jour le post du forum.')).toBeInTheDocument();
  });

  it('interdit d’enregistrer un texte vide tant que la fiche est publiée', () => {
    render(<NpcPublicPanel npc={published()} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    unfold();
    const save = screen.getByRole('button', {name: 'Enregistrer'});
    expect(save).not.toHaveAttribute('aria-disabled', 'true');
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: '   '}});
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription("Retirez d'abord la fiche du forum.");
  });

  it('permet de vider le texte d’un PNJ non publié', () => {
    render(<NpcPublicPanel npc={npc({public_text: 'abc'})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: ''}});
    expect(screen.getByRole('button', {name: 'Enregistrer'})).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('forum_sync « failed » : enregistré, mais le post n’a pas suivi', async () => {
    serve({PUT: {success: true, forum_sync: 'failed'}});
    render(<NpcPublicPanel npc={published()} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    unfold();
    fireEvent.click(screen.getByRole('button', {name: 'Enregistrer'}));
    expect(await screen.findByText("Enregistré, mais le post du forum n'a pas pu être mis à jour.")).toBeInTheDocument();
  });

  it('forum_sync « missing » : post disparu, « Republier dans le forum » jusqu’à une republication réussie', async () => {
    serve({PUT: {success: true, forum_sync: 'missing'}, POST: {success: true, public_post_id: '888'}});
    const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={published()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    unfold();
    fireEvent.click(screen.getByRole('button', {name: 'Enregistrer'}));
    expect(await screen.findByText('Le post du forum a disparu.')).toBeInTheDocument();
    expect(screen.getByText('Post introuvable')).toBeInTheDocument();
    const republish = screen.getByRole('button', {name: 'Republier dans le forum'});
    expect(republish).toHaveClass('btn--primary');
    // Un « ok » plus tard n'efface pas l'état : le serveur ne le retient pas.
    serve({PUT: {success: true, forum_sync: 'ok'}, POST: {success: true, public_post_id: '888'}});
    fireEvent.click(screen.getByRole('button', {name: 'Enregistrer'}));
    await waitFor(() => expect(callsOf('PUT')).toHaveLength(2));
    await screen.findByText(/^Sauvegardé à/);
    expect(screen.getByText('Le post du forum a disparu.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Republier dans le forum'}));
    await waitFor(() => expect(callsOf('POST')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Le post du forum a disparu.')).toBeNull());
    expect(onUpdated).toHaveBeenLastCalledWith(expect.objectContaining({public_post_id: '888'}));
    expect(screen.getByText('Publié dans le forum')).toBeInTheDocument();
  });

  it('suit un « missing » venu de l’enregistrement de la fiche (prop forumSync)', () => {
    render(<NpcPublicPanel npc={published()} forumSync={{status: 'missing', at: 1}} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    expect(screen.getByText('Le post du forum a disparu.')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Republier dans le forum'})).toBeInTheDocument();
  });

  it('garde le « missing » de la fiche même si l’enregistrement suivant de la fiche répond « ok »', async () => {
    serve({POST: {success: true, public_post_id: '888'}});
    const props = {npc: published(), discordUser: user, guildId: '99', onUpdated: () => {}};
    const {rerender} = render(<NpcPublicPanel {...props} forumSync={{status: 'missing', at: 10}}/>);
    expect(screen.getByText('Le post du forum a disparu.')).toBeInTheDocument();
    rerender(<NpcPublicPanel {...props} forumSync={{status: 'ok', at: 20}}/>);
    expect(screen.getByText('Le post du forum a disparu.')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Republier dans le forum'})).toBeInTheDocument();
    // Seule une republication réussie l'efface.
    fireEvent.click(screen.getByRole('button', {name: 'Republier dans le forum'}));
    await waitFor(() => expect(screen.queryByText('Le post du forum a disparu.')).toBeNull());
  });

  it('signale un « failed » venu de l’enregistrement de la fiche, effacé par le « ok » suivant', () => {
    const props = {npc: published(), discordUser: user, guildId: '99', onUpdated: () => {}};
    const failedText = "Enregistré, mais le post du forum n'a pas pu être mis à jour.";
    const {rerender} = render(<NpcPublicPanel {...props} forumSync={null}/>);
    expect(screen.queryByText(failedText)).toBeNull();
    rerender(<NpcPublicPanel {...props} forumSync={{status: 'failed', at: 10}}/>);
    expect(screen.getByText(failedText)).toBeInTheDocument();
    rerender(<NpcPublicPanel {...props} forumSync={{status: 'ok', at: 20}}/>);
    expect(screen.queryByText(failedText)).toBeNull();
  });

  it('retire du forum après une confirmation en ligne', async () => {
    serve(); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={published()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    unfold();
    fireEvent.click(screen.getByRole('button', {name: 'Retirer du forum'}));
    const dialog = screen.getByRole('alertdialog', {name: 'Retirer Larsen du forum des personnages ?'});
    expect(dialog).toHaveTextContent('Le post public est supprimé du forum ; le texte reste enregistré ici.');
    expect(within(dialog).getByRole('button', {name: 'Annuler'})).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', {name: 'Retirer du forum'}));
    await waitFor(() => expect(callsOf('DELETE')).toHaveLength(1));
    await waitFor(() => expect(onUpdated).toHaveBeenCalledWith({public_post_id: null}));
  });

  it('ne retire rien si l’on annule', () => {
    serve();
    render(<NpcPublicPanel npc={published()} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    unfold();
    fireEvent.click(screen.getByRole('button', {name: 'Retirer du forum'}));
    fireEvent.click(screen.getByRole('button', {name: 'Annuler'}));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(callsOf('DELETE')).toHaveLength(0);
  });

  it('compte les caractères', () => {
    render(<NpcPublicPanel npc={npc({public_text: 'abc'})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
    expect(screen.getByText('3', {selector: 'b'}).parentElement).toHaveTextContent('3/1900');
    expect(screen.getByLabelText('Texte public')).toHaveAttribute('maxlength', '1900');
  });

  it("affiche l'erreur du serveur sans notifier", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    serve({PUT: {success: false, error: 'Texte public requis.'}}); const onUpdated = vi.fn();
    render(<NpcPublicPanel npc={npc({public_text: 'x'})} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
    fireEvent.click(screen.getByRole('button', {name: 'Enregistrer'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Texte public requis.');
    expect(onUpdated).not.toHaveBeenCalled();
  });
});
