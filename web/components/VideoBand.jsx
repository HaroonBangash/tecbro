'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

/**
 * The brand film, as a band of its own.
 *
 * Full width at the film's own 16:9, so nothing is cropped -- the titles in it
 * are placed for that frame, and a letterbox or a crop would cut them.
 *
 * It is a heavy file, so nothing is fetched until someone has actually
 * scrolled to it: `preload="none"` means the browser does nothing with the
 * source until play() asks it to, and an observer is what asks. The same
 * observer pauses it on the way out, so a film nobody is looking at is not
 * still decoding frames further down the page.
 *
 * Muted and looping, which is the only way a browser will start a video on its
 * own, and the right way round for a silent film: this one carries no audio
 * track at all, so there is no sound control to offer.
 *
 * Anyone who has asked for reduced motion gets the poster and a play button
 * rather than nineteen seconds of movement they did not ask for.
 */
export default function VideoBand({ block = {} }) {
  const src = block.src;
  const ref = useRef(null);
  const [on, setOn] = useState(true);        // does the viewer want it running
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const set = () => { setReduced(m.matches); setOn(!m.matches); };
    set();
    m.addEventListener?.('change', set);
    return () => m.removeEventListener?.('change', set);
  }, []);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;

    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && on) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.25 });

    io.observe(v);
    return () => io.disconnect();
  }, [on]);

  if (!src) return null;

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) { setOn(true); v.play().catch(() => {}); }
    else { setOn(false); v.pause(); }
  };

  return (
    <section className="section vband" aria-label={block.label || 'Tecbro film'}>
      <div className="vband__frame">
        <video
          ref={ref}
          className="vband__video"
          src={src}
          poster={block.poster}
          muted
          loop
          playsInline
          preload="none"
          /* not a control surface: it has no audio and one button below */
          tabIndex={-1}
          aria-hidden="true"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />

        <button
          type="button"
          className="vband__toggle"
          onClick={toggle}
          aria-label={playing ? 'Pause the film' : 'Play the film'}
        >
          <Icon name={playing ? 'pause' : 'play'} size={18} filled />
        </button>

        {reduced && !playing && <span className="vband__hint">Press play</span>}
      </div>
    </section>
  );
}
