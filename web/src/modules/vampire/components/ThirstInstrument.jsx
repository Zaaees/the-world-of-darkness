import React from 'react';
import { siteText, useSiteContent } from '../../../core/content/store';
import { thirstFromVitae } from '../lib/thirst';

const PIPS = [0, 1, 2, 3, 4];
const asCount = value => {
  const n = Number(value);
  return value == null || !Number.isFinite(n) ? 0 : Math.max(0, Math.round(n));
};

export default function ThirstInstrument({ vitae, max, preview, variant = 'mast' }) {
  useSiteContent();
  const current = asCount(vitae);
  const maximum = asCount(max);
  const thirst = thirstFromVitae(vitae, max);
  const frenzy = thirst === 5;
  const hasPreview = preview != null;
  const next = hasPreview ? thirstFromVitae(preview, max) : thirst;
  const frenzyText = siteText('vampire.text.03038');
  const valueText = siteText('vampire.text.03039', { v1: thirst, v2: current, v3: maximum });

  return (
    <div
      className={`thirst${frenzy ? ' thirst--frenzy' : ''}`}
      data-variant={variant}
      role="meter"
      aria-label={siteText('vampire.text.03037')}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={thirst}
      aria-valuetext={frenzy ? `${valueText}, ${frenzyText}` : valueText}
    >
      <span className="thirst__label">{siteText('vampire.text.03037')}</span>
      <span className="thirst-pips" aria-hidden="true">
        {PIPS.map(i => <i key={i} className={i < thirst ? 'on' : i < next ? 'next' : undefined} />)}
      </span>
      <span className="thirst__value">{thirst} <small>/ 5</small></span>
      <span className="thirst__vitae" aria-hidden="true">
        <b>{current}</b> / {maximum} {siteText('vampire.text.01593')}
        {frenzy && <span className="thirst__frenzy">{frenzyText}</span>}
      </span>
      {hasPreview && (
        <span className="thirst__preview">
          {siteText('vampire.text.03040', { v1: current, v2: asCount(preview), v3: thirst, v4: next })}
        </span>
      )}
    </div>
  );
}
