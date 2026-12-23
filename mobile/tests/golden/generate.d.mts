import type { RunData } from '../../src/core/types';
export const INPUT: string;
export const OUTPUT: string;
export function build(input: RunData & { name: string }): string;
