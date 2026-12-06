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
