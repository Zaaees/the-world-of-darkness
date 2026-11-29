import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import RitualCatalog from './RitualCatalog';
import { useGrimoireStore } from '../stores/useGrimoireStore';

// Mock ResizeObserver
const originalResizeObserver = global.ResizeObserver;
beforeEach(() => {
    global.ResizeObserver = class ResizeObserver {
        observe() { }
        unobserve() { }
        disconnect() { }
    };
});

afterEach(() => {
    if (originalResizeObserver) {
        global.ResizeObserver = originalResizeObserver;
    } else {
        delete global.ResizeObserver;
    }
});

// Mock Store
vi.mock('../stores/useGrimoireStore', () => ({
    useGrimoireStore: vi.fn(),
}));

describe('RitualCatalog', () => {
    const mockRituals = Array.from({ length: 10 }, (_, i) => ({
        id: `r-${i}`,
        name: `Ritual ${i}`,
        level: 1,
        discipline: 'Thaumaturgie'
    }));

    beforeEach(() => {
        // Mock implementation to handle selector
        useGrimoireStore.mockImplementation((selector) => {
            // Mock state that matches what the selector expects
            const state = {
                rituals: mockRituals,
                // Mock the selector function calling itself on the state if needed, 
                // but checking RitualCatalog.jsx it calls: state.selectFilteredRituals(state)
                // So the state object needs selectFilteredRituals method.
                selectFilteredRituals: (s) => s.rituals
            };
            return selector ? selector(state) : state;
        });

        // Mock offsetWidth/Height
        Object.defineProperties(HTMLElement.prototype, {
            offsetWidth: { get: () => 1000 },
            offsetHeight: { get: () => 800 },
        });
    });

    it('renders and connects to store', () => {
        render(<RitualCatalog />);
        expect(screen.getByTestId('ritual-list')).toBeDefined();
    });

    it('renders every ritual as a card in a list that follows the page (no fixed-height frame)', () => {
        render(<RitualCatalog />);
        const list = screen.getByTestId('ritual-list');
        expect(list.tagName).toBe('UL');
        expect(list.querySelectorAll('li').length).toBe(10);
        expect(screen.getByRole('button', { name: 'Lire Ritual 9' })).toBeDefined();
    });

    it('uses a single column next to the reader', () => {
        render(<RitualCatalog variant="list" />);
        expect(screen.getByTestId('ritual-list').className).toContain('rcards--list');
    });

    it('displays empty state when no rituals match filters', () => {
        // Override mock to return empty rituals
        useGrimoireStore.mockImplementation((selector) => {
            const state = {
                rituals: [],
                selectFilteredRituals: () => []
            };
            return selector ? selector(state) : state;
        });

        render(<RitualCatalog />);
        expect(screen.getByTestId('empty-state')).toBeDefined();
        expect(screen.getByText('"Le vide..."')).toBeDefined();
        expect(screen.getByText('Aucun rituel ne correspond à votre recherche.')).toBeDefined();
    });
});
