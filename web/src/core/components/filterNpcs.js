// Filtre et tri de la liste des PNJ du tableau de bord MJ (cain v3).
// filters : { query, publication: 'all' | 'published' | 'private', clan: '' | 'none' | clé, sort: 'name' | 'potency-desc' | 'potency-asc' }
// clanName(clé | null) → nom affiché du clan (« Ventrue », « Sans Clan ») : la recherche porte sur ce nom, pas sur la clé brute,
// et le filtre par clan compare les noms, ce qui fait se rejoindre les alias (setite / setites…).
// « Publié » suit le post du forum des personnages (public_post_id), comme l'étiquette « Publié dans le forum ».

const fold = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr', { sensitivity: 'base' });
const potencyOf = npc => Number(npc.blood_potency) || 0;

const SORTS = {
  name: byName,
  'potency-desc': (a, b) => potencyOf(b) - potencyOf(a) || byName(a, b),
  'potency-asc': (a, b) => potencyOf(a) - potencyOf(b) || byName(a, b),
};

export function filterNpcs(npcs, { query = '', publication = 'all', clan = '', sort = 'name' } = {}, clanName = key => key || '') {
  const q = fold(query);
  const wantedClan = clan && clan !== 'none' ? clanName(clan) : null;
  return (npcs || [])
    .filter(npc => {
      const published = Boolean(npc.public_post_id);
      if (publication === 'published' && !published) return false;
      if (publication === 'private' && published) return false;
      if (clan === 'none' && npc.clan) return false;
      if (wantedClan && (!npc.clan || clanName(npc.clan) !== wantedClan)) return false;
      if (!q) return true;
      return fold(npc.name).includes(q) || fold(clanName(npc.clan || null)).includes(q);
    })
    .sort(SORTS[sort] || byName);
}
