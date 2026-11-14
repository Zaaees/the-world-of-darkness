# Forum des personnages — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** réunir PJ et PNJ dans le forum Tabulae, classés par tags (camp, PJ/PNJ, Puissance du Sang), avec le clan en emoji dans le titre et une fiche publique pour les PNJ.

**Architecture :** les règles (tags, titre, camp) et les opérations Discord vivent dans `utils/character_forum.py` ; la table des emojis dans `data/clan_emojis.py`. `utils/sheet_manager.py` s'en sert pour les fiches des PJ. L'API MJ (`modules/vampire/api.py`) expose les camps des PJ et la publication publique des PNJ ; le site ajoute un onglet CAIN et un panneau dans la fiche d'un PNJ.

**Tech Stack :** Python 3.11, discord.py 2, aiosqlite, aiohttp ; React 19, Vite, TailwindCSS, Vitest + Testing Library.

**Spec :** `docs/superpowers/specs/2026-11-14-forum-personnages-design.md`

## Global Constraints

- Travailler sur une branche dédiée `forum-personnages`, créée depuis `disciplines-v20`. Ne pas pousser, ne pas ouvrir de PR sans l'accord de l'utilisateur.
- Werewolf en pause : ne toucher à aucun fichier Werewolf. Pas d'import croisé `modules/vampire` ↔ `modules/werewolf`.
- I/O asynchrones uniquement ; `logging`, jamais `print()`.
- `utils/character_forum.py` n'importe `utils/sheet_manager.py` qu'à l'intérieur des fonctions (import tardif) : `sheet_manager` importe `character_forum` au niveau du module.
- React : un composant par fichier, `.jsx`, hooks, TailwindCSS seulement, affichage mobile vérifié.
- IDs Discord en chaînes côté JS et dans tout JSON renvoyé par l'API (`id`, `public_post_id`).
- Tout texte de nouvelle interface passe par `SiteText`/`siteText` avec une entrée dans `data/site_content.json`, sur le modèle des entrées `vampire.bonds.admin.*`, insérée juste après la dernière entrée `vampire.bonds.*`. Aucune clé existante n'est renumérotée. Nouvelles clés : `vampire.camps.*` et `vampire.npcPublic.*`. Variables au format `{v0}`.
- Camps : clés `camarilla`, `anarch`, `neutre` ; tags `Camarilla`, `Anarch`, `Neutre`.
- Tags de nature : `PJ`, `PNJ`. Tags de rang : `Puissance 1` à `Puissance 5`, `Puissance 6+`. Onze tags en tout.
- Texte public d'un PNJ : 1 900 caractères au plus.
- Messages exacts : `"Camp inconnu."`, `"Ce joueur n'a pas encore de fiche."`, `"Texte public requis."`, `"Texte public trop long (1 900 caractères au plus)."`, `"PNJ introuvable"`, `"Réservé aux MJ."`.
- Table des emojis : celle de la spec, mot pour mot.

## Review Focus

1. La fiche d'un PNJ est réenregistrée depuis `SheetPage` après une modification dans le panneau public → les valeurs du panneau (camp, texte public, Puissance cachée) ne sont pas écrasées par un état périmé, et `public_post_id` n'est jamais accepté du client.
2. Le forum porte encore dix tags de clan ou plus → la création des onze tags échoue proprement : erreur journalisée, fiche enregistrée, publication signalée « à reprendre ».
3. Un post a été supprimé à la main sur Discord → la mise à jour des tags renvoie `False` sans exception ; la publication publique d'un PNJ recrée le post.
4. Nom de personnage de 100 caractères → le titre avec emoji est tronqué à 100 caractères, limite Discord d'un nom de fil.
5. Camp envoyé avec une autre casse ou des espaces (`" Camarilla "`), ou inconnu (`"sabbat"`) → normalisé, ou refusé en 400 sans rien écrire.

---

### Task 1 : tags, titre et camp (fonctions pures)

**Files :**
- Create : `data/clan_emojis.py`, `utils/character_forum.py`, `tests/test_character_forum.py`

