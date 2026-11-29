import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import DisciplinesTab from './DisciplinesTab';
import { getAvailableDisciplines } from '../../../data/disciplines';

// Mock the data module
vi.mock('../../../data/disciplines', () => ({
    getAvailableDisciplines: vi.fn(),
    MAX_DISCIPLINE_LEVEL: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 10: 10 },
    DISCIPLINES: {
        test_discipline: {
            id: "test_discipline",
            name: "Test Discipline",
            description: "A test discipline",
            powers: Array.from({ length: 10 }, (_, i) => ({
                level: i + 1,
                name: `Power Level ${i + 1}`,
                description: `Description for level ${i + 1}`,
                bloodCost: 1,
                duration: "instant"
            }))
        }
    }
}));

const oneDiscipline = () => ({
    id: "test_discipline",
    name: "Test Discipline",
    description: "A test discipline",
    powers: [{ level: 1, name: "Only Power", description: "Desc", bloodCost: 1, duration: "instant" }],
    maxLevel: 3
});

describe('DisciplinesTab', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        cleanup();
    });

    test('hides the powers of the next levels (BP 1 sees level 1 only)', () => {
        // Même si les données en contiennent cinq, seuls les niveaux acquis sont montrés (décision de Zaès, disciplines v1).
        getAvailableDisciplines.mockReturnValue([{
            id: "test_discipline",
            name: "Test Discipline",
            description: "A test discipline",
            powers: Array.from({ length: 5 }, (_, i) => ({
                level: i + 1,
                name: `Power Level ${i + 1}`,
                description: `Description for level ${i + 1}`,
                bloodCost: 1,
                duration: "instant"
            })),
            maxLevel: 1
        }]);

        render(<DisciplinesTab clan="test_clan" bloodPotency={1} />);

        expect(screen.getByRole('heading', { name: "Test Discipline" })).toBeTruthy();
        expect(screen.getByText("Power Level 1")).toBeTruthy();
        expect(screen.queryByText("Power Level 2")).toBeNull();
        expect(screen.queryByText("Power Level 5")).toBeNull();
        expect(screen.getByText("Niveau 1 acquis")).toBeTruthy();
    });

    test('says that other levels unlock with Blood Potency', () => {
        getAvailableDisciplines.mockReturnValue([oneDiscipline()]);
        render(<DisciplinesTab clan="test_clan" bloodPotency={3} />);
        expect(screen.getByText(/D.autres niveaux se débloquent avec la Puissance du Sang/)).toBeTruthy();
        expect(screen.queryByText(/débloquer de nouvelles disciplines/)).toBeNull();
    });

    test('legend reads the costs only: 0 : passif · 1 : mineur · 3 : moyen · 9 : majeur', () => {
        getAvailableDisciplines.mockReturnValue([oneDiscipline()]);
        render(<DisciplinesTab clan="test_clan" bloodPotency={3} />);
        const costs = screen.getByRole('list', { name: 'Coût en Sang' });
        const items = within(costs).getAllByRole('listitem').map(li => li.textContent.trim());
        expect(items.join(' · ')).toBe('0 : passif · 1 : mineur · 3 : moyen · 9 : majeur');
        expect(screen.getByText('La Soif monte quand votre Vitae baisse.')).toBeTruthy();
    });

    test('never says « Réserve » and tells which powers the Vitae can pay', () => {
        getAvailableDisciplines.mockReturnValue([{
            ...oneDiscipline(),
            powers: [
                { level: 1, name: 'Cheap', description: 'd', bloodCost: 1, duration: 'instant' },
                { level: 2, name: 'Costly', description: 'd', bloodCost: 3, duration: 'scene' },
                { level: 3, name: 'Free', description: 'd', bloodCost: 0, duration: 'permanent' },
            ],
        }]);
        const { container } = render(<DisciplinesTab clan="test_clan" bloodPotency={3} vitae={2} maxVitae={12} onUsePower={vi.fn()} />);
        expect(container.textContent).not.toMatch(/Réserve/i);
        const cheap = screen.getByRole('button', { name: /^Consulter Cheap/ });
        const costly = screen.getByRole('button', { name: /^Consulter Costly/ });
        expect(within(cheap).getByText('Utilisable')).toBeTruthy();
        expect(within(costly).getByText('Vitae insuffisante')).toBeTruthy();
        expect(costly.getAttribute('aria-label')).toBe('Consulter Costly, niveau 2, coût 3 Vitae, durée scène');
        expect(screen.getByRole('button', { name: /^Consulter Free/ }).getAttribute('aria-label')).toBe('Consulter Free, niveau 3, passif, durée permanente');
    });

    test('links to each discipline from the « Aller à » row', () => {
        getAvailableDisciplines.mockReturnValue([oneDiscipline(), { ...oneDiscipline(), id: 'auspex', name: 'Auspex' }]);
        render(<DisciplinesTab clan="test_clan" bloodPotency={3} />);
        const nav = screen.getByRole('navigation', { name: 'Aller à une discipline' });
        const link = within(nav).getByRole('link', { name: 'Auspex' });
        expect(link.getAttribute('href')).toBe('#disc-auspex');
        expect(document.getElementById('disc-auspex')).toBeTruthy();
    });

    test('renders 10 powers for an Elder at BP 10, hides them above BP 6', () => {
        // Mock getAvailableDisciplines to return powers up to level 10
        getAvailableDisciplines.mockReturnValue([{
            id: "test_discipline",
            name: "Test Discipline",
            description: "A test discipline",
            powers: Array.from({ length: 10 }, (_, i) => ({
                level: i + 1,
                name: `Power Level ${i + 1}`,
                description: `Description for level ${i + 1}`,
                bloodCost: 1,
                duration: "instant"
            })),
            maxLevel: 6 // Access up to level 6
        }]);

        const { unmount } = render(<DisciplinesTab clan="test_clan" bloodPotency={6} />);
        expect(screen.getByText("Power Level 6")).toBeTruthy();
        expect(screen.queryByText("Power Level 7")).toBeNull();
        unmount();

        render(<DisciplinesTab clan="test_clan" bloodPotency={10} />);
        expect(screen.getByText("Power Level 1")).toBeTruthy();
        expect(screen.getByText("Power Level 10")).toBeTruthy();
        expect(screen.queryByText(/D.autres niveaux se débloquent/)).toBeNull();
    });

    test('renders 10 powers for Caine Mode', () => {
        // For Caine mode, we assume the component might use DISCIPLINES directly or getAvailableDisciplines setup
        // The component logic for Caine mode uses Object.values(DISCIPLINES)

        render(<DisciplinesTab isCainMode={true} bloodPotency={10} />);

        expect(screen.getByRole('heading', { name: "Test Discipline" })).toBeTruthy();
        expect(screen.getByText("Power Level 1")).toBeTruthy();
        expect(screen.getByText("Power Level 10")).toBeTruthy();
    });

    test('opens modal when clicking a power card', async () => {
        getAvailableDisciplines.mockReturnValue([{
            id: "test_discipline",
            name: "Test Discipline",
            description: "A test discipline",
            powers: [{
                level: 1,
                name: "Clickable Power",
                description: "Short desc",
                bloodCost: 1,
                duration: "instant"
            }],
            maxLevel: 1
        }]);

        render(<DisciplinesTab clan="test_clan" bloodPotency={1} />);

        // Find the power card by text and click it. 
        // Since there are no modals yet, getByText should return only one or we pick the first if it matches header??
        // actually "Clickable Power" is unique at this point.
        const powerCardName = screen.getByText("Clickable Power");
        fireEvent.click(powerCardName);

        // Expect the modal to appear with specific testid
        const modal = screen.getByTestId("discipline-detail-modal");
        expect(modal).toBeTruthy();

        // Verify Content WITHIN the modal
        expect(within(modal).getByText("Clickable Power")).toBeTruthy();
        expect(within(modal).getByText("Short desc")).toBeTruthy();

        // Test closing logic (e.g. click close button)
        // The close button has aria-label="Fermer"
        const closeButton = within(modal).getByLabelText("Fermer");
        fireEvent.click(closeButton);

        // Wait for modal to disappear
    });

    test('renders full power details in modal', () => {
        getAvailableDisciplines.mockReturnValue([{
            id: "test_discipline",
            name: "Test Discipline",
            description: "A test discipline",
            powers: [{
                level: 3,
                name: "Detailed Power",
                description: "This is a very long description that should appear in the modal.",
                bloodCost: 2,
                duration: "scene"
            }],
            maxLevel: 5
        }]);

        render(<DisciplinesTab clan="test_clan" bloodPotency={5} />);

        const powerCard = screen.getByText("Detailed Power");
        fireEvent.click(powerCard);

        const modal = screen.getByTestId("discipline-detail-modal");

        // Check for specific details
        expect(within(modal).getByText("Detailed Power")).toBeTruthy();
        expect(within(modal).getByText(/This is a very long description/)).toBeTruthy();

        expect(within(modal).getByText("Test Discipline · Niveau 3")).toBeTruthy();
        // Plus aucun emoji : une discipline inconnue garde le losange seul du sigle.
        expect(modal.textContent).not.toContain("✦");
    });

    test('modal traps focus on mount', async () => {
        // Setup delayed to allow effect to run
        vi.useFakeTimers();

        getAvailableDisciplines.mockReturnValue([{
            id: "animalism", // Using a known ID for icon test as well
            name: "Animalisme",
            powers: [{
                level: 1,
                name: "Focus Power",
                description: "Desc",
                bloodCost: 0,
                duration: "instant"
            }],
            maxLevel: 5
        }]);

        render(<DisciplinesTab clan="gangrel" bloodPotency={1} />);

        fireEvent.click(screen.getByText("Focus Power"));

        // Fast forward timers for the auto-focus effect
        vi.runAllTimers();

        const modal = screen.getByTestId("discipline-detail-modal");
        expect(modal).toBe(document.activeElement);

        // Sigle SVG de l'Animalisme, plus d'emoji.
        expect(modal.querySelector('.sigil[data-sigil="animalism"]')).toBeTruthy();
        expect(modal.textContent).not.toContain("🐺");

        vi.useRealTimers();
    });
});
