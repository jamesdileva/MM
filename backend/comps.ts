import { readFileSync } from 'node:fs';
import type Database from 'better-sqlite3';
import { titleSimilarity } from './normalize';
import {
  listMarketplaceItems,
  updateMarketplacePrices,
} from './marketplace';

export interface SoldComp {
  title: string;
  price: number;
  soldAt: string | null;
  url: string | null;
}

export interface ParseSoldCompsResult {
  comps: SoldComp[];
  skipped: number;
}

/** Minimal RFC4180-style CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const endField = (): void => {
    row.push(field);
    field = '';
  };
  const endRow = (): void => {
    endField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === ',') {
      endField();
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      endRow();
    } else if (ch === '\n') {
      endRow();
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    endRow();
  }
  return rows;
}

const TITLE_ALIASES = ['title', 'item', 'itemtitle', 'name', 'product', 'listing'];
const PRICE_ALIASES = ['price', 'soldprice', 'saleprice', 'amount', 'finalprice', 'soldfor'];
const DATE_ALIASES = ['date', 'solddate', 'datesold', 'day'];
const URL_ALIASES = ['url', 'link', 'listingurl'];

function normalizedHeader(cell: string): string {
  return cell.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findColumn(header: string[], aliases: string[]): number {
  return header.findIndex((cell) => aliases.includes(normalizedHeader(cell)));
}

function parsePriceCell(cell: string | undefined): number | null {
  if (cell === undefined) {
    return null;
  }
  const cleaned = cell.replace(/[$€£,\s]/g, '');
  if (cleaned === '') {
    return null;
  }
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Parses a user-exported sold-listings CSV. Header aliases are detected
 * when present; otherwise columns are assumed title,price,date,url.
 * Rows without a usable title/price are counted as skipped.
 */
export function parseSoldCompsCsv(text: string): ParseSoldCompsResult {
  const rows = parseCsv(text).filter((row) => row.some((cell) => cell.trim() !== ''));
  if (rows.length === 0) {
    return { comps: [], skipped: 0 };
  }

  const header = rows[0];
  const titleIdx = findColumn(header, TITLE_ALIASES);
  const priceIdx = findColumn(header, PRICE_ALIASES);
  const hasHeader = titleIdx >= 0 && priceIdx >= 0;
  const dateIdx = hasHeader ? findColumn(header, DATE_ALIASES) : 2;
  const urlIdx = hasHeader ? findColumn(header, URL_ALIASES) : 3;
  const titleCol = hasHeader ? titleIdx : 0;
  const priceCol = hasHeader ? priceIdx : 1;

  const comps: SoldComp[] = [];
  let skipped = 0;
  for (const row of hasHeader ? rows.slice(1) : rows) {
    const title = (row[titleCol] ?? '').trim();
    const price = parsePriceCell(row[priceCol]);
    if (title === '' || price === null) {
      skipped += 1;
      continue;
    }
    comps.push({
      title,
      price,
      soldAt: dateIdx >= 0 ? ((row[dateIdx] ?? '').trim() || null) : null,
      url: urlIdx >= 0 ? ((row[urlIdx] ?? '').trim() || null) : null,
    });
  }
  return { comps, skipped };
}

export function medianPrice(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1 ? sorted[mid] : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return Math.round(value * 100) / 100;
}

export interface CompMatch {
  itemId: string;
  title: string;
  medianPrice: number;
  compCount: number;
}

export interface MatchCompsResult {
  parsed: number;
  skipped: number;
  matched: CompMatch[];
  unmatched: number;
}

/**
 * Applies median sold-comp estimates to watching items. Requires at
 * least `minComps` title-similar comps (Jaccard ≥ threshold) so a
 * single stray row never overwrites a user's estimate.
 */
export function matchCompsToMarketplace(
  db: Database.Database,
  comps: SoldComp[],
  skipped: number,
  options: { minComps?: number; threshold?: number } = {},
): MatchCompsResult {
  const minComps = options.minComps ?? 2;
  const threshold = options.threshold ?? 0.5;
  const watching = listMarketplaceItems(db, { status: 'watching' });
  const matched: CompMatch[] = [];

  for (const item of watching) {
    const similar = comps.filter(
      (comp) => titleSimilarity(item.title, comp.title) >= threshold,
    );
    if (similar.length < minComps) {
      continue;
    }
    const median = medianPrice(similar.map((c) => c.price));
    if (median === null) {
      continue;
    }
    updateMarketplacePrices(db, item.id, { marketPrice: median });
    matched.push({
      itemId: item.id,
      title: item.title,
      medianPrice: median,
      compCount: similar.length,
    });
  }

  return {
    parsed: comps.length,
    skipped,
    matched,
    unmatched: watching.length - matched.length,
  };
}

/** File-based entry point used by the import dialog handler. */
export function importSoldCompsFile(
  db: Database.Database,
  sourcePath: string,
): MatchCompsResult {
  const { comps, skipped } = parseSoldCompsCsv(readFileSync(sourcePath, 'utf8'));
  return matchCompsToMarketplace(db, comps, skipped);
}
