"""Exporte le serveur Discord en Markdown pour travailler le lore hors de Discord.

Lecture seule : le script se connecte avec le token du bot (DISCORD_TOKEN dans .env)
en REST uniquement, sans ouvrir de session gateway, et n'écrit rien sur Discord.

Toujours exporté : catégories, salons, descriptions, rôles et messages épinglés.
L'historique complet n'est exporté que pour les salons choisis (--history) ou tous
(--history-all). Les fils et les posts de forum suivent leur salon parent.

    python tools/export_lore.py
    python tools/export_lore.py --history "Lore" "Bestiaire" 123456789012345678
    python tools/export_lore.py --history-all --limit 300
"""
import argparse
import asyncio
from dataclasses import dataclass, field
import logging
import os
from pathlib import Path
import re
import sys
import unicodedata

import discord
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / 'lore' / 'discord'
log = logging.getLogger('export_lore')

KIND_LABELS = {
    discord.ChannelType.text: 'texte',
    discord.ChannelType.news: 'annonces',
    discord.ChannelType.forum: 'forum',
    discord.ChannelType.media: 'médias',
    discord.ChannelType.voice: 'vocal',
    discord.ChannelType.stage_voice: 'scène',
}
THREAD_PARENTS = {discord.ChannelType.text, discord.ChannelType.news,
                  discord.ChannelType.forum, discord.ChannelType.media}
MESSAGEABLE = {discord.ChannelType.text, discord.ChannelType.news,
               discord.ChannelType.voice, discord.ChannelType.stage_voice}
MENTION_CHANNEL = re.compile(r'<#(\d+)>')


@dataclass
class ChannelExport:
    id: int
    name: str
    kind: str
    category: str | None
    topic: str = ''
    readable: bool = True
    pins: list = field(default_factory=list)
    history: list | None = None
    threads: list = field(default_factory=list)  # [(nom du fil, [messages])]
    file: str | None = None


def slugify(name):
    text = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    text = re.sub(r'[^a-z0-9_-]+', '-', text.lower()).strip('-_')
    return re.sub(r'-{2,}', '-', text) or 'sans-nom'


def is_selected(channel_id, channel_name, category_name, selectors):
    """Un sélecteur vise un salon par ID ou nom, ou une catégorie entière par nom.

    Les noms sont comparés normalisés : « Nexus » trouve « 𝑵𝒆𝒙𝒖𝒔 », « RP Les Quais »
    trouve « [RP] Les Quais ».
    """
    wanted = {slugify(s) for s in selectors}
    candidates = {str(channel_id), slugify(channel_name)}
    if category_name:
        candidates.add(slugify(category_name))
    return bool(wanted & candidates)


def render_message(message, channel_names):
    when = message.created_at.astimezone().strftime('%Y-%m-%d %H:%M')
    author = getattr(message.author, 'display_name', None) or message.author.name
    tag = ' (bot)' if getattr(message.author, 'bot', False) else ''
    lines = [f'**{author}**{tag} — {when}']

    content = message.clean_content
    if not content and getattr(message, 'message_snapshots', None):
        forwarded = message.message_snapshots[0].content
        content = f'*(message transféré)*\n{forwarded}' if forwarded else ''
    content = MENTION_CHANNEL.sub(
        lambda m: '#' + channel_names.get(int(m.group(1)), m.group(1)), content)
    if content:
        lines.append(content)

    for embed in message.embeds:
        parts = [f'**{embed.title}**' if embed.title else '', embed.description or '']
        parts += [f'**{f.name}** : {f.value}' for f in embed.fields]
        if embed.footer and embed.footer.text:
            parts.append(f'*{embed.footer.text}*')
        body = '\n'.join(p for p in parts if p)
        if body:
            lines.append('\n'.join('> ' + row for row in body.splitlines()))
    lines += [f'- Pièce jointe : [{a.filename}]({a.url})' for a in message.attachments]
    return '\n'.join(lines)


def render_messages(messages, channel_names):
    return '\n\n---\n\n'.join(render_message(m, channel_names) for m in messages)


def render_channel(export, channel_names):
    lines = [f'# #{export.name}', '',
             f'- Catégorie : {export.category or "(aucune)"}',
             f'- Type : {export.kind}', f'- ID : `{export.id}`']
    if export.topic:
        lines += ['', '## Description', '', export.topic]
    if export.pins:
        lines += ['', f'## Messages épinglés ({len(export.pins)})', '',
                  render_messages(export.pins, channel_names)]
    if export.history is not None:
        lines += ['', f'## Historique ({len(export.history)} messages)', '']
        lines.append(render_messages(export.history, channel_names) or '*(vide)*')
    for name, messages in export.threads:
        lines += ['', f'## Fil : {name} ({len(messages)} messages)', '',
                  render_messages(messages, channel_names) or '*(vide)*']
    return '\n'.join(lines) + '\n'


def render_server(guild_name, groups, roles, exported_at):
    lines = [f'# {guild_name}', '',
             f'Export du {exported_at}, généré par `tools/export_lore.py` '
             '(ne pas éditer à la main : relancer le script).', '',
             '🔒 = le bot ne peut pas lire ce salon.', '']
    for category, channels in groups:
        lines += [f'## {category or "Sans catégorie"}', '']
        for ch in channels:
            name = f'[#{ch.name}]({ch.file})' if ch.file else f'#{ch.name}'
            lock = ' 🔒' if not ch.readable else ''
            extra = []
            if ch.pins:
                extra.append(f'{len(ch.pins)} épinglé(s)')
            if ch.history is not None:
                extra.append(f'{len(ch.history)} message(s) exporté(s)')
            if ch.threads:
                extra.append(f'{len(ch.threads)} fil(s)')
            suffix = f' — {", ".join(extra)}' if extra else ''
            lines.append(f'- {name} ({ch.kind}){lock}{suffix} `{ch.id}`')
            if ch.topic:
                lines += ['  > ' + row for row in ch.topic.splitlines()]
        lines.append('')
    if roles:
        lines += ['## Rôles', ''] + [f'- {r}' for r in roles] + ['']
    return '\n'.join(lines)


