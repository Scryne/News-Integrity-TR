/**
 * Where our two buttons go on a post: the first place that is free on that post.
 * X cuts what sticks out of a row, so every place is inside it; the author, time,
 * text and media are what the evidence is about, so no place is on them.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Shape = "stack" | "pair" | "line" | "own";
export interface Spot {
  shape: Shape;
  /** Relative to the post; unused for "own", which takes a row of its own. */
  left: number;
  top: number;
}

/** Outer sizes of the strip in each shape, as STRIP_CSS draws them. */
export const SIZE: Record<Exclude<Shape, "own">, { w: number; h: number }> = {
  stack: { w: 52, h: 54 },
  pair: { w: 52, h: 26 },
  line: { w: 108, h: 26 },
};
const AIR = 4;

const meets = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * @param post     the post's box
 * @param avatar   the author's picture, if found
 * @param actions  left edge of X's own buttons in the header, if any
 * @param taken    boxes of everything to keep clear of
 */
export function findSpot(post: Box, avatar: Box | null, actions: number | null, taken: Box[]): Spot {
  const free = (shape: Exclude<Shape, "own">, left: number, top: number): Spot | null => {
    const { w, h } = SIZE[shape];
    const box = { left: left - 1, top: top - 1, right: left + w + 1, bottom: top + h + AIR };
    if (box.left < post.left || box.right > post.right || box.top < post.top || box.bottom > post.bottom) return null;
    if (taken.some((other) => meets(box, other))) return null;
    return { shape, left: Math.round(left - post.left), top: Math.round(top - post.top) };
  };
  if (avatar) {
    // The column under the picture is empty on every row of a timeline.
    const left = Math.max(post.left + 2, (avatar.left + avatar.right) / 2 - SIZE.stack.w / 2);
    const under = free("stack", left, avatar.bottom + 8) ?? free("pair", left, avatar.bottom + 6);
    if (under) return under;
  }
  const end = (actions ?? post.right - 12) - 8;
  const middle = avatar ? (avatar.top + avatar.bottom) / 2 : post.top + 24;
  for (const shape of ["line", "pair"] as const) {
    const beside = free(shape, end - SIZE[shape].w, middle - SIZE[shape].h / 2);
    if (beside) return beside;
  }
  return { shape: "own", left: 0, top: 0 };
}
