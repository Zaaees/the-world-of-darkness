"""Remises à zéro des textes surchargés : bases temporaires uniquement."""
import aiosqlite

from modules.content.api import REGISTRY, initialize, read_values
from modules.content.resets import REFONTE_VISUELLE_VAMPIRE

RESET_KEY = REFONTE_VISUELLE_VAMPIRE[0]
KEPT_KEY = next(key for key in REGISTRY if key not in REFONTE_VISUELLE_VAMPIRE)


async def _seed(path, rows):
    async with aiosqlite.connect(path) as db:
        await db.execute('''CREATE TABLE site_content (
            guild_id INTEGER NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
            revision INTEGER NOT NULL, updated_by INTEGER NOT NULL,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (guild_id, key))''')
        await db.executemany('INSERT INTO site_content (guild_id,key,value,revision,updated_by) VALUES (?,?,?,1,1)', rows)
        await db.commit()


def test_reset_keys_all_exist_in_registry():
    assert len(REFONTE_VISUELLE_VAMPIRE) == 62
    assert all(key in REGISTRY for key in REFONTE_VISUELLE_VAMPIRE)


async def test_reset_removes_only_reworded_overrides_once_and_logs(tmp_path, caplog):
    path = str(tmp_path / 'content.db')
    await _seed(path, [(2, RESET_KEY, 'Ancien texte du MJ'), (2, KEPT_KEY, 'Texte gardé')])
    app = {'content_db_path': path}
    caplog.set_level('INFO', logger='modules.content.resets')

    await initialize(app)
    first = await read_values(app, 2)
    assert RESET_KEY not in first['values']
    assert first['values'][KEPT_KEY]['value'] == 'Texte gardé'
    assert first['revision'] == 1  # les sites ouverts rechargent
    assert 'Ancien texte du MJ' in caplog.text

    # Une valeur écrite après la remise à zéro survit aux redémarrages.
    async with aiosqlite.connect(path) as db:
        await db.execute('INSERT INTO site_content (guild_id,key,value,revision,updated_by) VALUES (2,?,?,1,1)',
                         (RESET_KEY, 'Nouveau texte du MJ'))
        await db.commit()
    await initialize(app)
    assert (await read_values(app, 2))['values'][RESET_KEY]['value'] == 'Nouveau texte du MJ'


async def test_reset_on_empty_database_is_harmless(tmp_path):
    app = {'content_db_path': str(tmp_path / 'content.db')}
    await initialize(app)
    await initialize(app)
    assert (await read_values(app, 2))['values'] == {}
