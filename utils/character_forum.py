"""Forum des personnages : tags, titre et camp des fiches (fonctions pures)."""

from data.clan_emojis import CLAN_EMOJIS

CAMPS: dict[str, str] = {'camarilla': 'Camarilla', 'anarch': 'Anarch', 'neutre': 'Neutre'}

TAG_PJ = 'PJ'
TAG_PNJ = 'PNJ'

# Ordre : camp, nature, rang (Puissance).
ALL_TAGS: list[str] = [
    *CAMPS.values(),
    TAG_PJ,
    TAG_PNJ,
    *(f'Puissance {n}' for n in range(1, 6)),
    'Puissance 6+',
]

PUBLIC_TEXT_MAX = 1900
TITLE_MAX = 100


def normalize_camp(value) -> str | None:
    """Renvoie la clé du camp, ou None si vide ; refuse un camp inconnu."""
    if value is None:
        return None
    key = str(value).strip().lower()
    if not key:
        return None
    if key not in CAMPS:
        raise ValueError("Camp inconnu.")
    return key


def potency_tag(potency) -> str | None:
    """Tag de rang pour une Puissance de sang, None si absente ou invalide."""
    if isinstance(potency, bool) or not isinstance(potency, int) or potency < 1:
        return None
    return f'Puissance {potency}' if potency <= 5 else 'Puissance 6+'


def compute_tags(kind: str, camp: str | None, potency, potency_hidden: bool = False) -> list[str]:
    """Tags d'un post : camp, nature (PJ/PNJ), puis rang.

    Un PNJ dont la Puissance n'est pas révélée n'a pas de tag de rang ;
    un PJ ignore `potency_hidden`.
    """
    tags: list[str] = []
    if camp in CAMPS:
        tags.append(CAMPS[camp])
    is_npc = kind == 'pnj'
    tags.append(TAG_PNJ if is_npc else TAG_PJ)
    if not (is_npc and potency_hidden):
        rank = potency_tag(potency)
        if rank:
            tags.append(rank)
    return tags


def post_title(clan: str | None, name: str) -> str:
    """Titre du post : « <emoji du clan> <nom> », tronqué à la limite Discord."""
    emoji = CLAN_EMOJIS.get(str(clan).strip().lower()) if clan else None
    title = f'{emoji} {name}' if emoji else name
    return title[:TITLE_MAX]
