"""Statut de synchronisation du post public d'un PNJ (`forum_sync`) et messages de Vitae."""
import logging
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import api_server
from modules.vampire import api
from tests.test_blood_bonds import BIG_ID, db, run, add_npc, seed, G  # noqa: F401
from tests.test_character_forum import (  # noqa: F401
    call, call_server, forum_doubles, gm_auth,
)
from utils import character_forum as cf
from utils import database

INFO = {'npc_id': 'npc_a'}


def published(forum_doubles, post_exists=True):
    add_npc('npc_a', 'Larsen', 4)
    if post_exists:
        forum_doubles.add_thread(555)
    run(database.update_npc('npc_a', public_text='Il anime une radio.', public_post_id=555))


def test_update_of_a_published_npc_reports_ok(db, gm_auth, forum_doubles):
    published(forum_doubles)
    status, body = call_server(api_server.update_npc_handler, body={'public_text': 'Il anime une radio pirate.'}, match_info=INFO)
    assert status == 200 and body['success'] is True and body['forum_sync'] == 'ok'
    assert forum_doubles.updated[-1]['content_parts'] == ['Il anime une radio pirate.']


def test_update_without_public_change_reports_ok(db, gm_auth, forum_doubles):
    published(forum_doubles)
    status, body = call_server(api_server.update_npc_handler, body={'description': 'SECRET'}, match_info=INFO)
    assert (status, body['forum_sync']) == (200, 'ok')


def test_discord_failure_keeps_the_text_and_reports_failed(db, gm_auth, forum_doubles, monkeypatch, caplog):
    published(forum_doubles)

    async def boom(*args, **kwargs):
        raise RuntimeError('Discord en panne')

    monkeypatch.setattr(cf, 'publish_npc_public', boom)
    with caplog.at_level(logging.CRITICAL):
        status, body = call_server(api_server.update_npc_handler, body={'public_text': 'Nouveau texte.'}, match_info=INFO)
    assert status == 200 and body['success'] is True and body['forum_sync'] == 'failed'
    assert run(database.get_npc('npc_a'))['public_text'] == 'Nouveau texte.'


def test_published_npc_without_a_bot_reports_failed_when_something_changed(db, gm_auth):
    add_npc('npc_a', 'Larsen', 4)
    run(database.update_npc('npc_a', public_text='Texte.', public_post_id=555))
    status, body = call_server(api_server.update_npc_handler, body={'camp': 'anarch'}, match_info=INFO)
    assert (status, body['success'], body['forum_sync']) == (200, True, 'failed')
    assert run(database.get_npc('npc_a'))['camp'] == 'anarch'


@pytest.mark.parametrize('body', [{'public_text': 'Nouveau.'}, {'camp': 'anarch'}])
def test_post_deleted_by_hand_reports_missing_and_stays_published(db, gm_auth, forum_doubles, body):
    published(forum_doubles, post_exists=False)    # 555 absent de Discord : discord.NotFound
    status, resp = call_server(api_server.update_npc_handler, body=body, match_info=INFO)
    assert (status, resp['success'], resp['forum_sync']) == (200, True, 'missing')
    assert run(database.get_npc('npc_a'))['public_post_id'] == 555    # toujours « publié », sans post
    assert forum_doubles.created == [] and forum_doubles.updated == []


def test_republishing_after_a_missing_post_creates_a_new_one(db, gm_auth, forum_doubles):
    published(forum_doubles, post_exists=False)
    assert call_server(api_server.update_npc_handler, body={'public_text': 'Nouveau.'}, match_info=INFO)[1]['forum_sync'] == 'missing'
    status, body = call(api.gm_npc_public_publish_handler, match_info=INFO, app=forum_doubles.app)
    assert (status, body) == (200, {'success': True, 'public_post_id': '777'})
    assert run(database.get_npc('npc_a'))['public_post_id'] == 777
    assert forum_doubles.created[0]['content_parts'] == ['Nouveau.']
    status, body = call_server(api_server.update_npc_handler, body={'camp': 'anarch'}, match_info=INFO)
    assert body['forum_sync'] == 'ok'


def test_private_npc_reports_none(db, gm_auth, forum_doubles):
    add_npc('npc_a', 'Larsen', 4)
    status, body = call_server(api_server.update_npc_handler, body={'public_text': 'Brouillon.'}, match_info=INFO)
    assert (status, body['success'], body['forum_sync']) == (200, True, 'none')
    assert forum_doubles.created == [] and forum_doubles.updated == []


def test_sync_npc_public_returns_its_status(db, forum_doubles):
    forum_doubles.add_thread(555)
    old = {'id': 'n', 'name': 'L', 'public_text': 't', 'public_post_id': 555}
    assert run(cf.sync_npc_public(forum_doubles.guild, old, {**old, 'public_text': 'u'})) == 'ok'
    assert run(cf.sync_npc_public(forum_doubles.guild, old, dict(old))) == 'ok'
    gone = {**old, 'public_post_id': 999}
    assert run(cf.sync_npc_public(forum_doubles.guild, gone, {**gone, 'camp': 'anarch'})) == 'missing'
    assert run(cf.sync_npc_public(None, old, {**old, 'camp': 'anarch'})) == 'failed'
    private = {**old, 'public_post_id': None}
    assert run(cf.sync_npc_public(forum_doubles.guild, private, {**private, 'public_text': 'u'})) == 'none'


# --- Messages de Vitae insuffisante ---------------------------------------------------------------
VITAE_REFUSAL = 'Vitae insuffisante. Aucune dépense effectuée.'


def test_modify_vitae_refusal_says_vitae(db):
    seed(10, vitae=2)
    with pytest.raises(ValueError) as exc:
        run(database.modify_vitae(10, G, -3))
    assert str(exc.value) == VITAE_REFUSAL


# --- ID Discord en chaînes ------------------------------------------------------------------------
def test_put_and_publish_give_the_npc_forum_post_id_as_a_string(db, gm_auth, monkeypatch):
    add_npc('npc_a', 'Larsen', 4)
    run(database.update_npc('npc_a', status='public'))
    monkeypatch.setattr(api_server, 'publish_npc_to_discord', AsyncMock(return_value=BIG_ID))
    app = {'bot': SimpleNamespace(get_guild=lambda gid: SimpleNamespace())}
    status, body = call_server(api_server.update_npc_handler, body={'description': 'x'}, match_info=INFO, app=app)
    assert status == 200 and body['forum_post_id'] == str(BIG_ID)
    assert run(database.get_npc('npc_a'))['forum_post_id'] == BIG_ID
    status, body = call_server(api_server.publish_npc_handler, match_info=INFO, app=app)
    assert (status, body) == (200, {'success': True, 'forum_post_id': str(BIG_ID)})
    status, body = call_server(api_server.get_npc_handler, match_info=INFO)
    assert body['npc']['forum_post_id'] == str(BIG_ID)
    status, body = call_server(api_server.get_npcs_handler)
    assert body['npcs'][0]['forum_post_id'] == str(BIG_ID)


def test_vampire_panel_gauge_is_named_vitae():
    from modules.vampire.views.panel import VampirePanel

    async def go():
        panel = VampirePanel(1, G, 3, 'ventrue', 0, 6, bonds={'bound_to': [], 'drank_from_me': []})
        return [f.name for f in panel.create_embed().fields]
    names = run(go())
    assert 'Vitae' in names and not any('Réserve' in n for n in names)
