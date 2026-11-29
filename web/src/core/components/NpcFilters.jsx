import React, { useId } from 'react';
import SiteText from '../content/SiteText';
import { siteText, useSiteContent } from '../content/store';

const PUBLICATION = [['all', 'vampire.text.03131'], ['published', 'vampire.text.03132'], ['private', 'vampire.text.03133']];
const SORTS = [['name', 'vampire.text.03128'], ['potency-desc', 'vampire.text.03129'], ['potency-asc', 'vampire.text.03130']];

// Filtres de la liste PNJ (cain v3) : publié / privé en segment (radios), clan, tri par Puissance, et le compteur.
// value : { publication, clan, sort } ; clans : [[clé, nom affiché]] ; onChange(patch).
export default function NpcFilters({ value, onChange, clans, count }) {
  useSiteContent();
  const id = useId();
  return (
    <div className="filters">
      <fieldset className="seg seg--3">
        <legend className="sr-only"><SiteText contentKey="vampire.text.03134" /></legend>
        {PUBLICATION.map(([key, label]) => (
          <label key={key} className="seg__opt">
            <input type="radio" name={`${id}-pub`} value={key} checked={value.publication === key}
              onChange={() => onChange({ publication: key })} />
            <span><SiteText contentKey={label} /></span>
          </label>
        ))}
      </fieldset>
      <div className="filters__sel">
        <label className="sr-only" htmlFor={`${id}-clan`}><SiteText contentKey="vampire.text.00029" /></label>
        <select id={`${id}-clan`} className="input select select--sm" value={value.clan} onChange={e => onChange({ clan: e.target.value })}>
          <option value="">{siteText('vampire.text.03127')}</option>
          {clans.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          <option value="none">{siteText('vampire.text.00023')}</option>
        </select>
        <label className="sr-only" htmlFor={`${id}-sort`}><SiteText contentKey="vampire.text.03135" /></label>
        <select id={`${id}-sort`} className="input select select--sm" value={value.sort} onChange={e => onChange({ sort: e.target.value })}>
          {SORTS.map(([key, label]) => <option key={key} value={key}>{siteText(label)}</option>)}
        </select>
      </div>
      <p className="filters__count" role="status">{siteText('vampire.text.03136', { v0: count })}</p>
    </div>
  );
}
