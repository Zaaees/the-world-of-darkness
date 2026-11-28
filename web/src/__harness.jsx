// Banc de prévisualisation de la refonte visuelle (temporaire : supprimé en tâche 11, avec preview-harness.html).
// Rend les écrans Vampire sans connexion Discord ni API du bot : window.fetch et localStorage sont remplacés
// par des données factices, puis la scène demandée (?scene=…) rejoue ses gestes (clics d'onglets…).
// URL : http://localhost:5173/the-world-of-darkness/preview-harness.html?scene=fiche
// Captures : node refonte/capture.mjs "<URL>" <nom> refonte/integration/captures (attend window.__harnessReady).
// Repris de refonte/harness/ (banc des maquettes). Aucun lore inventé : textes libres en [placeholder].
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import bloodActions from '../../data/blood_actions.json';
import './index.css';
import { thirstFromVitae, vitaeMax } from './modules/vampire/lib/thirst';

// ---------------------------------------------------------------------------
// Vitae et Soif : une seule valeur. Max par Puissance, Soif dérivée du pourcentage (table des contraintes).
// ---------------------------------------------------------------------------
const vitaeFor = (potency, vitae) => ({ vitae, max_vitae: vitaeMax(potency) });

// ---------------------------------------------------------------------------
// Données factices (identifiants Discord en chaînes)
// ---------------------------------------------------------------------------
const USER_ID = '100000000000000001';
const GUILD_ID = '200000000000000002';

const actionName = id => bloodActions.actions.find(a => a.id === id)?.name || id;
const days = n => new Date(Date.UTC(2026, 10, 18 - n, 21, 0, 0)).toISOString();
const avatar = (letter, bg = '#3a2f2f') => 'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${bg}"/><text x="48" y="60" font-family="Georgia" font-size="38" fill="#cdc3ae" text-anchor="middle">${letter}</text></svg>`);

const sheet = {
    name: '[placeholder personnage]',
    age: '34 (Étreint à 27)',
    sex: 'Femme',
    physical_desc: '[placeholder] Description physique du personnage : silhouette, visage, tenue habituelle, détails qui frappent au premier regard. Deux ou trois phrases écrites par le joueur.',
    mental_desc_pre: '[placeholder] Caractère du personnage avant l\'Étreinte, tel que le joueur le décrit.',
    mental_desc_post: '[placeholder] Ce que la Bête et la Soif ont changé depuis l\'Étreinte, tel que le joueur le décrit.',
    history: '[placeholder] Histoire du personnage rédigée par le joueur. Plusieurs paragraphes en temps normal.\n\n[placeholder] Second paragraphe de l\'histoire.',
    image_url: '',
    starter_pack_answers: { q1: '[placeholder réponse 1 du joueur]', q2: '[placeholder réponse 2 du joueur]', q3: '[placeholder réponse 3 du joueur]' },
};

const baseCharacter = (over = {}) => ({
    name: '[placeholder personnage]', race: 'vampire', clan: 'toreador',
    bloodPotency: 2, saturationPoints: 14, history: [], completedActions: [], pendingActions: [], cooldowns: {}, ghouls: [],
    ...over,
});

