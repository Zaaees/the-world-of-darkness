import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Book, ChevronDown, Droplet, FileText, Sparkles, Users } from 'lucide-react';
import { useMediaQuery } from '../lib/useMediaQuery';

// Sommaire : les sept sections, libellés en dur (catalogue).
const TOC = [
    { id: 'tools', label: 'I. Outils Narratifs' },
    { id: 'territory', label: 'II. Territoire' },
    { id: 'thirst', label: 'III. Gestion de la Soif' },
    { id: 'vitae', label: 'IV. Utilisation de la Vitae' },
    { id: 'bloodpotency', label: 'V. Puissance de Sang' },
    { id: 'hunting', label: 'VI. Alimentation & Goules' },
    { id: 'beast', label: 'VII. La Bête & la Frénésie' },
];
const IDS = TOC.map(item => item.id);
const hashId = () => {
    const id = typeof window === 'undefined' ? '' : window.location.hash.slice(1);
    return IDS.includes(id) ? id : null;
};
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Marques de Soif d'un palier de Vitae : pleines, puis une marque « plage » hachurée (Soif 1 à 2, 4 à 5).
const tierPips = (on, span) => (
    <span className="thirst-pips tier__pips" aria-hidden="true">
        {[0, 1, 2, 3, 4].map(i => <i key={i} className={i < on ? 'on' : i === span ? 'span' : undefined} />)}
    </span>
);

