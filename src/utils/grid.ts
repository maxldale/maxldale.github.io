export function isFeaturedProjectTile(index: number, projectCount: number): boolean {
  return index === 0 && projectCount >= 5 && projectCount % 2 === 1 && projectCount % 3 !== 0;
}

export function resolveProjectTileSpanClasses(index: number, projectCount: number): string {
  return isFeaturedProjectTile(index, projectCount) ? 'md:col-span-2' : '';
}

export function resolveProjectGridClasses(projectCount: number): string {
  if (projectCount <= 1) return 'grid grid-cols-1 gap-5';
  if (projectCount % 3 === 0) return 'grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3';
  return 'grid grid-cols-1 gap-5 md:grid-cols-2';
}

