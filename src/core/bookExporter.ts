/**
 * Pure Minecraft Book & Quill material list formatter & paginator.
 * Guarantees:
 *  - Respects safe character limit per page (including headers & line breaks)
 *  - Never splits a block entry across pages
 *  - Never omits or duplicates any material
 *  - Warns clearly if a single entry exceeds the selected page limit
 *  - Preview text === copied text character-for-character
 */
import type { MaterialItem } from './types';

export type BookSpacing = 'compact' | 'normal' | 'extra';

export interface BookExportOptions {
  /** Safe character budget per page (default 300; MC Java hard cap 1024, visual ~256-320) */
  charLimit: number;
  spacing: BookSpacing;
  showNamespace: boolean;
  multiplierSymbol: '×' | 'x';
  showPageTitle: boolean;
  showPageNumber: boolean;
  uppercaseNames: boolean;
  excludeAir: boolean;
}

export const DEFAULT_BOOK_OPTIONS: BookExportOptions = {
  charLimit: 300,
  spacing: 'normal',
  showNamespace: false,
  multiplierSymbol: '×',
  showPageTitle: true,
  showPageNumber: true,
  uppercaseNames: true,
  excludeAir: true,
};

export interface BookPageEntry {
  blockId: string;
  name: string;
  quantity: number;
  line: string;
}

export interface BookPage {
  pageNumber: number;
  text: string;
  entries: BookPageEntry[];
  entryCount: number;
  totalQuantity: number;
  charCount: number;
  exceedsLimit: boolean;
}

export interface BookExportResult {
  pages: BookPage[];
  totalPages: number;
  totalEntries: number;
  totalQuantity: number;
  warnings: string[];
  allPagesText: string;
  effectiveCharLimit: number;
}

export function getSpacingSeparator(spacing: BookSpacing): string {
  if (spacing === 'compact') return '\n';
  if (spacing === 'extra') return '\n\n\n';
  return '\n\n';
}

export function formatBookEntryLine(
  item: MaterialItem,
  options: Pick<
    BookExportOptions,
    'showNamespace' | 'multiplierSymbol' | 'uppercaseNames'
  >
): string {
  let label: string;
  if (options.showNamespace) {
    label = item.blockId;
    if (options.uppercaseNames) label = label.toUpperCase();
  } else {
    label = item.name;
    if (options.uppercaseNames) label = label.toUpperCase();
  }
  return `${label} ${options.multiplierSymbol} ${item.quantity}`;
}

export function formatBookPageHeader(
  pageNumber: number,
  options: Pick<BookExportOptions, 'showPageTitle' | 'showPageNumber' | 'uppercaseNames'>
): string {
  if (options.showPageTitle && options.showPageNumber) {
    return options.uppercaseNames ? `PAGE ${pageNumber}` : `Page ${pageNumber}`;
  }
  if (options.showPageTitle && !options.showPageNumber) {
    return options.uppercaseNames ? 'MATERIAL LIST' : 'Material List';
  }
  if (!options.showPageTitle && options.showPageNumber) {
    return `#${pageNumber}`;
  }
  return '';
}

function assemblePageText(
  header: string,
  lines: string[],
  entrySeparator: string
): string {
  const body = lines.join(entrySeparator);
  if (!header) return body;
  if (!body) return header;
  return `${header}${entrySeparator}${body}`;
}

export function generateBookPages(
  items: MaterialItem[],
  rawOptions: BookExportOptions
): BookExportResult {
  const effectiveCharLimit = Math.max(
    40,
    Math.min(1024, Math.floor(rawOptions.charLimit || DEFAULT_BOOK_OPTIONS.charLimit))
  );
  const options: BookExportOptions = {
    ...rawOptions,
    charLimit: effectiveCharLimit,
  };

  const entrySeparator = getSpacingSeparator(options.spacing);
  const filtered = options.excludeAir ? items.filter((m) => !m.isAir) : items;

  const warnings: string[] = [];

  if (options.charLimit > 320) {
    warnings.push(
      `Custom limit (${options.charLimit} chars) exceeds the recommended visible Minecraft Book & Quill page capacity (~256–320 chars). Text may wrap past the bottom of a page in-game.`
    );
  }
  if (rawOptions.charLimit > 1024) {
    warnings.push(
      `Minecraft Java Edition enforces a 1,024-character hard limit per page. Limit was clamped to 1,024.`
    );
  }
  if (rawOptions.charLimit < 40) {
    warnings.push(
      `Page character limit was clamped to the minimum of 40 characters.`
    );
  }

  const pages: BookPage[] = [];
  let currentEntries: BookPageEntry[] = [];
  let currentLines: string[] = [];

  const flushPage = () => {
    if (currentEntries.length === 0) return;
    const pageNumber = pages.length + 1;
    const header = formatBookPageHeader(pageNumber, options);
    const text = assemblePageText(header, currentLines, entrySeparator);
    const totalQuantity = currentEntries.reduce((s, e) => s + e.quantity, 0);
    const exceedsLimit = text.length > effectiveCharLimit;

    pages.push({
      pageNumber,
      text,
      entries: currentEntries,
      entryCount: currentEntries.length,
      totalQuantity,
      charCount: text.length,
      exceedsLimit,
    });

    currentEntries = [];
    currentLines = [];
  };

  for (const item of filtered) {
    const line = formatBookEntryLine(item, options);
    const entry: BookPageEntry = {
      blockId: item.blockId,
      name: item.name,
      quantity: item.quantity,
      line,
    };

    const nextPageNumber = pages.length + 1;
    const header = formatBookPageHeader(nextPageNumber, options);
    const candidateText = assemblePageText(
      header,
      [...currentLines, line],
      entrySeparator
    );

    if (currentEntries.length === 0) {
      // Always place at least one full entry on a page — never split or truncate!
      currentEntries.push(entry);
      currentLines.push(line);
      if (candidateText.length > effectiveCharLimit) {
        warnings.push(
          `Entry "${line}" (${candidateText.length} chars incl. header) exceeds the ${effectiveCharLimit}-character limit. It was kept intact on Page ${nextPageNumber} without splitting.`
        );
        flushPage();
      }
      continue;
    }

    if (candidateText.length <= effectiveCharLimit) {
      currentEntries.push(entry);
      currentLines.push(line);
    } else {
      // Close current page and start a new one with this complete entry
      flushPage();
      const newPageNumber = pages.length + 1;
      const newHeader = formatBookPageHeader(newPageNumber, options);
      const singleText = assemblePageText(newHeader, [line], entrySeparator);
      currentEntries.push(entry);
      currentLines.push(line);
      if (singleText.length > effectiveCharLimit) {
        warnings.push(
          `Entry "${line}" (${singleText.length} chars incl. header) exceeds the ${effectiveCharLimit}-character limit. It was kept intact on Page ${newPageNumber} without splitting.`
        );
        flushPage();
      }
    }
  }

  flushPage();

  const totalEntries = pages.reduce((s, p) => s + p.entryCount, 0);
  const totalQuantity = pages.reduce((s, p) => s + p.totalQuantity, 0);
  const divider = '\n\n--------------------------------\n\n';
  const allPagesText = pages.map((p) => p.text).join(divider);

  return {
    pages,
    totalPages: pages.length,
    totalEntries,
    totalQuantity,
    warnings,
    allPagesText,
    effectiveCharLimit,
  };
}
