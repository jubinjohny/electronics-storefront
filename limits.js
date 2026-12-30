// The same allowances drive cart controls and the server's final inventory transaction.
export const limits = { perModel: 2, total: 8 }

export function allowance(orders) {
  let total = limits.total
  const held = new Map()
  for (const order of orders) {
    if (!['Reserved', 'Ready', 'Shipped'].includes(order.status)) continue
    for (const { id, qty } of order.lines) {
      held.set(id, (held.get(id) || 0) + qty)
      total -= qty
    }
  }
  return {
    total: Math.max(0, total),
    model: (id) => Math.max(0, limits.perModel - (held.get(id) || 0)),
  }
}
