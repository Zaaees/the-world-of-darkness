import json
import logging
from types import SimpleNamespace

import discord
import pytest

import api_server
from data.clan_emojis import CLAN_EMOJIS
from data.clans import CLANS
from data.config import ROLE_MJ_VAMPIRE, ROLE_VAMPIRE
from modules.vampire import api
from tests.test_blood_bonds import FakeRequest, BIG_ID, db, run, add_vampire, add_npc, G  # noqa: F401
from utils import character_forum as cf
from utils import database
from utils import sheet_manager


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


@pytest.mark.parametrize('clan, title', [('assamites', '🗡️ X'), ('setites', '🐍 X'), ('malkavien', '🌙 X'),
                                         ('Hecata', '⚰️ X')])
def test_title_finds_the_emoji_of_site_keys_and_aliases(clan, title):
    assert cf.post_title(clan, 'X') == title


def test_public_fields_are_validated_and_only_present_ones_returned():
    assert cf.validate_public_fields({'name': 'L'}) == {}
    assert cf.validate_public_fields({'camp': ' Anarch ', 'public_text': 'Texte', 'potency_hidden': False}) == \
        {'camp': 'anarch', 'public_text': 'Texte', 'potency_hidden': 0}
    assert cf.validate_public_fields({'camp': '', 'public_text': None, 'potency_hidden': True}) == \
        {'camp': None, 'public_text': None, 'potency_hidden': 1}
    for data, message in [({'camp': 'sabbat'}, 'Camp inconnu.'),
                          ({'public_text': 'x' * 1901}, 'Texte public trop long (1 900 caractères au plus).'),
                          ({'public_text': 5}, 'Texte public invalide.'),
                          ({'potency_hidden': 'oui'}, 'Visibilité de la Puissance invalide.')]:
        with pytest.raises(ValueError) as exc:
            cf.validate_public_fields(data)
        assert str(exc.value) == message


def test_eleven_tags_and_every_clan_has_an_emoji():
    assert len(cf.ALL_TAGS) == 11 == len(set(cf.ALL_TAGS))
    assert set(CLAN_EMOJIS) == set(CLANS)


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


class FakeTag:
    def __init__(self, name):
        self.name = name


class FakeForum:
    def __init__(self, tags):
        self.available_tags = list(tags)
        self.edits = 0

    async def edit(self, available_tags):
        self.edits += 1
        self.available_tags = list(available_tags)


class FakeThread:
    def __init__(self, id, parent, guild=None, name='', applied_tags=(), archived=False):
        self.id = id
        self.parent = parent
        self.guild = guild
        self.name = name
        self.applied_tags = list(applied_tags)
        self.archived = archived
        self.edited = None
        self.edits = 0
        self.jump_url = f'https://discord.test/{id}'

    async def edit(self, **kw):
        self.edits += 1
        self.edited = kw
        self.name = kw.get('name', self.name)
        self.applied_tags = list(kw.get('applied_tags', self.applied_tags))
        self.archived = kw.get('archived', self.archived)

    async def delete(self):
        self.guild.deleted.append(self.id)


class FakeGuild:
    def __init__(self, threads=(), channel=None, member=None):
        self.threads = {t.id: t for t in threads}
        self.deleted = []
        self.channel = channel
        self.member = member
        for t in threads:
            t.guild = self

    async def fetch_channel(self, id):
        if id not in self.threads:
            raise discord.NotFound(SimpleNamespace(status=404, reason='Not Found'), 'inconnu')
        return self.threads[id]

    def get_channel(self, id):
        return self.channel if id == sheet_manager.FORUM_CHANNEL_ID else None

    def get_member(self, id):
        return self.member

    async def fetch_member(self, id):
        return self.member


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
    forum = FakeForum([])
    thread = FakeThread(555, forum)
    assert run(cf.refresh_post(FakeGuild([thread]), 555, '🐀 Larsen', ['Neutre', 'PNJ'])) is True
    assert thread.edited['name'] == '🐀 Larsen'
    assert [t.name for t in thread.edited['applied_tags']] == ['Neutre', 'PNJ']
    assert 'archived' not in thread.edited


def test_refresh_unarchives_an_archived_post_in_the_same_edit():
    thread = FakeThread(555, FakeForum([]), archived=True)
    assert run(cf.refresh_post(FakeGuild([thread]), 555, '🐀 Larsen', ['Neutre', 'PNJ'])) is True
    assert thread.edits == 1 and thread.edited['archived'] is False and thread.edited['name'] == '🐀 Larsen'


