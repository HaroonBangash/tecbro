/**
 * The size charts and how to measure, content block `size.guide`: the source
 * for the size guide page, its advisor, and the size chart on product pages.
 *
 * A chart is its column headings and one line per size, cells split by "|",
 * so a row edits as one line in the admin. The advisor reads the numbers out
 * of the cells: a range's top end, or a single figure.
 *
 * Height and Weight in the men's chart are a reference, not tape
 * measurements: the product chart labels them without "(in)" and a custom
 * size does not ask for them (isTape in web/lib/size-advisor.js).
 */
export const seedSize = {
  'size.guide': {
    heading: 'Size guide',
    lead: 'Answer a few questions for a recommended size, or look it up in the charts. Measurements are body measurements, in inches.',
    note: 'A guide, not a guarantee. If you are between sizes, take the larger one. Sizing a crew? Ask us before ordering and we will confirm it for you.',
    men: {
      heading: 'Men’s sizes',
      columns: ['Size', 'Chest', 'Waist', 'Sleeve', 'Inseam', 'Height', 'Weight (lbs)'],
      rows: [
        `XS | 30 - 32 | 26 | 31 | 29 | 5'3" - 5'5" | Up to 140`,
        `S | 34 - 36 | 28 - 30 | 32 | 29.5 | 5'5" - 5'8" | Up to 165`,
        `M | 38 - 40 | 32 - 34 | 33 | 30 | 5'8" - 5'10" | Up to 190`,
        `L | 42 - 44 | 36 - 38 | 34 | 30.5 | 5'10" - 6'0" | Up to 210`,
        `XL | 46 - 48 | 40 - 42 | 35 | 31 | 6'0" - 6'1" | Up to 240`,
        `2XL | 50 - 52 | 44 - 46 | 36 | 31.5 | 6'1" - 6'2" | Up to 270`,
        `3XL | 54 - 56 | 48 - 50 | 37 | 32 | 6'2" - 6'4" | Up to 300`,
        `4XL | 58 - 60 | 52 - 54 | 38 | 32.5 | 6'4" - 6'5" | Up to 340`,
        `5XL | 62 - 64 | 56 - 58 | 39 | 33 | 6'5" - 6'6" | Up to 370`,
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
      columns: ['Size', 'Hand'],
      rows: ['S | 7 - 7.25', 'M | 7.5 - 8', 'L | 8.25 - 8.75', 'XL | 9 - 9.5', '2XL | 9.75 - 10.5'],
    },
    headwear: {
      heading: 'Headwear sizes',
      columns: ['Size', 'Head', 'Fitted hat size'],
      rows: ['S/M | 20.875 - 22.375 | 6.625 - 7.125', 'L/XL | 22.75 - 24.25 | 7.25 - 7.75', 'One size | Fits most | Fits most'],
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
