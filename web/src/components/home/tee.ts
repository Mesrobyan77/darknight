/** The shirt the home page draws on, cut out of its photograph. Its size is repeated in storefront.css (.tee__cloth). */
export const TEE = { src: '/cutouts/home-tee.webp', w: 774, h: 886 }

export const withQuery = (path: string, query: string) => path + (path.includes('?') ? '&' : '?') + query
