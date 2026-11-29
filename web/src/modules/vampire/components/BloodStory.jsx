import CatalogText from '../../../core/content/CatalogText';
import SiteText from '../../../core/content/SiteText';
import { siteText, useSiteContent } from '../../../core/content/store';
import { getClanDescription } from '../../../data/clanDescriptions';
import { useMediaQuery } from '../lib/useMediaQuery';
import Fold from './Fold';

const COMPACT_QUERY = '(max-width: 760px)';

// « Votre sang » (vitae v7) : photo du verre, récit du stade, Malédiction du Clan (surface corrompue).
export default function BloodStory({ stage, clan, zenith = false }) {
  useSiteContent();
  const compact = useMediaQuery(COMPACT_QUERY);
  const bane = clan ? getClanDescription(clan) : null;
  return (
    <section className={`blood${zenith ? ' blood--zenith' : ''}`} aria-label={siteText('vampire.text.03088')}>
      <div className="blood__img" aria-hidden="true" />
      <Fold level="h2" compact={compact}
        label={<span className="fold__title h-block"><CatalogText scope="vampire" value={stage.title} /></span>}>
        <p className="stage-txt">« <CatalogText scope="vampire" value={stage.description} /> »</p>
      </Fold>
      {bane && (
        <Fold level="h3" className="bane" compact={compact}
          label={<span>
            <span className="caps bane__kicker"><SiteText contentKey="vampire.text.01597" /></span>
            <span className="fold__title bane__name"><CatalogText scope="vampire" value={bane.bane} /></span>
          </span>}>
          <p><CatalogText scope="vampire" value={bane.baneDescription} /></p>
        </Fold>
      )}
    </section>
  );
}