// Règlement (liens v5, scène 4). Ordinateur : sections ouvertes, sommaire collant en colonne, section courante suivie.
// Mobile (matchMedia, dans les deux sens) : sommaire collant replié qui affiche la section courante ; chaque section est
// un accordéon, une seule ouverte à la fois ; une ancre #section ouvre sa section, au chargement comme à chaque changement.
export default function RulesTab({ setActiveTab }) {
    useSiteContent();
    const mobile = useMediaQuery('(max-width: 760px)');
    const [open, setOpen] = useState(hashId);
    const [tocOpen, setTocOpen] = useState(!mobile);
    const [current, setCurrent] = useState(null);
    const rootRef = useRef(null);
    const tocRef = useRef(null);
    // Passage d'un mode à l'autre (ajusté au rendu) : sommaire ouvert sur ordinateur ; sur mobile, la section de l'ancre
    // ou la section courante reste ouverte.
    const [prevMobile, setPrevMobile] = useState(mobile);
    if (prevMobile !== mobile) {
        setPrevMobile(mobile);
        setTocOpen(!mobile);
        if (mobile) setOpen(hashId() || current || open);
    }

    // Pose le titre de la section sous l'en-tête collant (scroll-margin-top) et lui rend le focus.
    // focus : vrai pour une navigation (sommaire, ancre, « Suite ») ; faux pour l'accordéon, dont le bouton garde le focus.
    const land = useCallback((id, instant, focus = true) => {
        requestAnimationFrame(() => {
            const title = document.getElementById(`h-${id}`);
            if (!title) return;
            title.scrollIntoView?.({ behavior: instant || reducedMotion() ? 'auto' : 'smooth', block: 'start' });
            if (focus) title.focus?.({ preventScroll: true });
        });
    }, []);

    // Le mode courant est lu par go() sans en dépendre : go() reste stable, et l'effet d'ancre ne se rejoue pas quand
    // la largeur franchit 760 px (rotation, redimensionnement : ni défilement, ni focus déplacé).
    const mobileRef = useRef(mobile);
    useEffect(() => { mobileRef.current = mobile; }, [mobile]);

    const go = useCallback((id, instant) => {
        if (!IDS.includes(id)) return;
        if (mobileRef.current) { setTocOpen(false); setOpen(id); }
        if (window.location.hash !== `#${id}`) {
            window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${id}`);
        }
        land(id, instant);
    }, [land]);

    // Ancre : une fois au chargement, puis à chaque hashchange (lien partagé, retour arrière), jamais sur un
    // changement de largeur (go et land sont stables).
    useEffect(() => {
        const initial = hashId();
        if (initial) land(initial, true);
        const onHash = () => go(window.location.hash.slice(1));
        window.addEventListener('hashchange', onHash);
        return () => window.removeEventListener('hashchange', onHash);
    }, [go, land]);

    // Section courante : dernière section dont le haut a passé l'en-tête (et le sommaire sur mobile).
    useEffect(() => {
        let raf = 0;
        const spy = () => {
            raf = 0;
            const root = rootRef.current;
            if (!root) return;
            const mastH = parseFloat(getComputedStyle(root).getPropertyValue('--mast-h')) || 0;
            const tocH = mobile ? (tocRef.current?.querySelector('summary')?.offsetHeight || 0) : 0;
            const line = mastH + tocH + 24;
            let found = null;
            IDS.forEach(id => {
                const el = document.getElementById(id);
                if (el && el.getBoundingClientRect().top <= line) found = id;
            });
            if (!found && !mobile) found = IDS[0];
            setCurrent(found);
        };
        const onScroll = () => { if (!raf) raf = requestAnimationFrame(spy); };
        spy();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => { window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
    }, [mobile]);

    // Mobile : un appui hors du sommaire ouvert le referme.
    useEffect(() => {
        if (!mobile || !tocOpen) return undefined;
        const onClick = (e) => { if (tocRef.current && !tocRef.current.contains(e.target)) setTocOpen(false); };
        document.addEventListener('click', onClick);
        return () => document.removeEventListener('click', onClick);
    }, [mobile, tocOpen]);

    const toggle = (id) => {
        const opening = open !== id;
        setOpen(opening ? id : null);
        if (opening) land(id, false, false); // défile au besoin ; le focus reste sur le bouton
    };

    const isShown = id => !mobile || open === id;
    const secClass = id => `sec${mobile && open === id ? ' is-open' : ''}`;
    const labelOf = id => TOC.find(item => item.id === id).label;

    const title = (id, key) => (
        <h2 className="sec__title" id={`h-${id}`} tabIndex={-1}>
            {mobile ? (
                <button type="button" className="sec__toggle" aria-expanded={open === id} aria-controls={`b-${id}`} onClick={() => toggle(id)}>
                    <span className="ttl"><SiteText contentKey={key} /></span><ChevronDown className="ic chev" aria-hidden="true" />
                </button>
            ) : <SiteText contentKey={key} />}
        </h2>
    );

    const next = id => (
        <a className="sec__next" href={`#${id}`} onClick={(e) => { e.preventDefault(); go(id); }}>
            <span><SiteText contentKey="vampire.text.03119" /></span>{' '}
            <span className="sec__next-t"><CatalogText scope={"vampire"} value={labelOf(id)} /></span>
            <ArrowRight className="ic" aria-hidden="true" />
        </a>
    );

    const lcard = (tab, Icon, titleKey, body) => (
        <button type="button" className="lcard" onClick={() => setActiveTab(tab)}>
            <span className="lcard__t"><Icon className="ic" aria-hidden="true" /><SiteText contentKey={titleKey} /></span>
            <span className="lcard__b">{body}</span>
            <span className="lcard__go" aria-hidden="true"><ArrowRight className="ic" /></span>
        </button>
    );

    return (
        <div className="content rules" ref={rootRef}>
            <header className="rules__head">
                <h1 className="h-display"><SiteText contentKey="vampire.text.01326" /></h1>
                <p className="rules__sub"><SiteText contentKey="vampire.text.01327" /></p>
            </header>

            <div className="rules__grid">
                <details className="toc" ref={tocRef} open={tocOpen}
                    onToggle={(e) => setTocOpen(e.currentTarget.open)}
                    onKeyDown={(e) => {
                        if (mobile && e.key === 'Escape' && tocOpen) { setTocOpen(false); tocRef.current?.querySelector('summary')?.focus(); }
                    }}>
                    <summary className="toc__sum">
                        <span className="toc__lbl">
                            <span className="caps"><SiteText contentKey="vampire.text.03118" /></span>
                            <span className="toc__cur" aria-hidden="true">{current && <CatalogText scope={"vampire"} value={labelOf(current)} />}</span>
                        </span>
                        <ChevronDown className="ic chev" aria-hidden="true" />
                    </summary>
                    <ol>
                        {TOC.map((item) => (
                            <li key={item.id}>
                                <a href={`#${item.id}`} aria-current={current === item.id ? 'true' : undefined}
                                    onClick={(e) => { e.preventDefault(); go(item.id); }}>
                                    <CatalogText scope={"vampire"} value={item.label} />
                                </a>
                            </li>
                        ))}
                    </ol>
                </details>

                <div className="rules__body">

                    {/* I. OUTILS NARRATIFS */}
                    <section id="tools" className={secClass('tools')} aria-labelledby="h-tools">
                        {title('tools', 'vampire.text.01328')}
                        <div className="sec__body" id="b-tools" hidden={!isShown('tools')}>
                            <p><SiteText contentKey="vampire.text.01329" /><strong><SiteText contentKey="vampire.text.01330" /></strong> (<code>{siteText("vampire.text.01331")}</code><SiteText contentKey="vampire.text.02996" /><strong><SiteText contentKey="vampire.text.01333" /></strong><SiteText contentKey="vampire.text.02997" /></p>
                            <p><SiteText contentKey="vampire.text.01329" /><strong><SiteText contentKey="vampire.text.01333" /></strong><SiteText contentKey="vampire.text.01335" /></p>
                            <div className="lcards">
                                {lcard('character', FileText, 'vampire.text.01336', <>
                                    <SiteText contentKey="vampire.text.01337" /><em><SiteText contentKey="vampire.text.01338" /></em>.
                                    <span className="lcard__i"><SiteText contentKey="vampire.text.02998" /></span>
                                </>)}
                                {lcard('sheet', Droplet, 'vampire.text.01339', <SiteText contentKey="vampire.text.01340" />)}
                                {lcard('disciplines', Sparkles, 'vampire.text.01341', <SiteText contentKey="vampire.text.01342" />)}
                                {lcard('rituals', Book, 'vampire.text.01343', <>
                                    <strong><SiteText contentKey="vampire.text.02999" /></strong><SiteText contentKey="vampire.text.01345" /><strong><SiteText contentKey="vampire.text.01346" /></strong><SiteText contentKey="vampire.text.03000" />
                                </>)}
                                {lcard('ghouls', Users, 'vampire.text.01348', <SiteText contentKey="vampire.text.01349" />)}
                            </div>
                            {next('territory')}
                        </div>
                    </section>

                    {/* II. TERRITOIRE */}
                    <section id="territory" className={secClass('territory')} aria-labelledby="h-territory">
                        {title('territory', 'vampire.text.01350')}
                        <div className="sec__body" id="b-territory" hidden={!isShown('territory')}>
                            <p className="lead"><SiteText contentKey="vampire.text.01351" /><strong><SiteText contentKey="vampire.text.01352" /></strong><SiteText contentKey="vampire.text.01353" /></p>
                            <p><SiteText contentKey="vampire.text.01354" /><strong><SiteText contentKey="vampire.text.01355" /></strong><SiteText contentKey="vampire.text.01356" /><strong><SiteText contentKey="vampire.text.01357" /></strong><SiteText contentKey="vampire.text.01358" /><strong><SiteText contentKey="vampire.text.01359" /></strong><SiteText contentKey="vampire.text.01360" /></p>
                            <p><SiteText contentKey="vampire.text.01361" /></p>
                            <dl className="defs">
                                <div><dt><SiteText contentKey="vampire.text.01362" /></dt><dd><SiteText contentKey="vampire.text.01363" /></dd></div>
                                <div><dt><SiteText contentKey="vampire.text.01364" /></dt><dd><SiteText contentKey="vampire.text.03001" /></dd></div>
                                <div><dt><SiteText contentKey="vampire.rules.vigilance.label" /></dt><dd><SiteText contentKey="vampire.rules.vigilance.body" /></dd></div>
                                <div><dt><SiteText contentKey="vampire.text.01366" /></dt><dd><SiteText contentKey="vampire.text.03002" /><SiteText contentKey="vampire.rules.territory.huntingNews" /></dd></div>
                            </dl>
                            {next('thirst')}
                        </div>
                    </section>

                    {/* III. GESTION DE LA SOIF */}
                    <section id="thirst" className={secClass('thirst')} aria-labelledby="h-thirst">
                        {title('thirst', 'vampire.text.01368')}
                        <div className="sec__body" id="b-thirst" hidden={!isShown('thirst')}>
                            <p><SiteText contentKey="vampire.text.01369" /><strong><SiteText contentKey="vampire.text.01330" /></strong><SiteText contentKey="vampire.text.01370" /><strong><SiteText contentKey="vampire.text.01371" /></strong>.</p>
                            <div className="pair">
                                <div className="pair__i"><h3><SiteText contentKey="vampire.text.01372" /></h3><p><SiteText contentKey="vampire.text.03003" /></p></div>
                                <div className="pair__i"><h3><SiteText contentKey="vampire.text.01374" /></h3><p><SiteText contentKey="vampire.text.03004" /></p></div>
                            </div>
                            {next('vitae')}
                        </div>
                    </section>

                    {/* IV. UTILISATION DE LA VITAE */}
                    <section id="vitae" className={secClass('vitae')} aria-labelledby="h-vitae">
                        {title('vitae', 'vampire.text.01376')}
                        <div className="sec__body" id="b-vitae" hidden={!isShown('vitae')}>
                            <p><SiteText contentKey="vampire.text.01377" /><strong><SiteText contentKey="vampire.text.01378" /></strong><SiteText contentKey="vampire.text.01379" /></p>
                            <ul className="costs">
                                <li><div><h3><SiteText contentKey="vampire.text.01380" /></h3><p><SiteText contentKey="vampire.text.01381" /><strong><SiteText contentKey="vampire.text.01382" /></strong><SiteText contentKey="vampire.text.03005" /></p></div></li>
                                <li>
                                    <div><h3><SiteText contentKey="vampire.text.01384" /></h3><p><SiteText contentKey="vampire.text.01385" /></p></div>
                                    <p className="costs__v"><strong><SiteText contentKey="vampire.text.01386" /></strong><SiteText contentKey="vampire.text.01387" /></p>
                                </li>
                                <li><div><h3><SiteText contentKey="vampire.text.01388" /></h3><p><SiteText contentKey="vampire.text.01389" /></p></div></li>
                                <li>
                                    <div>
                                        <h3><SiteText contentKey="vampire.text.01390" /></h3><p><SiteText contentKey="vampire.text.01391" /></p>
                                        <dl className="regen">
                                            <div><dt><SiteText contentKey="vampire.text.01392" /></dt><dd><SiteText contentKey="vampire.text.01393" /></dd></div>
                                            <div><dt><SiteText contentKey="vampire.text.01394" /></dt><dd><SiteText contentKey="vampire.text.01395" /></dd></div>
                                            <div><dt><SiteText contentKey="vampire.text.01396" /></dt><dd><SiteText contentKey="vampire.text.01397" /></dd></div>
                                        </dl>
                                    </div>
                                </li>
                                <li>
                                    <div><h3><SiteText contentKey="vampire.rules.blush.title" /></h3><p><SiteText contentKey="vampire.rules.blush.body" /></p></div>
                                    <p className="costs__v"><strong><SiteText contentKey="vampire.rules.blush.cost" /></strong><SiteText contentKey="vampire.rules.blush.end" /></p>
                                </li>
                            </ul>
                            {next('bloodpotency')}
                        </div>
                    </section>

                    {/* V. PUISSANCE DE SANG */}
                    <section id="bloodpotency" className={secClass('bloodpotency')} aria-labelledby="h-bloodpotency">
                        {title('bloodpotency', 'vampire.text.01398')}
                        <div className="sec__body" id="b-bloodpotency" hidden={!isShown('bloodpotency')}>
                            <p><SiteText contentKey="vampire.text.01399" /><strong><SiteText contentKey="vampire.text.01400" /></strong><SiteText contentKey="vampire.text.01401" /></p>

                            <h3 className="sub"><SiteText contentKey="vampire.text.03006" /></h3>
                            <p><SiteText contentKey="vampire.text.03007" /></p>
                            <ol className="ranks">
                                <li className="ranks__h" aria-hidden="true"><span><SiteText contentKey="vampire.text.01404" /></span><span><SiteText contentKey="vampire.text.01405" /></span></li>
                                {[['01406', '03008', 5], ['01407', '03009', 8], ['01408', '03010', 12], ['01409', '03011', 18], ['01410', '03012', 25]].map(([rank, story, max]) => (
                                    <li key={rank}>
                                        <div><b><SiteText contentKey={`vampire.text.${rank}`} /></b><span><SiteText contentKey={`vampire.text.${story}`} /></span></div>
                                        <span className="ranks__v">{max}</span>
                                    </li>
                                ))}
                            </ol>

                            <h3 className="sub"><SiteText contentKey="vampire.text.01411" /></h3>
                            <p><SiteText contentKey="vampire.text.01412" /></p>
                            <ol className="steps-l">
                                <li><strong><SiteText contentKey="vampire.text.01413" /></strong><SiteText contentKey="vampire.text.01414" /><strong><SiteText contentKey="vampire.text.01415" /></strong><SiteText contentKey="vampire.text.01416" /></li>
                                <li><strong><SiteText contentKey="vampire.text.01417" /></strong><SiteText contentKey="vampire.text.01418" /></li>
                                <li><strong><SiteText contentKey="vampire.text.03013" /></strong><SiteText contentKey="vampire.text.03014" /></li>
                                <li><strong><SiteText contentKey="vampire.text.01421" /></strong><SiteText contentKey="vampire.text.03015" /></li>
                            </ol>
                            <p className="diab"><strong><SiteText contentKey="vampire.rules.diablerie.label" /></strong><SiteText contentKey="vampire.rules.diablerie.body" /></p>

                            <div className="card rcard">
                                <h3 className="sub"><SiteText contentKey="vampire.text.01423" /></h3>
                                <p><SiteText contentKey="vampire.text.01424" /></p>
                                <dl className="defs defs--num">
                                    <div><dt><SiteText contentKey="vampire.text.01425" /></dt><dd><SiteText contentKey="vampire.text.01426" /><strong><SiteText contentKey="vampire.text.01427" /></strong><SiteText contentKey="vampire.text.01428" /></dd></div>
                                    <div><dt><SiteText contentKey="vampire.text.01429" /></dt><dd><SiteText contentKey="vampire.text.01430" /></dd></div>
                                    <div>
                                        <dt><SiteText contentKey="vampire.text.01431" /></dt>
                                        <dd>
                                            <p><SiteText contentKey="vampire.text.01432" /></p>
                                            <p className="formula"><strong><SiteText contentKey="vampire.text.01433" /></strong><SiteText contentKey="vampire.text.01434" /></p>
                                            <ul className="ex">
                                                <li><SiteText contentKey="vampire.text.01435" /></li>
                                                <li><SiteText contentKey="vampire.text.01436" /></li>
                                                <li><SiteText contentKey="vampire.text.01437" /></li>
                                                <li><SiteText contentKey="vampire.text.01438" /></li>
                                            </ul>
                                        </dd>
                                    </div>
                                </dl>
                                <p className="rnote"><strong><SiteText contentKey="vampire.text.01439" /></strong><SiteText contentKey="vampire.text.03016" /></p>
                            </div>
                            {next('hunting')}
                        </div>
                    </section>

                    {/* VI. ALIMENTATION */}
                    <section id="hunting" className={secClass('hunting')} aria-labelledby="h-hunting">
                        {title('hunting', 'vampire.text.01441')}
                        <div className="sec__body" id="b-hunting" hidden={!isShown('hunting')}>
                            <p><SiteText contentKey="vampire.text.01442" /></p>
                            <div className="pair">
                                <div className="pair__i">
                                    <h3><SiteText contentKey="vampire.text.01443" /></h3>
                                    <p><SiteText contentKey="vampire.text.01444" /></p>
                                    <ul className="bul">
                                        <li><SiteText contentKey="vampire.text.01445" /><strong><SiteText contentKey="vampire.text.01446" /></strong>.</li>
                                        <li><SiteText contentKey="vampire.text.03017" /></li>
                                        <li><strong><SiteText contentKey="vampire.text.03018" /></strong><SiteText contentKey="vampire.text.03019" /></li>
                                    </ul>
                                </div>
                                <div className="pair__i">
                                    <h3><SiteText contentKey="vampire.text.01448" /></h3>
                                    <ul className="bul">
                                        <li><SiteText contentKey="vampire.text.01449" /><strong><SiteText contentKey="vampire.text.01450" /></strong><SiteText contentKey="vampire.text.01451" /></li>
                                        <li><SiteText contentKey="vampire.text.01449" /><strong><SiteText contentKey="vampire.text.01452" /></strong><SiteText contentKey="vampire.text.01453" /></li>
                                    </ul>
                                </div>
                            </div>

                            <div className="bondrule">
                                <h3 className="sub"><SiteText contentKey="vampire.rules.bond.title" /></h3>
                                <p className="bondrule__intro"><SiteText contentKey="vampire.rules.bond.intro" /></p>
                                <div className="bondrule__scale" aria-hidden="true">
                                    {[1, 2, 3].map(stage => (
                                        <span key={stage} className={`stage${stage === 3 ? ' stage--3' : ''}`}>
                                            <span className="smarks">{[1, 2, 3].map(n => <i key={n} className={n <= stage ? 'on' : undefined} />)}</span>
                                            <span>{siteText('vampire.bonds.stage', { v0: stage })}</span>
                                        </span>
                                    ))}
                                </div>
                                <ul className="bul">
                                    <li><SiteText contentKey="vampire.rules.bond.01a" /><strong><SiteText contentKey="vampire.rules.bond.01b" /></strong><SiteText contentKey="vampire.rules.bond.01c" /></li>
                                    <li><SiteText contentKey="vampire.rules.bond.02" /></li>
                                    <li><strong><SiteText contentKey="vampire.rules.bond.03a" /></strong><SiteText contentKey="vampire.rules.bond.03b" /></li>
                                    <li><SiteText contentKey="vampire.rules.bond.04" /></li>
                                </ul>
                                <p className="rnote"><strong><SiteText contentKey="vampire.rules.bond.noteLabel" /></strong><SiteText contentKey="vampire.rules.bond.note" /></p>
                            </div>

                            <h3 className="sub"><SiteText contentKey="vampire.text.01454" /></h3>
                            <p><SiteText contentKey="vampire.text.03020" /></p>
                            <ol className="tiers">
                                <li className="tier">
                                    <div className="tier__gauge"><span className="tier__pct">100-80%</span>{tierPips(0, -1)}<span className="tier__soif"><SiteText contentKey="vampire.text.03120" /></span></div>
                                    <div className="tier__txt"><h4><SiteText contentKey="vampire.text.01455" /></h4><p><SiteText contentKey="vampire.text.03021" /></p></div>
                                </li>
                                <li className="tier">
                                    <div className="tier__gauge"><span className="tier__pct">80-40%</span>{tierPips(1, 1)}<span className="tier__soif"><SiteText contentKey="vampire.text.03121" /></span></div>
                                    <div className="tier__txt"><h4><SiteText contentKey="vampire.text.01457" /></h4><p><SiteText contentKey="vampire.text.03022" /><strong><SiteText contentKey="vampire.text.01459" /></strong><SiteText contentKey="vampire.text.03023" /></p></div>
                                </li>
                                <li className="tier">
                                    <div className="tier__gauge"><span className="tier__pct">40-20%</span>{tierPips(3, -1)}<span className="tier__soif"><SiteText contentKey="vampire.text.03122" /></span></div>
                                    <div className="tier__txt"><h4><SiteText contentKey="vampire.text.01461" /></h4><p><SiteText contentKey="vampire.text.01462" /><strong className="must"><SiteText contentKey="vampire.text.01463" /></strong><SiteText contentKey="vampire.text.01464" /></p></div>
                                </li>
                                <li className="tier tier--corrupt">
                                    <div className="tier__gauge"><span className="tier__pct">20-0%</span>{tierPips(4, 4)}<span className="tier__soif"><SiteText contentKey="vampire.text.03123" /></span></div>
                                    <div className="tier__txt"><h4><SiteText contentKey="vampire.text.02991" /></h4><p><SiteText contentKey="vampire.text.03024" /></p></div>
                                </li>
                            </ol>

                            <div className="hunt">
                                <h3 className="sub"><SiteText contentKey="vampire.text.01465" /></h3>
                                <p><SiteText contentKey="vampire.text.01466" /></p>
                                <ul className="bul">
                                    <li><SiteText contentKey="vampire.text.01467" /></li>
                                    <li><strong><SiteText contentKey="vampire.text.01468" /></strong><SiteText contentKey="vampire.text.01469" /><em><SiteText contentKey="vampire.text.01470" /></em>.</li>
                                </ul>
                                <p className="rnote"><SiteText contentKey="vampire.text.01471" /></p>
                            </div>
                            {next('beast')}
                        </div>
                    </section>

                    {/* VII. LA BÊTE ET LA FRÉNÉSIE */}
                    <section id="beast" className={secClass('beast')} aria-labelledby="h-beast">
                        {title('beast', 'vampire.text.03025')}
                        <div className="sec__body" id="b-beast" hidden={!isShown('beast')}>
                            <p className="lead"><SiteText contentKey="vampire.text.03026" /></p>
                            <dl className="triggers">
                                <div><dt><SiteText contentKey="vampire.text.03027" /></dt><dd><SiteText contentKey="vampire.text.03028" /></dd></div>
                                <div><dt><SiteText contentKey="vampire.text.03029" /></dt><dd><SiteText contentKey="vampire.text.03030" /></dd></div>
                                <div><dt><SiteText contentKey="vampire.text.03031" /></dt><dd><SiteText contentKey="vampire.text.03032" /></dd></div>
                            </dl>
                            <div className="card card--corrupt">
                                <h3 className="h-block"><SiteText contentKey="vampire.text.03033" /></h3>
                                <p><SiteText contentKey="vampire.text.03034" /></p>
                                <p className="rnote"><strong><SiteText contentKey="vampire.text.01439" /></strong><SiteText contentKey="vampire.text.03035" /></p>
                            </div>
                        </div>
                    </section>

                </div>
            </div>
        </div>
    );
}
