export type CellAlign = 'left' | 'right' | 'center';

export interface TableColumn {
  label: string;
  align?: CellAlign;
  numeric?: boolean;
  rowHeader?: boolean;
}

export type TableCellInput =
  | string
  | number
  | {
      text: string | number;
      tag?: 'code' | 'ins' | 'del' | 'strong' | 'em';
      href?: string;
      external?: boolean;
      numeric?: boolean;
      align?: CellAlign;
    };

export interface TableMatrix {
  headers: readonly string[];
  rows: readonly (readonly string[])[];
  aligns?: readonly CellAlign[];
}

export interface HtmlCell {
  html: string;
  tag?: 'th' | 'td';
  scope?: 'col' | 'row' | 'colgroup' | 'rowgroup';
  colspan?: number;
  rowspan?: number;
}

export interface HtmlTableData {
  headRows?: readonly (readonly HtmlCell[])[];
  bodyRows: readonly (readonly HtmlCell[])[];
}

export interface ExtractedTable {
  matrix: TableMatrix;
  html: HtmlTableData;
}

export interface NodeLike {
  nodeType?: number;
  nodeName?: string;
  tagName?: string;
  nodeValue?: string | null;
  textContent?: string | null;
  childNodes?: ArrayLike<NodeLike>;
  children?: ArrayLike<NodeLike>;
  parentNode?: NodeLike | null;
  classList?: { contains(cls: string): boolean };
  getAttribute?(name: string): string | null;
  hasAttribute?(name: string): boolean;
}

export interface RangeLike {
  collapsed?: boolean;
  startContainer?: NodeLike;
  startOffset?: number;
  endContainer?: NodeLike;
  endOffset?: number;
  intersectsNode?(node: Node): boolean;
}

export interface SelectionLike {
  isCollapsed?: boolean;
  rangeCount?: number;
  getRangeAt?(index: number): RangeLike;
  toString?(): string;
}

export type CopyMode = 'md' | 'tsv';

export interface ClipboardLike {
  write?(items: unknown[]): Promise<void>;
  writeText?(text: string): Promise<void>;
}

export interface BindTableOptions {
  getSelection?: () => SelectionLike | null | undefined;
  clipboard?: ClipboardLike | null;
  ClipboardItemCtor?: new (items: Record<string, Blob | PromiseLike<Blob>>) => unknown;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
  feedbackMs?: number;
}
