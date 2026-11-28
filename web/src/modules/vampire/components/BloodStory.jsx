import CatalogText from '../../../core/content/CatalogText';
import SiteText from '../../../core/content/SiteText';
import { siteText, useSiteContent } from '../../../core/content/store';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getClanDescription } from '../../../data/clanDescriptions';

// « Votre sang » (vitae v7) : photo du verre, récit du stade, Malédiction du Clan (surface corrompue).
// Sur ordinateur tout est déplié ; sous 760 px, récit et Malédiction se replient (en-têtes boutons).
export default function BloodStory({ stage, clan, zenith = false }) {
  useSiteContent();
  const [storyOpen, setStoryOpen] = useState(false);
  const [baneOpen, setBaneOpen] = useState(false);
  const bane = clan ? getClanDescription(clan) : null;
  return (
    <section className={`blood${zenith ? ' blood--zenith' : ''}`} aria-label={siteText('vampire.text.03088')}>
      <div className="blood__img" aria-hidden="true" />
      <div className={`fold${storyOpen ? ' is-open' : ''}`}>
        <button type="button" className="fold__head" aria-expanded={storyOpen} onClick={() => setStoryOpen(!storyOpen)}>
          <span className="fold__title h-block"><CatalogText scope="vampire" value={stage.title} /></span>
          <ChevronDown className="ic chev" aria-hidden="true" />
        </button>
        <div className="fold__body"><p className="stage-txt">« <CatalogText scope="vampire" value={stage.description} /> »</p></div>
      </div>
      {bane && (
        <div className={`bane fold${baneOpen ? ' is-open' : ''}`}>
          <button type="button" className="fold__head" aria-expanded={baneOpen} onClick={() => setBaneOpen(!baneOpen)}>
            <span>
              <span className="caps bane__kicker"><SiteText contentKey="vampire.text.01597" /></span>
              <span className="fold__title bane__name"><CatalogText scope="vampire" value={bane.bane} /></span>
            </span>
            <ChevronDown className="ic chev" aria-hidden="true" />
          </button>
          <div className="fold__body"><p><CatalogText scope="vampire" value={bane.baneDescription} /></p></div>
        </div>
      )}
    </section>
  );
}