async def collect(channel, limit):
    messages = [m async for m in channel.history(limit=limit)]
    messages.reverse()  # du plus ancien au plus récent
    return messages


async def channel_threads(channel, active_threads):
    threads = [t for t in active_threads if t.parent_id == channel.id]
    try:
        threads += [t async for t in channel.archived_threads(limit=None)]
    except discord.Forbidden:
        log.warning('Fils archivés illisibles dans #%s', channel.name)
    return sorted(threads, key=lambda t: t.id)


async def export_server(token, guild_id, out_dir, selectors, history_all, limit):
    client = discord.Client(intents=discord.Intents.none())
    await client.login(token)
    try:
        guilds = [g async for g in client.fetch_guilds()]
        if guild_id is None and len(guilds) != 1:
            for g in guilds:
                log.info('Serveur disponible : %s (%s)', g.name, g.id)
            raise SystemExit('Plusieurs serveurs : préciser --guild <ID>.')
        guild = await client.fetch_guild(guild_id or guilds[0].id)
        me = await guild.fetch_member(client.user.id)
        channels = await guild.fetch_channels()
        try:
            active_threads = await guild.active_threads()
        except discord.Forbidden:
            active_threads = []
        channel_names = {c.id: c.name for c in channels}
        channel_names.update({t.id: t.name for t in active_threads})

        categories = sorted((c for c in channels if isinstance(c, discord.CategoryChannel)),
                            key=lambda c: c.position)
        groups = [(None, [])] + [(c.name, []) for c in categories]
        group_of = {None: groups[0][1], **{c.id: groups[i + 1][1] for i, c in enumerate(categories)}}
        others = sorted((c for c in channels if c.type in KIND_LABELS),
                        key=lambda c: (c.type in (discord.ChannelType.voice,
                                                  discord.ChannelType.stage_voice), c.position))
        # channel.category lit le cache gateway, vide en mode REST : on passe par l'ID.
        category_names = {c.id: c.name for c in categories}
        used_paths = set()
        for channel in others:
            category = category_names.get(channel.category_id)
            perms = channel.permissions_for(me)
            export = ChannelExport(
                id=channel.id, name=channel.name, kind=KIND_LABELS[channel.type],
                category=category, topic=getattr(channel, 'topic', None) or '',
                readable=perms.view_channel and perms.read_message_history)
            group_of.get(channel.category_id, groups[0][1]).append(export)
            if not export.readable:
                continue
            log.info('Lecture de #%s', channel.name)
            try:
                if channel.type in MESSAGEABLE:
                    export.pins = [m async for m in channel.pins(limit=None)]
                    export.pins.reverse()
                if history_all or is_selected(channel.id, channel.name, category, selectors):
                    if channel.type in MESSAGEABLE:
                        export.history = await collect(channel, limit)
                    if channel.type in THREAD_PARENTS:
                        for thread in await channel_threads(channel, active_threads):
                            export.threads.append((thread.name, await collect(thread, limit)))
            except discord.Forbidden:
                log.warning('Accès refusé à #%s', channel.name)
                export.readable = False

            if export.pins or export.history is not None or export.threads:
                folder = slugify(category) if category else '_sans-categorie'
                path = f'salons/{folder}/{slugify(channel.name)}.md'
                if path in used_paths:
                    path = f'salons/{folder}/{slugify(channel.name)}-{channel.id}.md'
                used_paths.add(path)
                export.file = path
                target = out_dir / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(render_channel(export, channel_names), encoding='utf-8')

        roles = [r.name for r in sorted(guild.roles, key=lambda r: -r.position)
                 if not r.is_default()]
        exported_at = discord.utils.utcnow().astimezone().strftime('%Y-%m-%d %H:%M')
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / 'serveur.md').write_text(
            render_server(guild.name, [g for g in groups if g[1]], roles, exported_at),
            encoding='utf-8')
        log.info('Export terminé : %s', out_dir / 'serveur.md')
    finally:
        await client.close()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--guild', type=int, help='ID du serveur (si le bot est sur plusieurs)')
    parser.add_argument('--history', nargs='*', default=[], metavar='SALON_OU_CATEGORIE',
                        help="noms ou IDs des salons/catégories dont exporter l'historique")
    parser.add_argument('--history-all', action='store_true',
                        help="exporter l'historique de tous les salons lisibles")
    parser.add_argument('--limit', type=int, default=None,
                        help='nombre max de messages récents par salon ou fil (défaut : tout)')
    parser.add_argument('--out', type=Path, default=DEFAULT_OUT, help='dossier de sortie')
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format='%(message)s')
    logging.getLogger('discord').setLevel(logging.WARNING)
    load_dotenv(ROOT / '.env')
    token = os.getenv('DISCORD_TOKEN')
    if not token:
        sys.exit('DISCORD_TOKEN absent du .env')
    asyncio.run(export_server(token, args.guild, args.out, args.history,
                              args.history_all, args.limit))


if __name__ == '__main__':
    main()
