/**
 * Small country flags for the currency switcher, drawn here rather than as
 * emoji, which Windows shows as two letters.
 */
const Union = () => (
  <>
    <rect width="30" height="20" fill="#012169" />
    <path d="M0 0 30 20M30 0 0 20" stroke="#fff" strokeWidth="4" />
    <path d="M0 0 30 20M30 0 0 20" stroke="#c8102e" strokeWidth="1.6" />
    <path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" />
    <path d="M15 0v20M0 10h30" stroke="#c8102e" strokeWidth="3.4" />
  </>
);

const FLAGS = {
  USD: (
    <>
      <rect width="30" height="20" fill="#fff" />
      {[0, 2, 4, 6, 8, 10, 12].map(i => <rect key={i} y={(i * 20) / 13} width="30" height={20 / 13} fill="#b22234" />)}
      <rect width="13" height={(7 * 20) / 13} fill="#3c3b6e" />
      {[[2, 2], [5, 2], [8, 2], [11, 2], [3.5, 4.2], [6.5, 4.2], [9.5, 4.2], [2, 6.4], [5, 6.4], [8, 6.4], [11, 6.4], [3.5, 8.6], [6.5, 8.6], [9.5, 8.6]]
        .map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r=".6" fill="#fff" />)}
    </>
  ),
  GBP: <Union />,
  EUR: (
    <>
      <rect width="30" height="20" fill="#003399" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <circle key={i} cx={(15 + 6 * Math.sin(a)).toFixed(2)} cy={(10 - 6 * Math.cos(a)).toFixed(2)} r="1" fill="#ffcc00" />;
      })}
    </>
  ),
  CAD: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <rect width="7.5" height="20" fill="#d80621" />
      <rect x="22.5" width="7.5" height="20" fill="#d80621" />
      <path fill="#d80621" d="m15 3 1.4 2.6 1.5-.8-.6 3.2 2-2 .5 1.1 2.2-.4-.8 2.4 1.1.6-3.1 2.5.4 1.4-3.1-.4.1 3.3h-1.2l.1-3.3-3.1.4.4-1.4-3.1-2.5 1.1-.6-.8-2.4 2.2.4.5-1.1 2 2-.6-3.2 1.5.8z" />
    </>
  ),
  AUD: (
    <>
      <rect width="30" height="20" fill="#012169" />
      <g transform="scale(.5)"><Union /></g>
      <circle cx="7.5" cy="15" r="2" fill="#fff" />
      {[[22.5, 3.4], [18.6, 8.2], [26.4, 7], [22.5, 16.4]].map(([cx, cy]) => <circle key={cx + cy} cx={cx} cy={cy} r="1.1" fill="#fff" />)}
      <circle cx="24" cy="10.6" r=".6" fill="#fff" />
    </>
  ),
};

export default function Flag({ code, width = 22 }) {
  return (
    <svg className="flag" viewBox="0 0 30 20" width={width} height={(width * 2) / 3} aria-hidden="true" focusable="false">
      {FLAGS[code]}
    </svg>
  );
}
