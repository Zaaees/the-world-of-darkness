import CatalogText from '../../../core/content/CatalogText';
import { useSiteContent } from '../../../core/content/store';
// site-content: migrated
import SiteText from '../../../core/content/SiteText';
import React, { useId, useState } from 'react';
import { ChevronDown, BookOpen } from 'lucide-react';
import starterPackData from '../../../assets/starter_pack_data.json';
import { resolveClanId } from '../../../data/clanDescriptions';

// Réponses de « L'Éveil de votre Sang » (fiche v7).
// variant="accordion" (lecture) : accordéon en ligne du socle, fermé par défaut, après l'Histoire ;
// variant="list" (édition) : la seule liste questions / réponses, posée dans la colonne de l'Histoire.
export default function StarterPackDisplay({ answers, clanId, variant = 'accordion' }) {
    useSiteContent();
    const [isOpen, setIsOpen] = useState(false);
    const panelId = useId();

    if (!answers || (!answers.q1 && !answers.q2 && !answers.q3)) {
        return null;
    }

    // Stored canonical keys (setite, banu_haqim…) map back to the site's clan ids (setites, assamites…).
    const normalizedClanId = resolveClanId(clanId);

    const clanQuestions = answers.questions || starterPackData.vampire.clans[normalizedClanId] || [];
    const q1 = clanQuestions[0] || "Décrivez votre première nuit en tant que Damné.";
    const q2 = clanQuestions[1] || "Comment percevez-vous la Bête qui sommeille en vous ?";
    const q3 = clanQuestions[2] || "Quel lien vous unit encore à l'humanité, si tant est qu'il en reste un ?";

    const list = (
        <dl className="qa">
            {[[q1, answers.q1], [q2, answers.q2], [q3, answers.q3]].filter(([, answer]) => answer).map(([question, answer], i) => (
                <div key={i}>
                    <dt><CatalogText scope={"vampire"} value={question} /></dt>
                    <dd className="whitespace-pre-line">{answer}</dd>
                </div>
            ))}
        </dl>
    );

    if (variant === 'list') return list;

    return (
        <section className="awakening">
            <button
                type="button"
                className="accordion"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setIsOpen(!isOpen)}
            >
                <BookOpen className="ic" aria-hidden="true" />
                <SiteText contentKey="vampire.text.01477" />
                <ChevronDown className="ic chev" aria-hidden="true" />
            </button>
            {isOpen && <div id={panelId}>{list}</div>}
        </section>
    );
}
