/**
 * Hex Grid Math
 *
 * Pure coordinate conversion functions for the axial hex grid.
 * Extracted from Hexpand — pointy-top hexagons with axial (q, r) coordinates.
 */

import { HEX_SIZE } from "./hexConstants";

/** Convert axial hex coordinates to pixel (canvas) coordinates. */
export function hexToPixel(q: number, r: number): { x: number; y: number } {
  const x = HEX_SIZE * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
  const y = HEX_SIZE * ((3 / 2) * r);
  return { x, y };
}

/** Convert pixel (canvas) coordinates to the nearest axial hex coordinate. */
export function pixelToHex(x: number, y: number): { q: number; r: number } {
  const q = Math.round(((Math.sqrt(3) / 3) * x - (1 / 3) * y) / HEX_SIZE);
  const r = Math.round(((2 / 3) * y) / HEX_SIZE);
  return { q, r };
}

/** Manhattan-style hex distance between two axial coordinates. */
export function hexDistance(
  a: { q: number; r: number },
  b: { q: number; r: number }
): number {
  return (
    (Math.abs(a.q - b.q) +
      Math.abs(a.q + a.r - b.q - b.r) +
      Math.abs(a.r - b.r)) /
    2
  );
}

/** Format a node key from coordinates. */
export function nodeKey(q: number, r: number): string {
  return `${q},${r}`;
}