// Historique de Vitae varié : action récompensée, montée de Puissance, refus, en attente.
const vitaeHistory = [
    { submissionId: 's1', actionId: 'vitae_first_hunt', bp: 1, type: 'action', text: actionName('vitae_first_hunt'), date: days(30),
        reward: { mutated: false, old_bp: 1, new_bp: 1, new_saturation: 10, points_added: 10, blocked_by_key: null } },
    { submissionId: 's2', actionId: 'vitae_toreador_1', bp: 1, type: 'levelup', text: actionName('vitae_toreador_1'), date: days(22),
        reward: { mutated: true, old_bp: 1, new_bp: 2, new_saturation: 0, points_added: 20, blocked_by_key: null } },
    { submissionId: 's3', actionId: 'vitae_toreador_2', bp: 2, type: 'action', text: actionName('vitae_toreador_2'), date: days(12),
        reward: { mutated: false, old_bp: 2, new_bp: 2, new_saturation: 25, points_added: 25, blocked_by_key: null } },
    { submissionId: 's4', refused: true, actionId: 'vitae_crisis', text: actionName('vitae_crisis'), date: days(8) },
    { submissionId: 's5', actionId: 'vitae_hunting_source', bp: 2, type: 'action', text: actionName('vitae_hunting_source'), date: days(4),
        reward: { mutated: false, old_bp: 2, new_bp: 2, new_saturation: 41, points_added: 16, blocked_by_key: null } },
    { text: `Action soumise: ${actionName('vitae_masquerade')}`, impact: 5, date: days(1), type: 'pending' },
];

const npcs = [
    { id: 'npc_1731000001', name: '[placeholder PNJ 1]', clan: 'ventrue', blood_potency: 5, image_url: avatar('1', '#2c2a3a'),
        description: '[placeholder] Résumé du PNJ écrit par le MJ.', status: 'public', public_post_id: '300000000000000005',
        camp: 'camarilla', public_text: '[placeholder] Texte public du PNJ, ce que tous savent.', potency_hidden: 1 },
    { id: 'npc_1731000002', name: '[placeholder PNJ 2]', clan: 'brujah', blood_potency: 3, image_url: '',
        description: '[placeholder] Résumé du PNJ écrit par le MJ, assez long pour tenir sur deux lignes dans la carte du tableau de bord.', status: 'private',
        camp: 'anarch', public_text: '', potency_hidden: 1 },
    { id: 'npc_1731000003', name: '[placeholder PNJ 3]', clan: 'nosferatu', blood_potency: 4, image_url: '',
        description: '', status: 'private', camp: null, public_text: '', potency_hidden: 0 },
    { id: 'npc_1731000004', name: '[placeholder PNJ 4]', clan: 'tremere', blood_potency: 2, image_url: avatar('4', '#3a2626'),
        description: '[placeholder] Résumé du PNJ.', status: 'public', public_post_id: '300000000000000006',
        camp: 'neutre', public_text: '[placeholder] Texte public.', potency_hidden: 0 },
].map(n => ({ guild_id: GUILD_ID, disciplines: {}, rituals: [], forum_post_id: n.public_post_id ? '300000000000000010' : null,
    sheet_data: JSON.stringify({ age: '[placeholder]', history: '[placeholder]' }), created_at: '2026-11-01 20:00:00', updated_at: '2026-11-15 20:00:00', ...n }));

const npcDetail = id => {
    const n = npcs.find(x => x.id === id) || npcs[0];
    return { ...n, sheet_data: { age: '[placeholder]', sex: '[placeholder]', physical_desc: '[placeholder] Description physique du PNJ.',
        mental_desc_pre: '[placeholder] Mentalité avant l\'Étreinte.', mental_desc_post: '[placeholder] Mentalité corrompue.',
        history: '[placeholder] Histoire du PNJ.', starter_pack_answers: null } };
};

