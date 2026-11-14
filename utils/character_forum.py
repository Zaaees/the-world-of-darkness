"""Forum des personnages : tags, titre et camp des fiches."""

import logging

import discord

from data.clan_emojis import CLAN_EMOJIS
from utils import database

logger = logging.getLogger(__name__)

MAX_FORUM_TAGS = 20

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


class ForumTagsFull(RuntimeError):
    """Le forum n'a plus de place pour les tags manquants (20 maximum)."""


async def ensure_tags(forum, names: list[str]) -> list:
    """Renvoie les tags du forum correspondant à `names`, dans l'ordre.

    Les tags de `ALL_TAGS` qui manquent sont créés en une seule modification ;
    si le total dépasserait 20, lève `ForumTagsFull` sans rien modifier.
    """
    existing = {t.name.lower(): t for t in forum.available_tags}
    # On crée d'un coup tous les tags de ALL_TAGS absents, pas seulement ceux demandés.
    missing = [n for n in ALL_TAGS if n.lower() not in existing]
    if any(n.lower() not in existing for n in names):
        if len(forum.available_tags) + len(missing) > MAX_FORUM_TAGS:
            raise ForumTagsFull(
                f"Le forum a {len(forum.available_tags)} tags, il en manque {len(missing)} "
                f"({MAX_FORUM_TAGS} maximum)."
            )
        updated = await forum.edit(
            available_tags=[*forum.available_tags, *(discord.ForumTag(name=n) for n in missing)]
        )
        tags_source = updated.available_tags if updated is not None else forum.available_tags
        existing = {t.name.lower(): t for t in tags_source}
    return [existing[n.lower()] for n in names if n.lower() in existing]


async def refresh_post(guild, post_id, title: str, tag_names: list[str]) -> bool:
    """Renomme un post du forum et remplace ses tags. False si impossible."""
    if not post_id:
        return False
    try:
        thread = await guild.fetch_channel(int(post_id))
    except discord.NotFound:
        logger.warning("Post %s introuvable, rien à rafraîchir.", post_id)
        return False
    try:
        tags = await ensure_tags(thread.parent, tag_names)
    except ForumTagsFull as e:
        logger.error("Tags du forum pleins, post %s non rafraîchi : %s", post_id, e)
        return False
    await thread.edit(name=title, applied_tags=tags)
    return True


async def refresh_player_post(bot, guild_id: int, user_id: int) -> bool:
    """Met à jour titre et tags du post d'un PJ ; ne lève jamais."""
    try:
        sheet = await database.get_character_sheet(user_id, guild_id)
        if not sheet or not sheet.get('forum_post_id'):
            return False
        guild = bot.get_guild(guild_id)
        if not guild:
            return False
        player = await database.get_player(user_id, guild_id) or {}
        potency = await database.get_blood_potency(user_id, guild_id)
        title = post_title(player.get('clan'), sheet.get('name') or '')
        tags = compute_tags('pj', sheet.get('camp'), potency)
        return await refresh_post(guild, sheet['forum_post_id'], title, tags)
    except Exception:
        logger.exception("Rafraîchissement du post de %s impossible", user_id)
        return False


# --- Fiche publique des PNJ ---------------------------------------------------------------------
def npc_tags(npc: dict) -> list[str]:
    """Tags du post public d'un PNJ ; la Puissance est cachée tant que le MJ ne la révèle pas."""
    return compute_tags('pnj', npc.get('camp'), npc.get('blood_potency'), bool(npc.get('potency_hidden', 1)))


async def publish_npc_public(guild, npc: dict) -> int:
    """Publie ou met à jour le post public d'un PNJ : nom, image, tags et texte public seul.

    Renvoie l'ID du post. Un post supprimé à la main est recréé.
    """
    text = (npc.get('public_text') or '').strip()
    if not text:
        raise ValueError("Texte public requis.")
    # Import tardif : sheet_manager importe ce module au chargement.
    from utils.sheet_manager import FORUM_CHANNEL_ID, create_new_thread, update_existing_thread

    forum = guild.get_channel(FORUM_CHANNEL_ID)
    if not isinstance(forum, discord.ForumChannel):
        raise RuntimeError(f"Le salon {FORUM_CHANNEL_ID} n'est pas un salon Forum ou est introuvable.")
    title = post_title(npc.get('clan'), npc['name'])
    tags = await ensure_tags(forum, npc_tags(npc))
    image_url = npc.get('image_url')

    post_id = npc.get('public_post_id')
    thread = None
    if post_id:
        try:
            thread = await guild.fetch_channel(int(post_id))
        except discord.NotFound:
            logger.warning("Post public %s du PNJ %s introuvable, recréation.", post_id, npc.get('id'))
    if thread:
        await update_existing_thread(thread, title, tags, image_url, [text])
        return thread.id
    thread = await create_new_thread(forum, title, tags, image_url, [text])
    return thread.id


async def unpublish_npc_public(guild, npc: dict) -> None:
    """Supprime le post public d'un PNJ ; un post déjà absent n'est pas une erreur."""
    post_id = npc.get('public_post_id')
    if not post_id:
        return
    try:
        thread = await guild.fetch_channel(int(post_id))
        await thread.delete()
    except discord.NotFound:
        logger.info("Post public %s du PNJ %s déjà supprimé.", post_id, npc.get('id'))
