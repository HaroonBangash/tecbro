'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

/**
 * The brand film, as a band of its own.
 *
 * Full width at the film's own 16:9, uncropped on a phone too.
 *
 * Nothing is fetched until someone is nearly there: `preload="none"` means the
 * browser does nothing with the source until play() asks it to, and an observer
 * is what asks, a little before the band comes into view so it is ready when it
 * arrives. The same observer pauses it on the way out, so a film nobody is
 * looking at is not still decoding frames further down the page.
 *
 * Muted and looping, which is the only way a browser will start a video on its
 * own, and the right way round for a silent film: this one carries no audio
 * track at all, so there is no sound control to offer.
 *
 * Anyone who has asked for reduced motion gets the poster and a play button
 * rather than a film's worth of movement they did not ask for.
 *
 * Full screen, beside the play button: on a phone held upright the band is a
 * 16:9 strip a quarter of the screen high, and the only way to see the film
 * bigger without cutting its captions is the whole screen, sideways. The band
 * itself goes full screen (its buttons with it), and on a touch screen it
 * asks to turn to landscape, which Android allows; elsewhere the viewer turns
 * the phone. An iPhone lets only a video element go full screen, so there it
 * opens in the phone's own player.
 */
export default function VideoBand({ block = {} }) {
  const src = block.src;
  const ref = useRef(null);
  const frame = useRef(null);
  const [full, setFull] = useState(false);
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
    }, { threshold: 0.25, rootMargin: '0px 0px 40% 0px' });

    io.observe(v);
    return () => io.disconnect();
  }, [on]);

  useEffect(() => {
    const change = () => {
      const now = !!(document.fullscreenElement || document.webkitFullscreenElement);
      setFull(now);
      if (!now) try { screen.orientation?.unlock?.(); } catch {}
    };
    document.addEventListener('fullscreenchange', change);
    document.addEventListener('webkitfullscreenchange', change);
    return () => {
      document.removeEventListener('fullscreenchange', change);
      document.removeEventListener('webkitfullscreenchange', change);
    };
  }, []);

  if (!src) return null;

  const toggleFull = async () => {
    const f = frame.current, v = ref.current;
    if (!f || !v) return;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      return;
    }
    setOn(true);
    v.play().catch(() => {});
    const request = f.requestFullscreen || f.webkitRequestFullscreen;
    if (!request) { v.webkitEnterFullscreen?.(); return; }   // iPhone
    try { await request.call(f, { navigationUI: 'hide' }); }
    catch { v.webkitEnterFullscreen?.(); return; }
    /* sideways on a phone, where the browser allows it; nothing happens elsewhere */
    if (window.matchMedia('(pointer: coarse)').matches) screen.orientation?.lock?.('landscape').catch(() => {});
  };

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) { setOn(true); v.play().catch(() => {}); }
    else { setOn(false); v.pause(); }
  };

  return (
    <section className="section vband" aria-label={block.label || 'Tecbro film'}>
      <div className="vband__frame" ref={frame}>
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

        <button
          type="button"
          className="vband__toggle vband__toggle--full"
          onClick={toggleFull}
          aria-label={full ? 'Leave full screen' : 'Watch the film full screen'}
        >
          <Icon name={full ? 'shrink' : 'expand'} size={18} stroke={2.2} />
        </button>

        {reduced && !playing && <span className="vband__hint">Press play</span>}
      </div>
    </section>
  );
}