const gmBonds = {
    bonds: [
        { id: 1, thrall_id: '100000000000000011', thrall_name: '[placeholder joueur A]', regnant_kind: 'npc', regnant_ref: 'npc_1731000001', regnant_name: '[placeholder PNJ 1]', regnant_potency: 4, stage: 3, defy_cost: 4 },
        { id: 2, thrall_id: '100000000000000012', thrall_name: '[placeholder joueur B]', regnant_kind: 'player', regnant_ref: '100000000000000013', regnant_name: '[placeholder joueur C]', regnant_potency: null, stage: 1, defy_cost: 2 },
        { id: 3, thrall_id: '100000000000000014', thrall_name: '[placeholder joueur D]', regnant_kind: 'npc', regnant_ref: 'npc_1731000004', regnant_name: '[placeholder PNJ 4]', regnant_potency: 2, stage: 2, defy_cost: 2 },
    ].map(b => ({ guild_id: GUILD_ID, ...b })),
    vampires: ['A', 'B', 'C', 'D', 'E'].map((l, i) => ({ id: `1000000000000000${11 + i}`, name: `[placeholder joueur ${l}]` })),
    npcs: npcs.map(n => ({ id: n.id, name: n.name, blood_potency: n.blood_potency })),
};
const gmCharacters = [
    { id: '100000000000000011', name: '[placeholder joueur A]', clan: 'toreador', blood_potency: 2, camp: 'camarilla' },
    { id: '100000000000000012', name: '[placeholder joueur B]', clan: 'setite', blood_potency: 1, camp: 'anarch' },
    { id: '100000000000000013', name: '[placeholder joueur C]', clan: 'gangrel', blood_potency: 3, camp: null },
    { id: '100000000000000014', name: '[placeholder joueur D]', clan: 'malkavian', blood_potency: 2, camp: 'neutre' },
    { id: '100000000000000015', name: '[placeholder joueur E]', clan: 'tremere', blood_potency: 4, camp: 'camarilla' },
];

// Données par défaut : Toreador, Puissance 2, Vitae 4 / 8 (50 % → Soif 2), comme la maquette de la fiche.
function baseData() {
    return {
        authenticated: true,
        profile: { success: true, has_vampire_role: true, clan: 'toreador', is_gm: false },
        character: baseCharacter(),
        sheet: { success: true, exists: true, data: sheet },
        rituals: [],
        vitae: vitaeFor(2, 4),
        bonds: { bound_to: [], drank_from_me: [] },
    };
}

const GM_PROFILE = { success: true, has_vampire_role: false, clan: null, is_gm: true };
const TREMERE_RITUALS = ['blood_walk', 'comm_sire', 'def_havre', 'deflect_doom'];
const asTremere = d => {
    d.profile.clan = 'tremere';
    Object.assign(d.character, { clan: 'tremere', bloodPotency: 3 });
    d.vitae = vitaeFor(3, 7); // 58 % → Soif 2, comme la maquette des disciplines
    d.rituals = TREMERE_RITUALS;
};

// ---------------------------------------------------------------------------
// Scènes : données + gestes ({ click: 'texte' | { sel, text?, within? }, optional? } ou { wait: ms })
// ---------------------------------------------------------------------------
const tab = name => ({ click: { sel: 'button', text: name } });

