/* ---------------------------------------------------------------------------
 * Geometry and default paint for the product mark.
 *
 * The mark is a rounded tile in the brand gradient with the supplied send arrow
 * (public/brand/whatsmax-logo.svg) stroked inside it. The two paths are the
 * artwork exactly as delivered, on its 24-unit grid with round caps and joins
 * and the fold line at 34% opacity; GLYPH_TRANSFORM scales them about the
 * centre of the grid so they sit inside the tile with room to breathe.
 *
 * The tile carries its own ground, so the mark reads the same on the light
 * page, the dark page and the ink panel — no surface has to restate a colour.
 * Paint comes from the --logo-tile-from / --logo-tile-to / --logo-stroke tokens
 * (see globals.css); the glyph is stroked white on every surface and in every
 * generated raster.
 *
 * Kept in a plain module so both the React component and the server-rendered
 * share card draw the same glyph. public/brand/*.svg is the third copy,
 * unavoidably: static files cannot import.
 * ------------------------------------------------------------------------- */

export const VIEW_BOX = "0 0 24 24"

/** Corner radius of the tile on the 24-unit grid: a squircle-ish 27%. */
export const TILE_RADIUS = 6.5

/** The arrow body. */
export const ARROW_PATH =
  "M7.39969 6.32015L15.8897 3.49015C19.6997 2.22015 21.7697 4.30015 20.5097 8.11015L17.6797 16.6002C15.7797 22.3102 12.6597 22.3102 10.7597 16.6002L9.91969 14.0802L7.39969 13.2402C1.68969 11.3402 1.68969 8.23015 7.39969 6.32015Z"

/** The fold line inside the arrow, carried at 34% in the source artwork. */
export const FOLD_PATH = "M10.1094 13.6501L13.6894 10.0601"

export const FOLD_OPACITY = 0.34

/** How much of the tile the glyph's grid occupies. */
export const GLYPH_SCALE = 0.64

/** Scales the glyph about the centre of the grid: 12 − 12 × 0.64 = 4.32. */
export const GLYPH_TRANSFORM = `translate(4.32 4.32) scale(${GLYPH_SCALE})`

/**
 * Stroke weight in the glyph's own units. The artwork was delivered at 1.5;
 * inside the tile it is drawn at 64%, so 2 keeps the line at about 1.3 tile
 * units — the weight it had before the tile, give or take.
 */
export const STROKE_WIDTH = 2

/**
 * A heavier weight for rasters at favicon sizes. At 16px the regular weight
 * lands under a pixel and the glyph greys out; 2.6 holds its shape without
 * reading as a different logo.
 */
export const STROKE_WIDTH_SMALL = 2.6

/**
 * The default paint, mirroring the --logo-* tokens in globals.css. Only for
 * contexts with no stylesheet behind them — the static files in public/brand,
 * the generated icons and the share card. In the app the component reads the
 * tokens.
 */
export const LOGO_COLORS = {
  /** The source mint (--primary): the gradient's first stop, and the flat fallback. */
  tile: "#6decb9",
  /** The source teal (--secondary): the gradient's second stop. */
  tileTo: "#11999e",
  /** White, as the brand asks: 1.46:1 on the mint end, 3.46:1 on the teal end.
   * Below the text thresholds, but the glyph is artwork rather than text and
   * the gradient is its only ground, so the pairing is a brand decision, not a
   * contrast one. Mirrors --logo-stroke in globals.css. */
  stroke: "#ffffff",
} as const

/**
 * The tile gradient on the 24-unit grid: corner to corner, the same 135° sweep
 * as --brand-gradient in globals.css.
 */
export const TILE_GRADIENT = { x1: 0, y1: 0, x2: 24, y2: 24 } as const

/** The mark as a standalone SVG document, for embedding where JSX cannot go. */
export function markSvgMarkup({
  tile = LOGO_COLORS.tile,
  tileTo = LOGO_COLORS.tileTo,
  stroke = LOGO_COLORS.stroke,
  strokeWidth = STROKE_WIDTH,
  radius = TILE_RADIUS,
  size = 512,
}: {
  tile?: string
  tileTo?: string
  stroke?: string
  strokeWidth?: number
  radius?: number
  size?: number
} = {}): string {
  const { x1, y1, x2, y2 } = TILE_GRADIENT
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW_BOX}" width="${size}" height="${size}">`,
    `<defs><linearGradient id="tile" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">`,
    `<stop offset="0" stop-color="${tile}"/><stop offset="1" stop-color="${tileTo}"/>`,
    "</linearGradient></defs>",
    `<rect width="24" height="24" rx="${radius}" fill="url(#tile)"/>`,
    `<g transform="${GLYPH_TRANSFORM}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">`,
    `<path d="${ARROW_PATH}"/>`,
    `<path d="${FOLD_PATH}" opacity="${FOLD_OPACITY}"/>`,
    "</g>",
    "</svg>",
  ].join("")
}
