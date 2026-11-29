import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import CharacterSheet from './CharacterSheet';
import { readDraft } from '../../../core/drafts';

const DRAFT_KEY = 'vampire:sheet:npc-1';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('CharacterSheet', () => {
  it('« Fermer sans enregistrer » garde le brouillon et revient en lecture, sans appel au serveur', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<CharacterSheet userId="1" guildId="2" draftId="npc-1" onSave={vi.fn()} initialData={{ name: 'Alice', clan: 'brujah' }} />);
    fireEvent.click(screen.getByRole('button', { name: /modifier/i }));
    fireEvent.change(screen.getByLabelText('Nom et Prénom'), { target: { value: 'Alice de la Nuit' } });

    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer sans enregistrer' })[0]);

    expect(screen.getByRole('button', { name: /modifier/i })).toBeInTheDocument();
    expect(screen.queryByLabelText('Nom et Prénom')).not.toBeInTheDocument();
    expect(readDraft(DRAFT_KEY)).toMatchObject({ name: 'Alice de la Nuit' });
    expect(fetchSpy).not.toHaveBeenCalled();
    // Rouvrir l'édition reprend le brouillon.
    fireEvent.click(screen.getByRole('button', { name: /modifier/i }));
    expect(screen.getByLabelText('Nom et Prénom')).toHaveValue('Alice de la Nuit');
  });

  it('dit que le brouillon est gardé sur cet « appareil » (n° 17)', () => {
    render(<CharacterSheet userId="1" guildId="2" draftId="npc-1" onSave={vi.fn()} initialData={{ name: 'Alice', clan: 'brujah' }} />);
    fireEvent.click(screen.getByRole('button', { name: /modifier/i }));
    fireEvent.change(screen.getByLabelText('Nom et Prénom'), { target: { value: 'Alice de la Nuit' } });
    const draft = screen.getAllByRole('status').find(el => /Brouillon/.test(el.textContent));
    expect(draft).toHaveTextContent(/appareil/);
    expect(draft).not.toHaveTextContent(/navigateur/);
  });

  it('fiche inexistante : édition directe, « appareil » (n° 18) et pas de « Fermer sans enregistrer »', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async url => ({
      ok: true, status: 200,
      json: async () => (String(url).endsWith('/api/vampire/profile') ? { success: true, clan: 'toreador' } : { success: true, exists: false }),
    }));
    render(<CharacterSheet userId="1" guildId="2" />);
    expect(await screen.findByLabelText('Nom et Prénom')).toHaveValue('');
    const draft = screen.getAllByRole('status').find(el => /brouillon/.test(el.textContent));
    expect(draft).toHaveTextContent(/appareil/);
    expect(screen.queryByRole('button', { name: 'Fermer sans enregistrer' })).not.toBeInTheDocument();
  });

  it("signale le passage en édition et le retour en lecture (en-tête compact pendant l'édition)", () => {
    const onEditingChange = vi.fn();
    render(<CharacterSheet userId="1" guildId="2" draftId="npc-1" onSave={vi.fn()} onEditingChange={onEditingChange}
      initialData={{ name: 'Alice', clan: 'brujah' }} />);
    expect(onEditingChange).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: /modifier/i }));
    expect(onEditingChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer sans enregistrer' })[0]);
    expect(onEditingChange).toHaveBeenLastCalledWith(false);
  });

  it("garde le bouton « Enregistrer et renvoyer sur le forum » après Modifier puis « Fermer sans enregistrer »", async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => ({
      ok: true, status: 200,
      json: async () => (String(url).endsWith('/api/vampire/profile') ? { success: true, clan: 'toreador' }
        : options.method === 'POST' ? { success: true, published: false, name_synced: true }
          : { success: true, exists: true, data: { name: 'Alice', history: 'Une histoire.' } }),
    }));
    render(<CharacterSheet userId="1" guildId="2" />);
    fireEvent.click(await screen.findByRole('button', { name: /modifier/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sauvegarder la Fiche/ }));
    expect(await screen.findByRole('button', { name: 'Enregistrer et renvoyer sur le forum' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /modifier/i }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer sans enregistrer' })[0]);
    expect(screen.getByRole('button', { name: 'Enregistrer et renvoyer sur le forum' })).toBeInTheDocument();
  });

  it('nom manquant : erreur sous le champ, liée par aria-describedby', async () => {
    const onSave = vi.fn();
    render(<CharacterSheet userId="1" guildId="2" draftId="npc-1" onSave={onSave} initialData={{ name: 'Alice', clan: 'brujah' }} />);
    fireEvent.click(screen.getByRole('button', { name: /modifier/i }));
    const name = screen.getByLabelText('Nom et Prénom');
    fireEvent.change(name, { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Sauvegarder la Fiche/ }));
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'));
    expect(name).toHaveAccessibleDescription(/Le nom du personnage est requis/);
    expect(onSave).not.toHaveBeenCalled();
  });
});
