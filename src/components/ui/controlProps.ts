import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react'

const CONTROL_TAGS = new Set(['input', 'select', 'textarea'])

/**
 * Applies accessibility attributes to the actual form control inside `node`.
 *
 * Fields sometimes wrap their control (icon buttons, relative positioning),
 * so the helper walks into the wrapper instead of assuming the control is a
 * direct child. Non-control nodes are returned untouched.
 */
export function withControlProps(node: ReactNode, props: Record<string, unknown>): ReactNode {
  if (!isValidElement(node)) return node

  const element = node as ReactElement<{ children?: ReactNode }>
  if (typeof element.type === 'string' && CONTROL_TAGS.has(element.type)) {
    return cloneElement(element as ReactElement<Record<string, unknown>>, props)
  }

  const children = element.props?.children
  if (!children) return node

  let changed = false
  const nextChildren = Children.map(children, (child) => {
    const next = withControlProps(child, props)
    if (next !== child) changed = true
    return next
  })

  if (!changed) return node
  return cloneElement(element as ReactElement<Record<string, unknown>>, { children: nextChildren })
}
