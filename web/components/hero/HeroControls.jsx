'use client';

/**
 * Hero navigation: a bar per campaign, filling as the active one plays.
 *
 * Drawn rather than taken from Swiper's defaults, because default carousel
 * dots are the single clearest tell that a site has a plugin bolted on. The
 * bars still say how many campaigns are running and which one is showing,
 * without numerals competing with the headline above them.
 *
 * The count is not lost to assistive technology: each button's aria-label
 * still states which campaign it is and how many there are.
 *
 * The progress bar is a CSS animation keyed on the slide index, restarted by
 * React replacing the node. Deriving it from Swiper's autoplay timer instead
 * would mean a rAF loop for a purely decorative line.
 *
 * Accessibility: this is a tablist over the slides. Arrow keys move between
 * campaigns, each button states which campaign it selects, and the pair of
 * prev/next controls is there for anyone who would rather step through.
 */
import Icon from '../Icon';
import { useT } from '../../lib/i18n/client';

export default function HeroControls({
  slides, index, onSelect, onPrev, onNext, autoplayMs = 6500, running = true,
}) {
  const t = useT();
  const onKeyDown = e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); onNext(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); onPrev(); }
  };

  return (
    <div className="hctl">
      <div className="hctl__inner">
        <div
          className="hctl__list"
          role="tablist"
          aria-label={t('Choose a campaign')}
          onKeyDown={onKeyDown}
        >
          {slides.map((slide, i) => {
            const current = i === index;
            return (
              <button
                key={slide.id || i}
                type="button"
                role="tab"
                aria-selected={current}
                tabIndex={current ? 0 : -1}
                className={`hctl__item${current ? ' is-current' : ''}`}
                onClick={() => onSelect(i)}
                aria-label={t('Campaign {n} of {total}: {title}', { n: i + 1, total: slides.length, title: slide.title || '' })}
              >
                <span className="hctl__track" aria-hidden="true">
                  {current && (
                    <span
                      key={`${index}-${running}`}
                      className="hctl__fill"
                      style={{ animationDuration: `${autoplayMs}ms`,
                               animationPlayState: running ? 'running' : 'paused' }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hctl__arrows">
          <button type="button" onClick={onPrev} aria-label={t('Previous campaign')}>
            <Icon name="chevron" size={17} style={{ transform: 'rotate(180deg)' }} />
          </button>
          <button type="button" onClick={onNext} aria-label={t('Next campaign')}>
            <Icon name="chevron" size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
