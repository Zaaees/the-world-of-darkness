import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, displayText, useSiteContent, openContentEditor } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import { beginOAuthState } from '../../../core/auth/authUtils';
import SceneSubmission from '../components/SceneSubmission';
import { apiFetch } from '../../../core/api';
import { normalizeClan } from '../../../data/bloodActions';
import { BLOOD_STAGES } from '../lib/bloodStages';
import VitaeTab from '../components/VitaeTab';
import React, { useState, useEffect, useCallback } from 'react';
import { Activity, Save, RefreshCw, ArrowLeft, Check, Lock, Pencil } from 'lucide-react';
import DisciplinesTab from '../components/DisciplinesTab';
import LoginPage from './LoginPage';
import SheetMast from '../components/SheetMast';
import CompactMast from '../components/CompactMast';
import SheetTabs from '../components/SheetTabs';

import GhoulsTab from '../components/GhoulsTab';
import BloodBondsSection from '../components/BloodBondsSection';
import RitualsTab from '../components/RitualsTab';
import RulesTab from '../components/RulesTab';
import CharacterSheet from '../components/CharacterSheet';
import NpcPublicPanel from '../components/NpcPublicPanel';
import ClanSelection from './ClanSelectionPage';
import GmDashboard from '../../../core/components/GmDashboard';

import { API_URL, DISCORD_CLIENT_ID, REDIRECT_URI } from '../../../config';
import { useUserRoles } from '../../../core/hooks/useUserRoles';

// --- CONFIGURATION ---
// Imported from config.js to ensure consistency across the application

// --- DISCORD AUTH ---
const getDiscordAuthUrl = () => {
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'token',
    scope: 'identify',
    state: beginOAuthState(),
  });
  return `https://discord.com/api/oauth2/authorize?${params}`;
};



// Composant pour une action
const DEFAULT_CHARACTER = {
  name: "Nouveau Vampire",
  clan: "",
  bloodPotency: 1,
  saturationPoints: 0,
  history: [],
  completedActions: [],
  pendingActions: [],
  cooldowns: {},
  isMutating: false,
  mutationEndsAt: null,
  ghouls: []
};

