import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import WerewolfLayout from '../werewolf/components/WerewolfLayout';

// Lu sur disque : Vitest vide les imports CSS, même en ?raw.
// (chemin construit à la main : sous jsdom, URL n'accepte pas le schéma file.)
const themeCss = readFileSync(fileURLToPath(import.meta.url).replace(/theme\.test\.jsx$/, 'assets/vampire-theme.css'), 'utf8');

// Le thème Vampire ne doit jamais fuir vers les pages Loup-Garou (module en pause, à laisser intact).
vi.mock('../werewolf/hooks/useWerewolfProfile', () => ({
    useWerewolfProfile: vi.fn(() => ({ profile: { rank: 3 }, hasProfile: true, loading: false })),
}));
vi.mock('../../core/hooks/useUserRoles', () => ({
    useUserRoles: () => ({ isMJ: false, discordUser: { id: '123' }, guildId: '456' }),
}));

/** Coupe une liste de sélecteurs aux virgules de premier niveau (pas celles de :is(…) ni :where(…)). */
function splitSelectors(list) {
    const parts = [];
    let depth = 0;
    let current = '';
    for (const ch of list) {
        if (ch === '(') depth++;
        if (ch === ')') depth--;
        if (ch === ',' && depth === 0) {
            parts.push(current);
            current = '';
        } else {
            current += ch;
        }
    }
    parts.push(current);
    return parts.map(s => s.trim()).filter(Boolean);
}

/**
 * Relève les sélecteurs de toutes les règles de style du fichier, y compris dans les @media,
 * hors étapes d'@keyframes. Lecture volontairement simple : le thème n'a ni chaînes contenant
 * des accolades ni @layer.
 */
function styleSelectors(css) {
    const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [];
    const stack = [];
    let prelude = '';
    for (const ch of text) {
        if (ch === '{') {
            const head = prelude.trim();
            prelude = '';
            if (/^@(media|supports|container)\b/.test(head)) stack.push('group');
            else if (/^@(-webkit-)?keyframes\b/.test(head)) stack.push('keyframes');
            else if (stack.at(-1) === 'keyframes') stack.push('step');
            else if (head.startsWith('@')) stack.push('at');
            else {
                selectors.push(...splitSelectors(head));
                stack.push('rule');
            }
        } else if (ch === '}') {
            stack.pop();
            prelude = '';
        } else if (ch === ';') {
            prelude = '';
        } else {
            prelude += ch;
        }
    }
    return selectors;
}

describe('Thème Vampire', () => {
    afterEach(() => {
        cleanup();
        document.head.querySelectorAll('style[data-test-theme]').forEach(el => el.remove());
    });

    it('limite chaque règle à .vampire-ui', () => {
        const selectors = styleSelectors(themeCss);
        expect(selectors.length).toBeGreaterThan(50);
        const leaks = selectors.filter(s => !/^\.vampire-ui(?![\w-])/.test(s));
        expect(leaks).toEqual([]);
    });

    it('porte les classes et jetons du socle', () => {
        for (const name of ['.mast', '.mast--compact', '.thirst', '.thirst-pips', '.thirst__vitae', '.tabs', '.tab',
            '.card', '.card--corrupt', '.chapter', '.facts', '.accordion', '.btn--primary', '.btn--gold',
            '.btn--outline', '.btn--link', '.caps', '.status', '.sr-only', '.nowrap']) {
            // La classe apparaît dans un sélecteur préfixé (.mast--compact s'écrit .mast.mast--compact).
            const escaped = name.replace(/[.-]/g, m => `\\${m}`);
            expect(themeCss).toMatch(new RegExp(`\\.vampire-ui [^{}]*${escaped}(?![\\w-])`));
        }
        for (const token of ['--vp-night', '--vp-ivory', '--vp-gold', '--vp-blood', '--mast-h', '--target']) {
            expect(themeCss).toMatch(new RegExp(`${token}\\s*:`));
        }
        expect(themeCss).toMatch(/family=Cormorant\+Garamond/);
        expect(themeCss).not.toMatch(/blood-stain/);
    });

    it("ne pose ni .vampire-ui ni jetons --vp-* sur les pages Loup-Garou", () => {
        const style = document.createElement('style');
        style.dataset.testTheme = '';
        style.textContent = themeCss.replace(/@import[^;]+;/g, '');
        document.head.append(style);

        const { container } = render(
            <MemoryRouter>
                <WerewolfLayout>
                    <div data-testid="contenu">Contenu</div>
                </WerewolfLayout>
            </MemoryRouter>,
        );

        expect(document.querySelector('.vampire-ui')).toBeNull();
        const root = container.querySelector('.theme-werewolf');
        expect(root).not.toBeNull();
        for (const el of [document.documentElement, document.body, root]) {
            const computed = getComputedStyle(el);
            expect(computed.getPropertyValue('--vp-night')).toBe('');
            expect(computed.getPropertyValue('--mast-h')).toBe('');
        }
    });
});
