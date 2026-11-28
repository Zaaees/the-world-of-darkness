import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import RitualsTab from './RitualsTab';
import { useGrimoireStore } from '../features/rituals/stores/useGrimoireStore';

const RITUALS = [
    { id: 'r-appel', name: "L'Appel du Sang", discipline: 'thaumaturgy', level: 1, description: 'Un rituel.', steps: [] },
    { id: 'r-sire', name: 'Communication avec le Sire', discipline: 'thaumaturgy', level: 1, description: 'Un autre.', steps: [] },
];

vi.mock('../../../data/rituals', () => ({ getAllRituals: () => RITUALS }));
vi.mock('../../../core/api', () => ({ apiFetch: vi.fn() }));
vi.mock('framer-motion', () => ({
    motion: { div: ({ children, ...props }) => <div {...props}>{children}</div> },
    AnimatePresence: ({ children }) => <>{children}</>,
    useReducedMotion: () => true,
}));

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    act(() => useGrimoireStore.setState({ selectedRitual: null, searchQuery: '', filters: { disciplines: [], levels: [] } }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const renderTab = async () => {
    render(<RitualsTab userId="1" guildId="2" isCainMode character={{ id: 1 }} />);
    return screen.findByRole('button', { name: /Communication avec le Sire/ });
};

describe('RitualsTab focus', () => {
    it('moves focus to the reader title when a ritual opens', async () => {
        const card = await renderTab();
        card.focus();
        fireEvent.click(card);
        const title = await screen.findByRole('heading', { level: 2, name: 'Communication avec le Sire' });
        expect(document.activeElement).toBe(title);
    });

    it('returns focus to the card of that ritual when the reader closes', async () => {
        fireEvent.click(await renderTab());
        await screen.findByRole('heading', { level: 2, name: 'Communication avec le Sire' });
        fireEvent.click(screen.getByRole('button', { name: 'Tous les rituels' }));
        const card = await screen.findByRole('button', { name: /Communication avec le Sire/ });
        expect(card.getAttribute('data-ritual-id')).toBe('r-sire');
        expect(card.closest('.glayout')).not.toBeNull();
        expect(document.activeElement).toBe(card);
    });

    it('falls back to the search field when the card is no longer shown', async () => {
        fireEvent.click(await renderTab());
        await screen.findByRole('heading', { level: 2, name: 'Communication avec le Sire' });
        act(() => useGrimoireStore.setState({ filters: { disciplines: ['necromancy'], levels: [] } }));
        fireEvent.click(screen.getByRole('button', { name: 'Tous les rituels' }));
        expect(document.activeElement).toBe(document.querySelector('.gbar .search__in'));
        expect(document.activeElement?.tagName).toBe('INPUT');
    });

    it('leaves focus on the clicked card when switching from one ritual to another', async () => {
        fireEvent.click(await renderTab());
        await screen.findByRole('heading', { level: 2, name: 'Communication avec le Sire' });
        const other = document.querySelector('.gread__list button.rcard[data-ritual-id="r-appel"]');
        expect(other).not.toBeNull();
        other.focus();
        fireEvent.click(other);
        await screen.findByRole('heading', { level: 2, name: "L'Appel du Sang" });
        expect(document.activeElement).toBe(other);
        expect(document.activeElement).not.toBe(document.body);
    });
});
