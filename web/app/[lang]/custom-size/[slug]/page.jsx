import { notFound } from 'next/navigation';
import { getProduct, getContent, block } from '../../../../lib/api';
import { customFields } from '../../../../lib/size-advisor';
import SubpageHead from '../../../../components/SubpageHead';
import CustomSizeForm from '../../../../components/CustomSizeForm';
import HowToMeasure from '../../../../components/HowToMeasure';
import { getT } from '../../../../lib/i18n/server';

export const revalidate = 30;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  const t = await getT();
  if (!product) return { title: t('Product not found') };
  return {
    title: t('Custom size: {name}', { name: product.title }),
    description: t('{name}, made to your own measurements.', { name: product.title }),
    robots: { index: false },
  };
}

/**
 * A custom size: the product made to the customer's own measurements, for
 * anyone the size chart does not fit. Reached from "Custom size" beside the
 * size chart on the product page.
 *
 * The form asks for exactly the measurements in this product's size chart --
 * hand for gloves, chest, waist, sleeve and inseam for the rest -- so if the
 * chart changes, the form follows it. Only products sold in more than one
 * size have a chart, and so a custom size; a one-size item has neither.
 */
export default async function CustomSizePage({ params }) {
  const { slug } = await params;
  const [product, content] = await Promise.all([getProduct(slug), getContent()]);
  if (!product || (product.sizes?.length || 0) < 2) notFound();
  const guide = block(content, 'size.guide');
  const fields = customFields(guide, product.category);
  if (!fields.length) notFound();
  const t = await getT();

  return (
    <>
      <SubpageHead
        crumbs={[{ label: t('Shop'), href: '/shop' }, { label: product.title, href: `/product/${product.slug}` }, { label: t('Custom size') }]}
        title={t('Custom size')}
        note={t('Not quite any of our sizes? Give us your measurements and we make it to fit you.')}
      />
      <section className="section csz">
        <div className="wrap">
          <CustomSizeForm product={product} fields={fields} />
        </div>
      </section>
      <HowToMeasure guide={guide} />
    </>
  );
}
