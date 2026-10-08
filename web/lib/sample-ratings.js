/**
 * !! PLACEHOLDER STAR RATINGS -- MUST BE REPLACED OR SWITCHED OFF BEFORE LAUNCH !!
 *
 * Dummy ratings for the product cards, at the owner's request while the site
 * is in development. No customer gave these: the shop has no per-product
 * review data yet. Showing ratings customers did not give is illegal in the
 * US under the FTC's rule on fake reviews (16 CFR 465), which covers star
 * ratings and review counts as well as written reviews.
 *
 * Before launch, either set SHOW_SAMPLE_RATINGS to false (every card drops its
 * stars) or replace RATINGS with real figures from the review platform.
 */

export const SHOW_SAMPLE_RATINGS = true;

/* rating out of 5, and the number of reviews behind it -- all invented */
const RATINGS = {
  'chill-bloc-coveralls-with-hood':        { rating: 4.8, count: 42, placeholder: true },
  'chill-bloc-coveralls-without-hood':     { rating: 4.7, count: 31, placeholder: true },
  'chill-blochivis-coveralls':             { rating: 4.8, count: 27, placeholder: true },
  'chill-bloccamo-coveralls':              { rating: 4.6, count: 18, placeholder: true },
  'chill-bloc-bib-overalls':               { rating: 4.7, count: 36, placeholder: true },
  'chill-blocparka':                       { rating: 4.6, count: 24, placeholder: true },
  'chill-bloc-boreal-jacket':              { rating: 4.5, count: 29, placeholder: true },
  'chill-bloc-polarlite-parka':            { rating: 4.4, count: 15, placeholder: true },
  'chill-bloc-coldshield-gloves':          { rating: 4.7, count: 53, placeholder: true },
  'chill-bloc-leather-grip-gloves':        { rating: 4.5, count: 22, placeholder: true },
  'chill-bloc-neo-grip-gloves':            { rating: 4.3, count: 17, placeholder: true },
  'chill-bloc-softshell-insulated-gloves': { rating: 4.4, count: 19, placeholder: true },
  'chill-bloc-fleece-balaclava':           { rating: 4.6, count: 38, placeholder: true },
  'chill-bloc-flex-balaclava':             { rating: 4.5, count: 14, placeholder: true },
  'chill-bloc-fleece-gaiter':              { rating: 4.4, count: 21, placeholder: true },
  'chill-bloc-fleece-headband':            { rating: 4.3, count: 12, placeholder: true },
  'tecbro-key-holder':                     { rating: 4.8, count: 9,  placeholder: true },
};

/** The rating to show for a product, or null when there is none to show. */
export function ratingFor(slug) {
  if (!SHOW_SAMPLE_RATINGS) return null;
  return RATINGS[slug] || null;
}
