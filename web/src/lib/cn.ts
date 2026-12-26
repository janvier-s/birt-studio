// Adapted from Oleafly (src/lib/utils.ts, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The text sizes of index.css, so that they are not mistaken for text colours
const merge = extendTailwindMerge({ extend: { theme: { text: ['ui', 'dense', 'detail', 'chat'] } } });

export function cn(...classes: ClassValue[]): string {
  return merge(clsx(classes));
}

/** Frosted surface of floating bars and menus */
export const FROSTED = 'bg-raised/85 backdrop-blur-lg border border-border shadow-float';

export const FOCUS_RING = 'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1';
