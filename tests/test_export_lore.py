from datetime import datetime, timezone
from types import SimpleNamespace

from tools.export_lore import (ChannelExport, is_selected, render_channel, render_message,
                               render_server, slugify)


def message(content='', embeds=(), attachments=(), bot=False, snapshots=()):
    return SimpleNamespace(
        created_at=datetime(2026, 3, 4, 20, 12, tzinfo=timezone.utc),
        author=SimpleNamespace(display_name='Sire Aldric', name='aldric', bot=bot),
        clean_content=content, embeds=list(embeds), attachments=list(attachments),
        message_snapshots=list(snapshots))


def embed(title=None, description=None, fields=(), footer=None):
    return SimpleNamespace(title=title, description=description,
                           fields=[SimpleNamespace(name=n, value=v) for n, v in fields],
                           footer=SimpleNamespace(text=footer))


def test_slugify_strips_accents_emojis_and_separators():
    assert slugify('📜 Chroniques de Paris — Élysée') == 'chroniques-de-paris-elysee'
    assert slugify('🩸') == 'sans-nom'


def test_selection_by_channel_name_id_or_category():
    assert is_selected(42, 'bestiaire', 'Lore', ['#Bestiaire'])
    assert is_selected(42, 'bestiaire', 'Lore', ['42'])
    assert is_selected(42, 'bestiaire', 'Lore', ['lore'])
    assert not is_selected(42, 'bestiaire', 'Lore', ['bestiai', 'rp'])
    assert is_selected(42, '𝑵𝒆𝒙𝒖𝒔', '[INFO] Vampire', ['nexus'])
    assert is_selected(42, 'front-de-mer', '[RP] Les Quais', ['RP Les Quais'])


def test_message_renders_content_embeds_attachments_and_channel_mentions():
    msg = message(
        'Voir <#7> et <#9>.',
        embeds=[embed('Le Prince', 'Règne depuis 1890.', [('Clan', 'Ventrue')], 'Archives')],
        attachments=[SimpleNamespace(filename='carte.png', url='https://cdn/carte.png')],
        bot=True)

    text = render_message(msg, {7: 'elysee'})

    assert '**Sire Aldric** (bot) — ' in text
    assert 'Voir #elysee et #9.' in text
    assert '> **Le Prince**\n> Règne depuis 1890.\n> **Clan** : Ventrue\n> *Archives*' in text
    assert '- Pièce jointe : [carte.png](https://cdn/carte.png)' in text


def test_forwarded_message_uses_snapshot_content():
    text = render_message(message(snapshots=[SimpleNamespace(content='Rumeur du port')]), {})
    assert '*(message transféré)*\nRumeur du port' in text


def test_channel_and_server_pages():
    export = ChannelExport(id=5, name='bestiaire', kind='texte', category='Lore',
                           topic='Créatures connues', pins=[message('Garou')],
                           history=[], threads=[('Gangrel', [message('Loup')])],
                           file='salons/lore/bestiaire.md')
    hidden = ChannelExport(id=6, name='staff', kind='texte', category='Lore', readable=False)

    page = render_channel(export, {})
    server = render_server('Paris by Night', [('Lore', [export, hidden])], ['Prince'], 'today')

    assert '## Description\n\nCréatures connues' in page
    assert '## Messages épinglés (1)' in page
    assert '## Historique (0 messages)\n\n*(vide)*' in page
    assert '## Fil : Gangrel (1 messages)' in page
    assert ('- [#bestiaire](salons/lore/bestiaire.md) (texte) — 1 épinglé(s), '
            '0 message(s) exporté(s), 1 fil(s) `5`') in server
    assert '  > Créatures connues' in server
    assert '- #staff (texte) 🔒 `6`' in server
    assert '## Rôles\n\n- Prince' in server
