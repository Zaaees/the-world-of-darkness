import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { useGrimoireStore } from '../stores/useGrimoireStore';
import RitualCard from './RitualCard';

describe('RitualCard', () => {
    const mockRitual = {
        id: 'ritual-001',
        name: 'Promenade du Sang',
        level: 3,
        discipline: 'Thaumaturgie',
        type: 'Rituel',
        description_md: 'test desc'
    };

    const mockStyle = { height: 50, width: '100%' };

    it('renders ritual information correctly', () => {
        render(<RitualCard ritual={mockRitual} style={mockStyle} />);

        expect(screen.getByText('Promenade du Sang')).toBeDefined();
        expect(screen.getByText('Niveau 3')).toBeDefined();
        expect(screen.getByText('Thaumaturgie')).toBeDefined();
    });

    it('renders correctly', () => {
        render(<RitualCard ritual={mockRitual} />);
        expect(screen.getByText('Promenade du Sang')).toBeDefined();
    });

    describe('Socle (disciplines v7)', () => {
        it('is a real button labelled « Lire … »', () => {
            render(<RitualCard ritual={mockRitual} />);
            const card = screen.getByRole('button', { name: 'Lire Promenade du Sang' });
            expect(card.className).toContain('rcard');
            expect(card.getAttribute('type')).toBe('button');
        });

        it('shows the discipline sigil instead of a generic icon', () => {
            const { container } = render(<RitualCard ritual={{ ...mockRitual, discipline: 'thaumaturgy' }} />);
            expect(container.querySelector('.sigil[data-sigil="thaumaturgy"]')).toBeTruthy();
        });

        it('marks the ritual open in the reader', () => {
            act(() => { useGrimoireStore.getState().setSelectedRitual(mockRitual); });
            render(<RitualCard ritual={mockRitual} />);
            const card = screen.getByRole('button', { name: 'Lire Promenade du Sang' });
            expect(card.className).toContain('is-active');
            expect(card.getAttribute('aria-current')).toBe('true');
            act(() => { useGrimoireStore.getState().setSelectedRitual(null); });
        });
    });
});
