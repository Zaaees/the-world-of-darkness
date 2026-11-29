import React from 'react';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import BloodBondsAdmin from './BloodBondsAdmin';
import {apiFetch} from '../api';

vi.mock('../api');

const bond = over => ({
  id: 1, thrall_id: '10', thrall_name: 'Alice', regnant_kind: 'npc', regnant_ref: '7',
  regnant_name: 'Prince Marcus', regnant_potency: 4, stage: 2, defy_cost: 4, ...over,
});
const listing = (bonds = [bond()]) => ({
  success: true, bonds,
  vampires: [{id: '10', name: 'Alice'}, {id: '11', name: 'Bob'}],
  npcs: [{id: '7', name: 'Prince Marcus', blood_potency: 4}],
});
const user = {id: '1'};

// Réponses successives par méthode ; GET renvoie toujours la liste courante.
function serve({get = listing(), other = {success: true}} = {}) {
  apiFetch.mockImplementation(async (url, options = {}) => ({
    json: async () => ((options.method || 'GET') === 'GET' ? get : other),
  }));
}
const callsOf = method => apiFetch.mock.calls.filter(([, o]) => (o?.method || 'GET') === method);

beforeEach(() => apiFetch.mockReset());
afterEach(() => vi.restoreAllMocks());

describe('Liens de sang (CAIN)', () => {
  it('liste les liens du serveur', async () => {
    serve({get: listing([bond(), bond({id: 2, regnant_kind: 'player', regnant_name: 'Victor', regnant_potency: null, stage: 3, defy_cost: 2})])});
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    expect(await screen.findByText('Prince Marcus')).toBeInTheDocument();
    expect(screen.getByText('Victor')).toBeInTheDocument();
    expect(screen.getAllByText('Alice').length).toBeGreaterThan(0);
    expect(screen.getByText('PNJ')).toBeInTheDocument();
    expect(screen.getByText('Joueur')).toBeInTheDocument();
    expect(screen.getAllByText('Puissance 4').length).toBeGreaterThan(0);
    expect(screen.getByText('Puissance 2')).toBeInTheDocument();
    expect(screen.queryByText(/null/)).toBeNull();
    const [url, options] = apiFetch.mock.calls[0];
    expect(url).toMatch(/\/api\/gm\/bonds$/);
    expect(options.headers).toEqual({'X-Discord-User-ID': '1', 'X-Discord-Guild-ID': '99'});
  });

  it('change un stade en place, avec accusé, sans recharger la liste', async () => {
    serve({other: {success: true, bond: bond({stage: 3})}});
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    await screen.findByText('Prince Marcus');
    fireEvent.change(screen.getByLabelText('Stade', {selector: '#bond-stage-1'}), {target: {value: '3'}});
    expect(screen.getByLabelText('Stade', {selector: '#bond-stage-1'})).toHaveValue('3');
    await waitFor(() => expect(callsOf('PUT')).toHaveLength(1));
    const [putUrl, putOptions] = callsOf('PUT')[0];
    expect(putUrl).toMatch(/\/api\/gm\/bonds\/1$/);
    expect(JSON.parse(putOptions.body)).toEqual({stage: 3});
    expect(await screen.findByText(/^Sauvegardé à/)).toBeInTheDocument();
    expect(callsOf('GET')).toHaveLength(1);
  });

  it('garde le focus sur le select du stade pendant l’écriture et ignore un second choix', async () => {
    let release;
    apiFetch.mockImplementation(async (url, options = {}) => {
      if ((options.method || 'GET') === 'GET') return {json: async () => listing()};
      await new Promise(resolve => { release = resolve; });
      return {json: async () => ({success: true, bond: bond({stage: 3})})};
    });
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    await screen.findByText('Prince Marcus');
    const select = screen.getByLabelText('Stade', {selector: '#bond-stage-1'});
    select.focus();
    fireEvent.change(select, {target: {value: '3'}});
    await waitFor(() => expect(select).toHaveAttribute('aria-busy', 'true'));
    expect(select).not.toBeDisabled();
    expect(select).toHaveAttribute('aria-disabled', 'true');
    expect(document.activeElement).toBe(select);
    fireEvent.change(select, {target: {value: '1'}});
    expect(select).toHaveValue('3');
    expect(callsOf('PUT')).toHaveLength(1);
    release();
    await waitFor(() => expect(select).not.toHaveAttribute('aria-busy'));
    expect(select).not.toHaveAttribute('aria-disabled');
    expect(document.activeElement).toBe(select);
  });

  it('stade en échec : le select revient à l’ancienne valeur, message propre sur la ligne', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    serve({other: {success: false, error: 'Refusé.'}});
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    await screen.findByText('Prince Marcus');
    const select = screen.getByLabelText('Stade', {selector: '#bond-stage-1'});
    fireEvent.change(select, {target: {value: '3'}});
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Le stade n'a pas pu être enregistré.");
    expect(alert).toHaveTextContent('« Stade 2 » rétabli.');
    expect(select).toHaveValue('2');
    expect(screen.queryByText('Erreur de chargement des liens')).toBeNull();
    expect(callsOf('GET')).toHaveLength(1);
  });

  it('efface après une confirmation en ligne, annonce et passe au lien suivant', async () => {
    serve({get: listing([bond(), bond({id: 2, thrall_name: 'Bob', regnant_name: 'Victor', regnant_kind: 'player', stage: 1})])});
    vi.spyOn(window, 'confirm');
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    await screen.findByText('Prince Marcus');
    const [first] = screen.getAllByRole('button', {name: 'Effacer'});
    fireEvent.click(first);
    const dialog = screen.getByRole('alertdialog', {name: "Effacer ce lien ? Le récit l'a-t-il vraiment défait ?"});
    expect(dialog).toHaveTextContent('Le lien est supprimé : il disparaît de la fiche du vampire lié.');
    expect(within(dialog).getByRole('button', {name: 'Annuler'})).toHaveFocus();
    fireEvent.click(within(dialog).getByRole('button', {name: 'Effacer'}));
    await waitFor(() => expect(callsOf('DELETE')).toHaveLength(1));
    expect(callsOf('DELETE')[0][0]).toMatch(/\/api\/gm\/bonds\/1$/);
    expect(await screen.findByText('Lien effacé : Alice → Prince Marcus.')).toBeInTheDocument();
    expect(screen.queryByText('Prince Marcus')).toBeNull();
    expect(screen.getByRole('button', {name: 'Effacer'})).toHaveFocus();
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it("n'efface rien si l'on annule, et l'échec s'affiche dans la confirmation", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    serve({other: {success: false, error: 'Lien introuvable.'}});
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    await screen.findByText('Prince Marcus');
    fireEvent.click(screen.getByRole('button', {name: 'Effacer'}));
    fireEvent.keyDown(screen.getByRole('alertdialog'), {key: 'Escape'});
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(callsOf('DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', {name: 'Effacer'}));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', {name: 'Effacer'}));
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toHaveTextContent("Le lien n'a pas pu être effacé.");
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('crée un lien envers un PNJ du registre (« Puissance n »)', async () => {
    serve({get: listing([])});
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    const form = (await screen.findByText('Lier un joueur à un PNJ')).closest('form');
    fireEvent.change(within(form).getByLabelText('Vampire lié'), {target: {value: '11'}});
    expect(within(form).getByRole('option', {name: 'Prince Marcus (Puissance 4)'})).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('PNJ du registre', {selector: 'select'}), {target: {value: '7'}});
    fireEvent.change(within(form).getByLabelText('Stade'), {target: {value: '3'}});
    fireEvent.click(within(form).getByRole('button', {name: 'Créer le lien'}));
    await waitFor(() => expect(callsOf('POST')).toHaveLength(1));
    const [url, options] = callsOf('POST')[0];
    expect(url).toMatch(/\/api\/gm\/bonds$/);
    expect(JSON.parse(options.body)).toEqual({thrallId: '11', npcId: '7', stage: 3});
    await waitFor(() => expect(callsOf('GET')).toHaveLength(2));
  });

  it('crée un lien envers un nom libre avec sa Puissance', async () => {
    serve({get: listing([])});
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    const form = (await screen.findByText('Lier un joueur à un PNJ')).closest('form');
    fireEvent.change(within(form).getByLabelText('Vampire lié'), {target: {value: '10'}});
    fireEvent.click(within(form).getByLabelText('Nom libre'));
    fireEvent.change(within(form).getByLabelText('Nom du PNJ'), {target: {value: 'Le Sombre'}});
    fireEvent.change(within(form).getByLabelText('Puissance du PNJ'), {target: {value: '5'}});
    fireEvent.click(within(form).getByRole('button', {name: 'Créer le lien'}));
    await waitFor(() => expect(callsOf('POST')).toHaveLength(1));
    expect(JSON.parse(callsOf('POST')[0][1].body)).toEqual({thrallId: '10', npcName: 'Le Sombre', potency: 5, stage: 1});
  });

  it("affiche le refus d'exclusivité", async () => {
    serve({get: listing([]), other: {success: false, error: "Efface d'abord l'autre lien au stade 3."}});
    render(<BloodBondsAdmin discordUser={user} guildId="99"/>);
    const form = (await screen.findByText('Lier un joueur à un PNJ')).closest('form');
    fireEvent.change(within(form).getByLabelText('Vampire lié'), {target: {value: '10'}});
    fireEvent.change(within(form).getByLabelText('PNJ du registre', {selector: 'select'}), {target: {value: '7'}});
    fireEvent.click(within(form).getByRole('button', {name: 'Créer le lien'}));
    expect(await screen.findByText("Efface d'abord l'autre lien au stade 3.")).toBeInTheDocument();
  });
});
