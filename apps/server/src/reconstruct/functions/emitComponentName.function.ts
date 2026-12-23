function toPascalCase(segment: string): string {
  return segment
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')
}

function pathnameOf(pageUrl: string): string {
  try {
    return new URL(pageUrl).pathname
  } catch {
    return pageUrl
  }
}

/** Converts a page URL's path into a PascalCase React component name, e.g. `/projects/project-airplane` -> `ProjectsProjectAirplane`. The site root becomes `Home`. */
export function emitComponentName(pageUrl: string): string {
  const segments = pathnameOf(pageUrl).split('/').filter(Boolean)
  return segments.length > 0 ? segments.map(toPascalCase).join('') : 'Home'
}
