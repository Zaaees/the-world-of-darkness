// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import DisciplinesTab from './DisciplinesTab';

afterEach(cleanup);

describe('DisciplinesTab - Caine Mode', () => {
    const mockClan = 'Brave'; // Dummy clan
    const mockBloodPotency = 1;

    it('should display all disciplines when isCainMode is true', () => {
        render(<DisciplinesTab clan={mockClan} bloodPotency={mockBloodPotency} isCainMode={true} />);

        expect(screen.getByRole('heading', { name: 'Animalisme' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Domination' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Thaumaturgie' })).toBeTruthy();
    });

    it('keeps the 22 disciplines at level 10', () => {
        const { container } = render(<DisciplinesTab clan={mockClan} bloodPotency={mockBloodPotency} isCainMode={true} />);

        expect(container.querySelectorAll('section.disc').length).toBe(22);
        expect(container.querySelector('.access').textContent).toContain('Accès niveau 10');
        expect(container.querySelectorAll('nav.jump a.jump__a').length).toBe(22);
        expect(container.querySelector('nav.jump').getAttribute('aria-label')).toBe('Aller à une discipline');
        // Rien à débloquer au-delà du niveau 10.
        expect(screen.queryByText(/D.autres niveaux se débloquent/)).toBeNull();
    });

    it('should show up to level 10 powers when isCainMode is true', () => {
        const { container } = render(<DisciplinesTab clan={mockClan} bloodPotency={mockBloodPotency} isCainMode={true} />);

        expect(container.querySelectorAll('button.power[aria-label*=", niveau 10,"]').length).toBeGreaterThan(0);
    });

    it('should allow clicking level 10 powers in Caine Mode', () => {
        const { container } = render(<DisciplinesTab clan={mockClan} bloodPotency={mockBloodPotency} isCainMode={true} />);

        const level10 = container.querySelector('button.power[aria-label*=", niveau 10,"]');
        expect(level10.getAttribute('aria-disabled')).toBeNull();
        expect(level10.disabled).toBe(false);
    });

    it('groups several powers of the same level under one label', () => {
        render(<DisciplinesTab clan={mockClan} bloodPotency={mockBloodPotency} isCainMode={true} />);

        // Protéisme a trois pouvoirs au niveau 7 (V20).
        expect(screen.getAllByText('Niveau 7 · 3 pouvoirs, tous acquis à ce niveau').length).toBeGreaterThan(0);
        expect(screen.getByText('Visage Mortel Restauré')).toBeTruthy();
        expect(screen.getByText('Corps Spectral')).toBeTruthy();
    });

    it('hides grouped elder powers from a player below that level', () => {
        render(<DisciplinesTab clan="gangrel" bloodPotency={3} isCainMode={false} />);

        expect(screen.getByText('Fusion avec la Terre')).toBeTruthy();
        expect(screen.queryByText('Corps Spectral')).toBeNull();
    });
});