export default function VampireSheet() {
    useSiteContent();
  const { discordUser, isAuthenticated, isLoading: authLoading, error: authErrorMsg } = useUserRoles();
  const [memberInfo, setMemberInfo] = useState(null);
  const [guildId, setGuildId] = useState(null); // Stocké séparément pour éviter crash si memberInfo null
  const [character, setCharacter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState(null);
  const [error, setError] = useState(null);
  // const [authError, setAuthError] = useState(null); // Replaced by authErrorMsg
  const [submittingAction, setSubmittingAction] = useState(null);
  const [actionToSubmit, setActionToSubmit] = useState(null);
  const [notVampire, setNotVampire] = useState(false);
  const [needsClanSelection, setNeedsClanSelection] = useState(false);
  const [vampireProfile, setVampireProfile] = useState(null);

  const [activeTab, setActiveTab] = useState('character'); // 'sheet', 'disciplines', 'ghouls', 'rituals'
  // Fiche en édition : l'en-tête compact remplace l'en-tête complet (fiche v7, scène édition).
  const [sheetEditing, setSheetEditing] = useState(false);
  const [hasRituals, setHasRituals] = useState(false);
  const [vitaeState, setVitaeState] = useState(null); // { vitae, max_vitae } du bot, null hors personnage joueur
  const [isCainMode, setIsCainMode] = useState(false);

  const [npcCharacter, setNpcCharacter] = useState(null); // PNJ sélectionné en mode GM
  // PNJ tout juste créé depuis le tableau de bord : avis « PNJ créé » au-dessus de sa fiche publique.
  const [npcJustCreated, setNpcJustCreated] = useState(false);
  // Dernier forum_sync renvoyé par l'enregistrement de la fiche privée du PNJ ({ status, at }) : le panneau public
  // garde « Le post du forum a disparu » jusqu'à une republication (le serveur ne retient pas « missing »).
  const [npcForumSync, setNpcForumSync] = useState(null);
  const hasCharacter = Boolean(character);

  // Sync loading state with auth
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated]);

  // Anciennes fonctions fetchDiscordUser et useEffect d'initialisation supprimées (Legacy)
  // Remplacées par useUserRoles

  // GESTION PERSISTANCE PNJ (URL)
  useEffect(() => {
    // Si on a un npc_id dans l'url, on charge le PNJ correspondant
    const checkUrlForNpc = async () => {
      // Attendre que l'utilisateur soit connecté (discordUser) ou au moins que le loading initial soit fini
      // Mais on a besoin du token pour l'API...
      // Si on n'est pas encore connecté, le useEffect d'auth va courir.

      if (!discordUser || loading) return;

      const urlParams = new URLSearchParams(window.location.search);
      const npcId = urlParams.get('npc_id');

      if (npcId && !npcCharacter) {
        console.log("URL NPC ID detected:", npcId);
        // On doit charger ce PNJ
        try {
          const response = await apiFetch(`${API_URL}/api/gm/npcs/${npcId}`, {
            headers: {
              'X-Discord-User-ID': discordUser.id,
              'X-Discord-Guild-ID': guildId?.toString() // On espère que guildId est chargé via loadMemberInfo
            }
          });

          if (response.ok) {
            const data = await response.json();
            if (data.success && data.npc) {
              console.log("NPC loaded from URL:", data.npc.name);
              // Activer le mode GM et charger le PNJ
              setIsCainMode(true);
              setNpcCharacter(data.npc);
              setCharacter({
                ...DEFAULT_CHARACTER,
                ...data.npc,
                bloodPotency: data.npc.blood_potency || data.npc.bloodPotency || 1,
                disciplines: data.npc.disciplines || {},
                rituals: data.npc.rituals || [],
                ghouls: [],
              });
              setActiveTab('character');
            }
          }
        } catch (e) {
          console.error("Error loading NPC from URL:", e);
        }
      }
    };

    checkUrlForNpc();
  }, [discordUser, loading, guildId, npcCharacter]);

  // Charger les données depuis Google Sheets
  const loadCharacter = useCallback(async (resolvedGuildId = guildId, resolvedProfile = vampireProfile, openGmOnMissing = true) => {
    if (!discordUser) return;

    try {
      setError(null);
      // Note: ne PAS reset notVampire/needsClanSelection ici, loadMemberInfo les gère

      const url = `${API_URL}/api/vampire/character`;
      const response = await apiFetch(url, { headers: { 'X-Discord-User-ID': discordUser.id, 'X-Discord-Guild-ID': resolvedGuildId?.toString() } });
      const data = await response.json();

      // A game master can manage NPCs without having a personal Sheets character.
      if (response.ok && data.success && !data.character && resolvedProfile?.is_gm) {
        setCharacter(null);
        setNeedsClanSelection(false);
        setIsCainMode(openGmOnMissing);
        return;
      }

      if (!response.ok || !data.success || !data.character) {
        throw new Error(data.error || siteText("vampire.text.02565"));
      }

      if (data.success && data.character) {
        // Vérifier si l'utilisateur a un personnage vampire complet
        // Note: On ne bloque PAS l'accès ici, le rôle Discord sera vérifié via vampireProfile
        const hasCharacterData = data.character.race === 'vampire' || data.character.clan;

        if (!hasCharacterData) {
          throw new Error(siteText("vampire.text.02565"));
        }

        if (hasCharacterData) {
          // Utiliser le global_name Discord (avec accents) comme fallback au lieu du username brut
          // global_name est disponible directement via OAuth2, pas besoin de l'API server
          const displayName = discordUser.global_name || memberInfo?.display_name || discordUser.username;

          // Si le nom sauvegardé est le username brut (sans accents), le remplacer par le display name
          let characterName = data.character.name || displayName;
          if (characterName === discordUser.username && discordUser.global_name) {
            characterName = discordUser.global_name;
          }

          setCharacter({
            ...DEFAULT_CHARACTER,
            ...data.character,
            name: characterName,
            bloodPotency: Number(data.character.bloodPotency) || 1,
            saturationPoints: Number(data.character.saturationPoints) || 0,
            completedActions: data.character.completedActions || [],
            pendingActions: data.character.pendingActions || [],
            cooldowns: data.character.cooldowns || {},
            ghouls: data.character.ghouls || [],
          });
        }
      }
    } catch (err) {
      console.error('Erreur chargement:', err);
      setError(err.message || siteText("vampire.text.02565"));
    } finally {
      setLoading(false);
    }
  }, [discordUser, memberInfo, guildId, vampireProfile]);

  // Charger les infos du membre sur le serveur et vérifier le profil vampire
  // Retourne true si l'utilisateur a accès et qu'on doit charger le personnage
  const loadMemberInfo = useCallback(async () => {
    if (!discordUser) return false;

    try {
      // D'abord, détecter le serveur de l'utilisateur
      const guildResponse = await apiFetch(`${API_URL}/api/guild`, {
        headers: {
          'X-Discord-User-ID': discordUser.id,
        },
      });

      const guildData = await guildResponse.json();

      if (!guildResponse.ok && guildResponse.status !== 404) throw new Error(guildData.error || siteText("vampire.text.02566"));
      if (!guildData.success) {
        console.error('Erreur détection serveur:', guildData.error);
        setNotVampire(true);
        setLoading(false);
        return false;
      }

      const detectedGuildId = guildData.guild_id;
      setGuildId(detectedGuildId); // Sauvegarder dans le state pour ClanSelection

      // Ensuite, charger les infos du membre sur ce serveur
      const memberResponse = await apiFetch(`${API_URL}/api/member`, {
        headers: {
          'X-Discord-User-ID': discordUser.id,
          'X-Discord-Guild-ID': detectedGuildId.toString(),
        },
      });

      const memberData = await memberResponse.json();

      if (memberData.success) {
        setMemberInfo(memberData);
      } else {
        console.error('Erreur chargement member info:', memberData.error);
      }

      // Charger le profil vampire pour vérifier si l'utilisateur a le rôle mais pas de clan
      try {
        const vampireProfileResponse = await apiFetch(`${API_URL}/api/vampire/profile`, {
          headers: {
            'X-Discord-User-ID': discordUser.id,
            'X-Discord-Guild-ID': detectedGuildId.toString(),
          },
        });

        const vampireProfileData = await vampireProfileResponse.json();
        if (!vampireProfileResponse.ok) throw new Error(vampireProfileData.error || siteText("vampire.text.02567"));

        if (vampireProfileData.success) {
          setVampireProfile(vampireProfileData);

          if (vampireProfileData.is_gm && (!vampireProfileData.has_vampire_role || !vampireProfileData.clan)) {
            setNeedsClanSelection(Boolean(vampireProfileData.has_vampire_role && !vampireProfileData.clan));
            setIsCainMode(true);
            setLoading(false);
            return false;
          }

          // Check for rituals to unlock Grimoire tab
          try {
            const ritualsRes = await apiFetch(`${API_URL}/api/rituals`, {
              headers: {
                'X-Discord-User-ID': discordUser.id,
                'X-Discord-Guild-ID': detectedGuildId.toString()
              }
            });
            if (ritualsRes.ok) {
              const rData = await ritualsRes.json();
              if (rData.success && rData.rituals && rData.rituals.length > 0) {
                setHasRituals(true);
              }
            }
          } catch (e) {
            console.error("Error checking rituals:", e);
          }

          // Si l'utilisateur a le rôle Vampire mais pas de clan, afficher la sélection de clan
          if (vampireProfileData.has_vampire_role && !vampireProfileData.clan) {
            setNeedsClanSelection(true);
            setLoading(false);
            return false; // Ne pas charger le character si on doit sélectionner un clan
          }

          // Si l'utilisateur n'a PAS le rôle Vampire, refuser l'accès
          if (!vampireProfileData.has_vampire_role) {
            setNotVampire(true);
            setLoading(false);
            return false;
          }

          // Utilisateur a le rôle vampire ET un clan → continuer
          return { guildId: detectedGuildId, profile: vampireProfileData };
        } else {
          // Si l'API vampire profile échoue, refuser l'accès par sécurité
          console.error('Échec API vampire profile:', vampireProfileData);
          setNotVampire(true);
          setLoading(false);
          return false;
        }
      } catch (err) {
        console.error('Erreur chargement profil vampire:', err);
        setError(siteText("vampire.text.01557"));
        setLoading(false);
        return false;
      }
    } catch (err) {
      console.error('Erreur chargement member info:', err);
      setError(siteText("vampire.text.01558"));
      setLoading(false);
      return false;
    }
  }, [discordUser]);

  // Charger les infos du membre d'abord, puis le personnage
  useEffect(() => {
    let isActive = true;

    const loadData = async () => {
      if (!discordUser) return;

      try {
        setLoading(true);
        setError(null);
        setNotVampire(false);
        setNeedsClanSelection(false);

        // Charger les infos du membre et vérifier l'accès
        const shouldLoadCharacter = await loadMemberInfo();

        // Si le composant est démonté, arrêter
        if (!isActive) return;

        // Si loadMemberInfo a retourné false, l'accès est refusé ou sélection de clan requise
        // Dans ce cas, ne PAS appeler loadCharacter
        if (shouldLoadCharacter) {
          await loadCharacter(shouldLoadCharacter.guildId, shouldLoadCharacter.profile);
        }

      } catch (err) {
        console.error('Erreur chargement données:', err);
        if (isActive) {
          setError(siteText("vampire.text.01559"));
          setNotVampire(true);
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isActive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discordUser]);

  // Sauvegarder (Google Sheets pour joueurs, API pour PNJ)
  // Note: On exclut les champs gérés par le bot Discord (completedActions, cooldowns, bloodPotency, saturationPoints)
  // pour éviter d'écraser les données lors de la sauvegarde automatique
  const saveCharacter = useCallback(async (charData) => {
    if (!discordUser) return;

    try {
      setSaving(true);
      setError(null);

      // CAS PNJ (NPC)
      if (npcCharacter) {
        // Pour les PNJ, on sauvegarde tout via l'API
        // On fusionne charData avec les infos de base du NPC (id, etc)
        const updateData = {
          ...charData,
          // Mapper les champs spécifiques si nécessaire
          disciplines: charData.disciplines || {},
          rituals: charData.rituals || [],
          blood_potency: charData.bloodPotency || charData.blood_potency || 1,
          image_url: charData.imageUrl || charData.image_url,
        };
        // Les champs de la fiche publique ne partent jamais d'ici : le panneau public
        // en est le seul écrivain (sinon un enregistrement pourrait rétablir d'anciennes valeurs).
        for (const key of ['camp', 'public_text', 'potency_hidden', 'public_post_id']) delete updateData[key];

        const response = await apiFetch(`${API_URL}/api/gm/npcs/${npcCharacter.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Discord-User-ID': discordUser.id,
            'X-Discord-Guild-ID': guildId.toString()
          },
          body: JSON.stringify(updateData)
        });

        const result = await response.json();
        if (result.success) {
          setLastSaved(new Date());
          if (result.forum_sync) setNpcForumSync({ status: result.forum_sync, at: Date.now() });
          // IMPORTANT: Mettre à jour l'ID du post forum s'il a changé (pour éviter les doublons et les boucles infinies)
          if (result.forum_post_id && result.forum_post_id !== npcCharacter?.forum_post_id) {
            setNpcCharacter(prev => ({ ...prev, forum_post_id: result.forum_post_id }));
            setCharacter(prev => ({ ...prev, forum_post_id: result.forum_post_id }));
          }
        } else {
          throw new Error(result.error || siteText("vampire.text.02568"));
        }
        return;
      }

      const response = await apiFetch(`${API_URL}/api/vampire/character`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Discord-User-ID': discordUser.id, 'X-Discord-Guild-ID': guildId.toString() },
        body: JSON.stringify({ ghouls: charData.ghouls || [] })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || siteText("vampire.text.02569"));
      setCharacter(prev => ({ ...prev, ghouls: result.ghouls }));
      if (typeof result.vitae === 'number') setVitaeState(prev => prev ? { ...prev, vitae: result.vitae } : prev);
      setLastSaved(new Date());
      return result;
    } catch (err) {
      console.error('Erreur sauvegarde:', err);
      setError(err.message || siteText("vampire.text.02569"));
      throw err;
    } finally {
      setSaving(false);
    }
  }, [discordUser, npcCharacter, guildId]); // Ajouter npcCharacter et guildId aux dépendances

  // Vitae (SQLite du bot) : lue à chaque changement d'onglet (l'entretien s'y applique) ; l'instrument Soif / Vitae
  // de l'en-tête la montre sur tous les onglets du personnage joueur.
  useEffect(() => {
    if (!discordUser || !guildId || npcCharacter || isCainMode) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await apiFetch(`${API_URL}/api/vampire/vitae`, {
          headers: { 'X-Discord-User-ID': discordUser.id, 'X-Discord-Guild-ID': guildId.toString() },
        });
        const data = await response.json();
        if (!cancelled && response.ok && data.success) setVitaeState({ vitae: data.vitae, max_vitae: data.max_vitae });
      } catch (err) {
        console.error('Erreur lecture Vitae:', err);
      }
    })();
    return () => { cancelled = true; };
  }, [discordUser, guildId, npcCharacter, isCainMode, activeTab]);

  // Activer un pouvoir : le serveur prélève son coût, la réserve affichée suit.
  const usePower = useCallback(async (power) => {
    const response = await apiFetch(`${API_URL}/api/vampire/vitae`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Discord-User-ID': discordUser.id, 'X-Discord-Guild-ID': guildId.toString() },
      body: JSON.stringify({ powerId: power.id }),
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.error || siteText("vampire.text.02982", { v0: '?', v1: '?' }));
    setVitaeState({ vitae: data.vitae, max_vitae: data.max_vitae });
    return data;
  }, [discordUser, guildId]);

  // Rafraîchissement automatique toutes les 30 secondes pour détecter les validations MJ
  useEffect(() => {
    // Ne pas démarrer le rafraîchissement si l'utilisateur n'est pas connecté
    if (!discordUser || !guildId || !hasCharacter || npcCharacter || isCainMode) return;
    let cancelled = false;
    const refreshInterval = setInterval(async () => {
      // Ne pas rafraîchir en mode PNJ (pas de Google Sheets)
      if (npcCharacter) return;

      try {
        const url = `${API_URL}/api/vampire/character`;
        const response = await apiFetch(url, { headers: { 'X-Discord-User-ID': discordUser.id, 'X-Discord-Guild-ID': guildId?.toString() } });
        const data = await response.json();

        if (!cancelled && data.success && data.character) {
          // Mettre à jour seulement si les données importantes ont changé
          setCharacter(prev => {
            if (!prev) return prev; // Ne pas mettre à jour si character est null
            const newBP = Number(data.character.bloodPotency) || 1;
            const newSat = Number(data.character.saturationPoints) || 0;
            const newCompleted = data.character.completedActions || [];
            const newPending = data.character.pendingActions || [];

            // Vérifier si quelque chose a changé
            if (prev.bloodPotency !== newBP ||
              prev.saturationPoints !== newSat ||
              JSON.stringify(prev.completedActions) !== JSON.stringify(newCompleted) ||
              JSON.stringify(prev.pendingActions) !== JSON.stringify(newPending)) {
              return {
                ...prev,
                bloodPotency: newBP,
                saturationPoints: newSat,
                completedActions: newCompleted,
                pendingActions: newPending,
                cooldowns: data.character.cooldowns || prev.cooldowns,
                clan: data.character.clan || prev.clan,
              };
            }
            return prev;
          });
        }
      } catch (err) {
        console.error('Erreur rafraîchissement auto:', err);
      }
    }, 10000); // 10 secondes - rafraîchissement rapide pour détecter les validations

    return () => { cancelled = true; clearInterval(refreshInterval); };
  }, [discordUser, guildId, hasCharacter, npcCharacter, isCainMode]);

  const handleLogin = () => {
    window.location.href = getDiscordAuthUrl();
  };

  const handleLogout = () => {
    localStorage.removeItem('discord_token');
    localStorage.removeItem('discord_token_expires_at');
    // setDiscordUser(null); // Géré par reload
    // setCharacter(null);
    window.location.reload();
  };

  // Soumettre une action pour validation
  const handleSubmitAction = async (action, sceneContext) => {
    if (!character || !discordUser || submittingAction) return;
    if (character.bloodPotency >= 5) return;

    setSubmittingAction(action.id);

    try {
      const response = await apiFetch(`${API_URL}/api/vampire/actions`, {
        method: 'POST', headers: {'Content-Type':'application/json', 'X-Discord-User-ID':discordUser.id, 'X-Discord-Guild-ID':guildId.toString()},
        body: JSON.stringify({actionId:action.id, ...sceneContext})
      });
      const result = await response.json();

      if (result.success) {
        // Ajouter à la liste des actions en attente
        setCharacter(prev => ({
          ...prev,
          pendingActions: [...(prev.pendingActions || []), action.id],
          history: [...(prev.history || []), {
            text: `Action soumise: ${displayText('vampire', action.name)}`,
            impact: action.points,
            date: new Date().toISOString(),
            type: 'pending'
          }]
        }));
      } else {
        throw new Error(result.error || siteText("vampire.text.02570"));
      }
    } catch (err) {
      console.error('Erreur soumission action:', err);
      setError(err.message || siteText("vampire.text.02571"));
      throw err;
    } finally {
      setSubmittingAction(null);
    }
  };

  // Page de login si pas connecté
  if (!discordUser && !loading) {
    return <LoginPage onLogin={handleLogin} error={authErrorMsg} />;
  }

  // Afficher une erreur si le chargement a échoué
  if (error && !loading && !character && !isCainMode) {
    return (
      <div className="min-h-screen bg-[#0c0a09] flex flex-col items-center justify-center p-6 text-center">
        <div className="text-red-600 mb-4">
          <Activity size={48} className="mx-auto mb-2" />
          <h2 className="text-xl font-serif"><SiteText contentKey="vampire.text.01572" /></h2>
        </div>
        <p className="text-stone-400 mb-6"><CatalogText scope={"vampire"} value={error} /></p>
        <button
          onClick={() => window.location.reload()}
          className="bg-stone-800 hover:bg-stone-700 text-stone-300 px-6 py-2 rounded transition-colors"
        ><SiteText contentKey="vampire.text.01573" /></button>
      </div>
    );
  }

  // Page si l'utilisateur n'est pas un vampire (et pas besoin de sélection de clan)
  if (notVampire && !loading && !needsClanSelection) {
    return (
      <div className="min-h-screen bg-[#0c0a09] flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full text-center">
          <div className="text-6xl mb-6">🚫</div>
          <h1 className="text-2xl font-serif text-red-600 mb-4"><SiteText contentKey="vampire.text.01574" /></h1>
          <p className="text-stone-400 mb-8"><SiteText contentKey="vampire.text.01575" /></p>
          <button
            onClick={handleLogout}
            className="bg-stone-800 hover:bg-stone-700 text-stone-300 px-6 py-2 rounded transition-colors"
          ><SiteText contentKey="vampire.text.01576" /></button>
        </div>
      </div>
    );
  }

  if (loading || (!character && !needsClanSelection && !isCainMode && !vampireProfile?.is_gm)) {
    return (
      <div className="bg-[#0c0a09] min-h-screen flex items-center justify-center text-red-900 font-serif animate-pulse"><SiteText contentKey="vampire.text.01577" /></div>
    );
  }

  // FALLBACK CHARACTER pour le mode Caïn ou l'affichage de l'en-tête pendant la sélection
  // Si un PNJ est sélectionné, on utilise ses données
  const displayCharacter = npcCharacter ? {
    ...DEFAULT_CHARACTER,
    ...npcCharacter,
    // Adapter les champs PNJ aux champs attendus par l'UI
    completedActions: [], // Pas d'actions pour les PNJ pour l'instant
    pendingActions: [],
    cooldowns: {},
    isMutating: false
  } : (character || {
    ...DEFAULT_CHARACTER,
    name: discordUser?.global_name || discordUser?.username || "Nouveau Vampire"
  });

  // Utiliser une variable différente pour éviter de modifier la ref safeCharacter partout si on veut isoler
  const activeChar = character || displayCharacter; // Priorité au state local (modifié)


  // Protection contre les crashs si BP > 5 (ex: Caïn)
  const effectiveBP = Math.min(activeChar.bloodPotency || 1, 5);
  const currentStage = BLOOD_STAGES[effectiveBP] || BLOOD_STAGES[1];

  // Utiliser le nom Discord avec accents (global_name) au lieu du username brut
  const displayName = discordUser.global_name || memberInfo?.display_name || discordUser.username;
  const avatarUrl = memberInfo?.avatar_url || (discordUser.avatar
    ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
    : `https://cdn.discordapp.com/embed/avatars/${parseInt(discordUser.discriminator || '0') % 5}.png`);

  // La Vitae du bot est celle du joueur connecté : jamais montrée ni dépensée sur un PNJ ou en mode Caïn.
  const playerVitae = !npcCharacter && !isCainMode ? vitaeState : null;
  const showBonds = Boolean(guildId) && !npcCharacter && !isCainMode;

  // En-tête : joueur (instrument Soif / Vitae), tableau de bord MJ ou PNJ ouvert.
  const mastMode = npcCharacter ? 'npc' : isCainMode ? 'gm' : 'player';
  const mastProps = {
    rulesActive: activeTab === 'rules',
    onRules: () => setActiveTab(activeTab === 'rules' ? 'character' : 'rules'),
    onLogout: handleLogout,
    ...(mastMode === 'gm' ? { name: siteText("vampire.text.00009") }
      : mastMode === 'npc' ? {
        name: activeChar.name, clan: activeChar.clan, potency: activeChar.bloodPotency,
        avatarUrl: activeChar.image_url || null, avatarAlt: activeChar.name,
      } : {
        name: activeChar.name, clan: activeChar.clan, potency: activeChar.bloodPotency, stage: currentStage.rank,
        player: memberInfo?.display_name, avatarUrl, avatarAlt: displayName,
        vitae: playerVitae ? playerVitae.vitae : null, max: playerVitae ? playerVitae.max_vitae : null,
      }),
  };

  // PNJ ouvert : repère « MJ » sans action (une seule sortie, « Retour à la liste ») ; sinon bouton du mode Caïn.
  const gmToggle = vampireProfile?.is_gm && npcCharacter ? (
    <span className="mjbadge" role="img" aria-label={siteText("vampire.text.01587")} title={siteText("vampire.text.01587")}>
      <span className="mj-dot" aria-hidden="true" /><span aria-hidden="true">{siteText("vampire.text.01589")}</span>
    </span>
  ) : vampireProfile?.is_gm ? (
    <button
      type="button"
      onClick={() => {
        // Nettoyer l'URL dans tous les cas pour éviter de réouvrir le PNJ au reload
        const url = new URL(window.location);
        if (url.searchParams.has('npc_id')) {
          url.searchParams.delete('npc_id');
          window.history.pushState({}, '', url);
        }

        const newMode = npcCharacter ? true : !isCainMode;
        setIsCainMode(newMode);
        setActiveTab('character');
        if (!newMode) {
          setNpcCharacter(null);
          setCharacter(null);
          setError(null);
          const selectClan = Boolean(vampireProfile?.has_vampire_role && !vampireProfile?.clan);
          setNeedsClanSelection(selectClan);
          if (!selectClan && vampireProfile?.has_vampire_role) {
            setLoading(true);
            loadCharacter(guildId, vampireProfile, false);
          }
        } else {
          // On passe en mode Caïn, on vide le character pour afficher le dashboard
          setCharacter(null);
          setNpcCharacter(null);
        }
      }}
      className={`btn btn--outline btn--mj${isCainMode ? ' is-on' : ''}`}
      aria-pressed={isCainMode}
      title={siteText("vampire.text.01587")}
    >
      <span className="mj-dot" aria-hidden="true" />
      <span>{siteText("vampire.text.01589")}</span>
    </button>
  ) : null;

  return (
    <div className="min-h-screen text-stone-300 selection:bg-red-900/50">

      {/* EN-TÊTE : fiche complète sur l'onglet Fiche du joueur, compact et collant ailleurs (socle §15 à §17),
          y compris pendant le choix du clan et l'Étreinte (liens v5, scènes 5 et 6).
          Toujours visible pour permettre l'accès au bouton MJ. */}
      {mastMode === 'player' && activeTab === 'character' && !sheetEditing && !needsClanSelection ? (
        <SheetMast {...mastProps}>{gmToggle}</SheetMast>
      ) : (
        <CompactMast {...mastProps} mode={mastMode}>{gmToggle}</CompactMast>
      )}

      {/* CONTENU PRINCIPAL */}

      {/* 1. DASHBOARD MJ */}
      {isCainMode && !npcCharacter && activeTab !== 'rules' ? (
        <GmDashboard
          discordUser={discordUser}
          guildId={guildId}
          onSelectNpc={(npc, options) => {
            setNpcCharacter(npc);
            setNpcJustCreated(Boolean(options?.created));
            setNpcForumSync(null);
            // Mettre à jour l'URL pour la persistance
            const url = new URL(window.location);
            url.searchParams.set('npc_id', npc.id);
            window.history.pushState({}, '', url);

            // Préparer le character state avec les données du PNJ pour l'édition
            setCharacter({
              ...DEFAULT_CHARACTER,
              ...npc,
              // S'assurer que les objets complexes sont initialisés
              // Fix crucial: mapper les champs snake_case (DB) vers camelCase (Frontend)
              bloodPotency: npc.blood_potency || npc.bloodPotency || 1,
              disciplines: npc.disciplines || {},
              rituals: npc.rituals || [],
              ghouls: [], // Pas de goules pour les PNJ pour l'instant
            });
            setActiveTab('character');
          }}
        />
      ) : needsClanSelection && !isCainMode && activeTab !== 'rules' ? (
        <div className="w-full">
          <ClanSelection
            userId={discordUser.id}
            guildId={guildId}
            onClanSelected={async (clan) => {
              const updatedProfile = { ...vampireProfile, clan };
              setVampireProfile(updatedProfile);
              setNeedsClanSelection(false);
              setLoading(true);
              await loadCharacter(guildId, updatedProfile, false);
              setActiveTab('character');
            }}
          />
        </div>
      ) : !character && !isCainMode && activeTab !== 'rules' ? (
        <main className="max-w-2xl mx-auto px-6 py-12 text-center">
          <h1 className="text-xl font-serif text-stone-200">Aucun personnage personnel disponible</h1>
          <p className="mt-4 text-stone-400">
            {vampireProfile?.has_vampire_role
              ? 'Votre clan est défini, mais votre fiche est introuvable. Vous pouvez accéder à vos personnages dans le mode MJ.'
              : 'Le rôle Vampire est nécessaire pour créer un personnage personnel et choisir un clan. Vos personnages restent accessibles dans le mode MJ.'}
          </p>
          <button type="button" onClick={() => setIsCainMode(true)} className="mt-6 px-4 py-2 border border-red-900 rounded">Ouvrir le mode MJ</button>
        </main>
      ) : (
        <>
          {/* PNJ OUVERT (cain v3) : une seule sortie, puis la fiche publique (ce que voient les joueurs), puis la fiche privée */}
          {npcCharacter && (
            <div className="cain cain--npc">
              <div className="npcbar">
                <div className="npcbar__in">
                  <button
                    type="button"
                    onClick={() => {
                      setNpcCharacter(null);
                      setCharacter(null);
                      setNpcJustCreated(false);
                      setNpcForumSync(null);
                      setIsCainMode(true); // Assurer le retour au dashboard

                      // Nettoyer l'URL
                      const url = new URL(window.location);
                      url.searchParams.delete('npc_id');
                      window.history.pushState({}, '', url);
                    }}
                    className="btn btn--link btn--back"
                  >
                    <ArrowLeft className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01590" /></button>
                </div>
              </div>

              {/* FICHE PUBLIQUE DU PNJ (forum commun) */}
              {npcCharacter.id !== 'cain_legendary' && (
                <div className="content content--pub">
                  {npcJustCreated && (
                    <div className="notice" role="status"><Check className="ic" aria-hidden="true" /><p><SiteText contentKey="vampire.text.03142" /></p></div>
                  )}
                  <NpcPublicPanel
                    key={npcCharacter.id}
                    npc={npcCharacter}
                    discordUser={discordUser}
                    guildId={guildId}
                    forumSync={npcForumSync}
                    // Fusion pour l'affichage ; l'enregistrement de la fiche n'envoie jamais ces champs.
                    onUpdated={fields => {
                      setNpcCharacter(prev => ({ ...prev, ...fields }));
                      setCharacter(prev => ({ ...prev, ...fields }));
                    }}
                  />
                </div>
              )}

              <div className="private-head">
                <div className="private-head__in">
                  <p className="private-head__t"><Lock className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01591" /></p>
                </div>
              </div>
            </div>
          )}

          {/* NAVIGATION PAR ONGLETS - Masquer si on est en sélection de clan */}
          {!needsClanSelection && (
            <SheetTabs
              active={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'character', label: <SiteText contentKey="vampire.text.01592" /> },
                { id: 'sheet', label: <SiteText contentKey="vampire.text.01593" /> },
                { id: 'disciplines', label: <SiteText contentKey="vampire.text.01594" /> },
                ...((['tremere', 'giovanni', 'banu_haqim'].includes(normalizeClan(activeChar.clan || '')) || activeChar.disciplines?.thaumaturgy || activeChar.disciplines?.necromancy || hasRituals || isCainMode)
                  ? [{ id: 'rituals', label: <SiteText contentKey="vampire.text.01595" /> }] : []),
                { id: 'ghouls', label: <SiteText contentKey="vampire.text.01596" /> },
              ]}
            />
          )}

          <main data-active-tab={activeTab} className="vp-content">

            {actionToSubmit && <SceneSubmission action={actionToSubmit} onClose={() => setActionToSubmit(null)} onSubmit={context => handleSubmitAction(actionToSubmit, context)} />}
            {/* ONGLET RÈGLEMENT */}
            {activeTab === 'rules' && (
              <RulesTab setActiveTab={setActiveTab} />
            )}

            {/* ONGLET VITALITÉ (Bio) */}
            {activeTab === 'character' && (
              <CharacterSheet
                key={npcCharacter?.id || discordUser.id}
                draftId={npcCharacter?.id || `${guildId}:${discordUser.id}`}
                onEditingChange={setSheetEditing}
                userId={discordUser.id}
                guildId={guildId}
                // Passer les données du PNJ si on est en mode édition PNJ
                // On fusionne activeChar avec le contenu de sheet_data pour que CharacterSheet ait accès à history (texte), age, etc.
                initialData={npcCharacter ? {
                  ...activeChar,
                  ...(activeChar.sheet_data || {})
                } : null}

                // Gérer la sauvegarde différemment pour les PNJ
                onSave={npcCharacter ? async (formData) => {
                  // Séparer les champs top-level (name, image) des champs de fiche (texte)
                  const { name, image_url, ...sheetFields } = formData;

                  const updatedChar = {
                    ...activeChar,
                    name,
                    image_url,
                    sheet_data: sheetFields
                  };

                  await saveCharacter(updatedChar);
                  setCharacter(updatedChar);
                  setNpcCharacter(prev => ({ ...prev, name, image_url, sheet_data: sheetFields }));
                } : null}

                onUpdate={(updates) => {
                  setCharacter(prev => ({ ...prev, ...updates }));
                }}
              />
            )}

            {/* ONGLET VITAE */}
            {activeTab === 'sheet' && (
              <VitaeTab character={activeChar} isNpc={Boolean(npcCharacter)} submittingAction={submittingAction} onSubmitAction={setActionToSubmit} />
            )}

            {/* ONGLET DISCIPLINES */}
            {activeTab === 'disciplines' && (
              <DisciplinesTab
                clan={activeChar.clan}
                bloodPotency={isCainMode && !npcCharacter ? 5 : activeChar.bloodPotency}
                isCainMode={npcCharacter?.id === 'cain_legendary'}
                vitae={playerVitae ? playerVitae.vitae : null}
                maxVitae={playerVitae ? playerVitae.max_vitae : null}
                onUsePower={playerVitae ? usePower : null}
              />
            )}

            {/* ONGLET RITUELS */}
            {activeTab === 'rituals' && (
              <RitualsTab
                userId={discordUser.id}
                guildId={guildId}
                clan={activeChar.clan}
                isCainMode={npcCharacter?.id === 'cain_legendary'}
                isGm={Boolean(vampireProfile?.is_gm)}
                character={activeChar} // Passer le character pour que le composant puisse vérifier les rituels
              />
            )}

            {/* ONGLET GOULES & LIENS : registre et liens de sang côte à côte (liens v5) */}
            {activeTab === 'ghouls' && (
              <div className="liens">
                <div className="band band--corridor" aria-hidden="true" />
                <div className="content liens__content">
                  {showBonds && (
                    <nav className="jumpl" aria-label={siteText("vampire.text.01596")}>
                      <a href="#reg-title"><SiteText contentKey="vampire.text.01279" /></a>
                      <a href="#bonds-title"><SiteText contentKey="vampire.bonds.title" /></a>
                    </nav>
                  )}
                  <div className={showBonds ? 'liens__grid' : 'liens__solo'}>
                    <GhoulsTab
                      ghouls={activeChar.ghouls || []}
                      clan={activeChar.clan}
                      bloodPotency={activeChar.bloodPotency}
                      vitae={playerVitae ? playerVitae.vitae : null}
                      maxVitae={playerVitae ? playerVitae.max_vitae : null}
                      onUpdateGhouls={(updatedGhouls) => {
                        const updated = { ...activeChar, ghouls: updatedGhouls };
                        setCharacter(updated);
                        return saveCharacter(updated);
                      }}
                    />
                    {showBonds && (
                      <BloodBondsSection discordUserId={discordUser.id} guildId={guildId.toString()}
                        vitae={playerVitae ? playerVitae.vitae : null} maxVitae={playerVitae ? playerVitae.max_vitae : null} />
                    )}
                  </div>
                </div>
              </div>
            )}

          </main>

          {/* PNJ OUVERT : « Éditer les textes du site » au pied, comme sur la liste (cain v3, scène 5) */}
          {npcCharacter && (
            <div className="cain">
              <div className="sitetools">
                <div className="sitetools__in">
                  <button type="button" className="btn btn--link btn--edit" onClick={() => openContentEditor()}>
                    <Pencil className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.00011" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )
      }
      {/* PIED DE PAGE : état de la connexion et des sauvegardes (socle .status) */}
      <footer className={`status${error ? ' status--error' : ''}`}>
        <p role="status">
          {saving ? (
            <>
              <RefreshCw className="ic animate-spin" aria-hidden="true" /><SiteText contentKey="vampire.text.01578" /></>
          ) : error ? (
            <>
              {displayText("vampire", error)}
              <button type="button" onClick={() => window.location.reload()} className="btn btn--link status__retry"><SiteText contentKey="vampire.text.01573" /></button>
            </>
          ) : lastSaved ? (
            <>
              <Save className="ic" aria-hidden="true" /><SiteText contentKey="vampire.text.01579" />{lastSaved.toLocaleTimeString()}
            </>
          ) : (
            siteText("vampire.text.01580")
          )}
        </p>
      </footer>
    </div >
  );
}