const SCENES = {
    login: { label: 'Connexion', data: d => { d.authenticated = false; } },
    fiche: { label: 'Onglet Fiche (Toreador, Puissance 2, Vitae 4 / 8)' },
    'fiche-edition': { label: 'Onglet Fiche en édition (après « Modifier », brouillon en cours)',
        steps: [{ click: { sel: 'button', text: 'Modifier' } }, { type: { sel: '#sheet-sex', value: '[placeholder]' } }] },
    'fiche-vide': { label: 'Onglet Fiche inexistante (édition directe)',
        data: d => { d.sheet = { success: true, exists: false }; d.vitae = vitaeFor(1, 5); Object.assign(d.character, { bloodPotency: 1 }); } },
    vitae: { label: 'Onglet Vitae (historique, clé de Puissance accomplie)',
        data: d => { Object.assign(d.character, { saturationPoints: 41, history: vitaeHistory, completedActions: ['vitae_first_hunt'], pendingActions: ['vitae_masquerade'] }); },
        steps: [tab('Vitae')] },
    'vitae-palier': { label: 'Onglet Vitae, palier (Puissance 3, 112 / 120, clé de rang manquante, voie du clan ouverte)',
        data: d => { d.vitae = vitaeFor(3, 4); Object.assign(d.character, { bloodPotency: 3, saturationPoints: 112, history: vitaeHistory.slice(0, 5), completedActions: ['vitae_first_hunt'] }); },
        steps: [tab('Vitae')] },
    'vitae-zenith': { label: 'Onglet Vitae, Zénith (Puissance 5, Vitae 17 / 25)',
        data: d => { d.vitae = vitaeFor(5, 17); Object.assign(d.character, { bloodPotency: 5, saturationPoints: 0, history: vitaeHistory.slice(0, 5) }); },
        steps: [tab('Vitae')] },
    'vitae-soumettre': { label: 'Onglet Vitae, fenêtre « Soumettre » ouverte sur « Le prix de la muse »',
        data: d => { Object.assign(d.character, { saturationPoints: 41, history: vitaeHistory, pendingActions: ['vitae_masquerade'] }); },
        steps: [tab('Vitae'), { click: { sel: '.cat--clan .cat__head' } }, { click: { sel: '.act:nth-child(2) .btn', within: '.cat--clan' } }] },
    'vitae-erreur': { label: 'Onglet Vitae, fenêtre « Soumettre » avec l’erreur du serveur',
        data: d => { d.actionError = 'Indiquez un lien de scène Discord de ce serveur.'; Object.assign(d.character, { saturationPoints: 41, history: vitaeHistory }); },
        steps: [tab('Vitae'), { click: { sel: '.cat--clan .cat__head' } }, { click: { sel: '.act:nth-child(2) .btn', within: '.cat--clan' } },
            { type: { sel: '#scene-sceneLink', value: 'https://discord.com/channels/1/2' } }, { click: 'Envoyer au MJ' }] },
    'vitae-etats': { label: 'Onglet Vitae, états : actes sans retour ouverts, Mémoire du Sang ouverte',
        data: d => { Object.assign(d.character, { saturationPoints: 41, history: vitaeHistory, pendingActions: ['vitae_masquerade'] }); },
        steps: [tab('Vitae'), { click: { sel: '.cat--irreversible .cat__head' } }, { click: { sel: '.cat--general .cat__head' } }, { click: { sel: '.memory__head' } }] },
    disciplines: { label: 'Onglet Disciplines (Tremere, Puissance 3, Vitae 7 / 12)', data: asTremere, steps: [tab('Disciplines')] },
    'disciplines-pouvoir': { label: 'Disciplines, fenêtre de « Toucher de l’Esprit » (Vitae 7 → 4 · Soif 2 → 3)', data: asTremere,
        steps: [tab('Disciplines'), { click: { sel: 'button.power', text: 'Toucher de l' } }] },
    'disciplines-frenesie': { label: 'Disciplines, la dépense mène à la frénésie (Vitae 3 → 0)', data: d => { asTremere(d); d.vitae = vitaeFor(3, 3); },
        steps: [tab('Disciplines'), { click: { sel: 'button.power', text: 'Toucher de l' } }] },
    'disciplines-vide': { label: 'Disciplines, Vitae 0 / 12 : « Utiliser » indisponible', data: d => { asTremere(d); d.vitae = vitaeFor(3, 0); },
        steps: [tab('Disciplines'), { click: { sel: 'button.power', text: 'Toucher de l' } }] },
    grimoire: { label: 'Onglet Grimoire (Tremere, rituels connus)', data: asTremere, steps: [tab('Grimoire')] },
    rituel: { label: 'Grimoire, lecteur ouvert sur le premier rituel', data: asTremere, steps: [tab('Grimoire'), { click: { sel: 'button.rcard' } }] },
    liens: { label: 'Onglet Goules & Liens (Ventrue, Puissance 4, Vitae 10 / 18)',
        data: d => {
            d.profile.clan = 'ventrue';
            d.vitae = vitaeFor(4, 10); // 55 % → Soif 2, comme la maquette des liens
            Object.assign(d.character, { clan: 'ventrue', bloodPotency: 4, ghouls: [
                { id: 'ghoul_1731960000000_a', name: '[placeholder goule 1]', role: '[placeholder rôle]', description: '[placeholder] Description de la goule.', notes: '[placeholder] Notes du joueur.', type: 'blood', status: 'actif', discipline_name: 'Présence', discipline_power: 'Fascination' },
                { id: 'ghoul_1731960000000_b', name: '[placeholder goule 2]', role: '[placeholder rôle]', description: '[placeholder] Description.', notes: '', type: 'blood', status: 'actif', discipline_name: 'Domination', discipline_power: 'Commandement' },
                { id: 'ghoul_1731960000000_c', name: '[placeholder goule 3]', role: '', description: '', notes: '', type: 'mind', status: 'actif' },
            ] });
            d.bonds = {
                bound_to: [
                    { id: 1, thrall_id: USER_ID, thrall_name: '[placeholder personnage]', regnant_kind: 'npc', regnant_ref: 'npc_1731000001', regnant_name: '[placeholder PNJ 1]', regnant_potency: 4, stage: 3, defy_cost: 4 },
                    { id: 4, thrall_id: USER_ID, thrall_name: '[placeholder personnage]', regnant_kind: 'player', regnant_ref: '100000000000000013', regnant_name: '[placeholder joueur C]', regnant_potency: null, stage: 1, defy_cost: 2 },
                ],
                drank_from_me: [
                    { id: 2, thrall_id: '100000000000000012', thrall_name: '[placeholder joueur B]', regnant_kind: 'player', regnant_ref: USER_ID, regnant_name: '[placeholder personnage]', regnant_potency: null, stage: 2, defy_cost: 2 },
                ],
            };
        },
        steps: [tab('Goules & Liens')] },
    'liens-creer': { label: 'Goules & Liens, formulaire « Nouvelle Goule » (Vitae 10 → 7)', data: d => SCENES.liens.data(d),
        steps: [tab('Goules & Liens'), { click: { sel: 'button.reg__new' } }] },
    'liens-court': { label: 'Goules & Liens, Vitae 2 / 18 : « Créer Goule » indisponible', data: d => { SCENES.liens.data(d); d.vitae = vitaeFor(4, 2); },
        steps: [tab('Goules & Liens'), { click: { sel: 'button.reg__new' } }] },
    regles: { label: 'Règlement (bouton d\'en-tête)', steps: [tab('Règlement')] },
    'regles-ancre': { label: 'Règlement ouvert par l\'ancre #hunting', hash: 'hunting', steps: [tab('Règlement')] },
    clan: { label: 'Sélection de clan (aucun clan choisi)',
        data: d => { d.profile.clan = null; d.character.clan = null; },
        // Facultatif : la scène reste utile même si l'étiquette du bouton change.
        steps: [{ optional: true, click: { sel: '[role="radio"][aria-label="Choisir Toreador"]' } }] },
    'clan-etreinte': { label: 'Choix du clan, étape 2 : l\'Étreinte (Toreador, réponses vides)',
        data: d => { d.profile.clan = null; d.character.clan = null; },
        steps: [{ click: { sel: '[role="radio"][aria-label="Choisir Toreador"]' } }, { click: { sel: 'button.cbar__go' } }] },
    'cain-liste': { label: 'Mode CAIN — liste des PNJ', data: d => { d.profile = { ...GM_PROFILE }; } },
    'cain-pnj': { label: 'Mode CAIN — PNJ ouvert (fiche publique publiée)', query: { npc_id: 'npc_1731000001' },
        data: d => { d.profile = { ...GM_PROFILE }; } },
};

