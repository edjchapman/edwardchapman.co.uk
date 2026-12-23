import { Resvg } from "@resvg/resvg-js";
import { describe, expect, it } from "vitest";

import { OG_CARD, renderOgCardSvg } from "../../src/lib/og";
import { PALETTE } from "../../src/lib/palette";

// The cards are generated at build time and gitignored, so nothing else
// compares them: a satori upgrade once pushed the footer off the canvas
// while the build stayed green. These assert the layout on rendered pixels
// rather than on satori's SVG shape, which changes between releases.

interface Raster {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
}

interface Region {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

async function rasterise(title: string): Promise<Raster> {
  const svg = await renderOgCardSvg(title, "Project case study");
  const image = new Resvg(svg).render();
  return { width: image.width, height: image.height, pixels: image.pixels };
}

function hexAt(raster: Raster, x: number, y: number): string {
  const offset = (y * raster.width + x) * 4;
  return (
    "#" +
    [0, 1, 2]
      .map((channel) =>
        (raster.pixels[offset + channel] ?? 0).toString(16).padStart(2, "0"),
      )
      .join("")
  );
}

function countNonPaper(raster: Raster, region: Region): number {
  let count = 0;
  for (let y = region.y0; y < region.y1; y++) {
    for (let x = region.x0; x < region.x1; x++) {
      if (hexAt(raster, x, y) !== PALETTE.light.paper) count++;
    }
  }
  return count;
}

const { width, height, paddingX, paddingY } = OG_CARD;

const TITLES = [
  "Foreman",
  "I design backend systems for the places they actually fail, and measure rather than assert.",
];

describe("og card layout", () => {
  it.each(TITLES)("renders at the canvas size — %s", async (title) => {
    const raster = await rasterise(title);
    expect([raster.width, raster.height]).toEqual([width, height]);
  });

  it.each(TITLES)("keeps the padding bands clear — %s", async (title) => {
    const raster = await rasterise(title);
    const bands: Record<string, Region> = {
      top: { x0: 0, y0: 0, x1: width, y1: paddingY },
      bottom: { x0: 0, y0: height - paddingY, x1: width, y1: height },
      left: { x0: 0, y0: 0, x1: paddingX, y1: height },
      right: { x0: width - paddingX, y0: 0, x1: width, y1: height },
    };
    for (const [name, region] of Object.entries(bands)) {
      expect(countNonPaper(raster, region), `${name} padding band`).toBe(0);
    }
  });

  it.each(TITLES)("draws the footer inside the canvas — %s", async (title) => {
    const raster = await rasterise(title);
    const footerRow = { y0: height - paddingY - 60, y1: height - paddingY };
    // Site name on the left, domain on the right.
    expect(
      countNonPaper(raster, { ...footerRow, x0: paddingX, x1: width / 2 }),
    ).toBeGreaterThan(0);
    expect(
      countNonPaper(raster, {
        ...footerRow,
        x0: width / 2,
        x1: width - paddingX,
      }),
    ).toBeGreaterThan(0);
  });
});
