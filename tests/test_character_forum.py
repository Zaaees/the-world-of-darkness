import json
import logging
from types import SimpleNamespace

import discord
import pytest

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
    def __init__(self, id, parent, guild=None):
        self.id = id
        self.parent = parent
        self.guild = guild
        self.edited = None
        self.jump_url = f'https://discord.test/{id}'

    async def edit(self, **kw):
        self.edited = kw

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
    assert call(api.gm_character_camp_handler, body={'camp': ' Camarilla '}, match_info=info) == (200, {'success': True, 'camp': 'camarilla', 'refreshed': False})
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
    assert (status, body['refreshed']) == (200, True)
    assert [t.name for t in thread.edited['applied_tags']] == ['Anarch', 'PJ', 'Puissance 1']
