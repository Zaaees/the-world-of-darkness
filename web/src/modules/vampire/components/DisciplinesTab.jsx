import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, displayText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import React, { useState, useMemo } from 'react';
import { ArrowRight, Check, Droplet } from 'lucide-react';
import { getAvailableDisciplines, MAX_DISCIPLINE_LEVEL, DISCIPLINES } from '../../../data/disciplines';
import { DURATION_LABELS, DURATIONS } from '../lib/durations';
import { firstSentences } from '../lib/firstSentences';
import DisciplineDetailModal from './DisciplineDetailModal';
import DurationIcon from './DurationIcon';
import Sigil from './Sigil';

// Légende des coûts (décision de Zaès, disciplines v3) : par coût, sans les niveaux.
const COST_LEGEND = [
  { cost: 0, key: 'vampire.text.01263' },
  { cost: 1, key: 'vampire.text.01264' },
  { cost: 3, key: 'vampire.text.01265' },
  { cost: 9, key: 'vampire.text.01266' },
];
const DURATION_LEGEND = {
  instant: ['vampire.text.01268', 'vampire.text.01269'],
  scene: ['vampire.text.01270', 'vampire.text.01271'],
  prolonged: ['vampire.text.01272', 'vampire.text.01273'],
  permanent: ['vampire.text.01274', 'vampire.text.01275'],
};

const CostChip = ({ cost }) => {
  useSiteContent();
  const title = siteText("vampire.text.01255", { v0: cost });
  if (!cost) return <span className="chip chip--free" title={title}><SiteText contentKey="vampire.text.03091" /></span>;
  return <span className="chip chip--cost" title={title}><Droplet className="ic" aria-hidden="true" />{cost}</span>;
};

const DurationChip = ({ duration }) => {
  useSiteContent();
  if (!duration) return null;
  return (
    <span className="chip chip--dur" title={siteText("vampire.text.01254")}>
      <DurationIcon duration={duration} /><CatalogText scope={"vampire"} value={DURATION_LABELS[duration] || duration} />
    </span>
  );
};

// Une rangée de pouvoir : niveau en losange, nom, début de la description, coût, durée et, côté joueur,
// « Utilisable » / « Vitae insuffisante ». L'aria-label garde niveau, coût et durée (disciplines v2).
const PowerRow = ({ power, vitae, onClick }) => {
  useSiteContent();
  const cost = power.bloodCost || 0;
  const durationLabel = displayText("vampire", DURATION_LABELS[power.duration] || power.duration || '').toLowerCase();
  const label = siteText("vampire.text.01256", {
    v0: displayText("vampire", power.name),
    v1: power.level,
    v2: cost ? siteText("vampire.text.03101", { v0: cost }) : siteText("vampire.text.03100"),
    v3: durationLabel,
  });
  const affordable = vitae === null || vitae >= cost;
  return (
    <button type="button" className="power" aria-label={label} onClick={onClick}>
      <span className="power__lvl" aria-hidden="true"><span>{power.level}</span></span>
      <span className="power__main">
        <span className="power__name"><CatalogText scope={"vampire"} value={power.name} /></span>
        <span className="power__desc">{firstSentences(displayText("vampire", power.description))}</span>
        <span className="power__meta">
          <CostChip cost={cost} />
          <DurationChip duration={power.duration} />
          {vitae !== null && cost > 0 && (
            affordable
              ? <span className="pstate"><SiteText contentKey="vampire.text.03097" /></span>
              : <span className="pstate pstate--no"><SiteText contentKey="vampire.text.03098" /></span>
          )}
        </span>
      </span>
      <ArrowRight className="ic power__go" aria-hidden="true" />
    </button>
  );
};

// Regroupe les pouvoirs par niveau (aux niveaux 6 à 9, un niveau en compte plusieurs).
const groupPowersByLevel = (powers) => {
  const groups = new Map();
  powers.forEach(power => {
    if (!groups.has(power.level)) groups.set(power.level, []);
    groups.get(power.level).push(power);
  });
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([level, levelPowers]) => ({ level, powers: levelPowers }));
};