def test_refresh_without_change_does_not_call_discord():
    forum = FakeForum([FakeTag('Neutre'), FakeTag('PNJ')])
    thread = FakeThread(555, forum, name='🐀 Larsen', applied_tags=forum.available_tags)
    assert run(cf.refresh_post(FakeGuild([thread]), 555, '🐀 Larsen', ['Neutre', 'PNJ'])) is True
    assert thread.edits == 0


def test_refresh_only_sends_what_changed():
    forum = FakeForum([FakeTag('Neutre'), FakeTag('PNJ')])
    thread = FakeThread(555, forum, name='🐀 Larsen', applied_tags=[forum.available_tags[1]])
    assert run(cf.refresh_post(FakeGuild([thread]), 555, '🐀 Larsen', ['Neutre', 'PNJ'])) is True
    assert set(thread.edited) == {'applied_tags'}
    assert [t.name for t in thread.edited['applied_tags']] == ['Neutre', 'PNJ']


def test_refresh_of_an_unchanged_archived_post_only_unarchives_it():
    forum = FakeForum([FakeTag('PNJ')])
    thread = FakeThread(555, forum, name='Larsen', applied_tags=forum.available_tags, archived=True)
    assert run(cf.refresh_post(FakeGuild([thread]), 555, 'Larsen', ['PNJ'])) is True
    assert thread.edited == {'archived': False}


