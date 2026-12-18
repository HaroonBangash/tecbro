/**
 * Care-label QR codes (Dec 2026). A QR code printed on a garment's hang tag
 * or care label opens that product's care page on the website
 * (web/app/[lang]/care/[slug]): washing, materials and sizes, nothing to buy.
 *
 * That is the one way the shop may bring an Amazon buyer to tecbro.co: product
 * information on the product itself. Coupons or "order from our website"
 * cards in Amazon parcels are against Amazon's rules, so the care page has no
 * offers on it.
 *
 * The link always names the real shop (SHOP_URL, tecbro.co), even from a test
 * copy: the code is printed and scanned by customers. The utm_ tags let Google
 * Analytics count the scans (Admin › Analytics › sources: "care-label").
 */
import QRCode from 'qrcode';

const SHOP = (process.env.SHOP_URL || 'https://tecbro.co').replace(/\/+$/, '');

export const careUrl = slug =>
  `${SHOP}/care/${encodeURIComponent(slug)}?utm_source=care-label&utm_medium=qr`;

/* M: about 15% of the code can be scuffed or creased and it still scans;
   margin 4: the white border scanners expect around a code */
const OPTS = { errorCorrectionLevel: 'M', margin: 4, color: { dark: '#000000', light: '#ffffff' } };

/** the code as an SVG (sharp at any size, for the label printer) or a PNG */
export async function careQr(slug, format = 'svg', width = 1200) {
  const url = careUrl(slug);
  if (format === 'png') {
    const px = Math.min(3000, Math.max(200, Number(width) || 1200));
    return { type: 'image/png', body: await QRCode.toBuffer(url, { ...OPTS, type: 'png', width: px }), url };
  }
  return { type: 'image/svg+xml', body: await QRCode.toString(url, { ...OPTS, type: 'svg' }), url };
}