// ---------------------------------------------------------------------------
// Simulations : localStorage en mémoire, fetch factice
// ---------------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const sceneId = params.get('scene');
const scene = SCENES[sceneId];
const data = baseData();
scene?.data?.(data);

// Contrôle : toute Vitae factice respecte le max de sa Puissance.
if (data.vitae.max_vitae !== vitaeMax(data.character.bloodPotency)) {
    console.error('[banc] Vitae max incohérente avec la Puissance :', data.vitae, data.character.bloodPotency);
}
if (scene) console.info(`[banc] ${sceneId} : Vitae ${data.vitae.vitae} / ${data.vitae.max_vitae} → Soif ${thirstFromVitae(data.vitae.vitae, data.vitae.max_vitae)}`);

const memory = new Map();
const fakeStorage = {
    getItem: k => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => memory.set(k, String(v)),
    removeItem: k => memory.delete(k),
    clear: () => memory.clear(),
    key: i => [...memory.keys()][i] ?? null,
    get length() { return memory.size; },
};
Object.defineProperty(window, 'localStorage', { value: fakeStorage, configurable: true });
if (data.authenticated) {
    fakeStorage.setItem('discord_token', 'banc-de-previsualisation-token');
    fakeStorage.setItem('discord_token_expires_at', String(Date.now() + 3600_000));
}
// Pas de boîte bloquante pendant les captures.
window.confirm = () => false;
window.alert = () => {};

