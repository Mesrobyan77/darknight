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
  /** Who the present is for: pictures that lead to the studio. */
  occasions: Array<{ image: string; title: L; link: string }>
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
  /** Ready designs on chosen garments, grouped by a theme. An item without a design is a garment sold as it is. */
  collections: Array<{ id: string; title: L; text: L; show: boolean; items: CollectionItem[] }>
  /** Left out until the shop edits them; the site then uses the designs it ships with. */
  templates?: Array<{ id: string; hy: string; en: string; show: boolean; parts: TemplatePart[] }>
  phrases?: string[]
}

export interface CollectionItem { product: string; color: string; template: string; side: 'FRONT' | 'BACK' }

export const SECTION_IDS = ['garments', 'occasions', 'ready', 'steps', 'shop', 'closing'] as const
export type SectionId = (typeof SECTION_IDS)[number]

export type TemplatePart =
  | { text: string; fit: number; max?: number; y: number; font?: string }
  | { art: string; width: number; x?: number; y: number }
  | { image: string; width: number; x?: number; y: number }

const l = (hy: string, en: string): L => ({ hy, en })
const item = (product: string, color: string, template: string, side: CollectionItem['side'] = 'FRONT'): CollectionItem => ({ product, color, template, side })

export const DEFAULT_CONTENT: SiteContent = {
  announcement: {
    enabled: true,
    text: l('Անվճար առաքում Երևանում՝ 30 000 դրամից սկսած պատվերների համար', 'Free delivery in Yerevan on orders from 30,000 AMD'),
    link: '/p/how-to-order',
  },
  heroIntro: {
    title: l('Տպիր քո գաղափարը հագուստի վրա', 'Print your idea on real clothes'),
    subtitle: l('Ընտրիր հագուստը, ավելացրու նկար կամ տեքստ և տես արդյունքը մինչև պատվիրելը։', 'Pick a garment, add artwork or text and see the result before you order.'),
    ctaLabel: l('Ստեղծել դիզայն', 'Create your design'),
    ctaLink: '/studio',
  },
  hero: [
    { image: '/photos/look-tee.webp', eyebrow: l('Շապիկ', 'T-shirt'), title: l('Շապիկ քո նկարով', 'A tee with your picture'), subtitle: l('Ընտրել շապիկ', 'Pick a T-shirt'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/t-shirts' },
    { image: '/photos/look-hoodie.webp', eyebrow: l('Հուդի', 'Hoodie'), title: l('Հուդի՝ նկարը մեջքին', 'A hoodie printed on the back'), subtitle: l('Ընտրել հուդի', 'Pick a hoodie'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/hoodies' },
  ],
  tiles: [
    { image: '/photos/kind-tees.webp', title: l('Շապիկներ', 'T-shirts'), link: '/shop/t-shirts' },
    { image: '/photos/kind-oversized.webp', title: l('Լայն շապիկներ', 'Oversized'), link: '/shop/oversized' },
    { image: '/photos/kind-hoodies.webp', title: l('Հուդիներ', 'Hoodies'), link: '/shop/hoodies' },
    { image: '/photos/kind-sweatshirts.webp', title: l('Սվիտշոթներ', 'Sweatshirts'), link: '/shop/sweatshirts' },
    { image: '/photos/kind-jackets.webp', title: l('Բաճկոններ', 'Jackets'), link: '/shop/parkas' },
    { image: '/photos/kind-knitwear.webp', title: l('Տրիկոտաժ', 'Knitwear'), link: '/shop/knitwear' },
  ],
  occasions: [
    { image: '/photos/occasion-birthday.webp', title: l('Ծննդյան նվեր', 'A birthday present'), link: '/studio?template=birthday' },
    { image: '/photos/occasion-couple.webp', title: l('Զույգի համար', 'For two'), link: '/studio?template=couple' },
    { image: '/photos/occasion-team.webp', title: l('Թիմի համար', 'For a team'), link: '/studio?template=team' },
    { image: '/photos/occasion-company.webp', title: l('Ընկերության համար', 'For a company'), link: '/studio' },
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
    image: '/photos/paper-black.webp',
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
    { id: 'occasions', show: true, title: l('Ո՞ւմ համար է', 'Who is it for?'), text: l('Ընտրիր առիթը և սկսիր։', 'Pick the occasion and start.') },
    { id: 'ready', show: true, title: l('Չգիտե՞ս ինչից սկսել', 'Not sure where to start?'), text: l('Վերցրու պատրաստին և գրիր քո բառերը։', 'Take a ready design and type your own words.') },
    { id: 'steps', show: true, title: l('Ինչպես պատվիրել', 'How to order'), text: l('', '') },
    { id: 'shop', show: true, title: l('Պատրաստի հագուստ', 'Ready to wear'), text: l('', '') },
    { id: 'closing', show: true, title: l('', ''), text: l('', '') },
  ],
  menu: [
    { label: l('Խանութ', 'Shop'), link: '/shop', show: true },
    { label: l('Հավաքածուներ', 'Collections'), link: '/collections', show: true },
    { label: l('Պատմություն', 'Story'), link: '/story', show: true },
    { label: l('Ինչպես պատվիրել', 'How to order'), link: '/p/how-to-order', show: true },
    { label: l('Իմ պատվերը', 'Track an order'), link: '/track', show: true },
  ],
  story: {
    title: l('Գիշերը մերն է', 'The night is ours'),
    text: l('Վերբեռնիր նկար, գրիր հայերեն, տեղափոխիր, պտտիր, տպիր։ Քո ձևով։', 'Upload artwork, set Armenian type, move it, rotate it, print it. Your way.'),
    chapters: [
      {
        title: l('Երևան, գիշերը', 'Yerevan, at night'),
        text: l('Hagnem-ը սկսվեց մի պարզ բանից՝ քաղաքում վաճառվող հագուստը մերը չէր։ Ուրիշի գաղափարը, ուրիշի տառատեսակը, ուրիշի լեզուն։', 'Hagnem started from something simple: the clothing sold in this city was not ours. Someone else’s idea, someone else’s typeface, someone else’s language.'),
        image: '/photos/night-wide.webp',
      },
      {
        title: l('Հայերեն տառատեսակ', 'Armenian type'),
        text: l('Հայերենը ոչ թե դեկորացիա է, այլ հիմք։ Գրում ես հայերեն, և շապիկին տպվում են նույն տառերը, որ տեսնում ես էկրանին։', 'Armenian is the foundation, not decoration. You write in Armenian, and the letters you see on the screen are the letters we print.'),
        image: '/photos/cotton.webp',
      },
      {
        title: l('Ինչ տեսնում ես, այն էլ տպում ենք', 'What you see is what we print'),
        text: l('Նկարը և բառերը տպվում են այն տեղում և այն չափով, որ դրել ես ստուդիայում։', 'Your picture and words are printed where you put them and at the size you chose.'),
        image: '/photos/print-close.webp',
      },
      {
        title: l('Տպագրություն, ոչ խոստում', 'Printing, not promises'),
        text: l('Յուրաքանչյուր պատվեր անցնում է ստուգում՝ նկարի հստակությունը, տեղը և տառերը։ Եթե ինչ-որ բան կարգին չէ, մենք ասում ենք։', 'Every order is checked: how sharp the picture is, where it sits, and the letters. If something will not print well, we say so before it is made.'),
        image: '/photos/posters.webp',
      },
    ],
  },
  social: [],
  collections: [
    {
      id: 'armenia',
      show: true,
      title: l('Հայաստան', 'Armenia'),
      text: l('Արարատ, նուռ և հին զարդանախշ։', 'Ararat, the pomegranate and an old ornament.'),
      items: [item('classic-hoodie', 'Black', 'ararat', 'BACK'), item('classic-tee', 'White', 'nur'), item('classic-hoodie', 'Cream', 'ornament', 'BACK'), item('wide-tee', 'Black', 'armenia', 'BACK')],
    },
    {
      id: 'family',
      show: true,
      title: l('Ընտանիք', 'Family'),
      text: l('Նվեր նրանց, ում սիրում ես։ Բառերը կարող ես փոխել։', 'A present for the people you love. The words can be changed.'),
      items: [item('classic-tee', 'Black', 'dad'), item('classic-tee', 'White', 'mum'), item('wide-tee', 'Beige', 'grandma'), item('classic-tee', 'Grey', 'grandpa')],
    },
    {
      id: 'mood',
      show: true,
      title: l('Տրամադրություն', 'Mood'),
      text: l('Երբ շապիկն ասում է քո փոխարեն։', 'When the shirt says it for you.'),
      items: [item('wide-tee', 'White', 'cat'), item('classic-hoodie', 'Cream', 'coffee'), item('wide-tee', 'Black', 'couple')],
    },
  ],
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
    {
      slug: 'washing',
      title: l('Ինչպես լվանալ', 'How to wash it'),
      published: true,
      body: l(
        'Տպվածը երկար կպահպանվի, եթե հագուստը լվանաս այսպես։\n\n## Լվացում\n\n1. Շուռ տուր հագուստը, որ տպվածը ներսի կողմում լինի։\n2. Լվա սառը կամ գոլ ջրով՝ մինչև 30°, նուրբ ռեժիմով։\n3. Մուգը լվա մուգի հետ, բացը՝ բացի։\n4. Սպիտակեցնող միջոց մի օգտագործիր։\n\n## Չորացում\n\n- Չորացրու կախելով, ստվերում\n- Չորացնող մեքենա մի օգտագործիր\n- Տպված մասը մի ոլորիր\n\n## Արդուկ\n\n- Արդուկիր միայն հակառակ կողմից, մեղմ տաքությամբ\n- Արդուկը տպվածի վրա մի դիր',
        'The print lasts longer when you wash the garment like this.\n\n## Washing\n\n1. Turn it inside out, so the print is on the inside.\n2. Wash in cold or lukewarm water, up to 30°, on a gentle cycle.\n3. Wash dark with dark and light with light.\n4. Do not use bleach.\n\n## Drying\n\n- Hang it to dry, in the shade\n- Do not tumble dry\n- Do not wring the printed part\n\n## Ironing\n\n- Iron only from the inside, on a low heat\n- Never put the iron on the print',
      ),
    },
    {
      // Empty and off: only the owner can say what the shop takes back. It shows once it is written and published.
      slug: 'returns',
      title: l('Վերադարձ և փոխանակում', 'Returns and exchanges'),
      published: false,
      body: l('', ''),
    },
  ],
}
