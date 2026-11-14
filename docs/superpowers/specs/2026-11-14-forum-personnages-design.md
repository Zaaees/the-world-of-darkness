# Forum des personnages — conception

Date : 2026-11-14. Module : Vampire. Statut : conception validée en séance avec l'utilisateur, à relire sous cette forme écrite.

## Objectif

Aujourd'hui, les fiches des PJ sont postées dans le forum Tabulae avec le clan en tag, et les fiches des PNJ dans un forum réservé aux MJ (`tabulae-mj`). Rien n'enregistre le camp d'un personnage, et les joueurs ne voient aucun PNJ.

Ce chantier réunit PJ et PNJ dans **un seul forum public**, classé par tags : le camp, PJ ou PNJ, et la Puissance du Sang. Les PNJ y apparaissent sous une version publique, sans leurs secrets.

Rappels du serveur : RP écrit sans dés, Puissance du Sang de 1 à 5 pour les joueurs, PvP autorisé, jeu politique entre le Prince et les Anarchs.

## Décisions

| Sujet | Décision |
|---|---|
| Forum | **Un seul forum** pour PJ et PNJ : Tabulae (`FORUM_CHANNEL_ID`), que l'utilisateur renomme à sa guise. Les fiches existantes y restent. |
| Camp | Trois valeurs : **Camarilla, Anarch, Neutre**. C'est un tag, pas un forum : changer de camp ne recrée pas la fiche. |
| Qui fixe le camp | **Un MJ seulement**, pour les PJ comme pour les PNJ. Un personnage sans camp attribué n'a pas de tag de camp. |
| Rang | Le rang affiché est la **Puissance du Sang**. |
| Puissance d'un PJ | Toujours affichée, mise à jour par le bot. |
| Puissance d'un PNJ | **Cachée par défaut.** Un MJ la révèle (le tag apparaît) et peut la recacher. |
| Clan | Il sort des tags (limite Discord : 20 tags par forum, 5 par post) et passe en **emoji dans le titre** : « 🐀 Larsen ». |
| Fiche publique d'un PNJ | Nom, image, tags, et un **texte public écrit par le MJ**. Ni disciplines, ni histoire, ni descriptions mentales. |
| Fiche complète d'un PNJ | Elle reste publiée dans `tabulae-mj`, comme aujourd'hui. |
| Changement de clan | Un changement de clan est un nouveau personnage : le camp du PJ est effacé. |
| Werewolf | Hors périmètre. Son forum et son code ne changent pas. |

## Tags du forum

Onze tags fixes, créés par le bot s'ils manquent :

| Famille | Tags | Règle |
|---|---|---|
| Camp | `Camarilla`, `Anarch`, `Neutre` | zéro ou un par fiche |
| Nature | `PJ`, `PNJ` | exactement un |
| Rang | `Puissance 1` à `Puissance 5`, `Puissance 6+` | zéro ou un |

Une fiche porte donc trois tags au plus. `Puissance 6+` ne sert qu'aux PNJ dont le rang dépasse l'échelle des joueurs (le formulaire MJ accepte jusqu'à 10).

Les tags de clan que le bot a créés dans Tabulae ne sont plus appliqués. Le bot ne les supprime pas : l'utilisateur les retire lui-même dans les réglages du forum. Si le forum n'a plus de place pour les onze tags, la publication échoue avec un message clair dans les logs, sans bloquer l'enregistrement de la fiche.

## Titre d'une fiche

`<emoji du clan> <nom>`. Table des emojis dans `data/clan_emojis.py`, proposée ci-dessous et **à valider** (seul 🐀 est déjà utilisé, pour le post Nosferatu de Gentes) :

| Clan | Emoji | Clan | Emoji |
|---|---|---|---|
| Brujah | ✊ | Giovanni | ⚰️ |
| Gangrel | 🐾 | Assamites | 🗡️ |
| Malkavien | 🌙 | Gargouilles | 🗿 |
| Nosferatu | 🐀 | Samedi | 🎩 |
| Toreador | 🌹 | Filles de la Cacophonie | 🎶 |
| Tremere | 🔮 | Baali | 🔥 |
| Ventrue | ⚜️ | Salubri | 👁️ |
| Lasombra | 🌑 | Caïn | 🩸 |
| Tzimisce | 🦴 | Sans clan | aucun |
| Ravnos | 🎲 | | |
| Disciples de Set | 🐍 | | |

## Données

SQLite uniquement, colonnes ajoutées au démarrage par migration `ALTER TABLE`, sans toucher Google Sheets ni l'Apps Script.

**`character_sheets`** (PJ)

| Colonne | Rôle |
|---|---|
| `camp` | `camarilla`, `anarch`, `neutre` ou nul. Jamais écrite par la sauvegarde du joueur : `save_character_sheet` ne la touche pas, et l'API joueur l'ignore si elle est envoyée. |

**`npcs`** (PNJ)

| Colonne | Rôle |
|---|---|
| `camp` | mêmes valeurs que pour un PJ |
| `public_text` | texte public écrit par le MJ, 1 900 caractères au plus |
| `potency_hidden` | 1 par défaut ; 0 quand le MJ révèle la Puissance |
| `public_post_id` | ID du post dans le forum commun ; nul tant que le PNJ n'y est pas publié |

`status` et `forum_post_id` gardent leur sens actuel : la publication de la fiche complète dans `tabulae-mj`.

## Règles appliquées par le code

**Calcul des tags.** Une fonction pure renvoie les noms de tags d'une fiche à partir de sa nature, de son camp, de sa Puissance et de `potency_hidden`. Un PJ a toujours son tag de Puissance. Un PNJ ne l'a que si `potency_hidden` vaut 0.

**Fiche d'un PJ.** À chaque enregistrement de la fiche, le bot crée ou met à jour le post : titre avec emoji, tags calculés, contenu inchangé. Les posts existants prennent leur nouveau titre et leurs nouveaux tags à la première mise à jour.

**Mise à jour des tags sans réécrire la fiche.** Une opération légère ne modifie que le titre et les tags d'un post existant. Elle est appelée :
- quand un MJ change le camp d'un PJ ;
- quand la Puissance d'un PJ change (validation d'une action de sang qui fait monter le rang, commande MJ de réglage du rang) ;
- quand un MJ change le camp d'un PNJ publié, ou révèle ou cache sa Puissance.