const discordUser = { id: USER_ID, username: 'joueur_placeholder', global_name: '[placeholder joueur]', avatar: null, discriminator: '0' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function route(url, method) {
    const u = new URL(url, location.href);
    const p = u.pathname;
    if (u.hostname === 'discord.com' && p.endsWith('/users/@me')) return json(discordUser);
    if (p === '/api/guild') return json({ success: true, guild_id: GUILD_ID, guild_name: '[placeholder serveur]' });
    if (p === '/api/member') return json({ success: true, display_name: '[placeholder joueur]', avatar_url: avatar('P') });
    if (p === '/api/vampire/profile') return json(data.profile);
    if (p === '/api/modules/werewolf/profile') return json({ success: true, has_werewolf_role: false });
    if (p === '/api/rituals') return json({ success: true, rituals: data.rituals });
    if (p === '/api/vampire/character') {
        if (method === 'POST') return json({ success: true, ghouls: data.character.ghouls, vitae: null });
        return json({ success: true, character: data.character });
    }
    if (p === '/api/character-sheet') return method === 'POST' ? json({ success: true, saved: true, published: true, name_synced: true }) : json(data.sheet);
    if (p === '/api/vampire/vitae') return json({ success: true, ...data.vitae, upkeep_lost: 0 });
    if (p === '/api/vampire/bonds') return json({ success: true, ...data.bonds });
    if (p === '/api/vampire/actions') return data.actionError ? json({ success: false, error: data.actionError }, 400) : json({ success: true, submitted: true }, 202);
    if (p === '/api/gm/npcs') return json({ success: true, npcs });
    if (p.startsWith('/api/gm/npcs/')) return json({ success: true, npc: npcDetail(p.split('/')[4]) });
    if (p === '/api/gm/bonds') return json({ success: true, ...gmBonds });
    if (p === '/api/gm/characters') return json({ success: true, characters: gmCharacters });
    if (p.startsWith('/content/public') || p.startsWith('/api/content')) return json({ revision: 1, values: {}, editableScopes: [] });
    console.warn('[banc] requête non simulée :', u.href);
    return json({ success: false, error: 'Non simulé dans le banc' }, 404);
}

let pending = 0;
let lastActivity = Date.now();
const realFetch = window.fetch.bind(window);
window.fetch = async (input, options = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    // Les ressources du serveur Vite (modules, images) passent ; seules l'API et Discord sont simulées.
    const target = new URL(url, location.href);
    if (target.origin === location.origin && !target.pathname.startsWith('/api/') && !target.pathname.startsWith('/content/')) {
        return realFetch(input, options);
    }
    pending++; lastActivity = Date.now();
    try {
        await new Promise(r => setTimeout(r, 30));
        const method = (options.method || input?.method || 'GET').toUpperCase();
        return route(url, method);
    } finally { pending--; lastActivity = Date.now(); }
};

// ---------------------------------------------------------------------------
// Rejeu des gestes ; window.__harnessReady() signale à refonte/capture.mjs que l'écran est prêt.
// ---------------------------------------------------------------------------
let ready = false;
const errors = [];
window.__harnessReady = () => ready;
window.__harnessErrors = () => errors;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const idle = async () => { while (pending > 0 || Date.now() - lastActivity < 500) await sleep(100); };
const norm = s => (s || '').replace(/\s+/g, ' ').trim();
function find({ sel, text, within }) {
    const roots = within ? [...document.querySelectorAll(within)] : [document];
    for (const root of roots) {
        const all = [...root.querySelectorAll(sel)].filter(el => !el.disabled);
        if (!text) { if (all[0]) return all[0]; continue; }
        const hit = all.find(el => norm(el.textContent) === text) || all.find(el => norm(el.textContent).includes(text));
        if (hit) return hit;
    }
    return null;
}
async function play() {
    // Écran chargé : un titre, un en-tête ou un contenu principal dans l'enveloppe Vampire.
    for (let t = 0; !document.querySelector('.vampire-ui :is(header, main, h1)') && t < 300; t++) await sleep(100);
    await idle();
    for (const step of scene.steps || []) {
        if (step.wait) { await sleep(step.wait); continue; }
        if (step.type) {
            // Frappe dans un champ contrôlé par React (setter natif + événement input).
            let field = null;
            for (let t = 0; !(field = document.querySelector(step.type.sel)) && t < 150; t++) await sleep(100);
            if (!field) { errors.push(JSON.stringify(step.type)); break; }
            const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            Object.getOwnPropertyDescriptor(proto, 'value').set.call(field, step.type.value);
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.blur();
            await idle();
            continue;
        }
        const target = typeof step.click === 'string' ? { sel: 'button', text: step.click } : step.click;
        let el = null;
        for (let t = 0; !(el = find(target)) && t < (step.optional ? 30 : 150); t++) await sleep(100);
        if (!el && step.optional) continue;
        if (!el) { console.error('[banc] élément introuvable :', JSON.stringify(target)); errors.push(JSON.stringify(target)); break; }
        el.click();
        await idle();
    }
    await sleep(1200); // laisse framer-motion terminer ses entrées
    window.scrollTo(0, 0);
    ready = true;
}

// ---------------------------------------------------------------------------
// Rendu : modules du site importés après les simulations, dans la même enveloppe que l'application.
// ---------------------------------------------------------------------------
const root = createRoot(document.getElementById('root'));

if (!scene) {
    root.render(
        <main className="min-h-screen bg-[#0c0a09] text-stone-200 p-8 font-sans">
            <h1 className="text-2xl mb-4">Banc de prévisualisation</h1>
            <p className="mb-6 text-stone-400">Scène inconnue ou absente. Scènes disponibles :</p>
            <ul className="space-y-2">
                {Object.entries(SCENES).map(([id, s]) => (
                    <li key={id}><a className="underline" href={`?scene=${id}`}>{id}</a> — {s.label}</li>
                ))}
            </ul>
        </main>,
    );
    ready = true;
} else {
    if (scene.hash) history.replaceState(null, '', `${location.pathname}${location.search}#${scene.hash}`);
    if (scene.query) {
        const url = new URL(location.href);
        for (const [k, v] of Object.entries(scene.query)) url.searchParams.set(k, v);
        history.replaceState(null, '', url);
    }
    const { default: VampireRoutes } = await import('./modules/vampire/routes.jsx');
    root.render(
        <StrictMode>
            <MemoryRouter initialEntries={['/vampire']}>
                <Routes>
                    <Route path="/vampire/*" element={<VampireRoutes />} />
                </Routes>
            </MemoryRouter>
        </StrictMode>,
    );
    play();
}
