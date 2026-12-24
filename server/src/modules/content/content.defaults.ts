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
}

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