class SheetThread(FakeThread):
    """Fil assez complet pour `update_existing_thread`."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.guild = SimpleNamespace(me=SimpleNamespace(id=1))
        self.sent = []

    async def fetch_message(self, id):
        async def edit(content):
            pass
        return SimpleNamespace(content='http://img', edit=edit)

    async def history(self, **kw):
        return
        yield

    async def send(self, content):
        self.sent.append(content)


@pytest.mark.parametrize('archived', [True, False])
def test_sheet_thread_update_unarchives_only_an_archived_post(archived):
    thread = SheetThread(555, FakeForum([]), archived=archived)
    run(sheet_manager.update_existing_thread(thread, 'Larsen', [], 'http://img', ['Texte.']))
    assert thread.edited['name'] == 'Larsen' and thread.sent == ['Texte.']
    assert ('archived' in thread.edited) is archived
    if archived:
        assert thread.edited['archived'] is False


def test_refresh_survives_a_deleted_post_and_a_full_forum():
    assert run(cf.refresh_post(FakeGuild([]), 555, 'x', ['PJ'])) is False
    assert run(cf.refresh_post(FakeGuild([]), None, 'x', ['PJ'])) is False
    full = FakeForum([FakeTag(f'Clan {i}') for i in range(10)])
    assert run(cf.refresh_post(FakeGuild([FakeThread(1, full)]), 1, 'x', ['PJ'])) is False


def test_player_post_follows_camp_and_potency(db):
    add_vampire(10, 'Aurore')
    run(database.save_character_sheet(10, G, {'name': 'Aurore', 'forum_post_id': 555}))
    run(database.set_character_camp(10, G, 'camarilla'))
    run(database.set_blood_potency(10, G, 3))
    thread = FakeThread(555, FakeForum([]))
    bot = SimpleNamespace(get_guild=lambda gid: FakeGuild([thread]))
    assert run(cf.refresh_player_post(bot, G, 10)) is True
    assert thread.edited['name'] == '⚜️ Aurore'
    assert [t.name for t in thread.edited['applied_tags']] == ['Camarilla', 'PJ', 'Puissance 3']


def test_rank_given_after_a_mutation_overrides_sqlite(db):
    # La validation fait monter le rang dans Google Sheets seulement : SQLite dit encore 1.
    add_vampire(10, 'Aurore')
    run(database.save_character_sheet(10, G, {'name': 'Aurore', 'forum_post_id': 555}))
    thread = FakeThread(555, FakeForum([]))
    bot = SimpleNamespace(get_guild=lambda gid: FakeGuild([thread]))
    assert run(database.get_blood_potency(10, G)) == 1
    assert run(cf.refresh_player_post(bot, G, 10, potency=2)) is True
    assert [t.name for t in thread.edited['applied_tags']] == ['PJ', 'Puissance 2']


def test_validated_mutation_retags_with_the_new_rank_after_answering(monkeypatch):
    from unittest.mock import AsyncMock
    from views import blood_action_validation as bav
    order = []
    monkeypatch.setattr(bav, 'get_pending_action', AsyncMock(return_value={'guild_id': G, 'action_id': 'x', 'points': 3}))
    monkeypatch.setattr(bav, 'validate_action', AsyncMock(return_value={
        'success': True, 'mutation': {'mutated': True, 'new_bp': 2}, 'points_awarded': 3,
        'user_id': 10, 'action_name': 'Action'}))
    monkeypatch.setattr(bav, 'refresh_action_fields', AsyncMock())

    async def fake_refresh(bot, guild_id, user_id, potency=None):
        order.append(('post', user_id, potency))

    async def edit(**kw):
        order.append('message')

    monkeypatch.setattr(cf, 'refresh_player_post', fake_refresh)
    embed = discord.Embed()
    embed.set_footer(text='ID: 42')
    message = SimpleNamespace(embeds=[embed], edit=edit)
    interaction = SimpleNamespace(guild_id=G, user=SimpleNamespace(id=1, display_name='MJ'), client=object(),
                                  guild=SimpleNamespace(get_member=lambda id: None))

    async def go():
        await bav.PersistentActionValidationView().finish_validation(interaction, message)

    run(go())
    assert order == ['message', ('post', 10, 2)]


def test_player_without_post_is_a_quiet_no_op(db):
    assert run(cf.refresh_player_post(SimpleNamespace(get_guild=lambda gid: None), G, 99)) is False


def _drive_sheet_update(monkeypatch, forum):
    created, updated = [], []

    async def fake_create(channel, title, tags, image_url, content_parts):
        created.append((title, [t.name for t in tags]))
        return FakeThread(777, channel)

    async def fake_update(thread, title, tags, image_url, content_parts):
        updated.append(title)

    monkeypatch.setattr(sheet_manager, 'create_new_thread', fake_create)
    monkeypatch.setattr(sheet_manager, 'update_existing_thread', fake_update)
    monkeypatch.setattr(discord, 'ForumChannel', FakeForum)
    member = SimpleNamespace(display_name='Joueur')
    guild = FakeGuild(channel=forum, member=member)
    bot = SimpleNamespace(get_guild=lambda gid: guild)
    data = {'name': 'Aurore', 'clan': 'ventrue'}
    result = run(sheet_manager.process_discord_sheet_update(bot, 10, G, data))
    return result, created, updated


def test_sheet_update_creates_a_post_with_new_title_and_tags(db, monkeypatch):
    add_vampire(10, 'Aurore')
    result, created, _ = _drive_sheet_update(monkeypatch, FakeForum([]))
    assert result == 777
    assert created == [('⚜️ Aurore', ['PJ', 'Puissance 1'])]


def test_full_tag_list_never_blocks_saving_a_sheet(db, monkeypatch, caplog):
    add_vampire(10, 'Aurore')
    forum = FakeForum([FakeTag(f'Clan {i}') for i in range(10)])
    with caplog.at_level(logging.ERROR):
        result, created, updated = _drive_sheet_update(monkeypatch, forum)
    assert result is None and created == [] and updated == []
    assert forum.edits == 0
    assert any('tags' in r.getMessage() for r in caplog.records)


# --- API MJ des camps ---------------------------------------------------------------------------
class AppRequest(FakeRequest):
    """FakeRequest qui accepte une application (par exemple avec un bot)."""

    def __init__(self, *args, app=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.app = app if app is not None else {}


def call(handler, **kwargs):
    response = run(handler(AppRequest(**kwargs)))
    return response.status, json.loads(response.text)


def test_camp_routes_refuse_players(db):
    add_vampire(10, 'Aurore')
    kwargs = dict(roles=(ROLE_VAMPIRE,), body={'camp': 'anarch'}, match_info={'user_id': '10'})
    assert call(api.gm_characters_list_handler, **kwargs)[0] == 403
    assert call(api.gm_character_camp_handler, **kwargs)[0] == 403
    assert run(database.get_character_sheet(10, G))['camp'] is None


def test_gm_lists_characters_with_string_ids(db):
    add_vampire(BIG_ID, 'Aurore')
    run(database.set_character_camp(BIG_ID, G, 'neutre'))
    status, body = call(api.gm_characters_list_handler)
    assert status == 200
    assert body['characters'] == [{'id': str(BIG_ID), 'name': 'Aurore', 'clan': 'ventrue', 'blood_potency': 1, 'camp': 'neutre'}]


def test_gm_sets_normalised_camp_and_clears_it(db):
    add_vampire(10, 'Aurore')
    info = {'user_id': '10'}
    assert call(api.gm_character_camp_handler, body={'camp': ' Camarilla '}, match_info=info) == (200, {'success': True, 'camp': 'camarilla', 'refreshed': False, 'has_post': False})
    assert call(api.gm_character_camp_handler, body={'camp': None}, match_info=info)[1]['camp'] is None


def test_gm_camp_errors_write_nothing(db):
    add_vampire(10, 'Aurore')
    assert call(api.gm_character_camp_handler, body={'camp': 'sabbat'}, match_info={'user_id': '10'}) == (400, {'success': False, 'error': 'Camp inconnu.'})
    assert call(api.gm_character_camp_handler, body={'camp': 'anarch'}, match_info={'user_id': '99'})[0] == 404
    assert call(api.gm_character_camp_handler, body={'camp': 'anarch'}, match_info={'user_id': '10'}, guild_id=G + 1)[0] == 404
    assert run(database.get_character_sheet(10, G))['camp'] is None


@pytest.mark.parametrize('body, user_id', [(None, '10'), ([], '10'), ({'camp': 5}, '10'), ({}, 'abc')])
def test_gm_camp_rejects_invalid_requests(db, body, user_id):
    add_vampire(10, 'Aurore')
    assert call(api.gm_character_camp_handler, body=body, match_info={'user_id': user_id}) == (400, {'success': False, 'error': 'Camp inconnu.'})


def test_gm_camp_retags_the_post_when_a_bot_is_present(db):
    add_vampire(10, 'Aurore')
    run(database.save_character_sheet(10, G, {'name': 'Aurore', 'forum_post_id': 555}))
    thread = FakeThread(555, FakeForum([]))
    app = {'bot': SimpleNamespace(get_guild=lambda gid: FakeGuild([thread]))}
    status, body = call(api.gm_character_camp_handler, body={'camp': 'anarch'}, match_info={'user_id': '10'}, app=app)
    assert (status, body) == (200, {'success': True, 'camp': 'anarch', 'refreshed': True, 'has_post': True})
    assert [t.name for t in thread.edited['applied_tags']] == ['Anarch', 'PJ', 'Puissance 1']


def test_gm_camp_says_when_the_post_could_not_be_retagged(db):
    add_vampire(10, 'Aurore')
    run(database.save_character_sheet(10, G, {'name': 'Aurore', 'forum_post_id': 555}))
    app = {'bot': SimpleNamespace(get_guild=lambda gid: FakeGuild([]))}    # post supprimé à la main
    status, body = call(api.gm_character_camp_handler, body={'camp': 'anarch'}, match_info={'user_id': '10'}, app=app)
    assert (status, body['refreshed'], body['has_post']) == (200, False, True)
    assert run(database.get_character_sheet(10, G))['camp'] == 'anarch'


# --- Fiche publique des PNJ ---------------------------------------------------------------------
_ACTIVE_APP = {}


def call_server(handler, **kwargs):
    """Comme `call`, pour les handlers d'api_server ; utilise l'app des doubles quand ils sont actifs."""
    kwargs.setdefault('app', _ACTIVE_APP.get('app'))
    response = run(handler(AppRequest(**kwargs)))
    return response.status, json.loads(response.text)


@pytest.fixture
def gm_auth(monkeypatch):
    async def fake_auth(request):
        return 1, G, None

    monkeypatch.setattr(api_server, 'verify_gm_auth', fake_auth)


@pytest.fixture
def forum_doubles(monkeypatch):
    forum = FakeForum([])
    guild = FakeGuild(channel=forum)
    created, updated = [], []

    async def fake_create(channel, title, tags, image_url, content_parts):
        created.append({'title': title, 'tags': tags, 'image_url': image_url, 'content_parts': content_parts})
        thread = FakeThread(777, forum, guild)
        guild.threads[777] = thread
        return thread

    async def fake_update(thread, title, tags, image_url, content_parts):
        updated.append({'title': title, 'tags': tags, 'image_url': image_url, 'content_parts': content_parts})

    async def fetch_channel(id):
        raise RuntimeError('pas de salon de journal')

    monkeypatch.setattr(sheet_manager, 'create_new_thread', fake_create)
    monkeypatch.setattr(sheet_manager, 'update_existing_thread', fake_update)
    monkeypatch.setattr(discord, 'ForumChannel', FakeForum)
    bot = SimpleNamespace(get_guild=lambda gid: guild, get_channel=lambda id: None, fetch_channel=fetch_channel)

    def add_thread(id):
        guild.threads[id] = FakeThread(id, forum, guild)

    app = {'bot': bot}
    _ACTIVE_APP['app'] = app
    yield SimpleNamespace(guild=guild, forum=forum, app=app, created=created, updated=updated,
                          deleted=guild.deleted, add_thread=add_thread)
    _ACTIVE_APP.clear()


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
    assert len(forum_doubles.updated) == 1
    npc['public_post_id'] = 999    # supprimé à la main
    assert run(cf.publish_npc_public(forum_doubles.guild, npc)) == 777


def test_a_deleted_public_post_is_not_recreated_on_request(db, forum_doubles):
    npc = {'id': 'n', 'name': 'L', 'public_text': 't', 'public_post_id': 999}
    with pytest.raises(cf.PublicPostMissing):
        run(cf.publish_npc_public(forum_doubles.guild, npc, recreate=False))
    assert forum_doubles.created == [] and forum_doubles.updated == []


def test_unpublishing_tolerates_a_missing_post(db, forum_doubles):
    forum_doubles.add_thread(555)
    run(cf.unpublish_npc_public(forum_doubles.guild, {'id': 'n', 'public_post_id': 555}))
    run(cf.unpublish_npc_public(forum_doubles.guild, {'id': 'n', 'public_post_id': 999}))
    run(cf.unpublish_npc_public(forum_doubles.guild, {'id': 'n', 'public_post_id': None}))
    assert forum_doubles.deleted == [555]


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


def test_publish_route_errors(db, forum_doubles, caplog):
    add_npc('npc_a', 'Larsen', 4); info = {'npc_id': 'npc_a'}
    run(database.update_npc('npc_a', public_text='Texte.'))
    assert call(api.gm_npc_public_publish_handler, match_info={'npc_id': 'inconnu'}, app=forum_doubles.app) == (404, {'success': False, 'error': 'PNJ introuvable'})
    assert call(api.gm_npc_public_publish_handler, match_info=info) == (503, {'success': False, 'error': 'Bot non disponible'})
    forum_doubles.forum.available_tags = [FakeTag(f'Clan {i}') for i in range(15)]    # tags pleins
    with caplog.at_level(logging.CRITICAL):
        assert call(api.gm_npc_public_publish_handler, match_info=info, app=forum_doubles.app) == (500, {'success': False, 'error': 'Échec publication Discord'})
    assert run(database.get_npc('npc_a'))['public_post_id'] is None


def test_publish_route_saves_the_panel_fields_then_publishes_once(db, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); info = {'npc_id': 'npc_a'}
    body = {'camp': ' Anarch ', 'public_text': 'Il anime une radio.', 'potency_hidden': False, 'public_post_id': 1}
    assert call(api.gm_npc_public_publish_handler, body=body, match_info=info, app=forum_doubles.app) == (200, {'success': True, 'public_post_id': '777'})
    npc = run(database.get_npc('npc_a'))
    assert (npc['camp'], npc['public_text'], npc['potency_hidden'], npc['public_post_id']) == ('anarch', 'Il anime une radio.', 0, 777)
    assert len(forum_doubles.created) == 1 and forum_doubles.updated == []
    assert [t.name for t in forum_doubles.created[0]['tags']] == ['Anarch', 'PNJ', 'Puissance 4']
    # Déjà publié : une seule mise à jour, aucune création.
    assert call(api.gm_npc_public_publish_handler, body={'camp': 'neutre'}, match_info=info, app=forum_doubles.app)[0] == 200
    assert len(forum_doubles.created) == 1 and len(forum_doubles.updated) == 1
    assert [t.name for t in forum_doubles.updated[0]['tags']] == ['Neutre', 'PNJ', 'Puissance 4']


def test_publish_route_refuses_bad_fields_without_writing(db, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); info = {'npc_id': 'npc_a'}
    run(database.update_npc('npc_a', public_text='Ancien.'))
    for body, error in [({'camp': 'sabbat', 'public_text': 'Nouveau.'}, 'Camp inconnu.'),
                        ({'public_text': 'x' * 1901}, 'Texte public trop long (1 900 caractères au plus).'),
                        ({'camp': 'anarch', 'public_text': '  '}, 'Texte public requis.'),
                        (['camp'], 'Requête invalide.')]:
        assert call(api.gm_npc_public_publish_handler, body=body, match_info=info, app=forum_doubles.app) == (400, {'success': False, 'error': error})
    npc = run(database.get_npc('npc_a'))
    assert (npc['camp'], npc['public_text'], npc['public_post_id']) == (None, 'Ancien.', None)
    assert forum_doubles.created == []


def test_publish_route_keeps_the_draft_when_the_bot_is_away(db):
    add_npc('npc_a', 'Larsen', 4)
    status, _ = call(api.gm_npc_public_publish_handler, body={'camp': 'neutre', 'public_text': 'Texte.'}, match_info={'npc_id': 'npc_a'})
    npc = run(database.get_npc('npc_a'))
    assert status == 503 and (npc['camp'], npc['public_text'], npc['public_post_id']) == ('neutre', 'Texte.', None)


def test_unpublishing_when_the_post_was_deleted_by_hand_still_clears_it(db, forum_doubles):
    add_npc('npc_a', 'Larsen', 4)
    run(database.update_npc('npc_a', public_post_id=999))
    assert call(api.gm_npc_public_delete_handler, match_info={'npc_id': 'npc_a'}, app=forum_doubles.app)[0] == 200
    assert run(database.get_npc('npc_a'))['public_post_id'] is None


def test_npc_update_never_takes_the_public_post_id_from_the_client(db, gm_auth):
    add_npc('npc_a', 'Larsen', 4); run(database.update_npc('npc_a', public_post_id=555))
    status, _ = call_server(api_server.update_npc_handler, body={'public_post_id': 1, 'camp': ' Anarch ', 'potency_hidden': False}, match_info={'npc_id': 'npc_a'})
    npc = run(database.get_npc('npc_a'))
    assert status == 200 and (npc['public_post_id'], npc['camp'], npc['potency_hidden']) == (555, 'anarch', 0)


def test_npc_update_refuses_bad_camp_and_long_text(db, gm_auth):
    add_npc('npc_a', 'Larsen', 4); info = {'npc_id': 'npc_a'}
    assert call_server(api_server.update_npc_handler, body={'camp': 'sabbat'}, match_info=info) == (400, {'success': False, 'error': 'Camp inconnu.'})
    assert call_server(api_server.update_npc_handler, body={'public_text': 'x' * 1901}, match_info=info) == (400, {'success': False, 'error': 'Texte public trop long (1 900 caractères au plus).'})
    assert call_server(api_server.update_npc_handler, body={'name': 'Autre', 'camp': 'sabbat'}, match_info=info)[0] == 400
    npc = run(database.get_npc('npc_a'))
    assert npc['camp'] is None and npc['public_text'] is None and npc['name'] == 'Larsen'


def test_npc_update_refreshes_its_public_post(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_text='Il anime une radio.', public_post_id=555, clan='nosferatu'))
    call_server(api_server.update_npc_handler, body={'name': 'Larsen le Sourd', 'potency_hidden': False}, match_info={'npc_id': 'npc_a'})
    updated = forum_doubles.updated[-1]
    assert updated['title'] == '🐀 Larsen le Sourd' and [t.name for t in updated['tags']] == ['PNJ', 'Puissance 4']
    assert updated['content_parts'] == ['Il anime une radio.']


def test_npc_update_without_public_text_only_retags_the_post(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_post_id=555))
    call_server(api_server.update_npc_handler, body={'camp': 'anarch'}, match_info={'npc_id': 'npc_a'})
    thread = forum_doubles.guild.threads[555]
    assert forum_doubles.updated == [] and thread.edited['name'] == 'Larsen'
    assert [t.name for t in thread.edited['applied_tags']] == ['Anarch', 'PNJ']


def test_npc_update_only_retags_when_camp_or_shown_rank_change(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555); info = {'npc_id': 'npc_a'}
    run(database.update_npc('npc_a', public_text='Il anime une radio.', public_post_id=555))
    thread = forum_doubles.guild.threads[555]
    call_server(api_server.update_npc_handler, body={'camp': 'anarch', 'public_text': 'Il anime une radio.'}, match_info=info)
    assert forum_doubles.updated == [] and [t.name for t in thread.applied_tags] == ['Anarch', 'PNJ']
    call_server(api_server.update_npc_handler, body={'blood_potency': 5}, match_info=info)    # rang caché : rien
    assert thread.edits == 1
    call_server(api_server.update_npc_handler, body={'potency_hidden': False}, match_info=info)
    call_server(api_server.update_npc_handler, body={'blood_potency': 3}, match_info=info)    # rang révélé
    assert forum_doubles.updated == [] and thread.edits == 3
    assert [t.name for t in thread.applied_tags] == ['Anarch', 'PNJ', 'Puissance 3']


def test_npc_update_of_secrets_does_not_touch_the_public_post(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_text='Il anime une radio.', public_post_id=555))
    body = {'name': 'Larsen', 'description': 'SECRET', 'public_text': 'Il anime une radio.', 'potency_hidden': True}
    assert call_server(api_server.update_npc_handler, body=body, match_info={'npc_id': 'npc_a'})[0] == 200
    assert forum_doubles.updated == [] and forum_doubles.created == []
    assert forum_doubles.guild.threads[555].edits == 0


@pytest.mark.parametrize('body', [{'name': 'Larsen le Sourd'}, {'camp': 'anarch'}])
def test_npc_update_keeps_a_public_post_deleted_by_hand_to_republish(db, gm_auth, forum_doubles, body):
    add_npc('npc_a', 'Larsen', 4)
    run(database.update_npc('npc_a', public_text='Texte.', public_post_id=555))    # 555 absent de Discord
    assert call_server(api_server.update_npc_handler, body=body, match_info={'npc_id': 'npc_a'})[0] == 200
    assert run(database.get_npc('npc_a'))['public_post_id'] == 555    # reste publié : « Republier »
    assert forum_doubles.created == [] and forum_doubles.updated == []


def test_npc_update_refuses_to_empty_the_text_of_a_published_npc(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555); info = {'npc_id': 'npc_a'}
    run(database.update_npc('npc_a', public_text='Trop révélateur.', public_post_id=555))
    for text in ('', '   ', None):
        assert call_server(api_server.update_npc_handler, body={'public_text': text, 'camp': 'anarch'}, match_info=info) == \
            (400, {'success': False, 'error': "Retirez d'abord la fiche du forum."})
    npc = run(database.get_npc('npc_a'))
    assert (npc['public_text'], npc['camp']) == ('Trop révélateur.', None)
    run(database.update_npc('npc_a', public_post_id=None))    # non publié : le texte peut être vidé
    assert call_server(api_server.update_npc_handler, body={'public_text': ''}, match_info=info)[0] == 200
    assert run(database.get_npc('npc_a'))['public_text'] == ''


def test_npc_reads_give_the_public_post_id_as_a_string(db, gm_auth):
    add_npc('npc_a', 'Larsen', 4); add_npc('npc_b', 'Aurore', 2)
    run(database.update_npc('npc_a', public_post_id=BIG_ID))
    status, body = call_server(api_server.get_npc_handler, match_info={'npc_id': 'npc_a'})
    assert status == 200 and body['npc']['public_post_id'] == str(BIG_ID)
    status, body = call_server(api_server.get_npcs_handler)
    assert status == 200
    assert {n['id']: n['public_post_id'] for n in body['npcs']} == {'npc_a': str(BIG_ID), 'npc_b': None}


def test_npc_update_survives_a_discord_failure_on_the_public_post(db, gm_auth, forum_doubles, caplog):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_text='Texte.', public_post_id=555))
    forum_doubles.forum.available_tags = [FakeTag(f'Clan {i}') for i in range(15)]    # tags pleins
    with caplog.at_level(logging.CRITICAL):
        status, _ = call_server(api_server.update_npc_handler, body={'camp': 'anarch'}, match_info={'npc_id': 'npc_a'})
    assert status == 200 and run(database.get_npc('npc_a'))['camp'] == 'anarch'


def test_npc_update_without_a_bot_skips_the_public_post(db, gm_auth):
    add_npc('npc_a', 'Larsen', 4)
    run(database.update_npc('npc_a', public_text='Texte.', public_post_id=555))
    assert call_server(api_server.update_npc_handler, body={'camp': 'anarch'}, match_info={'npc_id': 'npc_a'})[0] == 200


def test_deleting_an_npc_removes_its_public_post(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4); forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_post_id=555))
    assert call_server(api_server.delete_npc_handler, match_info={'npc_id': 'npc_a'})[0] == 200
    assert 555 in forum_doubles.deleted and run(database.get_npc('npc_a')) is None