Une correction du rang venue de la synchronisation Google Sheets ne déclenche rien sur Discord : le tag est rattrapé à la mise à jour suivante de la fiche.

**Publication publique d'un PNJ.** Action explicite du MJ. Elle exige un texte public non vide. Le post contient l'image en premier message, puis le texte public. Une modification du nom, de l'image, du clan ou du texte public d'un PNJ déjà publié met son post à jour. Le MJ peut retirer la publication : le post est supprimé et `public_post_id` remis à nul.

**Suppression d'un PNJ.** Les deux posts sont supprimés (forum MJ et forum commun).

**Changement de clan d'un PJ.** Le camp est effacé, à côté des nettoyages existants.

**Pannes Discord.** Comme aujourd'hui : l'enregistrement en base réussit, la publication est signalée « à reprendre », et rien n'est perdu.

## Site (CAIN, `GmDashboard`)

- **Nouvel onglet « Personnages »**, composant `CampsAdmin.jsx` : liste des vampires joueurs du serveur (nom, clan, Puissance), avec un sélecteur de camp par ligne (Aucun, Camarilla, Anarch, Neutre). Le changement est enregistré aussitôt.
- **Édition d'un PNJ** (la fiche d'un PNJ s'ouvre dans `SheetPage.jsx`) : nouveau composant `NpcPublicPanel.jsx`, affiché seulement en mode PNJ. Il contient le sélecteur de camp, la zone « Texte public » avec compteur, la case « Puissance cachée », et les boutons « Publier dans le forum » et « Retirer du forum ». L'état publié est visible dans la liste des PNJ.

Conventions du site : TailwindCSS seulement, un composant par fichier, textes dans le registre CAIN, IDs Discord en chaînes, affichage mobile vérifié.

Côté joueur, rien ne change dans le formulaire de fiche : le camp n'y est ni affiché ni modifiable.

## API

| Route | Accès | Rôle |
|---|---|---|
| `GET /api/gm/characters` | MJ Vampire ou Fondateur | vampires joueurs du serveur : ID, nom, clan, Puissance, camp |
| `PUT /api/gm/characters/{user_id}/camp` | MJ | fixe ou efface le camp d'un PJ, puis met à jour les tags de son post |
| `PUT /api/gm/npcs/{npc_id}` (existante) | MJ | accepte en plus `camp`, `public_text`, `potency_hidden` |
| `POST /api/gm/npcs/{npc_id}/public` | MJ | publie ou met à jour le PNJ dans le forum commun |
| `DELETE /api/gm/npcs/{npc_id}/public` | MJ | retire le PNJ du forum commun |

Rôle vérifié côté serveur à chaque appel. Une valeur de camp inconnue est refusée (400). Un personnage ou un PNJ d'un autre serveur est introuvable (404).

## Découpage du code

| Fichier | Rôle |
|---|---|
| `data/clan_emojis.py` | table clan → emoji |
| `utils/character_forum.py` | noms des tags, calcul des tags et du titre, création des tags manquants, mise à jour légère d'un post, publication publique d'un PNJ |
| `utils/sheet_manager.py` | `process_discord_sheet_update` utilise le titre et les tags calculés ; le tag de clan disparaît du forum commun |
| `utils/database.py` | migrations de colonnes, lecture et écriture du camp, champs PNJ autorisés |
| `api_server.py` | champs PNJ supplémentaires, routes de publication publique |
| `modules/vampire/api.py` | routes MJ des personnages |
| `web/src/core/components/CampsAdmin.jsx` | onglet CAIN des camps |
| `web/src/core/components/GmDashboard.jsx` | branchement de l'onglet |
| `web/src/modules/vampire/components/NpcPublicPanel.jsx` | camp, texte public, Puissance cachée, publication d'un PNJ |
| `web/src/modules/vampire/pages/SheetPage.jsx` | affichage du panneau en mode PNJ |

La publication dans `tabulae-mj` (`publish_npc_to_discord`) reste telle quelle, tag de clan compris : ce forum n'a pas d'autres tags.

## Tests

- **pytest** `tests/test_character_forum.py`, bases temporaires et objets Discord simulés : calcul des tags (PJ avec et sans camp, PNJ caché, PNJ révélé, rang au-dessus de 5) ; titre avec et sans emoji ; le joueur ne peut pas écrire son camp ; routes MJ (refus non-MJ, camp invalide, autre serveur) ; publication publique refusée sans texte ; retrait ; effacement du camp au changement de clan.
- **vitest** : `CampsAdmin` (liste, changement de camp, erreur), `NpcPublicPanel` (champs, publication, retrait).
- **Vérification** : `cd web && npm run lint` ; `pytest tests --ignore=tests/modules/werewolf` ; affichage mobile de l'onglet.

## Hors périmètre

- Les titres de la société vampirique (Prince, Primogène, Baron) et l'origine sur l'île (Natif, premier piégé) : pas de tags pour l'instant.
- Le forum Personae : vide et inconnu du bot, l'utilisateur le supprime lui-même.
- Une republication en masse des fiches existantes : elles se mettent à jour quand le MJ leur attribue un camp ou quand le joueur enregistre sa fiche.
