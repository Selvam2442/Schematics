/**
 * Cancellable Web Worker client for off-thread schematic parsing and export validation.
 */
import type { ExportResult } from './schematicParser';
import type { PaletteEntry, ParsedSchematic } from './types';
import type { WorkerRequest, WorkerResponse } from '../workers/schematicWorker';

export type ProgressCallback = (stage: string, percent: number) => void;

class SchematicWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private activeId: number | null = null;
  private pending = new Map<
    number,
    {
      resolve: (val: unknown) => void;
      reject: (err: Error) => void;
      onProgress?: ProgressCallback;
    }
  >();

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../workers/schematicWorker.ts', import.meta.url),
        { type: 'module' }
      );
      this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        const msg = ev.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;

        if (msg.type === 'progress') {
          entry.onProgress?.(msg.stage, msg.percent);
          return;
        }
        this.pending.delete(msg.id);
        if (this.activeId === msg.id) this.activeId = null;

        if (msg.type === 'parse-done' || msg.type === 'export-done') {
          entry.resolve(msg.result);
        } else if (msg.type === 'error') {
          entry.reject(new Error(msg.error));
        }
      };
      this.worker.onerror = (err) => {
        const msg = err.message || 'Web Worker crashed unexpectedly.';
        for (const [, p] of this.pending.entries()) {
          p.reject(new Error(msg));
        }
        this.pending.clear();
        this.activeId = null;
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  cancelActive() {
    if (this.activeId !== null) {
      const p = this.pending.get(this.activeId);
      if (p) {
        p.reject(new Error('Operation cancelled by user.'));
        this.pending.delete(this.activeId);
      }
      this.activeId = null;
      // Terminate stuck worker cleanly so CPU stops immediately
      if (this.worker) {
        this.worker.terminate();
        this.worker = null;
      }
    }
  }

  parseFile(
    bytes: Uint8Array,
    fileName: string,
    onProgress?: ProgressCallback
  ): Promise<ParsedSchematic> {
    const id = this.nextId++;
    this.activeId = id;
    const worker = this.getWorker();
    const copy = bytes.slice().buffer;

    return new Promise<ParsedSchematic>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        onProgress,
      });
      const req: WorkerRequest = { id, type: 'parse', fileName, bytes: copy };
      worker.postMessage(req, [copy]);
    });
  }

  exportSchematic(
    originalBytes: Uint8Array,
    originalFileName: string,
    currentBlocks: Uint32Array,
    currentPalette: PaletteEntry[],
    originalBlocks: Uint32Array,
    onProgress?: ProgressCallback
  ): Promise<ExportResult> {
    const id = this.nextId++;
    this.activeId = id;
    const worker = this.getWorker();
    const origCopy = originalBytes.slice().buffer;
    const curBlocksCopy = new Uint32Array(currentBlocks);
    const origBlocksCopy = new Uint32Array(originalBlocks);

    return new Promise<ExportResult>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        onProgress,
      });
      const req: WorkerRequest = {
        id,
        type: 'export',
        originalBytes: origCopy,
        originalFileName,
        currentBlocks: curBlocksCopy,
        currentPalette,
        originalBlocks: origBlocksCopy,
      };
      worker.postMessage(req, [origCopy, curBlocksCopy.buffer, origBlocksCopy.buffer]);
    });
  }
}

export const workerClient = new SchematicWorkerClient();
