/**
 * The site's text pages: the four about pages and the five policies, each a
 * content block `page.<slug>` served at /<slug> (web/app/(store)/[page]).
 *
 * Carried over from the old tecbro.co (October 2026) and rewritten in one
 * register. The policies keep the old site's substance; the privacy notice
 * leaves out the parts of its template that described a business Tecbro is
 * not (credit accounts, credit reference agencies, debt collection, store
 * events, apps, call centres). They want a legal read before launch.
 *
 * A page is { title, lead, updated?, sections: [{ heading?, body?, list?, after? }] }:
 * paragraphs, then a bulleted list, then more paragraphs.
 */

const UPDATED = 'October 29, 2026';
const EMAIL = 'info@tecbro.co';

export const seedPages = {
  /* ---------------------------------------------------------------- about */
  'page.our-story': {
    title: 'Our Story',
    lead: 'Tecbro was founded on a simple conviction: cold-weather gear should do more than keep the weather out. It should allow people to do their best work in it.',
    sections: [
      {
        body: [
          'Tecbro grew out of first-hand experience in extreme environments. On industrial job sites, in cold-storage facilities and across exposed outdoor terrain, we saw how the cold erodes performance, safety and focus, and we set out to build protection that holds up when it matters most. Our aim is to help people work harder, go further and endure longer in the harshest conditions.',
        ],
      },
      {
        heading: 'Built from real experience',
        body: [
          'Our products are not designed in isolation. They are shaped by the workers, outdoor professionals and adventurers who face the cold every day. Their feedback informs every design decision and every choice of material, so the result is gear that can be relied upon without hesitation.',
        ],
      },
      {
        heading: 'The CHILL-BLOC® standard',
        body: ['The CHILL-BLOC® collection represents our commitment to innovation and performance. Every product is built around three principles:'],
        list: [
          'Rugged durability, to withstand demanding environments day after day',
          'Advanced insulation, for consistent and uncompromising warmth',
          'Functional design that supports movement, efficiency and comfort',
        ],
        after: ['We believe protection should never limit performance. It should enhance it.'],
      },
      {
        heading: 'Our commitment',
        body: [
          '“Good enough” has no place at Tecbro. We continually raise the standard for performance, comfort and reliability, so that our customers can stay focused on the job, the mission or the journey, whatever the weather.',
        ],
      },
    ],
  },

  'page.our-purpose': {
    title: 'Our Purpose',
    lead: 'Every day, our customers face the cold. Our purpose is to help them master it, not merely endure it.',
    sections: [
      {
        body: [
          'Tecbro gear is built to be tougher, warmer and smarter: to keep the people who wear it protected, mobile and confident in extreme conditions, whether on a freezing industrial site, across sub-zero terrain or in whatever the elements present.',
        ],
      },
      {
        heading: 'Innovation at the core',
        body: [
          'Innovation is central to everything we do, and we do not settle for “good enough”. Every material, every seam and every feature is engineered with a single aim: to make our products warmer, stronger and more reliable than the last. From adjustable fur-lined hoods to high-performance insulation and ergonomic construction, each detail exists to help the wearer perform at their best.',
        ],
      },
      {
        heading: 'More than equipment',
        body: [
          'Tecbro is about more than gear. We are driven by the belief that properly equipped people can meet any challenge with confidence. Our mission is to provide the protection, comfort and freedom of movement our customers need to stay safe and get the job done, however harsh the conditions.',
        ],
      },
    ],
  },

  'page.our-promise': {
    title: 'Our Promise',
    lead: 'Our products are built to withstand the toughest conditions, without exception.',
    sections: [
      {
        body: [
          'Every CHILL-BLOC® coverall, glove and bib overall is designed to keep its wearer warm, safe and performing at their best. We concentrate on what matters in real-world use: mobility, storage, insulation and protection from the elements.',
        ],
      },
      {
        heading: 'Proven where it counts',
        body: [
          'We spend time on the front line with the people who use our gear: visiting worksites, working outdoors and seeing the challenges they face first-hand. That is how we ensure every product is practical, durable and purpose-built in the field, not only on paper.',
        ],
      },
    ],
  },

  'page.what-sets-us-apart': {
    title: 'What Sets Us Apart',
    lead: 'The commitments that define how we design, build and stand behind our gear.',
    sections: [
      { heading: 'Unmatched warmth and protection', body: ['Our gear does more than resist the cold. It retains warmth and keeps the wearer safe in extreme conditions, so attention stays on the work or the expedition rather than the weather.'] },
      { heading: 'Designed for movement and performance', body: ['Warmth is only valuable when it does not restrict. Our ergonomic designs allow the wearer to move, lift and perform freely while remaining fully protected.'] },
      { heading: 'Industry knowledge', body: ['No one understands the demands of harsh environments better than the people who work in them. Tecbro learns directly from users across industries and pursuits, so that every product answers a real need.'] },
      { heading: 'Durable and long-lasting', body: ['Our gear is engineered to endure daily wear and extreme conditions, and to remain dependable when it is needed most.'] },
      { heading: 'Personal service', body: ['We are real people who care about getting it right. Our U.S.-based team is available online, by phone and in person to help customers choose the right gear and resolve any issue.'] },
      { heading: 'Core values', body: ['Innovation, reliability, user focus and integrity guide everything we do. They underpin our commitment to delivering premium insulated PPE and cold-weather gear that performs when it matters most.'] },
      { heading: 'Responsible sourcing and supply', body: ['Tecbro maintains a flexible, responsible supply chain, so customers can depend on access to the gear they need, even in challenging times.'] },
    ],
  },

  /* ------------------------------------------------------------- policies */
  'page.shipping-policy': {
    title: 'Shipping Policy',
    lead: 'Our priority is to deliver every order promptly, without compromising on quality or accuracy.',
    updated: UPDATED,
    sections: [
      {
        heading: 'Order processing',
        body: [
          'Every order is sent to our warehouse for processing as soon as it is placed. Processing time depends on the shipping method selected, as set out below. Our warehouse operates Monday to Friday, excluding public holidays; orders placed on a Friday, over a weekend or on a public holiday are processed on the next business day.',
        ],
      },
      {
        heading: 'Shipping charges',
        body: [
          'Regular delivery is free on orders of $50 or more delivered within the United States, excluding Alaska and Hawaii, unless a specific promotion states otherwise; orders under $50 are charged a flat $10. The $50 is counted on the products after any sale, bundle or coupon discount. Orders to Alaska and Hawaii are shipped via FedEx SmartPost. Free shipping offers apply to consumer purchases within the United States only.',
        ],
      },
      {
        heading: 'Shipping methods and delivery times',
        list: [
          'Regular, 5 to 7 business days: $10, or free on orders of $50 or more. Shipped via USPS, UPS or FedEx Economy. Allow up to 2 business days for processing; orders arrive 5 to 7 business days after purchase. Saturday and Sunday delivery is not available.',
          'Urgent, within 2 business days: $20 per item, on top of the regular charge. Choose it on the product page, in the basket or at checkout. Shipped via FedEx 2Day or UPS. Saturday and Sunday delivery is not available.',
          'Made to measure: custom-size items are made for you in about 3 weeks and then sent by regular delivery; urgent delivery is not available for them.',
          'Priority, overnight for orders placed by 12 p.m. EST: temporarily unavailable.',
        ],
      },
      {
        heading: 'Signature on delivery',
        body: [
          'For larger orders or higher-value items, Tecbro may require a signature on delivery. Deliveries are made to the address on the shipping label rather than to a named individual, and a signature may be accepted from anyone at that address. If a delivery attempt is unsuccessful, the carrier will make two further attempts.',
        ],
      },
      {
        heading: 'Additional information',
        list: [
          'Orders are processed and shipped Monday to Friday, excluding public holidays.',
          'Tecbro is not responsible for loss of or damage to goods after delivery to the shipping address provided at checkout, including deliveries to freight forwarders and international addresses.',
          'Delivery times may be affected by severe weather, industrial action or other events beyond our control.',
        ],
      },
    ],
  },

  'page.returns-policy': {
    title: 'Returns Policy',
    lead: 'Returns are free of charge. We provide a prepaid shipping label for every eligible return.',
    updated: 'November 18, 2026',
    sections: [
      {
        heading: 'Eligibility',
        body: ['Merchandise may be returned when it meets all of the following conditions:'],
        list: [
          'The order shipped within the last 30 days',
          'The item has not been altered or modified',
          'The item shows no sign of misuse or neglect',
          'The item has not been washed',
          'The item was not made to custom measurements',
        ],
      },
      {
        heading: 'Custom (made-to-measure) orders are final sale',
        body: [
          'Custom-size items are made to your own measurements, for you alone. They are final sale: they cannot be returned, exchanged or refunded, including for a wrong size, a change of mind or measurements that were taken incorrectly.',
          `Please take great care when you place a custom order. Measure carefully (our size guide shows how), check every figure before you submit the form, and contact us at ${EMAIL} before ordering if you are unsure about anything.`,
          'A custom order cannot be placed until you have read and agreed to the made-to-measure terms on the custom-size form, confirming that the measurements are your own and accurate and that the order cannot be changed, cancelled or returned once it is in production. By placing a custom order you also agree to this Returns Policy and to our Terms & Conditions.',
          `If a custom item arrives damaged or defective, or is not made to the measurements you gave us, contact our customer service team at ${EMAIL} and we will put it right.`,
        ],
      },
      {
        heading: 'Starting a return',
        body: [`To begin a free return, log in and open Returns in your account: choose the order and the items, tell us why, and we will email you a prepaid return label once the request is approved. Ordered without an account? Contact our customer service team at ${EMAIL} with your order number.`],
      },
      {
        heading: 'Exchanges',
        body: ['We do not currently offer direct exchanges. To exchange an item, please return the original item for a refund and place a new order for the replacement.'],
      },
      {
        heading: 'Changes and cancellations',
        body: ['Orders are sent to our warehouse for processing as soon as they are placed and cannot be changed or cancelled thereafter. To obtain a refund, please return the original package once it arrives.'],
      },
      {
        heading: 'Damaged or defective items',
        body: [`If an item arrives damaged, or you believe it to be defective, please contact our customer service team at ${EMAIL} and we will put it right.`],
      },
    ],
  },

  'page.payment-options': {
    title: 'Payment Options',
    lead: 'We aim to make every purchase smooth, secure and convenient, and offer a range of trusted payment methods so you can order with confidence.',
    updated: UPDATED,
    sections: [
      {
        heading: 'Accepted payment methods',
        body: ['We currently accept the following:'],
        list: [
          'Credit and debit cards: Visa, Mastercard, American Express and Discover',
          'Digital wallets: PayPal, Apple Pay and Google Pay',
        ],
        after: ['Payment must be successfully authorized before an order can be processed and shipped.'],
      },
      {
        heading: 'Secure payment processing',
        body: [
          'The security of your payment is of the utmost importance to us. All transactions on tecbro.co are processed through secure, encrypted payment gateways that follow industry-standard security protocols. Our website uses SSL encryption to protect your personal and financial information throughout checkout, and Tecbro does not store complete card details on its servers.',
        ],
      },
      {
        heading: 'Billing information',
        body: ['To ensure your payment is authorized without delay, please make sure the billing address you provide matches the address held by your card issuer or payment provider. Incorrect billing details may result in a delayed or declined payment.'],
      },
      {
        heading: 'Currency',
        body: ['All prices on tecbro.co are shown in U.S. dollars (USD). If you are purchasing from outside the United States, your bank or payment provider may apply currency conversion or international transaction fees.'],
      },
      {
        heading: 'Order confirmation',
        body: ['Once your payment has been processed, we will email you an order confirmation with the details of your purchase. If it has not arrived within a few minutes, please check your spam or junk folder.'],
      },
      {
        heading: 'Failed or declined payments',
        body: ['If your payment is declined, please check:'],
        list: [
          'Your card details and billing address',
          'Your available funds or spending limit',
          'Any restrictions set by your bank or payment provider',
        ],
        after: ['You may also complete your purchase with an alternative payment method.'],
      },
      {
        heading: 'Fraud prevention',
        body: ['To protect our customers, Tecbro reserves the right to review any order that appears unusual or potentially fraudulent, and may contact you for additional verification before processing it.'],
      },
    ],
  },

  'page.privacy-policy': {
    title: 'Privacy Policy',
    lead: 'Choosing to shop with Tecbro places your trust in us. This notice explains how we use your personal information, with whom we share it and the rights you have over it.',
    updated: UPDATED,
    sections: [
      {
        heading: 'Introduction',
        body: [
          'In this notice, “we”, “us” and “our” refer to Tecbro. We decide how and why your personal information is used, and we are responsible for keeping it safe, secure and handled lawfully. We hold ourselves to the highest standards in protecting your personal information and respecting your privacy.',
          'We may update this notice from time to time, and the date of the latest revision is shown above. If we make a material change, we will take steps to bring it to your attention.',
        ],
      },
      {
        heading: 'Your rights',
        body: ['You have the following rights over your personal information:'],
        list: [
          'Access: to request a free copy of the personal information we hold about you.',
          'Rectification: to ask us to correct information you believe is inaccurate or out of date. We may ask for evidence of the inaccuracy.',
          'Erasure and restriction: to ask us to stop processing, or to delete, the personal information we hold about you. We will keep a record of your name linked to the request, and this will not prevent us from processing new information you provide afterwards.',
          'Portability: to ask us to move, copy or transfer your personal information electronically, in a machine-readable format.',
          'Automated decisions: we use automated checks on account and order activity to confirm identity and to prevent and detect fraud. You have the right to object to a decision made solely by automated means.',
          'Withdrawal of consent: where we rely on your consent, you may withdraw or change it at any time.',
        ],
        after: [
          'These rights may be limited in some circumstances: for example, where fulfilling a request would reveal personal information about another person, where the law requires us to keep the information, or where we have compelling legitimate grounds to retain it. We will tell you if this applies. You may be unable to continue using our services if you ask us to stop processing your personal information.',
          `To ask a question or exercise any of your rights, contact us at ${EMAIL}. For your security, we may need to verify your identity before acting on a request.`,
        ],
      },
      {
        heading: 'The information we collect',
        body: [
          'We collect the information you give us directly, for example when you place an order or create an account; information collected from your devices through cookies and similar technologies when you use our website or interact with our advertising; records of your correspondence with our customer service team; and information from trusted third parties that helps us manage your account and improve your experience.',
        ],
      },
      {
        heading: 'How we use your information',
        list: [
          'To process your orders and returns: we use your payment details to take payment, sharing them with our payment processors, and your contact and delivery details to deliver your purchases, keep you informed of their status and handle any return. With your consent, our payment processors may store your card details to make future checkouts quicker.',
          'To provide your account: we use your name, contact and delivery details and a password to create and secure your account and to provide the services you request.',
          'To provide customer service: we keep correspondence with our customer service team and on social media to resolve queries and complaints, for quality monitoring and to improve our service.',
          'To personalize your experience: we use your interactions with our website and marketing, your purchase history and account information to show you the products and offers most relevant to you.',
          'To keep in touch: we send news of products, offers and promotions unless you tell us not to, through your account or the unsubscribe link in every email. We also send important service messages, such as changes to this notice, product recalls or information about your account.',
          'To operate our website: we use cookies and similar technologies to remember your preferences, understand how the site is used, keep it secure and ensure it works across devices.',
          'To develop our products and services: we may invite you to take part in customer surveys, and we use feedback and browsing information to improve our range, website and services.',
          'To prevent and detect fraud: we use account, order and payment information, device identifiers and IP addresses to confirm identity, monitor for fraudulent transactions and maintain network and data security.',
          'To meet our legal obligations: we use and disclose information where required by law, court order or a formal request from a regulator or law enforcement authority, and we keep the records that tax and other regulations require.',
        ],
      },
      {
        heading: 'How long we keep your information',
        body: [
          'We keep your personal information while you are a customer and generally for seven years afterwards, to comply with legal requirements, removing personal data as soon as it is no longer needed. We consider you a customer for two years from your most recent purchase, and while we are handling a customer service request from you.',
        ],
      },
      {
        heading: 'Who we share it with',
        body: [
          'We work with trusted third parties to provide our products and services. Each is subject to security and privacy assessment before we work with them and on an ongoing basis, and is bound by a contract that protects your personal information in line with data protection law. We share only what is necessary for the purpose, anonymize data wherever possible and always transfer it securely. These parties include:',
        ],
        list: [
          'Delivery partners, who deliver your orders, including directly from our manufacturing facility',
          'IT providers, who support our website, business systems, data storage and cloud infrastructure',
          'Marketing and advertising partners, who help us manage our communications and show relevant advertising, including on platforms such as Google and Facebook',
          'Payment processors, who process card and wallet payments and store payment details',
          'Fraud prevention services, who help us verify identity and detect fraud',
          'Research and analytics providers, who help us understand how our website is used and gather your views on our products, always with your choice to take part',
          'Product specialists, who help us review product issues and complaints',
          'Regulators and law enforcement, where they make a formal request or in connection with legal proceedings',
        ],
        after: ['Where we suspect fraud or another criminal offence, we may pass information to fraud prevention or law enforcement agencies, and may suspend account activity or cancel an order. If we do, we will contact you.'],
      },
      {
        heading: 'Contact us',
        body: [`If you have any questions about this notice or how we handle your personal information, please contact us at ${EMAIL}.`],
      },
    ],
  },

  'page.terms-conditions': {
    title: 'Terms & Conditions',
    lead: 'These terms govern your use of tecbro.co and any purchase you make from us. Please read them carefully before using the website.',
    updated: UPDATED,
    sections: [
      {
        heading: 'Overview',
        body: [
          'This website is operated by Tecbro Inc. In these terms, “we”, “us” and “our” refer to Tecbro. We offer this website, including all information, tools and services available on it, to you on the condition that you accept these terms and the policies they refer to.',
          'By visiting our website or purchasing from us, you agree to be bound by these terms, which apply to all users of the website, including browsers, customers and contributors of content. If you do not agree to them, please do not use the website. Any new features or tools added to the store are also subject to these terms.',
          'We may update, change or replace any part of these terms by posting the revision on this page. It is your responsibility to review them periodically; continued use of the website after a change is posted constitutes acceptance of it.',
        ],
      },
      {
        heading: '1. Online store terms',
        body: [
          'By agreeing to these terms, you confirm that you are at least the age of majority in your place of residence, or that you are and have given consent for any minor dependants to use this website. You may not use our products for any illegal or unauthorized purpose, nor violate any law in your jurisdiction, including copyright law, in your use of the website. You must not transmit any virus or other code of a destructive nature. A breach of these terms will result in the immediate termination of your access to our services.',
        ],
      },
      {
        heading: '2. General conditions',
        body: [
          'We reserve the right to refuse service to anyone, for any reason, at any time. Your content, excluding card information, may be transferred unencrypted across networks and adapted to the technical requirements of connecting networks or devices; card information is always encrypted in transit. You may not reproduce, duplicate, copy, sell, resell or exploit any part of the website or its services without our express written permission. Headings in these terms are for convenience only and do not affect their interpretation.',
        ],
      },
      {
        heading: '3. Accuracy of information',
        body: [
          'We are not responsible if information on this website is inaccurate, incomplete or out of date. The material on this website is provided for general information only and should not be relied upon as the sole basis for decisions. Any reliance on it is at your own risk. We may modify the contents of the website at any time but are under no obligation to update any information, and it is your responsibility to monitor changes.',
        ],
      },
      {
        heading: '4. Prices and changes to the service',
        body: [
          'Prices are subject to change without notice. We reserve the right to modify or discontinue the service, or any part of it, at any time without notice, and shall not be liable to you or any third party for any modification, price change, suspension or discontinuance.',
        ],
      },
      {
        heading: '5. Products',
        body: [
          'Some products may be available exclusively online and in limited quantities, and are subject to return only in accordance with our Returns Policy. We make every effort to display product colors and images accurately, but cannot guarantee that your screen displays any color accurately.',
          'We reserve the right, but are not obliged, to limit sales of our products to any person, geographic region or jurisdiction, and to limit the quantities of any product we offer, on a case-by-case basis. Product descriptions and prices may change at any time without notice, at our sole discretion, and we may discontinue any product at any time. Any offer made on this website is void where prohibited. We do not warrant that the quality of any product will meet your expectations, or that any errors in the service will be corrected.',
          'Custom-size (made-to-measure) products are made to the measurements you give us, for you alone. Before ordering one you must read and agree to the made-to-measure terms on the custom-size form, and you are responsible for the accuracy of the measurements you provide. Once a custom order is in production it cannot be changed or cancelled, and custom products cannot be returned, exchanged or refunded, except where they arrive damaged or defective or are not made to the measurements given, as set out in our Returns Policy.',
        ],
      },
      {
        heading: '6. Orders, billing and account information',
        body: [
          'We reserve the right to refuse any order. We may, at our sole discretion, limit or cancel quantities purchased per person, per household or per order, including orders placed under the same account, the same payment card or the same billing or shipping address. If we change or cancel an order, we will attempt to notify you using the email address, billing address or telephone number provided with it. We reserve the right to limit or prohibit orders that, in our judgment, appear to be placed by dealers, resellers or distributors.',
          'You agree to provide current, complete and accurate purchase and account information for every purchase, and to update it promptly, including your email address and payment card details, so that we can complete your transactions and contact you as needed. Please see our Returns Policy for further details.',
        ],
      },
      {
        heading: '7. Mobile access',
        body: ['We do not charge for access to tecbro.co from a mobile device. Your carrier’s normal rates and fees, such as data charges, will still apply.'],
      },
      {
        heading: '8. Comments, feedback and other submissions',
        body: [
          'If you send us ideas, suggestions, proposals or other materials, whether at our request or not and by any means (“comments”), you agree that we may, at any time and without restriction, edit, copy, publish, distribute, translate and otherwise use them in any medium, and that we are under no obligation to keep them confidential, to pay compensation for them or to respond to them.',
          'We may, but are not obliged to, monitor, edit or remove content we determine to be unlawful, offensive, threatening, defamatory, obscene or otherwise objectionable, or that infringes the intellectual property of any party or these terms. You agree that your comments will not violate the rights of any third party, will not contain unlawful, abusive or obscene material or any malicious code, and will not misrepresent your identity or the origin of the comments. You are solely responsible for your comments and their accuracy.',
        ],
      },
      {
        heading: '9. Personal information',
        body: ['Your submission of personal information through the store is governed by our Privacy Policy.'],
      },
      {
        heading: '10. Errors, inaccuracies and omissions',
        body: [
          'Information on this website may occasionally contain typographical errors, inaccuracies or omissions relating to product descriptions, images, pricing, promotions, offers, shipping charges, transit times and availability. We reserve the right to correct any such error, to change or update information, and to cancel orders if any information is inaccurate, at any time and without prior notice, including after an order has been submitted. We undertake no obligation to update, amend or clarify information except as required by law.',
        ],
      },
      {
        heading: '11. Prohibited uses',
        body: ['In addition to the other prohibitions in these terms, you may not use the website or its content:'],
        list: [
          'For any unlawful purpose, or to solicit others to perform or take part in any unlawful act',
          'To violate any international, federal, state or local regulation, rule or law',
          'To infringe our intellectual property rights or those of others',
          'To harass, abuse, insult, harm, defame, intimidate or discriminate against anyone on the basis of gender, sexual orientation, religion, ethnicity, race, age, national origin or disability',
          'To submit false or misleading information',
          'To upload or transmit viruses or any other malicious code',
          'To collect or track the personal information of others',
          'To spam, phish, pharm, pretext, spider, crawl or scrape',
          'For any obscene or immoral purpose',
          'To interfere with or circumvent the security features of the website, any related website or the internet',
        ],
        after: ['We reserve the right to terminate your use of the website for violating any of these prohibited uses.'],
      },
      {
        heading: '12. Disclaimer of warranties and limitation of liability',
        body: [
          'We do not guarantee that your use of our service will be uninterrupted, timely, secure or error-free, or that the results obtained from it will be accurate or reliable. We may remove the service for indefinite periods, or cancel it, at any time without notice.',
          'Your use of, or inability to use, the service is at your sole risk. The service and all products delivered through it are, except as expressly stated by us, provided “as is” and “as available”, without representations, warranties or conditions of any kind, express or implied, including implied warranties of merchantability, fitness for a particular purpose, durability, title and non-infringement.',
          'In no case shall Tecbro, or our directors, officers, employees, affiliates, agents, contractors, suppliers, service providers or licensors, be liable for any injury, loss or claim, or for any direct, indirect, incidental, punitive, special or consequential damages of any kind, arising from your use of the service or any product obtained through it, even if advised of their possibility. Where a jurisdiction does not allow the exclusion or limitation of liability for consequential or incidental damages, our liability is limited to the maximum extent permitted by law.',
        ],
      },
      {
        heading: '13. Severability',
        body: ['If any provision of these terms is found to be unlawful, void or unenforceable, it shall be enforced to the fullest extent permitted by law, and the unenforceable portion shall be severed without affecting the validity and enforceability of the remaining provisions.'],
      },
      {
        heading: '14. Termination',
        body: [
          'Obligations and liabilities incurred before termination survive it. These terms remain in effect until terminated by you or by us. You may terminate them at any time by notifying us that you no longer wish to use our services, or by ceasing to use the website. If, in our sole judgment, you fail or we suspect you have failed to comply with these terms, we may terminate them at any time without notice; you will remain liable for all amounts due up to the date of termination, and we may deny you access to our services.',
        ],
      },
      {
        heading: '15. Entire agreement',
        body: [
          'Our failure to exercise or enforce any right or provision of these terms does not constitute a waiver of it. These terms, together with any policies or operating rules we post on this website, constitute the entire agreement between you and us and govern your use of the service, superseding any prior agreements, communications and proposals, whether oral or written. Any ambiguity in their interpretation shall not be construed against the drafting party.',
        ],
      },
      {
        heading: '16. Changes to these terms',
        body: ['The current version of these terms is always available on this page. We may update, change or replace any part of them by posting the revision on this website, and your continued use of the website after a change is posted constitutes acceptance of it.'],
      },
      {
        heading: '17. Contact',
        body: [`Questions about these terms should be sent to ${EMAIL}.`],
      },
    ],
  },
};

