import { getProducts, getContent, block } from '../../../lib/api';
import { pageUrl, abs } from '../../../lib/seo';
import { imageUrl } from '../../../lib/format';

/**
 * The product feed for Google Merchant Center (free listings in Google
 * Shopping, Images and Search): https://tecbro.co/feeds/google-products.xml.
 * One item per size and colour, grouped by product, at today's price (the
 * sale price while a product is in the sale), with stock, photos and the
 * shop's delivery charge. Merchant Center fetches it once a day, so a price
 * or stock change in the admin reaches Google by itself.
 */
export const revalidate = 900;

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const money = n => `${(Math.round(Number(n) * 100) / 100).toFixed(2)} USD`;
const TYPE = {
  coveralls: 'Workwear > Insulated Coveralls', 'jackets-parkas': 'Workwear > Insulated Jackets & Parkas',
  'bib-overalls': 'Workwear > Insulated Bib Overalls', gloves: 'Workwear > Insulated Work Gloves',
  headwear: 'Workwear > Headwear', accessories: 'Workwear > Accessories',
};
/* Google picks its own category from the title and photos; ours goes in product_type */

export async function GET() {
  const [products, content] = await Promise.all([getProducts({}), getContent()]);
  const ship = block(content, 'shipping');
  const standard = Number(ship.standard ?? 10), free = Number(ship.freeThreshold ?? 50);

  const items = (products.items || []).filter(p => p.published !== false).flatMap(p => {
    const link = pageUrl(`/product/${p.slug}`, 'en');
    const images = (p.images || []).map(i => abs(imageUrl(i)));
    const description = [p.tagline, ...(p.description || []), (p.features || []).length ? `Features: ${p.features.join('; ')}.` : '']
      .filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 4900);
    const percent = Number(p.salePercent) || 0;
    return (p.variants || []).map(v => {
      const list = Number(v.price);
      const now = percent ? (Math.floor(Math.round(list * (100 - percent)) / 100) || Math.round(list * (100 - percent)) / 100) : list;   // whole dollars, as charged
      const oneSize = /^os$/i.test(v.size || '');
      return `  <item>
    <g:id>${esc(v.sku)}</g:id>
    <g:item_group_id>${esc(p.sku)}</g:item_group_id>
    <title>${esc([p.title, v.color, oneSize ? '' : `Size ${v.size}`].filter(Boolean).join(' - ').slice(0, 150))}</title>
    <description>${esc(description)}</description>
    <link>${esc(link)}</link>
    <g:image_link>${esc(images[0] || '')}</g:image_link>
${images.slice(1, 11).map(i => `    <g:additional_image_link>${esc(i)}</g:additional_image_link>`).join('\n')}
    <g:availability>${v.inStock ? 'in_stock' : 'out_of_stock'}</g:availability>
    <g:price>${money(list)}</g:price>
${percent ? `    <g:sale_price>${money(now)}</g:sale_price>\n` : ''}    <g:condition>new</g:condition>
    <g:brand>Tecbro</g:brand>
    <g:mpn>${esc(v.sku)}</g:mpn>
    <g:identifier_exists>no</g:identifier_exists>
    <g:product_type>${esc(TYPE[p.category] || 'Workwear')}</g:product_type>
    <g:color>${esc(v.color || 'Black')}</g:color>
    <g:size>${esc(oneSize ? 'One Size' : v.size)}</g:size>
    <g:size_system>US</g:size_system>
    <g:gender>unisex</g:gender>
    <g:age_group>adult</g:age_group>
    <g:shipping>
      <g:country>US</g:country>
      <g:service>Standard (5-7 business days)</g:service>
      <g:price>${money(now >= free ? 0 : standard)}</g:price>
    </g:shipping>
    <g:min_handling_time>0</g:min_handling_time>
    <g:max_handling_time>2</g:max_handling_time>
  </item>`;
    });
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
  <title>Tecbro</title>
  <link>${esc(pageUrl('/', 'en'))}</link>
  <description>Tecbro CHILL-BLOC® insulated workwear</description>
${items.join('\n')}
</channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}