**Interfaces :**
- Produces, `data/clan_emojis.py` : `CLAN_EMOJIS: dict[str, str]`, clés de `data/clans.py` (`brujah`, `gangrel`, `malkavian`, `nosferatu`, `toreador`, `tremere`, `ventrue`, `lasombra`, `tzimisce`, `ravnos`, `setite`, `giovanni`, `banu_haqim`, `gargoyles`, `samedi`, `daughters_cacophony`, `baali`, `salubri`, `cain`), valeurs de la table de la spec.
- Produces, `utils/character_forum.py` :
  - `CAMPS: dict[str, str] = {'camarilla': 'Camarilla', 'anarch': 'Anarch', 'neutre': 'Neutre'}` ;
  - `TAG_PJ = 'PJ'`, `TAG_PNJ = 'PNJ'`, `ALL_TAGS: list[str]` (les onze, dans l'ordre camp, nature, rang) ;
  - `PUBLIC_TEXT_MAX = 1900`, `TITLE_MAX = 100` ;
  - `normalize_camp(value) -> str | None` : `None`, `''` → `None` ; sinon clé en minuscules sans espaces autour ; lève `ValueError("Camp inconnu.")` ;
  - `potency_tag(potency) -> str | None` : `None` ou valeur < 1 ou non entière → `None` ; 1 à 5 → `'Puissance N'` ; au-delà → `'Puissance 6+'` ;
  - `compute_tags(kind: str, camp: str | None, potency, potency_hidden: bool = False) -> list[str]` : `kind` vaut `'pj'` ou `'pnj'` ; ordre camp, nature, rang ; un PJ ignore `potency_hidden` ;
  - `post_title(clan: str | None, name: str) -> str` : `"<emoji> <nom>"`, sans emoji si clan absent ou inconnu, tronqué à `TITLE_MAX`.

- [ ] **Step 1 : écrire les tests qui échouent**

```python
def test_tags_of_a_player():
    assert cf.compute_tags('pj', 'anarch', 3) == ['Anarch', 'PJ', 'Puissance 3']
    assert cf.compute_tags('pj', None, 1, potency_hidden=True) == ['PJ', 'Puissance 1']

def test_tags_of_an_npc_hide_potency_until_revealed():
    assert cf.compute_tags('pnj', 'neutre', 7, potency_hidden=True) == ['Neutre', 'PNJ']
    assert cf.compute_tags('pnj', 'neutre', 7, potency_hidden=False) == ['Neutre', 'PNJ', 'Puissance 6+']
    assert cf.compute_tags('pnj', None, None, potency_hidden=False) == ['PNJ']

@pytest.mark.parametrize('value, tag', [(1, 'Puissance 1'), (5, 'Puissance 5'), (6, 'Puissance 6+'),
                                        (10, 'Puissance 6+'), (0, None), (None, None), ('x', None)])
def test_potency_tag(value, tag):
    assert cf.potency_tag(value) == tag

def test_camp_is_normalised_or_refused():
    assert cf.normalize_camp(' Camarilla ') == 'camarilla'
    assert cf.normalize_camp('') is None and cf.normalize_camp(None) is None
    with pytest.raises(ValueError, match='Camp inconnu.'):
        cf.normalize_camp('sabbat')

def test_title_carries_the_clan_emoji_and_fits_discord():
    assert cf.post_title('nosferatu', 'Larsen') == '🐀 Larsen'
    assert cf.post_title(' Nosferatu ', 'Larsen') == '🐀 Larsen'
    assert cf.post_title(None, 'Larsen') == 'Larsen' == cf.post_title('inconnu', 'Larsen')
    assert len(cf.post_title('nosferatu', 'x' * 100)) == 100

def test_eleven_tags_and_every_clan_has_an_emoji():
    assert len(cf.ALL_TAGS) == 11 == len(set(cf.ALL_TAGS))
    assert set(CLAN_EMOJIS) == set(CLANS)   # data.clans.CLANS
```

- [ ] **Step 2 :** `pytest tests/test_character_forum.py -v` → échec à l'import.
- [ ] **Step 3 :** écrire `data/clan_emojis.py` et les fonctions pures de `utils/character_forum.py`.
- [ ] **Step 4 :** `pytest tests/test_character_forum.py -v` → tout passe.
- [ ] **Step 5 :** commit `Calculer les tags et le titre des fiches du forum`.

### Task 2 : données du camp et des PNJ

**Files :**
- Modify : `utils/database.py` (migrations dans `init_database` à côté des `ALTER TABLE` existants ; `update_npc` ; nouvelles fonctions près de `save_character_sheet`), `modules/vampire/views/panel.py:83-86`
- Test : `tests/test_character_forum.py`

**Interfaces :**
- Produces, `utils/database.py` :
  - colonnes `character_sheets.camp TEXT` ; `npcs.camp TEXT`, `npcs.public_text TEXT`, `npcs.potency_hidden INTEGER DEFAULT 1`, `npcs.public_post_id INTEGER` ;
  - `async set_character_camp(user_id: int, guild_id: int, camp: str | None) -> bool` : `False` si le joueur n'a pas de ligne dans `character_sheets` ;
  - `async list_vampire_characters(guild_id: int) -> list[dict]` : `[{'id': int, 'name': str, 'clan': str, 'blood_potency': int, 'camp': str | None, 'forum_post_id': int | None}]` pour les joueurs `race='vampire'` avec un clan ; `name` vide sans fiche, `blood_potency` 1 par défaut ; tri par nom sans casse ;
  - `update_npc` accepte en plus `camp`, `public_text`, `potency_hidden`, `public_post_id`.
- `save_character_sheet` ne change pas : sa requête ne nomme pas `camp`.

- [ ] **Step 1 : tests qui échouent** (fixture `db` et aides `run`, `add_vampire`, `add_npc` copiées de `tests/test_blood_bonds.py`)

```python
def test_gm_sets_and_clears_a_camp(db):
    add_vampire(10, 'Aurore')
    assert run(database.set_character_camp(10, G, 'anarch')) is True
    assert run(database.get_character_sheet(10, G))['camp'] == 'anarch'
    assert run(database.set_character_camp(10, G, None)) is True
    assert run(database.get_character_sheet(10, G))['camp'] is None

def test_camp_needs_a_sheet(db):
    assert run(database.set_character_camp(99, G, 'anarch')) is False

def test_saving_the_sheet_keeps_the_camp(db):
    add_vampire(10, 'Aurore')
    run(database.set_character_camp(10, G, 'camarilla'))
    run(database.save_character_sheet(10, G, {'name': 'Aurore B.', 'camp': 'anarch'}))
    assert run(database.get_character_sheet(10, G))['camp'] == 'camarilla'

def test_listing_vampire_characters(db):
    add_vampire(10, 'bruno'); add_vampire(11, 'Aurore')
    run(database.set_blood_potency(10, G, 4)); run(database.set_character_camp(11, G, 'neutre'))
    rows = run(database.list_vampire_characters(G))
    assert [r['name'] for r in rows] == ['Aurore', 'bruno']
    assert rows[0]['camp'] == 'neutre' and rows[0]['blood_potency'] == 1 and rows[1]['blood_potency'] == 4
    assert run(database.list_vampire_characters(G + 1)) == []

def test_npc_public_fields_default_and_update(db):
    add_npc('npc_a', 'Larsen', 4)
    npc = run(database.get_npc('npc_a'))
    assert npc['potency_hidden'] == 1 and npc['camp'] is None and npc['public_post_id'] is None
    run(database.update_npc('npc_a', camp='neutre', public_text='Il anime une radio.', potency_hidden=0, public_post_id=555))
    npc = run(database.get_npc('npc_a'))
    assert (npc['camp'], npc['public_text'], npc['potency_hidden'], npc['public_post_id']) == ('neutre', 'Il anime une radio.', 0, 555)
```

- [ ] **Step 2 :** lancer, constater l'échec.
- [ ] **Step 3 :** écrire les migrations et les fonctions. Dans `panel.py`, après `clear_blood_bonds(...)` : `await set_character_camp(interaction.user.id, interaction.guild.id, None)`.
- [ ] **Step 4 :** `pytest tests/test_character_forum.py tests/test_blood_bonds.py -v` → tout passe.
- [ ] **Step 5 :** commit `Stocker le camp des personnages et la fiche publique des PNJ`.

### Task 3 : tags et titres sur Discord, fiches des PJ

**Files :**
- Modify : `utils/character_forum.py`, `utils/sheet_manager.py:49-124` (`process_discord_sheet_update`), `views/blood_action_validation.py` (après le bloc `if result.get("mutated")`, vers la ligne 181), `cogs/general.py` (après `set_blood_potency`, ligne 240)
- Test : `tests/test_character_forum.py`

**Interfaces :**
- Consumes : Task 1 (`compute_tags`, `post_title`, `ALL_TAGS`), Task 2 (`camp` dans la fiche).
- Produces, `utils/character_forum.py` :
  - `class ForumTagsFull(RuntimeError)` ;
  - `async ensure_tags(forum, names: list[str]) -> list` : renvoie les objets tags du forum correspondant à `names`, dans l'ordre ; crée d'un seul `forum.edit(available_tags=...)` ceux de `ALL_TAGS` qui manquent (comparaison sans casse) ; lève `ForumTagsFull` si le total dépasserait 20, sans appeler `edit` ;
  - `async refresh_post(guild, post_id, title: str, tag_names: list[str]) -> bool` : `guild.fetch_channel(int(post_id))`, puis `thread.edit(name=title, applied_tags=...)` avec les tags du forum parent (`thread.parent`) ; `False` si `post_id` est nul, le fil introuvable (`discord.NotFound`) ou les tags pleins (erreur journalisée) ;
  - `async refresh_player_post(bot, guild_id: int, user_id: int) -> bool` : lit la fiche (`name`, `forum_post_id`, `camp`), le clan (`get_player`) et le rang (`get_blood_potency`), puis `refresh_post`. Ne lève jamais : toute exception est journalisée et renvoie `False`.
- `process_discord_sheet_update` : le titre devient `post_title(data.get('clan'), char_name)` et les tags `await ensure_tags(forum_channel, compute_tags('pj', camp, potency))`, avec `camp` lu dans la fiche en base et `potency` par `get_blood_potency`. Le tag de clan n'est plus créé. `ForumTagsFull` suit le chemin d'erreur existant (journal, retour `None`).
- Points d'appel de `refresh_player_post` : dans `blood_action_validation.py` quand `result.get("mutated")` (`interaction.client`, `interaction.guild_id`, `action_result["user_id"]`) ; dans `cogs/general.py` après le changement de rang (`self.bot`, `ctx.guild.id`, `member.id`).

- [ ] **Step 1 : tests qui échouent.** Objets simulés définis dans le fichier de test : `FakeTag(name)`, `FakeForum(tags)` avec `available_tags` et un `edit(available_tags=...)` asynchrone qui les remplace et compte les appels, `FakeThread(id, parent)` dont `edit(**kw)` enregistre `kw`, `FakeGuild(threads)` dont `fetch_channel(id)` renvoie le fil ou lève `discord.NotFound`.

```python
def test_missing_tags_are_created_in_one_edit():
    forum = FakeForum([FakeTag('pj')])
    tags = run(cf.ensure_tags(forum, ['Anarch', 'PJ', 'Puissance 2']))
    assert [t.name for t in tags] == ['Anarch', 'pj', 'Puissance 2']
    assert forum.edits == 1 and len(forum.available_tags) == 11

def test_full_forum_raises_without_editing():
    forum = FakeForum([FakeTag(f'Clan {i}') for i in range(10)])
    with pytest.raises(cf.ForumTagsFull):
        run(cf.ensure_tags(forum, ['PJ']))
    assert forum.edits == 0

def test_refresh_renames_and_retags_the_post():
    forum = FakeForum([]); thread = FakeThread(555, forum)
    assert run(cf.refresh_post(FakeGuild([thread]), 555, '🐀 Larsen', ['Neutre', 'PNJ'])) is True
    assert thread.edited['name'] == '🐀 Larsen'
    assert [t.name for t in thread.edited['applied_tags']] == ['Neutre', 'PNJ']

def test_refresh_survives_a_deleted_post_and_a_full_forum():
    assert run(cf.refresh_post(FakeGuild([]), 555, 'x', ['PJ'])) is False
    assert run(cf.refresh_post(FakeGuild([]), None, 'x', ['PJ'])) is False
    full = FakeForum([FakeTag(f'Clan {i}') for i in range(10)])
    assert run(cf.refresh_post(FakeGuild([FakeThread(1, full)]), 1, 'x', ['PJ'])) is False

def test_player_post_follows_camp_and_potency(db):
    add_vampire(10, 'Aurore')               # clan 'ventrue' dans l'aide
    run(database.save_character_sheet(10, G, {'name': 'Aurore', 'forum_post_id': 555}))
    run(database.set_character_camp(10, G, 'camarilla')); run(database.set_blood_potency(10, G, 3))
    thread = FakeThread(555, FakeForum([]))
    bot = SimpleNamespace(get_guild=lambda gid: FakeGuild([thread]))
    assert run(cf.refresh_player_post(bot, G, 10)) is True
    assert thread.edited['name'] == '⚜️ Aurore'
    assert [t.name for t in thread.edited['applied_tags']] == ['Camarilla', 'PJ', 'Puissance 3']

def test_player_without_post_is_a_quiet_no_op(db):
    assert run(cf.refresh_player_post(SimpleNamespace(get_guild=lambda gid: None), G, 99)) is False
```

`get_player` lit d'abord SQLite : le joueur inséré par `add_vampire` suffit, sans accès à Google Sheets.

- [ ] **Step 2 :** lancer, constater l'échec.
- [ ] **Step 3 :** écrire `ForumTagsFull`, `ensure_tags`, `refresh_post`, `refresh_player_post` ; brancher `process_discord_sheet_update` et les deux points d'appel (chacun dans un `try/except` qui journalise).
- [ ] **Step 4 :** `pytest tests --ignore=tests/modules/werewolf -v` → tout passe.
- [ ] **Step 5 :** commit `Appliquer camp, nature et Puissance aux fiches du forum`.

### Task 4 : API MJ des camps

**Files :**
- Modify : `modules/vampire/api.py` (handlers et `register_routes`)
- Test : `tests/test_character_forum.py`

**Interfaces :**
- Consumes : `normalize_camp`, `refresh_player_post`, `set_character_camp`, `list_vampire_characters`, `is_vampire_gm`, `_error`.
- Produces :
  - `async gm_characters_list_handler(request)` — `GET /api/gm/characters` → `{'success': True, 'characters': [{'id': str, 'name', 'clan', 'blood_potency', 'camp'}]}` ; nom vide remplacé comme dans `_named_vampires` (pseudo Discord, sinon `'Vampire inconnu'`) ;
  - `async gm_character_camp_handler(request)` — `PUT /api/gm/characters/{user_id}/camp`, corps `{'camp': str | None}` → `{'success': True, 'camp': str | None, 'refreshed': bool}`. 403 `"Réservé aux MJ."`, 400 `"Camp inconnu."` (aussi pour un `user_id` non numérique ou un corps invalide), 404 `"Ce joueur n'a pas encore de fiche."`. `refreshed` vaut le retour de `refresh_player_post(request.app.get('bot'), ...)`, `False` sans bot.

- [ ] **Step 1 : tests qui échouent** (`FakeRequest` et `call` copiés de `tests/test_blood_bonds.py:470-490`)

```python
def test_camp_routes_refuse_players(db):
    add_vampire(10, 'Aurore')
    kwargs = dict(roles=(ROLE_VAMPIRE,), body={'camp': 'anarch'}, match_info={'user_id': '10'})
    assert call(api.gm_characters_list_handler, **kwargs)[0] == 403
    assert call(api.gm_character_camp_handler, **kwargs)[0] == 403
    assert run(database.get_character_sheet(10, G))['camp'] is None

def test_gm_lists_characters_with_string_ids(db):
    add_vampire(BIG_ID, 'Aurore'); run(database.set_character_camp(BIG_ID, G, 'neutre'))
    status, body = call(api.gm_characters_list_handler)
    assert status == 200
    assert body['characters'] == [{'id': str(BIG_ID), 'name': 'Aurore', 'clan': 'ventrue', 'blood_potency': 1, 'camp': 'neutre'}]

def test_gm_sets_normalised_camp_and_clears_it(db):
    add_vampire(10, 'Aurore'); info = {'user_id': '10'}
    assert call(api.gm_character_camp_handler, body={'camp': ' Camarilla '}, match_info=info) == (200, {'success': True, 'camp': 'camarilla', 'refreshed': False})
    assert call(api.gm_character_camp_handler, body={'camp': None}, match_info=info)[1]['camp'] is None

def test_gm_camp_errors_write_nothing(db):
    add_vampire(10, 'Aurore')
    assert call(api.gm_character_camp_handler, body={'camp': 'sabbat'}, match_info={'user_id': '10'}) == (400, {'success': False, 'error': 'Camp inconnu.'})
    assert call(api.gm_character_camp_handler, body={'camp': 'anarch'}, match_info={'user_id': '99'})[0] == 404
    assert call(api.gm_character_camp_handler, body={'camp': 'anarch'}, match_info={'user_id': '10'}, guild_id=G + 1)[0] == 404
    assert run(database.get_character_sheet(10, G))['camp'] is None
```

- [ ] **Step 2 :** lancer, constater l'échec.
- [ ] **Step 3 :** écrire les deux handlers et les enregistrer.
- [ ] **Step 4 :** `pytest tests/test_character_forum.py -v` → tout passe.
- [ ] **Step 5 :** commit `Exposer les camps des personnages aux MJ`.

### Task 5 : fiche publique des PNJ

**Files :**
- Modify : `utils/character_forum.py`, `modules/vampire/api.py`, `api_server.py:744-860` (`delete_npc_handler`, `update_npc_handler`)
- Test : `tests/test_character_forum.py`

**Interfaces :**
- Consumes : Tasks 1 à 3 ; `create_new_thread`, `update_existing_thread`, `FORUM_CHANNEL_ID` de `utils/sheet_manager.py` (import tardif) ; `get_npc`, `update_npc`.
- Produces, `utils/character_forum.py` :
  - `npc_tags(npc: dict) -> list[str]` : `compute_tags('pnj', npc.get('camp'), npc.get('blood_potency'), bool(npc.get('potency_hidden', 1)))` ;
  - `async publish_npc_public(guild, npc: dict) -> int` : lève `ValueError("Texte public requis.")` si `public_text` est vide ou blanc. Forum : `FORUM_CHANNEL_ID`. Titre `post_title(npc.get('clan'), npc['name'])`, tags `npc_tags`, premier message l'image, puis le texte public seul. Met à jour le post `public_post_id` s'il existe encore, sinon en crée un. Renvoie l'ID du post ;
  - `async unpublish_npc_public(guild, npc: dict) -> None` : supprime le fil `public_post_id` ; un fil déjà absent n'est pas une erreur.
- Produces, `modules/vampire/api.py` :
  - `async gm_npc_public_publish_handler(request)` — `POST /api/gm/npcs/{npc_id}/public` → `{'success': True, 'public_post_id': str}` ; enregistre `public_post_id`. 403, 404 `"PNJ introuvable"` (aussi pour un PNJ d'un autre serveur), 400 `"Texte public requis."`, 503 `"Bot non disponible"` ;
  - `async gm_npc_public_delete_handler(request)` — `DELETE /api/gm/npcs/{npc_id}/public` → `{'success': True}` ; remet `public_post_id` à nul.
- `update_npc_handler` : retire `public_post_id` du corps reçu (comme `forum_post_id`) ; `camp` passe par `normalize_camp` (400 `"Camp inconnu."`) ; `public_text` au-delà de 1 900 caractères → 400 `"Texte public trop long (1 900 caractères au plus)."` ; `potency_hidden` converti en 0 ou 1. Après l'écriture, si le PNJ a un `public_post_id` : `publish_npc_public` quand le texte public est non vide, sinon `refresh_post` avec le titre et les tags. Un échec Discord est journalisé et ne fait pas échouer la réponse.
- `delete_npc_handler` : supprime aussi le post public.

- [ ] **Step 1 : tests qui échouent.** Trois aides dans le fichier de test :
  - fixture `forum_doubles` : remplace par `monkeypatch` `sheet_manager.create_new_thread` et `update_existing_thread` par des doubles. Attributs : `guild` (un `FakeGuild` dont `get_channel(FORUM_CHANNEL_ID)` renvoie un `FakeForum`), `app` (`{'bot': bot}`, avec `bot.get_guild` qui renvoie `guild`), `created` et `updated` (listes de dictionnaires `title`, `tags`, `image_url`, `content_parts`), `deleted` (IDs des fils supprimés), `add_thread(id)`. Le double de `create_new_thread` renvoie `FakeThread(777, forum)` et l'ajoute à la guilde. `FakeForum` doit passer le contrôle de type du code : le test remplace `discord.ForumChannel` par `FakeForum` dans `character_forum`, ou le code teste la présence de `available_tags` ;
  - fixture `gm_auth` : remplace `api_server.verify_gm_auth` par une coroutine qui renvoie `(1, G, None)` ;
  - `call_server(handler, **kwargs)` : comme `call`, pour les handlers d'`api_server`, avec `app=forum_doubles.app` par défaut quand la fixture est active.

```python
def test_public_npc_post_shows_only_the_public_text(db, forum_doubles):
    npc = {'id': 'npc_a', 'name': 'Larsen', 'clan': 'nosferatu', 'blood_potency': 4, 'potency_hidden': 1,
           'camp': 'neutre', 'public_text': 'Il anime une radio pirate.', 'image_url': 'http://img',
           'description': 'SECRET', 'sheet_data': {'history': 'SECRET'}, 'public_post_id': None}
    assert run(cf.publish_npc_public(forum_doubles.guild, npc)) == 777
    created = forum_doubles.created[0]
    assert created['title'] == '🐀 Larsen' and created['image_url'] == 'http://img'
    assert created['content_parts'] == ['Il anime une radio pirate.']
    assert [t.name for t in created['tags']] == ['Neutre', 'PNJ']

def test_revealed_potency_adds_its_tag(db, forum_doubles):
    npc = {'id': 'n', 'name': 'L', 'blood_potency': 7, 'potency_hidden': 0, 'public_text': 't'}
    run(cf.publish_npc_public(forum_doubles.guild, npc))
    assert [t.name for t in forum_doubles.created[0]['tags']] == ['PNJ', 'Puissance 6+']

def test_public_text_is_required(db, forum_doubles):
    with pytest.raises(ValueError, match='Texte public requis.'):
        run(cf.publish_npc_public(forum_doubles.guild, {'id': 'n', 'name': 'L', 'public_text': '  '}))
    assert forum_doubles.created == []

def test_existing_public_post_is_updated_and_a_deleted_one_recreated(db, forum_doubles):
    forum_doubles.add_thread(555)
    npc = {'id': 'n', 'name': 'L', 'public_text': 't', 'public_post_id': 555}
    assert run(cf.publish_npc_public(forum_doubles.guild, npc)) == 555 and forum_doubles.created == []
    npc['public_post_id'] = 999    # supprimé à la main
    assert run(cf.publish_npc_public(forum_doubles.guild, npc)) == 777

def test_publish_routes(db, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); info = {'npc_id': 'npc_a'}
    assert call(api.gm_npc_public_publish_handler, roles=(ROLE_VAMPIRE,), match_info=info)[0] == 403
    assert call(api.gm_npc_public_publish_handler, match_info=info, app=forum_doubles.app) == (400, {'success': False, 'error': 'Texte public requis.'})
    run(database.update_npc('npc_a', public_text='Il anime une radio.'))
    assert call(api.gm_npc_public_publish_handler, match_info=info, app=forum_doubles.app) == (200, {'success': True, 'public_post_id': '777'})
    assert run(database.get_npc('npc_a'))['public_post_id'] == 777
    assert call(api.gm_npc_public_publish_handler, match_info=info, app=forum_doubles.app, guild_id=G + 1)[0] == 404
    assert call(api.gm_npc_public_delete_handler, match_info=info, app=forum_doubles.app)[0] == 200
    assert run(database.get_npc('npc_a'))['public_post_id'] is None
```

Ajouter `app` au constructeur de `FakeRequest` si l'aide copiée ne l'accepte pas ; `forum_doubles.app` vaut `{'bot': bot}` avec `bot.get_guild` qui renvoie la guilde simulée.

Tests de `update_npc_handler` (il utilise `verify_gm_auth` : le remplacer par `monkeypatch` pour renvoyer `(1, G, None)`) :

```python
def test_npc_update_never_takes_the_public_post_id_from_the_client(db, gm_auth):
    add_npc('npc_a', 'Larsen', 4); run(database.update_npc('npc_a', public_post_id=555))
    status, _ = call_server(api_server.update_npc_handler, body={'public_post_id': 1, 'camp': ' Anarch ', 'potency_hidden': False}, match_info={'npc_id': 'npc_a'})
    npc = run(database.get_npc('npc_a'))
    assert status == 200 and (npc['public_post_id'], npc['camp'], npc['potency_hidden']) == (555, 'anarch', 0)

def test_npc_update_refuses_bad_camp_and_long_text(db, gm_auth):
    add_npc('npc_a', 'Larsen', 4); info = {'npc_id': 'npc_a'}
    assert call_server(api_server.update_npc_handler, body={'camp': 'sabbat'}, match_info=info)[0] == 400
    assert call_server(api_server.update_npc_handler, body={'public_text': 'x' * 1901}, match_info=info)[0] == 400
    assert run(database.get_npc('npc_a'))['camp'] is None

def test_npc_update_refreshes_its_public_post(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_text='Il anime une radio.', public_post_id=555, clan='nosferatu'))
    call_server(api_server.update_npc_handler, body={'name': 'Larsen le Sourd', 'potency_hidden': False}, match_info={'npc_id': 'npc_a'})
    updated = forum_doubles.updated[-1]
    assert updated['title'] == '🐀 Larsen le Sourd' and [t.name for t in updated['tags']] == ['PNJ', 'Puissance 4']
    assert updated['content_parts'] == ['Il anime une radio.']

def test_deleting_an_npc_removes_its_public_post(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_post_id=555))
    assert call_server(api_server.delete_npc_handler, match_info={'npc_id': 'npc_a'})[0] == 200
    assert 555 in forum_doubles.deleted and run(database.get_npc('npc_a')) is None
```

- [ ] **Step 2 :** lancer, constater l'échec.
- [ ] **Step 3 :** écrire `npc_tags`, `publish_npc_public`, `unpublish_npc_public`, les deux handlers, et modifier `update_npc_handler` et `delete_npc_handler`.
- [ ] **Step 4 :** `pytest tests --ignore=tests/modules/werewolf -v` → tout passe.
- [ ] **Step 5 :** commit `Publier la fiche publique des PNJ dans le forum commun`.

### Task 6 : onglet CAIN « Personnages »

**Files :**
- Create : `web/src/core/components/CampsAdmin.jsx`, `web/src/core/components/CampsAdmin.test.jsx`
- Modify : `web/src/core/components/GmDashboard.jsx` (quatrième onglet `'camps'`, icône `Flag` de `lucide-react`), `data/site_content.json`

**Interfaces :**
- Consumes : `GET /api/gm/characters`, `PUT /api/gm/characters/{user_id}/camp` (Task 4) ; `apiFetch`, `API_URL`, `SiteText`, `siteText` comme dans `BloodBondsAdmin.jsx`.
- Produces : `export default function CampsAdmin({ discordUser, guildId })`.
- Textes (clé → valeur par défaut) : `vampire.camps.admin.tab` « Personnages » ; `vampire.camps.admin.empty` « Aucun vampire joueur sur ce serveur. » ; `vampire.camps.admin.camp` « Camp » ; `vampire.camps.admin.potency` « Puissance {v0} » ; `vampire.camps.none` « Aucun » ; `vampire.camps.camarilla` « Camarilla » ; `vampire.camps.anarch` « Anarch » ; `vampire.camps.neutre` « Neutre » ; `vampire.camps.admin.error` « Le camp n'a pas pu être enregistré. ».
- Comportement : une ligne par personnage (nom, clan, Puissance) avec un `<select>` étiqueté « Camp de {nom} » (`aria-label`). Un changement envoie aussitôt `PUT` avec `{camp: valeur || null}`. En cas d'échec, l'erreur du serveur s'affiche (sinon le texte `error`) et la liste est rechargée.

- [ ] **Step 1 : tests qui échouent** (structure de `BloodBondsAdmin.test.jsx` : `vi.mock('../api')`, aides `serve` et `callsOf`)

```jsx
it('liste les personnages avec leur camp', async () => {
  serve({get: {success: true, characters: [{id: '10', name: 'Aurore', clan: 'ventrue', blood_potency: 3, camp: 'anarch'}]}});
  render(<CampsAdmin discordUser={user} guildId="99"/>);
  expect(await screen.findByText('Aurore')).toBeInTheDocument();
  expect(screen.getByText('Puissance 3')).toBeInTheDocument();
  expect(screen.getByLabelText('Camp de Aurore')).toHaveValue('anarch');
});

it('enregistre le camp choisi, et null pour « Aucun »', async () => {
  serve({get: {success: true, characters: [{id: '10', name: 'Aurore', clan: 'ventrue', blood_potency: 3, camp: null}]}});
  render(<CampsAdmin discordUser={user} guildId="99"/>);
  fireEvent.change(await screen.findByLabelText('Camp de Aurore'), {target: {value: 'camarilla'}});
  await waitFor(() => expect(callsOf('PUT')).toHaveLength(1));
  const [url, options] = callsOf('PUT')[0];
  expect(url).toContain('/api/gm/characters/10/camp');
  expect(JSON.parse(options.body)).toEqual({camp: 'camarilla'});
  fireEvent.change(screen.getByLabelText('Camp de Aurore'), {target: {value: ''}});
  await waitFor(() => expect(JSON.parse(callsOf('PUT')[1][1].body)).toEqual({camp: null}));
});

it("affiche l'erreur du serveur", async () => {
  serve({get: {success: true, characters: [{id: '10', name: 'Aurore', clan: 'ventrue', blood_potency: 1, camp: null}]},
         other: {success: false, error: "Ce joueur n'a pas encore de fiche."}});
  render(<CampsAdmin discordUser={user} guildId="99"/>);
  fireEvent.change(await screen.findByLabelText('Camp de Aurore'), {target: {value: 'anarch'}});
  expect(await screen.findByText("Ce joueur n'a pas encore de fiche.")).toBeInTheDocument();
});

it('dit quand il n’y a personne', async () => {
  serve({get: {success: true, characters: []}});
  render(<CampsAdmin discordUser={user} guildId="99"/>);
  expect(await screen.findByText('Aucun vampire joueur sur ce serveur.')).toBeInTheDocument();
});
```

- [ ] **Step 2 :** `cd web && npx vitest run src/core/components/CampsAdmin.test.jsx` → échec.
- [ ] **Step 3 :** écrire le composant, l'onglet et les entrées de `data/site_content.json`.
- [ ] **Step 4 :** vitest du fichier, `pytest tests/test_site_content.py -v` et `cd web && npm run lint` → tout passe.
- [ ] **Step 5 :** commit `Attribuer les camps depuis CAIN`.

### Task 7 : panneau public d'un PNJ

**Files :**
- Create : `web/src/modules/vampire/components/NpcPublicPanel.jsx`, `web/src/modules/vampire/components/NpcPublicPanel.test.jsx`
- Modify : `web/src/modules/vampire/pages/SheetPage.jsx` (rendu dans le bloc `{npcCharacter && (` vers la ligne 946, sauf pour `cain_legendary`), `web/src/core/components/GmDashboard.jsx` (marque « publié » dans la liste), `data/site_content.json`

**Interfaces :**
- Consumes : `PUT /api/gm/npcs/{id}`, `POST` et `DELETE /api/gm/npcs/{id}/public` (Task 5).
- Produces : `export default function NpcPublicPanel({ npc, discordUser, guildId, onUpdated })`. `npc` porte `id`, `name`, `camp`, `public_text`, `potency_hidden`, `public_post_id`. `onUpdated(fields)` reçoit les champs enregistrés ou le nouveau `public_post_id` (chaîne, ou `null` après retrait).
- `SheetPage` : `onUpdated` fusionne les champs dans `npcCharacter` **et** dans `character`, pour que l'enregistrement suivant de la fiche renvoie les valeurs à jour (Review Focus 1).
- Textes : `vampire.npcPublic.title` « Fiche publique » ; `vampire.npcPublic.help` « Ce que tout vampire de l'île sait de ce personnage. Rien d'autre n'est montré aux joueurs. » ; `vampire.npcPublic.camp` « Camp » ; `vampire.npcPublic.text` « Texte public » ; `vampire.npcPublic.hidden` « Puissance cachée » ; `vampire.npcPublic.save` « Enregistrer » ; `vampire.npcPublic.publish` « Publier dans le forum » ; `vampire.npcPublic.unpublish` « Retirer du forum » ; `vampire.npcPublic.published` « Publié dans le forum » ; `vampire.npcPublic.confirmUnpublish` « Retirer {v0} du forum des personnages ? ». Les noms des camps réutilisent `vampire.camps.*`.
- Comportement : compteur `longueur/1900` et `maxLength` 1900 sur la zone de texte ; « Enregistrer » envoie `PUT` avec `{camp, public_text, potency_hidden}` (`camp` nul pour « Aucun ») ; « Publier dans le forum » enregistre puis envoie `POST`, et reste désactivé tant que le texte est vide ; « Retirer du forum » n'apparaît que si `public_post_id` existe et demande confirmation (`window.confirm`).

- [ ] **Step 1 : tests qui échouent**

```jsx
const npc = over => ({id: 'npc_a', name: 'Larsen', camp: null, public_text: '', potency_hidden: 1, public_post_id: null, ...over});

it('enregistre le camp, le texte et la Puissance cachée', async () => {
  serve(); const onUpdated = vi.fn();
  render(<NpcPublicPanel npc={npc()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
  fireEvent.change(screen.getByLabelText('Camp'), {target: {value: 'neutre'}});
  fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: 'Il anime une radio.'}});
  fireEvent.click(screen.getByLabelText('Puissance cachée'));
  fireEvent.click(screen.getByText('Enregistrer'));
  await waitFor(() => expect(callsOf('PUT')).toHaveLength(1));
  expect(JSON.parse(callsOf('PUT')[0][1].body)).toEqual({camp: 'neutre', public_text: 'Il anime une radio.', potency_hidden: 0});
  expect(onUpdated).toHaveBeenCalledWith({camp: 'neutre', public_text: 'Il anime une radio.', potency_hidden: 0});
});

it('ne publie pas sans texte, puis publie', async () => {
  serve({other: {success: true, public_post_id: '777'}}); const onUpdated = vi.fn();
  render(<NpcPublicPanel npc={npc()} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
  expect(screen.getByText('Publier dans le forum')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Texte public'), {target: {value: 'Texte.'}});
  fireEvent.click(screen.getByText('Publier dans le forum'));
  await waitFor(() => expect(callsOf('POST')).toHaveLength(1));
  expect(callsOf('POST')[0][0]).toContain('/api/gm/npcs/npc_a/public');
  expect(onUpdated).toHaveBeenCalledWith(expect.objectContaining({public_post_id: '777'}));
});

it('retire du forum après confirmation', async () => {
  serve(); vi.spyOn(window, 'confirm').mockReturnValue(true); const onUpdated = vi.fn();
  render(<NpcPublicPanel npc={npc({public_text: 't', public_post_id: '777'})} discordUser={user} guildId="99" onUpdated={onUpdated}/>);
  expect(screen.getByText('Publié dans le forum')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Retirer du forum'));
  await waitFor(() => expect(callsOf('DELETE')).toHaveLength(1));
  expect(onUpdated).toHaveBeenCalledWith({public_post_id: null});
});

it('compte les caractères et cache « Retirer » tant que rien n’est publié', () => {
  render(<NpcPublicPanel npc={npc({public_text: 'abc'})} discordUser={user} guildId="99" onUpdated={() => {}}/>);
  expect(screen.getByText('3/1900')).toBeInTheDocument();
  expect(screen.queryByText('Retirer du forum')).toBeNull();
});
```

Dans `SheetPage.test.jsx`, ajouter un test : après `onUpdated({camp: 'neutre'})` du panneau (composant remplacé par un double qui expose un bouton), l'enregistrement suivant de la fiche du PNJ envoie `camp: 'neutre'` dans le corps du `PUT`.

- [ ] **Step 2 :** lancer vitest sur les deux fichiers → échec.
- [ ] **Step 3 :** écrire le composant, le brancher dans `SheetPage`, ajouter la marque « publié » dans `GmDashboard` et les textes.
- [ ] **Step 4 :** vitest des deux fichiers, `pytest tests/test_site_content.py -v`, `cd web && npm run lint` → tout passe.
- [ ] **Step 5 :** commit `Gérer la fiche publique d'un PNJ depuis CAIN`.

### Task 8 : vérification d'ensemble

- [ ] **Step 1 :** `pytest tests --ignore=tests/modules/werewolf` → tout passe.
- [ ] **Step 2 :** `cd web && npx vitest run src/core src/modules/vampire src/data` → tout passe.
- [ ] **Step 3 :** `cd web && npm run lint` → aucune erreur.
- [ ] **Step 4 :** lancer le site (`preview_start`), ouvrir CAIN en largeur mobile (375 px) : l'onglet « Personnages » et le panneau « Fiche publique » restent lisibles, sans défilement horizontal.
- [ ] **Step 5 :** rapporter à l'utilisateur ce qui reste à faire à la main sur Discord : retirer les anciens tags de clan du forum Tabulae, supprimer le forum Personae, attribuer un camp à chaque PJ depuis CAIN (ce qui met leurs fiches à jour).
