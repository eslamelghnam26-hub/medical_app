export { inputClass } from '../ui/tokens'

import { formatDateTime } from '../../lib/dateTime'

export function formatLocal(iso: string | null | undefined, timeZone?: string | null): string {
  return formatDateTime(iso, timeZone)
}
