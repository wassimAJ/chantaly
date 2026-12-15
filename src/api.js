export async function api(path, body, method = body ? 'POST' : 'GET') {
  let response
  try {
    response = await fetch('/api/' + path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new Error('Unable to reach Chantaly. Please check your connection and try again.')
  }
  const data = await response.json()
  if (!response.ok)
    throw Object.assign(new Error(data.error || 'The request failed.'), {
      status: response.status,
      setup: data.setup,
    })
  return data
}

export function orderPayload(order, requestId) {
  const {
    id,
    version,
    name,
    phone,
    email,
    area,
    address,
    notes,
    privateNotes,
    date,
    slot,
    status,
    collected,
    items,
  } = order
  return {
    requestId,
    id,
    version,
    name,
    phone,
    email,
    area,
    address,
    notes,
    privateNotes,
    date,
    slot,
    status,
    collected,
    items: items.map(({ id, qty, price, comment }) => ({ id, qty, price, comment })),
  }
}