// Une discipline : sigle, nom, niveaux acquis et texte d'ambiance à gauche (colonne collante sur desktop),
// pouvoirs acquis à droite. Les pouvoirs au-delà de l'accès restent cachés (décision de Zaès, 2026-11-18).
const DisciplineSection = ({ discipline, maxAccessibleLevel, vitae, onPowerClick }) => {
  useSiteContent();
  const powers = discipline.powers.filter(power => power.level <= maxAccessibleLevel);
  const top = powers.reduce((max, power) => Math.max(max, power.level), 0);
  const headingId = `d-${discipline.id}`;
  return (
    <section className="disc" id={`disc-${discipline.id}`} aria-labelledby={headingId}>
      <div className="disc__side">
        <Sigil discipline={discipline.id} size="lg" />
        <h3 className="disc__name" id={headingId}><CatalogText scope={"vampire"} value={discipline.name} /></h3>
        {top > 0 && (
          <p className="disc__access"><Check className="ic" aria-hidden="true" />
            {top === 1 ? <SiteText contentKey="vampire.text.03096" /> : <SiteText contentKey="vampire.text.03095" variables={{ v0: top }} />}
          </p>
        )}
        {discipline.description && <p className="disc__desc"><CatalogText scope={"vampire"} value={discipline.description} /></p>}
      </div>
      <ol className="powers" aria-label={siteText("vampire.text.03099", { v0: displayText("vampire", discipline.name) })}>
        {groupPowersByLevel(powers).map(({ level, powers: levelPowers }) => {
          const rows = levelPowers.map(power => (
            <li key={power.id || `${level}-${power.name}`}>
              <PowerRow power={power} vitae={vitae} onClick={() => onPowerClick(power, discipline)} />
            </li>
          ));
          if (levelPowers.length === 1) return rows[0];
          return (
            <li key={`level-${level}`} className="powers__group">
              <div className="lvlgrp">
                <p className="lvlgrp__t">{siteText("vampire.text.02641", { v0: level, v1: levelPowers.length })}</p>
                <ol className="powers">{rows}</ol>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

// Onglet Disciplines (maquette disciplines v7, scène 1). La Vitae se lit dans l'instrument de l'en-tête :
// plus de billes ni de pastille ici. vitae / maxVitae / onUsePower : joueur seulement (null en PNJ et en mode Caïn).
export default function DisciplinesTab({ clan, bloodPotency, isCainMode, vitae = null, maxVitae = null, onUsePower = null }) {
  useSiteContent();
  // Mode Caïn : niveau 10 ; sinon, la Puissance du Sang fixe l'accès.
  const maxLevel = isCainMode ? 10 : (MAX_DISCIPLINE_LEVEL[bloodPotency] || 2);
  const [selected, setSelected] = useState(null);

  const disciplines = useMemo(() => {
    if (isCainMode) {
      return DISCIPLINES ? Object.values(DISCIPLINES) : [];
    }
    return getAvailableDisciplines(clan, bloodPotency);
  }, [clan, bloodPotency, isCainMode]);

  if ((!clan && !isCainMode) || disciplines.length === 0) {
    return (
      <div className="content disciplines">
        <div className="disc-empty">
          <Sigil size="lg" dim />
          <p className="disc-empty__t"><SiteText contentKey="vampire.text.01257" /></p>
          <p className="disc-empty__d"><SiteText contentKey="vampire.text.01258" /></p>
        </div>
      </div>
    );
  }

  // Les joueurs plafonnent à la Puissance 5 : au-delà, rien ne se débloque plus.
  const moreToUnlock = !isCainMode && maxLevel < 5;

  return (
    <div className="disciplines">
      <div className="band band--watch" aria-hidden="true" />
      <div className="content content--overlap">
        <div className="dhead">
          <div>
            <h2 className="h-page"><SiteText contentKey="vampire.text.01259" /></h2>
            <p className="access">
              <span><SiteText contentKey="vampire.text.01260" /><b>{bloodPotency}</b></span>
              <ArrowRight className="ic" aria-hidden="true" />
              <span><SiteText contentKey="vampire.text.01261" /><b>{maxLevel}</b></span>
            </p>
            {moreToUnlock && <p className="access__hint"><SiteText contentKey="vampire.text.01276" /></p>}
          </div>
        </div>

        <nav className="jump" aria-label={siteText("vampire.text.03093")}>
          <span className="jump__t"><SiteText contentKey="vampire.text.03092" /></span>
          {disciplines.map(discipline => (
            <a key={discipline.id} className="jump__a" href={`#disc-${discipline.id}`}>
              <Sigil discipline={discipline.id} size="xs" /><CatalogText scope={"vampire"} value={discipline.name} />
            </a>
          ))}
        </nav>

        <p className="remind"><SiteText contentKey="vampire.text.02975" /></p>

        <div className="legend">
          <div className="legend__grp">
            <span className="caps caps--muted" id="disc-legend-costs"><SiteText contentKey="vampire.text.01262" /></span>
            <ul className="legend__costs" aria-labelledby="disc-legend-costs">
              {COST_LEGEND.map(({ cost, key }) => (
                <li key={cost}>
                  <span className={`chip ${cost ? 'chip--cost' : 'chip--free'}`} title={siteText("vampire.text.01255", { v0: cost })}>
                    {cost > 0 && <Droplet className="ic" aria-hidden="true" />}<SiteText contentKey={key} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="legend__note"><SiteText contentKey="vampire.text.03094" /></p>
          </div>
          <details className="legend__grp legend__dur">
            <summary>
              <span className="caps caps--muted"><SiteText contentKey="vampire.text.01267" /></span>
              <span className="legend__chips">{DURATIONS.map(duration => <DurationChip key={duration} duration={duration} />)}</span>
            </summary>
            <dl>
              {DURATIONS.map(duration => (
                <div key={duration}>
                  <dt><SiteText contentKey={DURATION_LEGEND[duration][0]} /></dt>
                  <dd><SiteText contentKey={DURATION_LEGEND[duration][1]} /></dd>
                </div>
              ))}
            </dl>
          </details>
        </div>

        <div className="discs">
          {disciplines.map(discipline => (
            <DisciplineSection
              key={discipline.id}
              discipline={discipline}
              maxAccessibleLevel={maxLevel}
              vitae={vitae}
              onPowerClick={(power, owner) => setSelected({ power, discipline: owner })}
            />
          ))}
        </div>
      </div>

      <DisciplineDetailModal
        power={selected?.power || null}
        discipline={selected ? { id: selected.discipline.id, name: selected.discipline.name } : null}
        onClose={() => setSelected(null)}
        vitae={vitae}
        maxVitae={maxVitae}
        onUse={onUsePower}
      />
    </div>
  );
}
