"""Forum des personnages : tags, titre et camp des fiches."""

import logging

import discord

from data.clan_emojis import CLAN_EMOJIS
from data.clans import canonical_clan_key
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
    """Titre du post : « <emoji du clan> <nom> », tronqué à la limite Discord.

    Le clan passe par `canonical_clan_key` : les clés du site (`setites`, `assamites`)
    et les alias (`malkavien`, `hecata`…) retrouvent leur emoji.
    """
    key = canonical_clan_key(str(clan)) if clan else None
    emoji = CLAN_EMOJIS.get(key) if key else None
    title = f'{emoji} {name}' if emoji else name
    return title[:TITLE_MAX]


def validate_public_fields(data: dict) -> dict:
    """Valide les champs de la fiche publique d'un PNJ présents dans `data`.

    Renvoie seulement les champs présents (`camp`, `public_text`, `potency_hidden`),
    normalisés ; lève `ValueError` avec le message destiné au MJ.
    """
    fields: dict = {}
    if 'camp' in data:
        fields['camp'] = normalize_camp(data['camp'])
    if 'public_text' in data:
        text = data['public_text']
        if text is not None and not isinstance(text, str):
            raise ValueError("Texte public invalide.")
        if text and len(text) > PUBLIC_TEXT_MAX:
            raise ValueError("Texte public trop long (1 900 caractères au plus).")
        fields['public_text'] = text
    if 'potency_hidden' in data:
        hidden = data['potency_hidden']
        if hidden not in (True, False, 0, 1):
            raise ValueError("Visibilité de la Puissance invalide.")
        fields['potency_hidden'] = int(hidden)
    return fields


class ForumTagsFull(RuntimeError):
    """Le forum n'a plus de place pour les tags manquants (20 maximum)."""


class PublicPostMissing(LookupError):
    """Le post public d'un PNJ a disparu de Discord et ne doit pas être recréé."""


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


async def _fetch_post(guild, post_id):
    """Renvoie le fil du post, ou None s'il a été supprimé."""
    try:
        return await guild.fetch_channel(int(post_id))
    except discord.NotFound:
        return None


async def _apply_title_and_tags(thread, title: str, tags: list) -> None:
    """Modifie seulement ce qui change ; un fil archivé est désarchivé dans la même requête.

    Discord limite fortement les renommages : on n'envoie pas un nom identique.
    """
    changes: dict = {}
    if getattr(thread, 'name', None) != title:
        changes['name'] = title
    current = {t.name for t in (getattr(thread, 'applied_tags', None) or [])}
    if current != {t.name for t in tags}:
        changes['applied_tags'] = tags
    if getattr(thread, 'archived', False):
        changes['archived'] = False
    if changes:
        await thread.edit(**changes)


async def refresh_post(guild, post_id, title: str, tag_names: list[str]) -> bool:
    """Renomme un post du forum et remplace ses tags. False si impossible."""
    if not post_id:
        return False
    thread = await _fetch_post(guild, post_id)
    if thread is None:
        logger.warning("Post %s introuvable, rien à rafraîchir.", post_id)
        return False
    try:
        tags = await ensure_tags(thread.parent, tag_names)
    except ForumTagsFull as e:
        logger.error("Tags du forum pleins, post %s non rafraîchi : %s", post_id, e)
        return False
    await _apply_title_and_tags(thread, title, tags)
    return True


async def refresh_player_post(bot, guild_id: int, user_id: int, potency: int | None = None) -> bool:
    """Met à jour titre et tags du post d'un PJ ; ne lève jamais.

    `potency`, quand il est fourni, remplace le rang lu dans SQLite (après une mutation,
    le nouveau rang n'est écrit que dans Google Sheets).
    """
    try:
        sheet = await database.get_character_sheet(user_id, guild_id)
        if not sheet or not sheet.get('forum_post_id'):
            return False
        guild = bot.get_guild(guild_id)
        if not guild:
            return False
        player = await database.get_player(user_id, guild_id) or {}
        if potency is None:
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


async def publish_npc_public(guild, npc: dict, recreate: bool = True) -> int:
    """Publie ou met à jour le post public d'un PNJ : nom, image, tags et texte public seul.

    Renvoie l'ID du post. Un post supprimé à la main est recréé, sauf si `recreate`
    est faux : `PublicPostMissing` est alors levée et rien n'est créé.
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
    thread = await _fetch_post(guild, post_id) if post_id else None
    if thread:
        await update_existing_thread(thread, title, tags, image_url, [text])
        return thread.id
    if not recreate:
        raise PublicPostMissing(f"Post public {post_id} du PNJ {npc.get('id')} introuvable.")
    if post_id:
        logger.warning("Post public %s du PNJ %s introuvable, recréation.", post_id, npc.get('id'))
    thread = await create_new_thread(forum, title, tags, image_url, [text])
    return thread.id


# Champs affichés dans le corps du post public : leur changement impose une publication complète.
_NPC_PUBLIC_BODY_FIELDS = ('name', 'clan', 'image_url', 'public_text')


async def _push_npc_public(guild, old_npc: dict, npc: dict) -> None:
    """Envoie à Discord ce qui a changé ; lève `PublicPostMissing` si le post a disparu."""
    if any(old_npc.get(k) != npc.get(k) for k in _NPC_PUBLIC_BODY_FIELDS):
        await publish_npc_public(guild, npc, recreate=False)
        return
    thread = await _fetch_post(guild, npc['public_post_id'])
    if thread is None:
        raise PublicPostMissing(f"Post public {npc['public_post_id']} du PNJ {npc.get('id')} introuvable.")
    tags = await ensure_tags(thread.parent, npc_tags(npc))
    await _apply_title_and_tags(thread, post_title(npc.get('clan'), npc['name']), tags)


async def sync_npc_public(guild, old_npc: dict, npc: dict) -> str:
    """Après une modification d'un PNJ, met son post public à jour au plus juste ; ne lève jamais.

    Nom, clan, image ou texte public changés : publication complète. Sinon, si les tags
    changent (camp, Puissance révélée ou cachée, rang révélé) : titre et tags seulement.
    Sinon rien. Renvoie :
    - `"none"` : le PNJ n'est pas publié ;
    - `"ok"` : post à jour (ou rien à changer) ;
    - `"missing"` : post supprimé à la main ; il n'est pas recréé ici et le PNJ reste publié,
      `POST /api/gm/npcs/{id}/public` le recrée ;
    - `"failed"` : Discord a échoué ou le serveur est injoignable (`guild` absent).
    """
    if not npc.get('public_post_id'):
        return 'none'
    changed = (any(old_npc.get(k) != npc.get(k) for k in _NPC_PUBLIC_BODY_FIELDS)
               or npc_tags(old_npc) != npc_tags(npc))
    if not changed:
        return 'ok'
    if guild is None:
        logger.warning("Serveur Discord injoignable, post public du PNJ %s non mis à jour.", npc.get('id'))
        return 'failed'
    try:
        await _push_npc_public(guild, old_npc, npc)
    except PublicPostMissing:
        logger.warning("Post public %s du PNJ %s introuvable, à republier.", npc['public_post_id'], npc.get('id'))
        return 'missing'
    except Exception:
        logger.exception("Mise à jour du post public du PNJ %s impossible", npc.get('id'))
        return 'failed'
    return 'ok'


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
