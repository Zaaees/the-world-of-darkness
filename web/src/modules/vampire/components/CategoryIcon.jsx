// Icônes des catégories d'actions (maquette vitae v7) : lignée, cicatrice, lune, chaîne, calice, sceau brisé.
const PATHS = {
  clan: <><path d="M12 3v6M12 9l-6 6M12 9l6 6M12 9v12" /><path d="M12 1.5l1.5 1.5L12 4.5 10.5 3Z" /><circle cx="6" cy="16.5" r="1.5" /><circle cx="18" cy="16.5" r="1.5" /></>,
  unique: <><path d="M5 19 19 5M8.5 20.5 20.5 8.5" /><path d="M8 13l3 3M11 10l3 3M14 7l3 3" /></>,
  general: <><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5Z" /><path d="M17 3v3M15.5 4.5h3" /></>,
  social: <><rect x="2.5" y="9" width="9" height="6" rx="3" /><rect x="12.5" y="9" width="9" height="6" rx="3" /><path d="M9 12h6" /></>,
  resonance: <><path d="M6 3h12l-1 6a5 5 0 0 1-10 0Z" /><path d="M12 14v5M8 21h8" /><path d="M7.4 7h9.2" /></>,
  irreversible: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5 10.5 9l3 2.5-2 4L12 20.5" /></>,
};

export default function CategoryIcon({ id }) {
  return (
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {PATHS[id] || PATHS.clan}
    </svg>
  );
}
