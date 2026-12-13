/**
 * Removes the query string (and any fragment) from a request URL before it is
 * written to logs. Query parameters can contain search terms, phone numbers,
 * MRNs or one-time tokens, so the raw URL must never be logged.
 */
export function stripQueryString(url: string): string {
  const queryIndex = url.indexOf('?')
  const fragmentIndex = url.indexOf('#')

  let end = -1
  if (queryIndex !== -1 && fragmentIndex !== -1) end = Math.min(queryIndex, fragmentIndex)
  else if (queryIndex !== -1) end = queryIndex
  else if (fragmentIndex !== -1) end = fragmentIndex

  const path = end === -1 ? url : url.slice(0, end)
  return path.length > 0 ? path : '/'
}
