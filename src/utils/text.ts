export function singleLine(strings: TemplateStringsArray): string {
  return strings[0].replace(/\s+/g, ' ').trim();
}

export function normalizePoemLine(str: string): string {
  return str
    .trim()
    .replace(/[*_]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"');
}

export function formatInlineMarkdown(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export interface SplitTitle {
  main: string;
  parenthetical?: string;
}

export function splitTrailingParenthetical(title: string): SplitTitle {
  const match = title.match(/^(.*?)(\s*\([^()]+\))$/);
  if (!match) return { main: title };
  const main = match[1].trimEnd();
  const parenthetical = match[2].trim();
  return main ? { main, parenthetical } : { main: title };
}
