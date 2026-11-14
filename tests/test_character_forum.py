import pytest

from data.clan_emojis import CLAN_EMOJIS
from data.clans import CLANS
from utils import character_forum as cf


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
