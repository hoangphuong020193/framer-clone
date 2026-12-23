import type { ElementNode, StyleRule } from '../models/reconstruct.model.js'

function structuralFingerprint(node: ElementNode): string {
  const childFingerprints = node.children.map(structuralFingerprint).join(',')
  return `${node.tag}|${node.text ?? ''}|[${childFingerprints}]`
}

function matchesAnyClass(selectorText: string, classList: string[]): boolean {
  return classList.some((className) => selectorText === `.${className}`)
}

function mediaRulesForNode(node: ElementNode, rules: StyleRule[]): (StyleRule & { mediaCondition: string })[] {
  return rules.filter(
    (rule): rule is StyleRule & { mediaCondition: string } =>
      rule.mediaCondition !== null && matchesAnyClass(rule.selectorText, node.classList),
  )
}

function isHiddenAtSomeBreakpoint(node: ElementNode, rules: StyleRule[]): boolean {
  return mediaRulesForNode(node, rules).some((rule) => rule.declarations['display'] === 'none')
}

function groupAdjacentByStructure(children: ElementNode[]): ElementNode[][] {
  const groups: ElementNode[][] = []
  for (const child of children) {
    const fingerprint = structuralFingerprint(child)
    const currentGroup = groups[groups.length - 1]
    if (currentGroup && structuralFingerprint(currentGroup[0]) === fingerprint) {
      currentGroup.push(child)
    } else {
      groups.push([child])
    }
  }
  return groups
}

function collapseGroup(group: ElementNode[], rules: StyleRule[]): ElementNode {
  const [base] = group
  const responsiveStyles: Record<string, Record<string, string>> = {}
  for (const sibling of group) {
    for (const rule of mediaRulesForNode(sibling, rules)) {
      responsiveStyles[rule.mediaCondition] = { ...(responsiveStyles[rule.mediaCondition] ?? {}), ...rule.declarations }
    }
  }
  return { ...base, responsiveStyles }
}

/**
 * Collapses Framer's repeated-element-per-breakpoint pattern — adjacent
 * sibling subtrees with identical structure/text but distinct classes, each
 * hidden (`display:none`) at some breakpoint via its own class — into a
 * single node carrying a `mediaCondition -> declarations` map. Picking the
 * first sibling as the collapsed node's base tag/attrs/children is a
 * documented simplification: real per-breakpoint content is assumed
 * structurally identical, not independently varying.
 */
export function collapseBreakpoints(root: ElementNode, rules: StyleRule[]): ElementNode {
  const recursedChildren = root.children.map((child) => collapseBreakpoints(child, rules))
  const groups = groupAdjacentByStructure(recursedChildren)

  const children = groups.flatMap((group) =>
    group.length > 1 && group.every((node) => isHiddenAtSomeBreakpoint(node, rules)) ? [collapseGroup(group, rules)] : group,
  )

  return { ...root, children }
}
