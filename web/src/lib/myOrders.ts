/** Orders placed from this browser, so that closing the tab does not lose a guest their link. */
const KEY = 'hagnem.orders'

export interface MyOrder {
  number: string
  token: string
}

export function myOrders(): MyOrder[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? (list as MyOrder[]) : []
  } catch {
    return []
  }
}

export function rememberOrder(order: MyOrder) {
  try {
    localStorage.setItem(KEY, JSON.stringify([order, ...myOrders().filter((o) => o.token !== order.token)].slice(0, 5)))
  } catch {
    // Storage is off or full: the link on screen still works.
  }
}
