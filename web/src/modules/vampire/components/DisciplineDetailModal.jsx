import CatalogText from '../../../core/content/CatalogText';
// site-content: migrated
import { siteText, displayText, useSiteContent } from '../../../core/content/store';
import SiteText from '../../../core/content/SiteText';
import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, X } from 'lucide-react';
import { thirstFromVitae } from '../lib/thirst';
import { DURATION_LABELS, DURATION_NOTES } from '../lib/durations';
import DurationIcon from './DurationIcon';
import Sigil from './Sigil';

const PIPS = [0, 1, 2, 3, 4];

// Fenêtre d'un pouvoir (disciplines v7, scène 2 et planche d'états).
// discipline : { id, name } (sigle et ligne « Auspex · Niveau 3 »). vitae / maxVitae / onUse : joueur seulement
// (null en PNJ et en mode Caïn, SheetPage) ; sans eux, ni Vitae, ni aperçu, ni « Utiliser ».
const DisciplineDetailModal = ({ power, discipline = null, onClose, vitae = null, maxVitae = null, onUse = null }) => {
    useSiteContent();
    const modalRef = useRef(null);
    const titleId = useId();
    const reasonId = useId();
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState(null);
    useEffect(() => { setFeedback(null); setBusy(false); }, [power]);
    const cost = power?.bloodCost || 0;
    const knowsVitae = vitae !== null;
    const canPay = !knowsVitae || vitae >= cost;
    const canUse = Boolean(onUse) && cost > 0;
    const after = knowsVitae ? Math.max(vitae - cost, 0) : null;
    const thirstNow = knowsVitae ? thirstFromVitae(vitae, maxVitae) : null;
    const thirstAfter = knowsVitae ? thirstFromVitae(after, maxVitae) : null;
    // Aperçu de la dépense (« Vitae 7 → 4 · Soif 2 → 3 ») : seulement si la Vitae suffit et avant tout retour.
    const showPreview = canUse && knowsVitae && canPay && !feedback;
    const leadsToFrenzy = showPreview && thirstAfter === 5;
    const shortfall = canUse && knowsVitae && !canPay;
    const shortfallText = siteText("vampire.text.02982", { v0: vitae, v1: maxVitae });

    const useNow = async () => {
        if (!canUse || busy || !canPay) return;
        setBusy(true);
        try {
            const result = await onUse(power);
            setFeedback({ ok: true, text: cost ? siteText("vampire.text.02986", { v0: displayText("vampire", power.name), v1: result?.cost ?? cost }) : siteText("vampire.text.02984") });
        } catch (err) {
            setFeedback({ ok: false, text: err.message || shortfallText });
        } finally {
            setBusy(false);
        }
    };

    // Échap ferme ; Tab reste dans la fenêtre.
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Tab' && modalRef.current) {
                const focusable = modalRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
                if (focusable.length === 0) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
                else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    // Focus initial sur la fenêtre.
    useEffect(() => {
        if (!power) return undefined;
        const timer = setTimeout(() => { modalRef.current?.focus(); }, 50);
        return () => clearTimeout(timer);
    }, [power]);

    if (!power) return null;
    const durationLabel = DURATION_LABELS[power.duration] || power.duration;

    return (
        <div className="overlay" onClick={onClose} data-testid="discipline-detail-backdrop">
            <div
                onClick={(e) => e.stopPropagation()}
                ref={modalRef}
                className="dialog dialog--power"
                data-testid="discipline-detail-modal"
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <header className="dialog__head">
                    <Sigil discipline={discipline?.id} size="xl" />
                    <div>
                        <p className="caps">
                            {discipline?.name && <><CatalogText scope={"vampire"} value={discipline.name} />{' · '}</>}
                            <SiteText contentKey="vampire.text.01249" /><CatalogText scope={"vampire"} value={power.level} />
                        </p>
                        <h2 className="dialog__title" id={titleId}><CatalogText scope={"vampire"} value={power.name} /></h2>
                    </div>
                    <button type="button" className="dialog__x" onClick={onClose} aria-label={siteText("vampire.text.01248")}>
                        <X className="ic" aria-hidden="true" />
                    </button>
                </header>

                <dl className="meta">
                    <div><dt><SiteText contentKey="vampire.text.01250" /></dt><dd>{cost > 0 ? siteText("vampire.text.03108", { v0: cost }) : siteText("vampire.text.01251")}</dd></div>
                    <div><dt><SiteText contentKey="vampire.text.01252" /></dt><dd><CatalogText scope={"vampire"} value={durationLabel} /></dd></div>
                    {knowsVitae && (
                        <div className={`meta__res${canPay ? '' : ' meta__res--low'}`}>
                            <dt className="sr-only"><SiteText contentKey="vampire.text.01593" /></dt>
                            <dd>{siteText("vampire.text.02983", { v0: vitae, v1: maxVitae })}</dd>
                        </div>
                    )}
                </dl>

                <p className="dialog__desc"><CatalogText scope={"vampire"} value={power.description} /></p>

                {DURATION_NOTES[power.duration] && (
                    <p className="durnote"><DurationIcon duration={power.duration} /><SiteText contentKey={DURATION_NOTES[power.duration]} /></p>
                )}

                {showPreview && (
                    <div className="conseq">
                        <p className="conseq__line">
                            <span className="conseq__k"><SiteText contentKey="vampire.text.03104" /></span>{' '}
                            <span className="sr-only">{siteText("vampire.text.03040", { v1: vitae, v2: after, v3: thirstNow, v4: thirstAfter })}</span>
                            <span className="nowrap" aria-hidden="true">
                                {siteText("vampire.text.01593")} <b>{vitae}</b> <ArrowRight className="ic" /> <b>{after}</b> / {maxVitae}
                            </span>
                            <span className="nowrap" aria-hidden="true">
                                <span className="sep">·</span> {siteText("vampire.text.03037")} <b>{thirstNow}</b> <ArrowRight className="ic" /> <b>{thirstAfter}</b>
                            </span>
                        </p>
                        <span className="thirst-pips conseq__pips" aria-hidden="true">
                            {PIPS.map(i => <i key={i} className={i < thirstNow ? 'on' : i < thirstAfter ? 'next' : undefined} />)}
                        </span>
                        <p className="conseq__help"><SiteText contentKey="vampire.text.03102" /></p>
                    </div>
                )}
                {leadsToFrenzy && (
                    <div className="notice notice--frenzy" role="alert">
                        <AlertTriangle className="ic" aria-hidden="true" />
                        <p><SiteText contentKey="vampire.text.03103" /></p>
                    </div>
                )}

                {shortfall && (
                    <p className="fb fb--err" id={reasonId} role="status">
                        <span className="err-ic" aria-hidden="true">!</span><span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
                        <span className="fb__t">{shortfallText}</span>
                    </p>
                )}
                {feedback && (feedback.ok ? (
                    <p className="fb fb--ok" role="status"><Check className="ic" aria-hidden="true" /><span className="fb__t">{feedback.text}</span></p>
                ) : (
                    <p className="fb fb--err" role="status">
                        <span className="err-ic" aria-hidden="true">!</span><span className="err-tag"><SiteText contentKey="vampire.text.01283" /></span>
                        <span className="fb__t">{feedback.text}</span>
                    </p>
                ))}

                <div className="dialog__actions">
                    <button type="button" className="btn btn--outline" onClick={onClose}><SiteText contentKey="vampire.text.01248" /></button>
                    {canUse && (
                        <button
                            type="button"
                            className="btn btn--primary"
                            onClick={useNow}
                            aria-disabled={canPay ? undefined : 'true'}
                            aria-describedby={canPay ? undefined : reasonId}
                            aria-busy={busy ? 'true' : undefined}
                        >{siteText("vampire.text.02981", { v0: cost })}</button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default DisciplineDetailModal;
