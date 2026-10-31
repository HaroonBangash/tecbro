/**
 * The size charts and how to measure, content block `size.guide`: the source
 * for the size guide page, its advisor, and the size chart on product pages.
 *
 * A chart is its column headings and one line per size, cells split by "|",
 * so a row edits as one line in the admin. The advisor reads the numbers out
 * of the cells: a range's top end, or a single figure.
 */
export const seedSize = {
  'size.guide': {
    heading: 'Size guide',
    lead: 'Answer a few questions for a recommended size, or look it up in the charts. Measurements are body measurements.',
    note: 'A guide, not a guarantee. If you are between sizes, take the larger one. Sizing a crew? Ask us before ordering and we will confirm it for you.',
    men: {
      heading: 'Men’s sizes',
      columns: ['Size', 'Chest', 'Waist', 'Sleeve', 'Inseam'],
      rows: [
        'XS | 30 - 32 | 26 | 31 | 29',
        'S | 34 - 36 | 28 - 30 | 32 | 29.5',
        'M | 38 - 40 | 32 - 34 | 33 | 30',
        'L | 42 - 44 | 36 - 38 | 34 | 30.5',
        'XL | 46 - 48 | 40 - 42 | 35 | 31',
        '2XL | 50 - 52 | 44 - 46 | 36 | 31.5',
        '3XL | 54 - 56 | 48 - 50 | 37 | 32',
        '4XL | 58 - 60 | 52 - 54 | 38 | 32.5',
        '5XL | 62 - 64 | 56 - 58 | 39 | 33',
      ],
    },
    women: {
      heading: 'Women’s sizes',
      columns: ['Size', 'Bust', 'Waist', 'Hips', 'Inseam', 'Dress size'],
      rows: [
        'XS | 32 - 33 | 24 - 26 | 34 - 36 | 28.5 | 0 - 2',
        'S | 34 - 36 | 27 - 29 | 37 - 39 | 29 | 4 - 6',
        'M | 37 - 39 | 30 - 32 | 40 - 42 | 29.5 | 8 - 10',
        'L | 40 - 43 | 33 - 35 | 43 - 45 | 30 | 12 - 14',
        'XL | 44 - 47 | 36 - 38 | 46 - 49 | 31 | 16 - 18',
        '2XL | 48 - 51 | 39 - 41 | 50 - 53 | 31.5 | 20 - 22',
        '3XL | 52 - 55 | 42 - 45 | 54 - 57 | 32 | 24 - 26',
      ],
    },
    gloves: {
      heading: 'Glove sizes',
      image: 'art/size-chart-gloves.webp',
      imageAlt: 'Glove sizing chart: measure around the palm. XS 5.5 to 6 inches, S 6.5 to 7, M 7.5 to 8, L 8.5 to 9, XL 9.5 to 10, XXL 10.5 to 11.',
      columns: ['Size', 'Hand (in)', 'Hand (cm)'],
      rows: ['XS | 5.5 - 6 | 14 - 15.2', 'S | 6.5 - 7 | 16.5 - 17.8', 'M | 7.5 - 8 | 19.1 - 20.3', 'L | 8.5 - 9 | 21.6 - 22.9', 'XL | 9.5 - 10 | 24.1 - 25.4', 'XXL | 10.5 - 11 | 26.7 - 27.9'],
    },
    headwear: {
      heading: 'Headwear sizes',
      image: 'art/size-chart-hats.webp',
      imageAlt: 'Hat size chart: measure the circumference of the head. S 55 cm, M 57 cm, L 59 cm, XL 61 cm.',
      columns: ['Size', 'Head (cm)'],
      rows: ['S | 55', 'M | 57', 'L | 59', 'XL | 61'],
    },
    tips: [
      'Use a flexible tape measure, against the skin or over one thin layer.',
      'Insulated workwear should fit loosely, so round every measurement up to the next inch.',
      'Your waist matters most. If you fall between two sizes, take the larger one.',
    ],
    measures: [
      { title: 'Chest', body: 'With your arms relaxed at your sides, measure around the fullest part of your chest, under the armpits and across the shoulder blades. Keep the tape level.' },
      { title: 'Waist', body: 'Measure around your natural waist, below the last rib and above the hip bones, breathing normally.' },
      { title: 'Sleeve', body: 'With your arm straight out to the side, measure from the centre of your back to your wrist, and round up.' },
      { title: 'Inseam', body: 'Measure from the top of the inner leg down to the top of your shoe.' },
      { title: 'Gloves', body: 'Measure around the widest part of your dominant hand, just below the knuckles.' },
      { title: 'Headwear', body: 'Measure around your head just above the ears and across the forehead, where a hat would sit.' },
    ],
  },
};
