import type { HastPluginDefinition } from 'satteri';

export function transformHastTree<T>(root: T): T;
export function rehypeEditorialRhythm(): (tree: unknown) => unknown;
export function satteriEditorialRhythm(): HastPluginDefinition;
