import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import SheetPage from './SheetPage';

// Mock child components to avoid deep rendering issues
vi.mock('../components/DisciplinesTab', () => ({ default: ({ vitae, maxVitae, onUsePower }) => <div data-testid="disciplines-tab" data-vitae={String(vitae)} data-max={String(maxVitae)} data-spend={onUsePower ? 'yes' : 'no'}>Disciplines</div> }));
vi.mock('../components/GhoulsTab', () => ({ default: () => <div data-testid="ghouls-tab">Ghouls</div> }));
vi.mock('../components/RitualsTab', () => ({ default: () => <div data-testid="rituals-tab">Rituals</div> }));
vi.mock('../components/RulesTab', () => ({ default: () => <div data-testid="rules-tab">Rules</div> }));
vi.mock('../components/CharacterSheet', () => ({ default: ({ onSave, onEditingChange }) => <div data-testid="character-sheet">Character Sheet{onSave && <button onClick={() => onSave({ name: 'PNJ Test', image_url: '' })}>Enregistrer la fiche</button>}<button onClick={() => onEditingChange?.(true)}>Passer en édition</button><button onClick={() => onEditingChange?.(false)}>Revenir en lecture</button></div> }));
vi.mock('../components/NpcPublicPanel', () => ({ default: ({ onUpdated, forumSync }) => <><button onClick={() => onUpdated({ camp: 'neutre' })}>Changer le camp</button><span data-testid="forum-sync">{forumSync?.status || ''}</span></> }));
vi.mock('./ClanSelectionPage', () => ({ default: () => <div data-testid="clan-selection">Clan Selection</div> }));
vi.mock('../../../core/components/GmDashboard', () => ({ default: ({ onSelectNpc }) => <div data-testid="gm-dashboard">GM Dashboard<button onClick={() => onSelectNpc({ id: 'npc-1', name: 'PNJ Test', clan: 'brujah' })}>Choisir un PNJ</button><button onClick={() => onSelectNpc({ id: 'npc-new', name: 'PNJ Neuf', clan: 'gangrel', blood_potency: 7 }, { created: true })}>Créer un PNJ</button></div> }));

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('SheetPage', () => {
    it.each([
        { is_gm: true, has_vampire_role: true, clan: 'brujah' },
        { is_gm: true, has_vampire_role: true, clan: null },
        { is_gm: true, has_vampire_role: false, clan: null },
    ])('opens the MJ dashboard without a personal character (%j)', async profile => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'MJ' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, ...profile };
            else if (url.endsWith('/api/vampire/character')) data = { success: true, character: null };
            return { ok: true, status: 200, json: async () => data };
        });
        render(<SheetPage />);
        expect(await screen.findByTestId('gm-dashboard')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Réessayer/i })).not.toBeInTheDocument();
        expect(screen.queryByTestId('clan-selection')).not.toBeInTheDocument();
        expect(screen.queryByTestId('character-sheet')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Règlement/i }));
        expect(screen.getByTestId('rules-tab')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Règlement/i }));
        expect(screen.getByTestId('gm-dashboard')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /^MJ$/ }));
        if (profile.has_vampire_role && !profile.clan) {
            expect(await screen.findByTestId('clan-selection')).toBeInTheDocument();
        } else {
            expect(await screen.findByText('Aucun personnage personnel disponible')).toBeInTheDocument();
            expect(screen.queryByTestId('clan-selection')).not.toBeInTheDocument();
        }
        expect(screen.queryByTestId('gm-dashboard')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /^MJ$/ }));
        expect(screen.getByTestId('gm-dashboard')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Choisir un PNJ' }));
        expect(screen.getByTestId('character-sheet')).toBeInTheDocument();
        expect(new URL(window.location.href).searchParams.get('npc_id')).toBe('npc-1');
        // Une seule sortie depuis un PNJ : « Retour à la liste » ; le repère MJ n'est plus un bouton.
        expect(screen.queryByRole('button', { name: /Quitter PNJ|^MJ$/i })).not.toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'Mode Caïn (MJ)' })).toBeInTheDocument();
        expect(screen.getByText('Fiche privée du PNJ · vue MJ')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Retour à la liste' }));
        expect(screen.getByTestId('gm-dashboard')).toBeInTheDocument();
        expect(new URL(window.location.href).searchParams.has('npc_id')).toBe(false);
    });

    it('never sends the public panel fields with the NPC sheet save', async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'MJ' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, is_gm: true, has_vampire_role: true, clan: 'brujah' };
            else if (url.endsWith('/api/vampire/character')) data = { success: true, character: null };
            return { ok: true, status: 200, json: async () => data };
        });
        render(<SheetPage />);
        fireEvent.click(await screen.findByRole('button', { name: 'Choisir un PNJ' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Changer le camp' }));
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la fiche' }));
        await waitFor(() => expect(mockFetch.mock.calls.some(([, o]) => o?.method === 'PUT')).toBe(true));
        const [url, options] = mockFetch.mock.calls.find(([, o]) => o?.method === 'PUT');
        expect(url).toMatch(/\/api\/gm\/npcs\/npc-1$/);
        const sent = JSON.parse(options.body);
        expect(sent.name).toBe('PNJ Test');
        for (const key of ['camp', 'public_text', 'potency_hidden', 'public_post_id']) expect(sent).not.toHaveProperty(key);
    });

    it('annonce le PNJ créé et suit un post du forum disparu à l’enregistrement de la fiche', async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async (url, options = {}) => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'MJ' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, is_gm: true, has_vampire_role: false, clan: null };
            else if (options.method === 'PUT') data = { success: true, forum_sync: 'missing' };
            return { ok: true, status: 200, json: async () => data };
        });
        render(<SheetPage />);
        fireEvent.click(await screen.findByRole('button', { name: 'Créer un PNJ' }));
        expect(screen.getByText('PNJ créé. Sa fiche publique est à rédiger ci-dessous.')).toBeInTheDocument();
        expect(new URL(window.location.href).searchParams.get('npc_id')).toBe('npc-new');
        expect(screen.getByTestId('forum-sync')).toHaveTextContent('');
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer la fiche' }));
        await waitFor(() => expect(screen.getByTestId('forum-sync')).toHaveTextContent('missing'));
        fireEvent.click(screen.getByRole('button', { name: 'Retour à la liste' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Choisir un PNJ' }));
        expect(screen.queryByText('PNJ créé. Sa fiche publique est à rédiger ci-dessous.')).not.toBeInTheDocument();
        expect(screen.getByTestId('forum-sync')).toHaveTextContent('');
    });

    it.each([
        [503, { success: false, error: 'Synchronisation indisponible. Réessayez.' }],
        [200, { success: true, character: null }],
        [200, { success: true, character: { name: 'Test' } }],
    ])('shows a retry instead of an endless loader for an unusable character response (%s)', async (status, characterData) => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'Test' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, has_vampire_role: true, clan: 'brujah' };
            else if (url.endsWith('/api/vampire/character')) {
                return { ok: status === 200, status, json: async () => characterData };
            }
            return { ok: true, status: 200, json: async () => data };
        });
        render(<SheetPage />);
        expect(await screen.findByRole('button', { name: /Réessayer/i })).toBeInTheDocument();
        expect(screen.queryByText(/Chargement de la Vitae/i)).not.toBeInTheDocument();
        expect(screen.queryByTestId('character-sheet')).not.toBeInTheDocument();
        if (characterData.error) expect(screen.getByText(characterData.error)).toBeInTheDocument();
    });

    it('opens the rules from the MJ dashboard and returns to it', async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'MJ' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, has_vampire_role: true, is_gm: true, clan: 'brujah' };
            else if (url.endsWith('/api/vampire/character')) data = { success: true, character: { name: 'MJ', clan: 'brujah', race: 'vampire' } };
            return { ok: true, json: async () => data };
        });
        render(<SheetPage />);
        fireEvent.click(await screen.findByRole('button', { name: /^MJ$/ }));
        expect(screen.getByTestId('gm-dashboard')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Règlement/i }));
        expect(screen.getByTestId('rules-tab')).toBeInTheDocument();
        expect(screen.queryByTestId('gm-dashboard')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Règlement/i }));
        expect(screen.getByTestId('gm-dashboard')).toBeInTheDocument();
    });

    it("never hands the GM's own Vitae to an NPC sheet's Disciplines", async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'MJ' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, has_vampire_role: true, is_gm: true, clan: 'brujah' };
            else if (url.endsWith('/api/vampire/character')) data = { success: true, character: { name: 'MJ', clan: 'brujah', race: 'vampire' } };
            else if (url.endsWith('/api/vampire/vitae')) data = { success: true, vitae: 6, max_vitae: 8 };
            return { ok: true, json: async () => data };
        });
        render(<SheetPage />);
        // Personnage du MJ : sa Vitae est lue et montrée dans l'en-tête et dans Disciplines.
        fireEvent.click(await screen.findByRole('tab', { name: 'Disciplines' }));
        await waitFor(() => expect(screen.getByTestId('disciplines-tab')).toHaveAttribute('data-vitae', '6'));
        expect(screen.getByTestId('disciplines-tab')).toHaveAttribute('data-spend', 'yes');
        expect(screen.getByRole('meter')).toBeInTheDocument();
        // PNJ ouvert depuis CAIN : ni la Vitae du MJ, ni sa dépense, ni son instrument.
        fireEvent.click(screen.getByRole('button', { name: /^MJ$/ }));
        fireEvent.click(await screen.findByRole('button', { name: 'Choisir un PNJ' }));
        fireEvent.click(screen.getByRole('tab', { name: 'Disciplines' }));
        const tab = screen.getByTestId('disciplines-tab');
        expect(tab).toHaveAttribute('data-vitae', 'null');
        expect(tab).toHaveAttribute('data-max', 'null');
        expect(tab).toHaveAttribute('data-spend', 'no');
        expect(screen.queryByRole('meter')).not.toBeInTheDocument();
        expect(mockFetch.mock.calls.some(([url, o]) => url.endsWith('/api/vampire/vitae') && o?.method === 'POST')).toBe(false);
    });

    it('swaps the full header for the compact one while the Fiche is being edited', async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'Joueur' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, has_vampire_role: true, clan: 'brujah' };
            else if (url.endsWith('/api/vampire/character')) data = { success: true, character: { name: 'Alice', clan: 'brujah', race: 'vampire' } };
            return { ok: true, json: async () => data };
        });
        const { container } = render(<SheetPage />);
        await screen.findByTestId('character-sheet');
        expect(container.querySelector('header.mast')).not.toHaveClass('mast--compact');
        fireEvent.click(screen.getByRole('button', { name: 'Passer en édition' }));
        expect(container.querySelector('header.mast')).toHaveClass('mast--compact');
        fireEvent.click(screen.getByRole('button', { name: 'Revenir en lecture' }));
        expect(container.querySelector('header.mast')).not.toHaveClass('mast--compact');
    });

    it('uses the compact header during clan selection (liens v5, scènes 5 et 6)', async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'Joueur' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, has_vampire_role: true, clan: null };
            return { ok: true, json: async () => data };
        });
        const { container } = render(<SheetPage />);
        await screen.findByTestId('clan-selection');
        expect(container.querySelectorAll('header.mast')).toHaveLength(1);
        expect(container.querySelector('header.mast')).toHaveClass('mast--compact');
        expect(container.querySelector('header.mast')).not.toHaveClass('mast--gm');
    });

    it('keeps « Éditer les textes du site » at the foot of an open NPC (cain v3, scène 5)', async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'MJ' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, is_gm: true, has_vampire_role: false, clan: null };
            return { ok: true, json: async () => data };
        });
        render(<SheetPage />);
        fireEvent.click(await screen.findByRole('button', { name: 'Choisir un PNJ' }));
        const edit = screen.getByRole('button', { name: 'Éditer les textes du site' });
        expect(edit.closest('.cain .sitetools')).not.toBeNull();
        const footer = screen.getByText('Connecté à Google Sheets').closest('footer');
        expect(edit.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Retour à la liste' }));
        expect(screen.queryByRole('button', { name: 'Éditer les textes du site' })).not.toBeInTheDocument();
    });

    it('shows the connection status in the page footer (socle .status)', async () => {
        Storage.prototype.getItem = vi.fn(key => key === 'discord_token' ? 'fake-token' : null);
        mockFetch.mockImplementation(async url => {
            let data = { success: true };
            if (url.includes('discord.com/')) data = { id: '123', username: 'Joueur' };
            else if (url.endsWith('/api/guild')) data = { success: true, guild_id: '456' };
            else if (url.endsWith('/api/vampire/profile')) data = { success: true, has_vampire_role: true, clan: 'brujah' };
            else if (url.endsWith('/api/vampire/character')) data = { success: true, character: { name: 'Alice', clan: 'brujah', race: 'vampire' } };
            return { ok: true, json: async () => data };
        });
        render(<SheetPage />);
        await screen.findByTestId('character-sheet');
        const status = screen.getByText('Connecté à Google Sheets');
        expect(status).toHaveAttribute('role', 'status');
        const footer = status.closest('footer');
        expect(footer).toHaveClass('status');
        expect(footer.compareDocumentPosition(screen.getByTestId('character-sheet')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    });

    beforeEach(() => {
        window.history.replaceState({}, '', '/');
        vi.clearAllMocks();
        // Default fetch mocks
        mockFetch.mockResolvedValue({
            ok: true,
            json: async () => ({ success: true })
        });

        // Mock local storage
        Storage.prototype.getItem = vi.fn(() => null);
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    it('renders login screen initially when no user is connected', async () => {
        render(<SheetPage />);

        expect(screen.getByText(/Se connecter avec Discord/i)).toBeTruthy();
        expect(screen.queryByTestId('character-sheet')).toBeNull();
    });

    it('handles null discordUser in auto-refresh effect without crashing', async () => {
        // This test simulates the state where component is mounted but user is not yet loaded
        // The regression was that useEffect would try to read discordUser.id even if null

        render(<SheetPage />);

        // If it didn't crash, we're good.
        // The "World of Darkness" title is always present on login screen
        expect(screen.getByText('World of Darkness')).toBeTruthy();
    });

    it('attempts to load user if token exists in localStorage', async () => {
        Storage.prototype.getItem = vi.fn(() => 'fake-token');

        mockFetch.mockImplementation((url) => {
            if (url.includes('discord.com/api/users/@me')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ id: '123', username: 'TestUser', global_name: 'Test Global' })
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
        });

        render(<SheetPage />);

        await waitFor(() => {
            expect(mockFetch).toHaveBeenCalledWith(
                expect.stringContaining('discord.com/api/users/@me'),
                expect.objectContaining({ headers: { Authorization: 'Bearer fake-token' } })
            );
        });
    });
});
