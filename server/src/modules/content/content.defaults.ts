/**
 * Everything on the storefront that an admin can edit without a deploy.
 * Text is bilingual ({ hy, en }); images are storage URLs (uploaded from the admin).
 */
export interface L { hy: string; en: string }

export interface SiteContent {
  announcement: { enabled: boolean; text: L; link: string }
  heroIntro: { title: L; subtitle: L; ctaLabel: L; ctaLink: string }
  hero: Array<{ image: string; eyebrow: L; title: L; subtitle: L; ctaLabel: L; ctaLink: string }>
  tiles: Array<{ image: string; title: L; link: string }>
  steps: Array<{ title: L; text: L }>
  benefits: Array<{ title: L; text: L }>
  cta: { image: string; title: L; text: L; label: L; link: string }
  contact: { phone: string; email: string; instagram: string; address: L; hours: L }
  pages: Array<{ slug: string; title: L; body: L; published: boolean }>
  /** Home page sections in display order. */
  sections: Array<{ id: SectionId; show: boolean; title: L; text: L }>
  menu: Array<{ label: L; link: string; show: boolean }>
  story: { title: L; text: L; chapters: Array<{ title: L; text: L; image: string }> }
  social: Array<{ label: string; link: string }>
  /** Left out until the shop edits them; the site then uses the designs it ships with. */
  templates?: Array<{ id: string; hy: string; en: string; show: boolean; parts: TemplatePart[] }>
  phrases?: string[]
}

export const SECTION_IDS = ['garments', 'ready', 'steps', 'shop', 'closing'] as const
export type SectionId = (typeof SECTION_IDS)[number]

export type TemplatePart =
  | { text: string; fit: number; max?: number; y: number; font?: string }
  | { art: string; width: number; x?: number; y: number }

const l = (hy: string, en: string): L => ({ hy, en })

