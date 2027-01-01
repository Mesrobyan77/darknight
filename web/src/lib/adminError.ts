import { ApiError } from './api'

const HY: Record<string, string> = {
  DUPLICATE: 'Այս հասցեն (slug) արդեն օգտագործվում է։ Գրիր ուրիշը։',
  NOT_MEASURED: 'Դեռ ոչ մի չափ լրացված չէ։ Գրիր գոնե մեկ չափսի լայնքն ու երկարությունը։',
  FORBIDDEN: 'Այս գործողության իրավունքը չունես։',
  UNAUTHORIZED: 'Մուտքի ժամանակը լրացել է։ Նորից մուտք գործիր։',
  NETWORK: 'Կապ չկա։ Ստուգիր ինտերնետը և նորից փորձիր։',
}

/** The server names a field by its place in the request; people know it by its label. */
const FIELD: Record<string, [string, string]> = {
  price: ['Գին', 'Price'], basePrice: ['Գին', 'Price'], compareAtPrice: ['Հին գին', 'Old price'], freeAbove: ['Անվճար ավելին', 'Free above'],
  minQuantity: ['Նվազ. քանակ', 'Min qty'], discountPercent: ['Զեղչ', 'Discount'], frontPrint: ['Դիմացի տպագրության գին', 'Front print price'], backPrint: ['Հետևի տպագրության գին', 'Back print price'],
  premiumPrint: ['Պրեմիում տպագրության գին', 'Premium print price'], stock: ['Պահեստ', 'Stock'], sizes: ['Չափսեր', 'Sizes'], color: ['Գույնի անուն', 'Colour name'], colorHy: ['Գույնի անուն', 'Colour name'],
  name: ['Անվանում', 'Name'], nameHy: ['Անվանում', 'Name'], slug: ['Էջի հասցե', 'Address (slug)'], password: ['Գաղտնաբառ', 'Password'], email: ['Էլ. հասցե', 'Email'], phone: ['Հեռախոս', 'Phone'],
  firstName: ['Անուն', 'First name'], lastName: ['Ազգանուն', 'Last name'], title: ['Վերնագիր', 'Title'], body: ['Տեքստ', 'Text'], image: ['Նկար', 'Picture'], images: ['Նկարներ', 'Pictures'], categoryId: ['Կատեգորիա', 'Category'],
  instagram: ['Instagram', 'Instagram'], link: ['Հղում', 'Link'], ctaLink: ['Կոճակի հղում', 'Button link'], subtitle: ['Նկարագրություն', 'Subtitle'], label: ['Անուն', 'Name'], text: ['Տեքստ', 'Text'], address: ['Հասցե', 'Address'], hours: ['Աշխատանքային ժամեր', 'Hours'],
  filmMm: ['Ժապավենի լայնքը', 'Film width'], maxLengthMm: ['Ժապավենի ամենաերկարը', 'Longest film'], gapMm: ['Նկարների արանքը', 'Gap between prints'], marginMm: ['Եզրից', 'Margin'],
  maxWidthMm: ['Տպիչի ամենամեծ լայնքը', 'Widest the printer takes'], maxHeightMm: ['Տպիչի ամենամեծ երկարությունը', 'Longest the printer takes'],
  hy: ['Հայերեն տեքստ', 'Armenian text'], en: ['Անգլերեն տեքստ', 'English text'],
}
const PLACE: Record<string, string> = {
  announcement: 'Հայտարարության տող', heroIntro: 'Գլխավոր վերնագիր', hero: 'Լուսանկարներ գլխավոր էջում', tiles: 'Կատեգորիայի քարտեր', occasions: 'Առիթներ', steps: 'Ինչպես պատվիրել',
  benefits: 'Մեր առավելությունները', cta: 'Վերջնական կոչ', contact: 'Կոնտակտներ', pages: 'Էջեր', sections: 'Գլխավոր էջի բաժիններ', menu: 'Կայքի մենյու', story: '«Պատմություն» էջ', social: 'Սոցիալական ցանցեր',
  collections: 'Հավաքածուներ', templates: 'Պատրաստի դիզայններ', phrases: 'Պատրաստի գրություններ',
}
/** "Site menu, 2": where on the long content page the field is. */
function place(path: string | undefined): string {
  const [first, second] = (path ?? '').split('.')
  if (!PLACE[first]) return ''
  return '«' + PLACE[first] + '»' + (/^\d+$/.test(second ?? '') ? ', ' + (second === '0' ? '1-ին' : Number(second) + 1 + '-րդ') : '') + ' → '
}
/** Why it was refused, as far as the sentence of the server tells. */
function reason(message = ''): string {
  const most = /<=\s*(\d+) characters/.exec(message)
  if (most) return '. շատ երկար է, տեղավորվում է ' + most[1] + ' նիշ'
  if (/>=\s*1 characters/.test(message)) return '. դատարկ է, լրացրու'
  if (message.startsWith('Link must')) return '. հղումը պետք է սկսվի / նշանով կամ https://-ով'
  if (message.startsWith('Image must')) return '. վերբեռնիր նկարը կամ գրիր https://-ով սկսվող հասցե'
  if (message.startsWith('Slug may')) return '. միայն անգլերեն փոքրատառ, թիվ և գծիկ'
  if (message.startsWith('Another page')) return '. այս հասցեով էջ արդեն կա'
  if (message.startsWith('Give it a name')) return '. անուն գրիր'
  return ''
}

function fieldName(path: string | undefined, isHy: boolean): string {
  const last = (path ?? '').split('.').filter((part) => !/^\d+$/.test(part)).reverse()
  const known = last.find((part) => FIELD[part])
  return known ? FIELD[known][isHy ? 0 : 1] : (path ?? '')
}

/** What went wrong, in the admin's language, naming the field when the server says which. */
export function adminError(error: unknown, isHy: boolean): string {
  if (!(error instanceof ApiError)) return isHy ? 'Չհաջողվեց։ Նորից փորձիր։' : 'Something went wrong. Please try again.'
  if (error.code === 'VALIDATION_FAILED' && Array.isArray(error.details)) {
    const first = error.details[0] as { path?: string; message?: string } | undefined
    if (first) return (isHy ? 'Ստուգիր այս դաշտը՝ ' : 'Check this field: ') + (isHy ? place(first.path) : '') + fieldName(first.path, isHy) + (isHy ? reason(first.message) : '. ' + first.message)
  }
  return (isHy && HY[error.code]) || error.message
}
