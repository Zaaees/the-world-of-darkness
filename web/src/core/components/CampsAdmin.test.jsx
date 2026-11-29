import React from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import CampsAdmin from './CampsAdmin';
import {apiFetch} from '../api';

vi.mock('../api');

const user = {id: '1'};
const aurore = over => ({id: '10', name: 'Aurore', clan: 'ventrue', blood_potency: 3, camp: null, ...over});

// Réponses par méthode ; GET renvoie toujours la liste courante.
function serve({get, other = {success: true}}) {
  apiFetch.mockImplementation(async (url, options = {}) => ({
    json: async () => ((options.method || 'GET') === 'GET' ? get : other),
  }));
}
const callsOf = method => apiFetch.mock.calls.filter(([, o]) => (o?.method || 'GET') === method);

beforeEach(() => apiFetch.mockReset());
afterEach(() => vi.restoreAllMocks());

describe('Camps des personnages (CAIN)', () => {
  it('liste les personnages avec leur camp', async () => {
    serve({get: {success: true, characters: [aurore({camp: 'anarch'})]}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    expect(await screen.findByText('Aurore')).toBeInTheDocument();
    expect(screen.getByText('Puissance 3')).toBeInTheDocument();
    expect(screen.getByLabelText('Camp de Aurore')).toHaveValue('anarch');
    const [url, options] = apiFetch.mock.calls[0];
    expect(url).toMatch(/\/api\/gm\/characters$/);
    expect(options.headers).toEqual({'X-Discord-User-ID': '1', 'X-Discord-Guild-ID': '99'});
  });

  it('enregistre le camp choisi, et null pour « Aucun »', async () => {
    serve({get: {success: true, characters: [aurore()]}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    fireEvent.change(await screen.findByLabelText('Camp de Aurore'), {target: {value: 'camarilla'}});
    await waitFor(() => expect(callsOf('PUT')).toHaveLength(1));
    const [url, options] = callsOf('PUT')[0];
    expect(url).toContain('/api/gm/characters/10/camp');
    expect(JSON.parse(options.body)).toEqual({camp: 'camarilla'});
    await waitFor(() => expect(screen.getByLabelText('Camp de Aurore')).not.toHaveAttribute('aria-busy'));
    fireEvent.change(screen.getByLabelText('Camp de Aurore'), {target: {value: ''}});
    await waitFor(() => expect(JSON.parse(callsOf('PUT')[1][1].body)).toEqual({camp: null}));
  });

  it("camp en échec : le select revient à l'ancien camp, message sur la ligne, sans recharger", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    serve({get: {success: true, characters: [aurore({blood_potency: 1, camp: 'camarilla'})]},
           other: {success: false, error: "Ce joueur n'a pas encore de fiche."}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    const select = await screen.findByLabelText('Camp de Aurore');
    fireEvent.change(select, {target: {value: 'anarch'}});
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Le camp n'a pas pu être enregistré.");
    expect(alert).toHaveTextContent("Ce joueur n'a pas encore de fiche.");
    expect(alert).toHaveTextContent('« Camarilla » rétabli.');
    expect(select).toHaveValue('camarilla');
    expect(callsOf('GET')).toHaveLength(1);
  });

  it('garde le focus sur le select pendant l’écriture et ignore un second choix', async () => {
    let release;
    apiFetch.mockImplementation(async (url, options = {}) => {
      if ((options.method || 'GET') === 'GET') return {json: async () => ({success: true, characters: [aurore()]})};
      await new Promise(resolve => { release = resolve; });
      return {json: async () => ({success: true, camp: 'anarch'})};
    });
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    const select = await screen.findByLabelText('Camp de Aurore');
    select.focus();
    fireEvent.change(select, {target: {value: 'anarch'}});
    await waitFor(() => expect(select).toHaveAttribute('aria-busy', 'true'));
    expect(select).not.toBeDisabled();
    expect(select).toHaveAttribute('aria-disabled', 'true');
    expect(document.activeElement).toBe(select);
    fireEvent.change(select, {target: {value: 'camarilla'}});
    expect(select).toHaveValue('anarch');
    expect(callsOf('PUT')).toHaveLength(1);
    release();
    await waitFor(() => expect(select).not.toHaveAttribute('aria-busy'));
    expect(select).not.toHaveAttribute('aria-disabled');
    expect(document.activeElement).toBe(select);
  });

  it('accuse l’enregistrement du camp (« Sauvegardé à »)', async () => {
    serve({get: {success: true, characters: [aurore()]}, other: {success: true, camp: 'anarch', refreshed: true, has_post: true}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    fireEvent.change(await screen.findByLabelText('Camp de Aurore'), {target: {value: 'anarch'}});
    expect(await screen.findByText(/^Sauvegardé à/)).toBeInTheDocument();
    expect(screen.getByLabelText('Camp de Aurore')).toHaveValue('anarch');
  });

  it('signale une fiche Discord restée à l’ancien camp, sans bloquer', async () => {
    serve({get: {success: true, characters: [aurore()]},
           other: {success: true, camp: 'anarch', refreshed: false, has_post: true}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    fireEvent.change(await screen.findByLabelText('Camp de Aurore'), {target: {value: 'anarch'}});
    const notice = "Camp enregistré, mais la fiche Discord n'a pas pu être mise à jour.";
    expect(await screen.findByText(notice)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Camp de Aurore')).not.toHaveAttribute('aria-busy'));
    expect(screen.queryByText('Le camp n\'a pas pu être enregistré.')).toBeNull();
  });

  it.each([
    [{refreshed: true, has_post: true}],
    [{refreshed: false, has_post: false}],
  ])('ne dit rien quand la fiche suit ou n’existe pas (%j)', async flags => {
    serve({get: {success: true, characters: [aurore()]}, other: {success: true, camp: 'anarch', ...flags}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    fireEvent.change(await screen.findByLabelText('Camp de Aurore'), {target: {value: 'anarch'}});
    await waitFor(() => expect(callsOf('PUT')).toHaveLength(1));
    await waitFor(() => expect(screen.getByLabelText('Camp de Aurore')).not.toHaveAttribute('aria-busy'));
    expect(screen.queryByText("Camp enregistré, mais la fiche Discord n'a pas pu être mise à jour.")).toBeNull();
  });

  it('nomme les clans aux clés du bot comme du site', async () => {
    serve({get: {success: true, characters: [aurore({clan: 'setite'}), aurore({id: '11', name: 'Bruno', clan: 'banu_haqim'})]}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    expect(await screen.findByText('Disciples de Set')).toBeInTheDocument();
    expect(screen.getByText('Assamites')).toBeInTheDocument();
  });

  it('dit quand il n’y a personne', async () => {
    serve({get: {success: true, characters: []}});
    render(<CampsAdmin discordUser={user} guildId="99"/>);
    expect(await screen.findByText('Aucun vampire joueur sur ce serveur.')).toBeInTheDocument();
  });
});
