/**
 * Build-time itinerary PDF generation.
 *
 * The site is now a static export, so the on-the-fly `/api/itinerary-pdf` route
 * is gone. Instead we pre-render every itinerary's PDF here and write it to
 * `public/downloads/<slug>.pdf`, which `next build` copies into
 * `out/downloads/`. The Worker's OTP-verify step then hands the client the
 * matching `/downloads/<slug>.pdf` to download.
 *
 * Run with `npm run pdfs` (also runs automatically via `prebuild`). Requires
 * network access (ImageKit images + Carto map tiles), exactly like the old route.
 *
 * Reuses the same PDF document + route-map renderer the old route used, plus a
 * copy of its `toDataUri` helper (which lived inline in the deleted route).
 */
import React from 'react';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { renderToBuffer } from '@react-pdf/renderer';
import { itineraries, type Itinerary } from '../app/itineraries/itineraries';
import { ItineraryPdfDocument } from '../app/itineraries/pdf/ItineraryPdfDocument';
import { renderRouteMap } from '../app/lib/staticMap';

const OUT_DIR = path.join(process.cwd(), 'public', 'downloads');

/**
 * Load an image and normalise it to a BASELINE JPEG data URI. @react-pdf only
 * decodes baseline JPEGs (not progressive — the cause of blank images), and
 * can't embed SVGs at all, so SVG sources are skipped (graceful fallback).
 */
async function toDataUri(src: string | undefined): Promise<string | undefined> {
  if (!src || src.toLowerCase().endsWith('.svg')) return undefined;
  try {
    let buf: Buffer;
    if (/^https?:\/\//i.test(src)) {
      const r = await fetch(src, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) return undefined;
      if ((r.headers.get('content-type') || '').includes('svg')) return undefined;
      buf = Buffer.from(await r.arrayBuffer());
    } else {
      buf = await fs.readFile(path.join(process.cwd(), 'public', src.replace(/^\//, '')));
    }
    const normalized = await sharp(buf)
      .resize({ width: 1200, withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82, progressive: false })
      .toBuffer();
    return `data:image/jpeg;base64,${normalized.toString('base64')}`;
  } catch {
    return undefined;
  }
}

async function buildOne(itinerary: Itinerary): Promise<void> {
  const [heroSrc, overviewSrc, mapBuf] = await Promise.all([
    toDataUri(itinerary.heroImage),
    toDataUri(itinerary.overviewImage),
    itinerary.coordinates && itinerary.coordinates.length > 1
      ? renderRouteMap(itinerary.coordinates).catch(() => null)
      : Promise.resolve(null),
  ]);
  const mapSrc = mapBuf ? `data:image/png;base64,${mapBuf.toString('base64')}` : undefined;

  const element = React.createElement(ItineraryPdfDocument, { itinerary, heroSrc, overviewSrc, mapSrc });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = await renderToBuffer(element as any);
  await fs.writeFile(path.join(OUT_DIR, `${itinerary.slug}.pdf`), buffer);
  console.log(`  ✓ ${itinerary.slug}.pdf (${(buffer.length / 1024).toFixed(0)} KB)`);
}

async function main(): Promise<void> {
  await fs.mkdir(OUT_DIR, { recursive: true });
  console.log(`Generating ${itineraries.length} itinerary PDFs → public/downloads/`);

  let ok = 0;
  let failed = 0;
  // Sequential: avoids hammering the Carto tile server and keeps sharp memory low.
  for (const itinerary of itineraries) {
    try {
      await buildOne(itinerary);
      ok++;
    } catch (err) {
      failed++;
      console.error(`  ✗ ${itinerary.slug}: ${(err as Error).message}`);
    }
  }

  console.log(`Done: ${ok} generated${failed ? `, ${failed} failed` : ''}.`);
  // Only hard-fail the build on a total wipeout (e.g. no network / bad import);
  // individual itinerary hiccups are warnings so the site can still build.
  if (ok === 0) {
    console.error('No PDFs were generated — failing the build.');
    process.exitCode = 1;
  }
}

void main();
