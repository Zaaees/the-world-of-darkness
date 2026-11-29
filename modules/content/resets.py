"""Remises à zéro ponctuelles des textes surchargés en base.

Quand une refonte réécrit le texte par défaut d'une clé, une valeur enregistrée
par un MJ pour cette clé masquerait le nouveau texte. Chaque remise à zéro
supprime une seule fois ces valeurs, en journalisant l'ancienne valeur pour
qu'elle puisse être recopiée à la main dans l'éditeur.
"""
import logging

logger = logging.getLogger(__name__)

# Clés dont le texte par défaut a été réécrit par la refonte visuelle Vampire
# (ef09633..baefc49).
REFONTE_VISUELLE_VAMPIRE = (
    'vampire.bonds.admin.potency', 'vampire.bonds.admin.rank', 'vampire.rules.bond.03b',
    'vampire.text.00021', 'vampire.text.00024', 'vampire.text.00031',
    'vampire.text.01212', 'vampire.text.01214', 'vampire.text.01219', 'vampire.text.01236',
    'vampire.text.01239', 'vampire.text.01256', 'vampire.text.01262', 'vampire.text.01263',
    'vampire.text.01264', 'vampire.text.01265', 'vampire.text.01266', 'vampire.text.01267',
    'vampire.text.01276', 'vampire.text.01286', 'vampire.text.01288', 'vampire.text.01370',
    'vampire.text.01371', 'vampire.text.01377', 'vampire.text.01378', 'vampire.text.01379',
    'vampire.text.01401', 'vampire.text.01404', 'vampire.text.01405', 'vampire.text.01406',
    'vampire.text.01407', 'vampire.text.01408', 'vampire.text.01409', 'vampire.text.01410',
    'vampire.text.01432', 'vampire.text.01434', 'vampire.text.01442', 'vampire.text.01455',
    'vampire.text.01457', 'vampire.text.01464', 'vampire.text.01524', 'vampire.text.01569',
    'vampire.text.01582', 'vampire.text.01590', 'vampire.text.01591', 'vampire.text.02477',
    'vampire.text.02557', 'vampire.text.02558', 'vampire.text.02982', 'vampire.text.02983',
    'vampire.text.02985', 'vampire.text.02987', 'vampire.text.03003', 'vampire.text.03004',
    'vampire.text.03006', 'vampire.text.03007', 'vampire.text.03014', 'vampire.text.03015',
    'vampire.text.03017', 'vampire.text.03019', 'vampire.text.03028', 'vampire.text.03034',
)

RESETS = {
    '2026-11-refonte-visuelle-vampire': REFONTE_VISUELLE_VAMPIRE,
}


async def apply_resets(db):
    """Applique une seule fois chaque remise à zéro absente de site_content_reset."""
    await db.execute('''CREATE TABLE IF NOT EXISTS site_content_reset (
        name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)''')
    for name, keys in RESETS.items():
        async with db.execute('SELECT 1 FROM site_content_reset WHERE name=?', (name,)) as cursor:
            if await cursor.fetchone():
                continue
        marks = ','.join('?' * len(keys))
        async with db.execute(f'SELECT guild_id, key, value FROM site_content WHERE key IN ({marks})', keys) as cursor:
            rows = await cursor.fetchall()
        for guild_id, key, value in rows:
            logger.info('Texte remis par défaut (%s) — guilde %s, clé %s, ancienne valeur : %r',
                        name, guild_id, key, value)
        await db.execute(f'DELETE FROM site_content WHERE key IN ({marks})', keys)
        # Les sites ouverts rechargent les textes quand la révision change.
        for guild_id in sorted({row[0] for row in rows}):
            await db.execute('''INSERT INTO site_content_revision (guild_id,revision) VALUES (?,1)
                ON CONFLICT(guild_id) DO UPDATE SET revision=revision+1''', (guild_id,))
        await db.execute('INSERT INTO site_content_reset (name) VALUES (?)', (name,))
        logger.info('Remise à zéro %s appliquée : %d texte(s) retiré(s).', name, len(rows))
