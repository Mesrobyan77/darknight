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
    { image: '/uploads/photos/base-oversized-rose-front.jpg', eyebrow: l('Օվերսայզ', 'Oversized'), title: l('Վարդագույն օվերսայզ', 'Rose oversized tee'), subtitle: l('Դիտել և տպել', 'View and print'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/oversized' },
    { image: '/uploads/photos/base-hoodie-mocha-front.jpg', eyebrow: l('Հուդի', 'Hoodie'), title: l('Մոկա հուդի', 'Mocha hoodie'), subtitle: l('Դիտել և տպել', 'View and print'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/hoodies' },
    { image: '/uploads/catalogue/ridge-hooded-puffer.jpg', eyebrow: l('Բաճկոն', 'Jacket'), title: l('Փափուկ բաճկոն', 'Hooded puffer'), subtitle: l('Դիտել և տպել', 'View and print'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/parkas' },
    { image: '/uploads/catalogue/casing-leather-bomber.jpg', eyebrow: l('Բաճկոն', 'Jacket'), title: l('Կաշվե բոմբեր', 'Leather bomber'), subtitle: l('Դիտել և տպել', 'View and print'), ctaLabel: l('Դիտել', 'View'), ctaLink: '/shop/jackets' },
  ],
  tiles: [
    { image: '/uploads/photos/base-tee-white-front.jpg', title: l('Շապիկներ', 'T-shirts'), link: '/shop/t-shirts' },
    { image: '/uploads/photos/base-oversized-rose-front.jpg', title: l('Օվերսայզ', 'Oversized'), link: '/shop/oversized' },
    { image: '/uploads/photos/base-hoodie-mocha-front.jpg', title: l('Հուդիներ', 'Hoodies'), link: '/shop/hoodies' },
  ],
  steps: [
    { title: l('Ընտրիր հագուստը', 'Pick a garment'), text: l('Շապիկ, հուդի կամ մանկական՝ քո գույնով ու չափսով։', 'A tee, hoodie or kids cut in your colour and size.') },
    { title: l('Ստեղծիր դիզայնը', 'Design it'), text: l('Վերբեռնիր նկար, ավելացրու տեքստ, դիր ցանկալի տեղում։', 'Upload artwork, add text and place it where you want.') },
    { title: l('Պատվիրիր', 'Order'), text: l('Վճարիր առցանց կամ առաքման պահին։', 'Pay online or on delivery.') },
    { title: l('Ստացիր տպագրված հագուստը', 'Get it printed'), text: l('Տպագրում ենք 1-3 օրում և առաքում ենք ամբողջ Հայաստանով։', 'We print in 1-3 days and deliver across Armenia.') },
  ],
  benefits: [
    { title: l('Դիմացկուն տպագրություն', 'Durable printing'), text: l('Լվացքից հետո գույները չեն խունանում։', 'Colours stay bright wash after wash.') },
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
    phone: '+374 77 000 000',
    email: 'hello@darknight.am',
    instagram: 'https://instagram.com/darknight.am',
    address: l('Երևան, Հայաստան', 'Yerevan, Armenia'),
    hours: l('Երկ-Ուրբ 10:00-19:00', 'Mon-Fri 10:00-19:00'),
  },
  pages: [
    {
      slug: 'how-to-order',
      title: l('Ինչպես պատվիրել', 'How to order'),
      published: true,
      body: l(
        '## Քայլ առ քայլ\n\n1. Ընտրիր հագուստը խանութում։\n2. Բացիր դիզայնի ստուդիան և ավելացրու քո նկարը կամ տեքստը։\n3. Տպագրությունը հասանելի է այն կողմերին (առջևի, հետևի), որոնք թույլատրված են տվյալ հագուստի համար։\n4. Ավելացրու զամբյուղ և վճարիր։\n\n- Վճարում՝ Idram, Telcell, քարտ կամ կանխիկ\n- Արտադրություն՝ 1-3 աշխատանքային օր',
        '## Step by step\n\n1. Pick a garment in the shop.\n2. Open the design studio and add your artwork or text.\n3. You can print on the sides (front, back) that are enabled for that garment.\n4. Add to cart and pay.\n\n- Payment: Idram, Telcell, card or cash\n- Production: 1-3 working days',
      ),
    },
  ],
}