export const DEFAULT_CONTENT: SiteContent = {
  announcement: {
    enabled: true,
    text: l('Անվճար առաքում Երևանում՝ 30 000 ֏-ից բարձր պատվերների համար', 'Free delivery in Yerevan on orders over 30,000 AMD'),
    link: '/p/how-to-order',
  },
  heroIntro: {
    title: l('Տպիր քո գաղափարը հագուստի վրա', 'Print your idea on real clothes'),
    subtitle: l('Ընտրիր հագուստը, ավելացրու նկար կամ տեքստ և տես արդյունքը մինչև պատվիրելը։', 'Pick a garment, add artwork or text and see the result before you order.'),
    ctaLabel: l('Ստեղծել դիզայն', 'Create your design'),
    ctaLink: '/studio',
  },
  hero: [
    { image: '/uploads/photos/base-tee-white-front.jpg', eyebrow: l('Շապիկ', 'T-shirt'), title: l('Սպիտակ շապիկ', 'White tee'), subtitle: l('Դիտել և տպել', 'View and print'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/t-shirts' },
    { image: '/uploads/photos/base-oversized-rose-front.jpg', eyebrow: l('Լայն շապիկ', 'Oversized'), title: l('Վարդագույն լայն շապիկ', 'Rose oversized tee'), subtitle: l('Դիտել և տպել', 'View and print'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/oversized' },
    { image: '/uploads/photos/base-hoodie-mocha-front.jpg', eyebrow: l('Հուդի', 'Hoodie'), title: l('Մոկա հուդի', 'Mocha hoodie'), subtitle: l('Դիտել և տպել', 'View and print'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/hoodies' },
  ],
  tiles: [
    { image: '/uploads/photos/base-tee-white-front.jpg', title: l('Շապիկներ', 'T-shirts'), link: '/shop/t-shirts' },
    { image: '/uploads/photos/base-oversized-rose-front.jpg', title: l('Լայն շապիկ', 'Oversized'), link: '/shop/oversized' },
    { image: '/uploads/photos/base-hoodie-mocha-front.jpg', title: l('Հուդիներ', 'Hoodies'), link: '/shop/hoodies' },
  ],
  steps: [
    { title: l('Ընտրիր հագուստը', 'Pick a garment'), text: l('Շապիկ, լայն շապիկ կամ գլխարկով հուդի՝ քո չափսով։', 'A tee, oversized tee or hoodie in your size.') },
    { title: l('Ստեղծիր դիզայնը', 'Design it'), text: l('Ավելացրու քո նկարը կամ տեքստը և դիր ուզածդ տեղում։', 'Upload artwork, add text and place it where you want.') },
    { title: l('Պատվիրիր', 'Order'), text: l('Վճարիր կանխիկ, երբ ստանաս պատվերը։', 'Pay in cash when it arrives.') },
    { title: l('Ստացիր տպագրված հագուստը', 'Get it printed'), text: l('Տպագրում ենք 1-3 օրում և առաքում ենք ամբողջ Հայաստանով։', 'We print in 1-3 days and deliver across Armenia.') },
  ],
  benefits: [
    { title: l('Տեսնում ես նախապես', 'See it first'), text: l('Պատվիրելուց առաջ կտեսնես, թե ինչպես կերևա տպվածը։', 'Before you order you see how the print will look.') },
    { title: l('Արագ արտադրություն', 'Fast production'), text: l('Պատրաստ է 1-3 աշխատանքային օրում։', 'Ready in 1-3 working days.') },
    { title: l('Առանց նվազագույն քանակի', 'No minimum order'), text: l('Տպիր նույնիսկ մեկ հատ։', 'Print a single piece if you like.') },
    { title: l('Առաքում ամբողջ երկրով', 'Delivery nationwide'), text: l('Երևան, մարզեր կամ ինքնաառաքում։', 'Yerevan, regions or pickup.') },
  ],
  cta: {
    image: '/uploads/photos/editorial-studio.jpg',
    title: l('Պատրա՞ստ ես ստեղծել', 'Ready to make yours?'),
    text: l('Բացիր դիզայնի ստուդիան և սկսիր առանց գրանցման։', 'Open the design studio and start without an account.'),
    label: l('Բացել ստուդիան', 'Open the studio'),
    link: '/studio',
  },
  contact: {
    // Left empty on purpose: the site shows only what the shop fills in under Admin → Content.
    phone: '',
    email: '',
    instagram: '',
    address: l('Երևան, Հայաստան', 'Yerevan, Armenia'),
    hours: l('Երկ-Ուրբ 10:00-19:00', 'Mon-Fri 10:00-19:00'),
  },
  sections: [
    { id: 'garments', show: true, title: l('Ընտրիր, թե ինչի վրա տպել', 'Pick what to print on'), text: l('Տպիր ամբողջ հագուստի վրա՝ դիմացից և հետևից, ցանկացած չափով։', 'Print across the whole garment, front and back, at any size.') },
    { id: 'ready', show: true, title: l('Չգիտե՞ս ինչից սկսել', 'Not sure where to start?'), text: l('Վերցրու պատրաստին և գրիր քո բառերը։', 'Take a ready design and type your own words.') },
    { id: 'steps', show: true, title: l('Ինչպես պատվիրել', 'How to order'), text: l('', '') },
    { id: 'shop', show: true, title: l('Պատրաստի հագուստ', 'Ready to wear'), text: l('', '') },
    { id: 'closing', show: true, title: l('', ''), text: l('', '') },
  ],
  menu: [
    { label: l('Խանութ', 'Shop'), link: '/shop', show: true },
    { label: l('Պատմություն', 'Story'), link: '/story', show: true },
    { label: l('Ինչպես պատվիրել', 'How to order'), link: '/p/how-to-order', show: true },
    { label: l('Իմ պատվերը', 'Track an order'), link: '/track', show: true },
  ],
  story: {
    title: l('Գիշերը մերն է', 'The night is ours'),
    text: l('Բեռնիր պատկեր, գրիր հայերեն, տեղափոխիր, պտտիր, տպիր։ Քո ձևով։', 'Upload artwork, set Armenian type, move it, rotate it, print it. Your way.'),
    chapters: [
      {
        title: l('Երևան, գիշերը', 'Yerevan, at night'),
        text: l('Darknight-ը սկսվեց մի պարզ բանից՝ քաղաքում վաճառվող հագուստը մերը չէր։ Ուրիշի գաղափարը, ուրիշի տառատեսակը, ուրիշի լեզուն։', 'Darknight started from something simple: the clothing sold in this city was not ours. Someone else idea, someone else typeface, someone else language.'),
        image: '/uploads/photos/editorial-yerevan.jpg',
      },
      {
        title: l('Հայերեն տառատեսակ', 'Armenian type'),
        text: l('Հայերենը ոչ թե դեկորացիա է, այլ հիմք։ Ստուդիան աշխատում է հայերեն Unicode-ով ամբողջությամբ՝ էկրանից մինչև 300 DPI տպագրական ֆայլ։', 'Armenian is the foundation, not decoration. The studio handles Armenian Unicode end to end, from the screen to the 300 DPI production file.'),
        image: '/uploads/photos/editorial-fabric.jpg',
      },
      {
        title: l('Վեկտորը մնում է վեկտոր', 'Vectors stay vectors'),
        text: l('Եթե բեռնում ես SVG, այն մնում է վեկտոր։ Եթե գրում ես տեքստ, այն մնում է տեքստ։ Ոչինչ չի վերածվում սքրինշոթի ճանապարհին։', 'Upload an SVG and it stays an SVG. Set text and it stays text. Nothing is flattened into a screenshot along the way.'),
        image: '/uploads/photos/editorial-screen.jpg',
      },
      {
        title: l('Տպագրություն, ոչ խոստում', 'Printing, not promises'),
        text: l('Յուրաքանչյուր պատվեր անցնում է իրական ստուգում՝ լուծաչափ, տպագրական տարածք, տառատեսակների առկայություն։ Եթե ինչ-որ բան կարգին չէ, մենք ասում ենք։', 'Every order is really validated: resolution, print area, font availability. If something will not print well, we say so before it is made.'),
        image: '/uploads/photos/editorial-press.jpg',
      },
    ],
  },
  social: [],
  pages: [
    {
      slug: 'how-to-order',
      title: l('Ինչպես պատվիրել', 'How to order'),
      published: true,
      body: l(
        '## Քայլ առ քայլ\n\n1. Ընտրիր հագուստը խանութում։\n2. Բացիր դիզայնի ստուդիան և ավելացրու քո նկարը կամ տեքստը։\n3. Ընտրիր չափսը և ստուգիր, թե ինչպես կերևա տպվածը։\n4. Ավելացրու զամբյուղ և լրացրու հասցեդ։\n\n- Վճարում՝ կանխիկ, առաքման պահին\n- Արտադրություն՝ 1-3 աշխատանքային օր',
        '## Step by step\n\n1. Pick a garment in the shop.\n2. Open the design studio and add your artwork or text.\n3. Choose your size and check how the print will look.\n4. Add to cart and enter your address.\n\n- Payment: cash on delivery\n- Production: 1-3 working days',
      ),
    },
  ],
}
