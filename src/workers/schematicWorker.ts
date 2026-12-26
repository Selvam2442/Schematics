/// <reference lib="webworker" />
import {
  exportModifiedSchematic,
  parseSchematicFile,
  type ExportResult,
} from '../core/schematicParser';
import type { PaletteEntry, ParsedSchematic } from '../core/types';

export type WorkerRequest =
  | {
      id: number;
      type: 'parse';
      fileName: string;
      bytes: ArrayBuffer;
    }
  | {
      id: number;
      type: 'export';
      originalBytes: ArrayBuffer;
      originalFileName: string;
      currentBlocks: Uint32Array;
      currentPalette: PaletteEntry[];
      originalBlocks: Uint32Array;
    };

export type WorkerResponse =
  | { id: number; type: 'progress'; stage: string; percent: number }
  | { id: number; type: 'parse-done'; result: ParsedSchematic }
  | { id: number; type: 'export-done'; result: ExportResult }
  | { id: number; type: 'error'; error: string };

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  try {
    if (msg.type === 'parse') {
      self.postMessage({
        id: msg.id,
        type: 'progress',
        stage: 'Decompressing & decoding NBT stream...',
        percent: 25,
      } satisfies WorkerResponse);

      const bytes = new Uint8Array(msg.bytes);
      const parsed = parseSchematicFile(bytes, msg.fileName);

      self.postMessage({
        id: msg.id,
        type: 'progress',
        stage: 'Indexing voxel grid & palette...',
        percent: 85,
      } satisfies WorkerResponse);

      self.postMessage(
        {
          id: msg.id,
          type: 'parse-done',
          result: parsed,
        } satisfies WorkerResponse,
        [parsed.blocks.buffer, parsed.originalBytes.buffer]
      );
    } else if (msg.type === 'export') {
      self.postMessage({
        id: msg.id,
        type: 'progress',
        stage: 'Applying edits & re-encoding NBT...',
        percent: 35,
      } satisfies WorkerResponse);

      const result = exportModifiedSchematic(
        new Uint8Array(msg.originalBytes),
        msg.originalFileName,
        msg.currentBlocks,
        msg.currentPalette,
        msg.originalBlocks
      );

      self.postMessage({
        id: msg.id,
        type: 'progress',
        stage: 'Validated output integrity!',
        percent: 100,
      } satisfies WorkerResponse);

      self.postMessage(
        {
          id: msg.id,
          type: 'export-done',
          result,
        } satisfies WorkerResponse,
        [result.bytes.buffer]
      );
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
};
