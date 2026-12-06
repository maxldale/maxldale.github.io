const SM_COLS: Record<number, string> = {
  1: 'sm:grid-cols-1',
};

const MD_COLS: Record<number, string> = {
  1: 'md:grid-cols-1',
  2: 'md:grid-cols-2',
};

const LG_COLS: Record<number, string> = {
  1: 'lg:grid-cols-1',
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
};

const XL_COLS: Record<number, string> = {
  1: 'xl:grid-cols-1',
  2: 'xl:grid-cols-2',
  3: 'xl:grid-cols-3',
  4: 'xl:grid-cols-4',
};

function bestDividingCols(count: number, maxCols: number): number {
  if (count <= 0) return 1;
  for (let cols = maxCols; cols >= 1; cols--) {
    if (count % cols === 0) return cols;
  }
  return 1;
}

export function resolveProjectGridClasses(projectCount: number): string {
  const sm = SM_COLS[bestDividingCols(projectCount, 1)];
  const md = MD_COLS[bestDividingCols(projectCount, 2)];
  const lg = LG_COLS[bestDividingCols(projectCount, 3)];
  const xl = XL_COLS[bestDividingCols(projectCount, 4)];
  return `grid gap-6 ${sm} ${md} ${lg} ${xl}`;
}
