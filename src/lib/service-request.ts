const intake = new Set(['furnace-repair', 'furnace-replacement', 'emergency']);

export function requestHref(path: string): string {
  const slug = path.match(/^\/services\/([a-z-]+)\/?$/)?.[1];
  if (!slug) return '/contact/';
  return intake.has(slug) ? '#request' : `/contact/?service=${slug}`;
}
