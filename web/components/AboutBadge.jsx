/**
 * The round green badge in the homepage About row: the brand mark, still, in
 * the middle, and the rating set round the edge, turning slowly clockwise.
 *
 * The words come from the content (`home.about.badge`, phrases split on ✦).
 * Only the ring turns: it is its own layer, so the turn is a compositor-only
 * transform and costs nothing while the page scrolls. With reduced motion
 * it stays still.
 */
const R = 70;                          // radius of the line the letters stand on
const RING = 2 * Math.PI * R;

export default function AboutBadge({ text }) {
  const phrases = String(text || '').split('✦').map(s => s.trim()).filter(Boolean);
  if (!phrases.length) return null;
  // twice round at least, so the ring reads like the badge: phrase, star, phrase, star
  const run = phrases.length === 1 ? [phrases[0], phrases[0]] : phrases;
  return (
    <div className="about-badge" role="img" aria-label={phrases[0]}>
      <svg className="about-badge__ring" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          {/* starts at nine o'clock and runs clockwise over the top */}
          <path id="about-badge-path" d={`M ${100 - R},100 a ${R},${R} 0 1,1 ${R * 2},0 a ${R},${R} 0 1,1 ${-R * 2},0`} />
        </defs>
        <text>
          <textPath href="#about-badge-path" textLength={RING - 6} lengthAdjust="spacing">
            {run.map((p, i) => (
              <tspan key={i}>{p.toUpperCase()}<tspan className="about-badge__star">{' ★ '}</tspan></tspan>
            ))}
          </textPath>
        </text>
      </svg>
      {/* the Tecbro mark (public/img/brand/tecbro-mark.svg), in white */}
      <svg className="about-badge__mark" viewBox="40 30 2160 2340" aria-hidden="true">
        <path d="M1158.59 405.13l-6.39 489.23c606.67,123.88 582.41,875.39 -13.79,972.23l-6.37 487.68c1256.01,-67.29 1322.79,-1826.86 26.55,-1949.14z" />
        <path d="M1030.97 893.72l6.46 -494.41 -478.24 -5.65c-73.21,-202.03 -227.71,-325.04 -486.33,-346.81l-15.24 1334c20.81,517.27 395.77,942.27 952.38,973.54l6.4 -490.01c-290.66,-49.33 -443.78,-257.22 -446.66,-526.47l5.87 -449.58 455.36 5.39z" />
      </svg>
    </div>
  );
}
