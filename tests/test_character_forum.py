import pytest

from data.clan_emojis import CLAN_EMOJIS
from data.clans import CLANS
from tests.test_blood_bonds import db, run, add_vampire, add_npc, G  # noqa: F401
from utils import character_forum as cf
from utils import database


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
