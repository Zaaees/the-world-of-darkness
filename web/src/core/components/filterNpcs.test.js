import {describe, expect, it} from 'vitest';
import {filterNpcs} from './filterNpcs';

const NAMES = {ventrue: 'Ventrue', toreador: 'Toreador', setites: 'Disciples de Set', setite: 'Disciples de Set'};
const clanName = key => (key ? NAMES[key] || key : 'Sans Clan');
const npcs = [
  {id: 'a', name: 'Marcus', clan: 'ventrue', blood_potency: 5, public_post_id: '300000000000000005'},
  {id: 'b', name: 'Élise', clan: 'toreador', blood_potency: 2, public_post_id: null},
  {id: 'c', name: 'Anton', clan: 'setite', blood_potency: 10, public_post_id: null},
  {id: 'd', name: 'Brune', clan: null, blood_potency: 3, public_post_id: '300000000000000006'},
];
const all = {query: '', publication: 'all', clan: '', sort: 'name'};
const ids = list => list.map(n => n.id);

describe('filterNpcs', () => {
  it('cherche sur le nom affiché du clan : « Ventrue » trouve la clé ventrue', () => {
    expect(ids(filterNpcs(npcs, {...all, query: 'Ventrue'}, clanName))).toEqual(['a']);
    expect(ids(filterNpcs(npcs, {...all, query: 'disciples'}, clanName))).toEqual(['c']);
    expect(ids(filterNpcs(npcs, {...all, query: 'sans clan'}, clanName))).toEqual(['d']);
  });

  it('cherche sur le nom sans tenir compte des accents ni de la casse', () => {
    expect(ids(filterNpcs(npcs, {...all, query: 'elise'}, clanName))).toEqual(['b']);
    expect(ids(filterNpcs(npcs, {...all, query: '  MARC '}, clanName))).toEqual(['a']);
  });

  it('filtre publié / privé sur le post du forum', () => {
    expect(ids(filterNpcs(npcs, {...all, publication: 'published'}, clanName))).toEqual(['d', 'a']);
    expect(ids(filterNpcs(npcs, {...all, publication: 'private'}, clanName))).toEqual(['c', 'b']);
  });

  it('filtre par clan, alias compris, et « Sans clan »', () => {
    expect(ids(filterNpcs(npcs, {...all, clan: 'setites'}, clanName))).toEqual(['c']);
    expect(ids(filterNpcs(npcs, {...all, clan: 'none'}, clanName))).toEqual(['d']);
  });

  it('trie par nom, puis par Puissance dans les deux sens', () => {
    expect(ids(filterNpcs(npcs, all, clanName))).toEqual(['c', 'd', 'b', 'a']);
    expect(ids(filterNpcs(npcs, {...all, sort: 'potency-desc'}, clanName))).toEqual(['c', 'a', 'd', 'b']);
    expect(ids(filterNpcs(npcs, {...all, sort: 'potency-asc'}, clanName))).toEqual(['b', 'd', 'a', 'c']);
  });

  it('ne modifie pas la liste reçue', () => {
    const copy = [...npcs];
    filterNpcs(npcs, {...all, sort: 'potency-desc'}, clanName);
    expect(npcs).toEqual(copy);
  });
});
