/** The icon set the template uses, redrawn as inline SVG so there is no icon font. */
const PATHS = {
  search: 'M11 3a8 8 0 1 0 4.9 14.32l4.39 4.39 1.42-1.42-4.39-4.39A8 8 0 0 0 11 3Zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z',
  account: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-5 0-9 2.5-9 5.5V22h18v-2.5c0-3-4-5.5-9-5.5Z',
  // a solid trolley: handle, basket, rail and two wheels, as one shape
  cart: 'M2.4 2.6h2.9a1.15 1.15 0 0 1 1.11.85L6.75 5.5H21a1 1 0 0 1 .97 1.26l-1.98 7.35a1.45 1.45 0 0 1-1.4 1.07H8.63l.34 1.27h10.2v1.95H8.23a1.15 1.15 0 0 1-1.11-.85L3.6 4.55H2.4V2.6Z'
      + 'M9.75 19.25a1.95 1.95 0 1 1 0 3.9 1.95 1.95 0 0 1 0-3.9Z'
      + 'M17.6 19.25a1.95 1.95 0 1 1 0 3.9 1.95 1.95 0 0 1 0-3.9Z',
  heart: 'M12 21s-8-4.9-8-10.2A4.8 4.8 0 0 1 12 7.6 4.8 4.8 0 0 1 20 10.8C20 16.1 12 21 12 21Z',
  /* the light / dark switch (Nov 2026) */
  sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8',
  moon: 'M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z',
  /* the account page's menu (Nov 2026): a price tag, a map pin, a bank card, a padlock */
  tag: 'M3 12V4h8l10 10-8 8L3 12Zm5-4.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Zm0-9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  card: 'M3 6h18v12H3V6Zm0 4h18M6.5 15h4',
  lock: 'M6 11h12v10H6V11Zm3 0V8a3 3 0 0 1 6 0v3',
  shield: 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm-1 13-3.5-3.5 1.4-1.4L11 12.2l4.1-4.1 1.4 1.4L11 15Z',
  truck: 'M3 6h11v9H3V6Zm11 3h4l3 3v3h-7V9ZM7 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  return: 'M4 12a8 8 0 1 1 2.4 5.7M4 12V7m0 5h5',
  package: 'M12 2 3 6.5v11L12 22l9-4.5v-11L12 2Zm0 2.2 6.6 3.3L12 10.8 5.4 7.5 12 4.2ZM5 9.2l6 3v7.3l-6-3V9.2Zm8 10.3v-7.3l6-3v7.3l-6 3Z',
  boot: 'M7 3h4v8l7 3.5a3 3 0 0 1 1.7 2.7V21H7a4 4 0 0 1-4-4V3h4Zm0 12h4m-4 3h13',
  email: 'M3 5h18v14H3V5Zm0 0 9 7 9-7',
  phone: 'M4 4h4l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v4a16 16 0 0 1-16-16Z',
  arrow: 'M7 17 17 7M9 7h8v8',
  chevron: 'm9 6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
  forward: 'M5 12h14m-6-6 6 6-6 6',
  // the shop assistant (Chatbot.jsx)
  chat: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5v-7ZM8.5 10h.01M12 10h.01M15.5 10h.01',
  spark: 'M12 3.5 13.9 9 19.5 11 13.9 13 12 18.5 10.1 13 4.5 11 10.1 9 12 3.5ZM18.5 3v3M17 4.5h3',
  clip: 'M20 11.2 12.3 19a4.6 4.6 0 0 1-6.5-6.5l8.1-8.1a3.1 3.1 0 0 1 4.4 4.4l-8.1 8.1a1.55 1.55 0 0 1-2.2-2.2l7.4-7.4',
  image: 'M4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11A1.5 1.5 0 0 1 4.5 5ZM3 15.5l4.6-4.6 4.4 4.4 2.6-2.6L21 19M15.5 9.5h.01',
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6M9 17h4',
  up: 'M12 19V5m-6 6 6-6 6 6',
  restart: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.7h3.7',
  // a wrapped present: box, lid, ribbon down the middle and a bow
  // a snowflake: the cold rating (the product ring, Dec 2026)
  snow: 'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3.9 10.6 6.8 9.5l-.6-3M17.8 17.5l-.6-3 2.9-1.1M3.9 13.4l2.9 1.1-.6 3M17.8 6.5l-.6 3 2.9 1.1',
  gift: 'M4.5 11.5h15V21h-15v-9.5ZM3 7.5h18v4H3v-4ZM12 7.5V21M12 7.5S10.6 3.5 8.2 3.5a2 2 0 0 0 0 4H12Zm0 0s1.4-4 3.8-4a2 2 0 0 1 0 4H12Z',
  // a parcel going back: an arrow curling round to the left
  'return': 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  spin: 'M7 8.6C4.6 9.3 3 10.6 3 12c0 2.2 4 4 9 4s9-1.8 9-4-4-4-9-4m2-2-2 2 2 2',
  bag: 'M5.5 8h13l-1 12.5h-11L5.5 8Zm3.5 0V6.5a3 3 0 0 1 6 0V8m-3 3.5v5m-2.5-2.5h5',
  tape: 'M9 6a6 6 0 1 0 0 12h12v-6h-6M9 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm8.5 8.5v-2m2-2v4',
  ruler: 'M3 16.5 16.5 3 21 7.5 7.5 21 3 16.5Zm4.5-4.5 2 2m1.5-5.5 2 2m1.5-5.5 2 2',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  menu: 'M3 7h18M3 12h14M3 17h18',
  // back to top: a bar with an arrow rising off it
  top: 'M5 4h14M12 20V8m-5 5 5-5 5 5',
  check: 'm5 13 4 4 10-10',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  star: 'm12 3 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.4l6-.9L12 3Z',
  grid: 'M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z',
  list: 'M4 6h16M4 12h16M4 18h16',
  // three sliders, for the shop filters
  filter: 'M4 6h9m4 0h3M4 12h3m4 0h9M4 18h11m4 0h1M15 4v4M9 10v4M17 16v4',
  // the two-way arrow the template uses for compare, an eye for quick view
  compare: 'M7 7h13m0 0-3.5-3.5M20 7l-3.5 3.5M17 17H4m0 0 3.5-3.5M4 17l3.5 3.5',
  eye: 'M12 5.5c4.7 0 8.6 4 9.5 6.5-.9 2.5-4.8 6.5-9.5 6.5S3.4 14.5 2.5 12C3.4 9.5 7.3 5.5 12 5.5Zm0 3.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  trash: 'M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13',
  // full screen, in and out (the film, VideoBand.jsx)
  expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  shrink: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  // thumbs up, for "Helpful" on a review
  thumb: 'M7 10.5V20H4v-9.5h3Zm0 0L11 3c1.3 0 2.2 1 2.2 2.3V9h5.1a2 2 0 0 1 2 2.4l-1.3 6.9A2 2 0 0 1 17 20H7',
  // share: an arrow up out of a tray (the product page's copy-link button)
  share: 'M12 15V3.5m0 0L8 7.5m4-4 4 4M5 12v7.5h14V12',
  zoom: 'M11 3a8 8 0 1 0 4.9 14.32l4.39 4.39 1.42-1.42-4.39-4.39A8 8 0 0 0 11 3Zm0 4v8m-4-4h8',
  // the social accounts in the footer, as outlines in the set's own line
  instagram: 'M7.5 3h9A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3Zm4.5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.2-1.7h.01',
  tiktok: 'M14 3v11.8a3.6 3.6 0 1 1-3.6-3.6M14 3c.5 2.7 2.4 4.6 5.2 4.9',
  // drawn as solid shapes: these are only ever used with `filled`
  pause: 'M8 5h3.2v14H8V5Zm4.8 0H16v14h-3.2V5Z',
  play: 'M8 5.2 19 12 8 18.8V5.2Z',
};

/* Shapes, not outlines. They are drawn to be filled wherever they appear, so
   the component fills them whether or not the caller remembered to ask -- an
   outline-stroked solid shape renders as a smudge. */
const SOLID = new Set(['pause', 'play', 'cart']);

export default function Icon({ name, size = 20, stroke = 1.8, filled = false, ...rest }) {
  const d = PATHS[name];
  if (!d) return null;
  const solid = filled || SOLID.has(name);
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
      fill={solid ? 'currentColor' : 'none'}
      stroke={solid ? 'none' : 'currentColor'}
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
      {...rest}
    >
      <path d={d} />
    </svg>
  );
}
