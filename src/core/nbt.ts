/**
 * Spec-compliant, lossless big-endian Minecraft NBT binary codec.
 * Supports all 13 NBT tag types, gzip/zlib/uncompressed auto-detection,
 * and preserves exact tag types, compound key ordering, and unknown metadata.
 */
import pako from 'pako';

export const enum TagType {
  End = 0,
  Byte = 1,
  Short = 2,
  Int = 3,
  Long = 4,
  Float = 5,
  Double = 6,
  ByteArray = 7,
  String = 8,
  List = 9,
  Compound = 10,
  IntArray = 11,
  LongArray = 12,
}

export type NbtTag =
  | { type: TagType.Byte; value: number }
  | { type: TagType.Short; value: number }
  | { type: TagType.Int; value: number }
  | { type: TagType.Long; value: bigint }
  | { type: TagType.Float; value: number }
  | { type: TagType.Double; value: number }
  | { type: TagType.ByteArray; value: Int8Array }
  | { type: TagType.String; value: string }
  | { type: TagType.List; itemType: TagType; value: NbtTag[] }
  | { type: TagType.Compound; value: Map<string, NbtTag> }
  | { type: TagType.IntArray; value: Int32Array }
  | { type: TagType.LongArray; value: BigInt64Array };

export type NbtCompound = { type: TagType.Compound; value: Map<string, NbtTag> };

export type CompressionType = 'gzip' | 'zlib' | 'none';

export interface NbtRoot {
  name: string;
  value: NbtCompound;
  compression: CompressionType;
}

const textDecoder = new TextDecoder('utf-8');
const textEncoder = new TextEncoder();

export function detectCompression(bytes: Uint8Array): CompressionType {
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return 'gzip';
  }
  if (
    bytes.length >= 2 &&
    bytes[0] === 0x78 &&
    (bytes[1] === 0x01 || bytes[1] === 0x5e || bytes[1] === 0x9c || bytes[1] === 0xda)
  ) {
    return 'zlib';
  }
  return 'none';
}

export function decompressNbt(bytes: Uint8Array): { data: Uint8Array; compression: CompressionType } {
  const compression = detectCompression(bytes);
  if (compression === 'gzip') {
    return { data: pako.ungzip(bytes), compression };
  }
  if (compression === 'zlib') {
    return { data: pako.inflate(bytes), compression };
  }
  return { data: bytes, compression: 'none' };
}

export function compressNbt(bytes: Uint8Array, compression: CompressionType): Uint8Array {
  if (compression === 'gzip') {
    return pako.gzip(bytes);
  }
  if (compression === 'zlib') {
    return pako.deflate(bytes);
  }
  return bytes;
}

class NbtReader {
  private view: DataView;
  private bytes: Uint8Array;
  private offset = 0;

  constructor(data: Uint8Array) {
    this.bytes = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  private ensure(length: number) {
    if (this.offset + length > this.bytes.byteLength) {
      throw new Error(
        `Unexpected end of NBT stream at byte ${this.offset} (needed ${length}, length ${this.bytes.byteLength})`
      );
    }
  }

  readByte(): number {
    this.ensure(1);
    return this.view.getInt8(this.offset++);
  }

  readUByte(): number {
    this.ensure(1);
    return this.view.getUint8(this.offset++);
  }

  readShort(): number {
    this.ensure(2);
    const v = this.view.getInt16(this.offset, false);
    this.offset += 2;
    return v;
  }

  readUShort(): number {
    this.ensure(2);
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  readInt(): number {
    this.ensure(4);
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }

  readLong(): bigint {
    this.ensure(8);
    const v = this.view.getBigInt64(this.offset, false);
    this.offset += 8;
    return v;
  }

  readFloat(): number {
    this.ensure(4);
    const v = this.view.getFloat32(this.offset, false);
    this.offset += 4;
    return v;
  }

  readDouble(): number {
    this.ensure(8);
    const v = this.view.getFloat64(this.offset, false);
    this.offset += 8;
    return v;
  }

  readString(): string {
    const len = this.readUShort();
    this.ensure(len);
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return textDecoder.decode(slice);
  }

  readPayload(type: TagType, depth = 0): NbtTag {
    if (depth > 512) {
      throw new Error('NBT nesting depth limit exceeded (corrupted or malicious file)');
    }
    switch (type) {
      case TagType.Byte:
        return { type: TagType.Byte, value: this.readByte() };
      case TagType.Short:
        return { type: TagType.Short, value: this.readShort() };
      case TagType.Int:
        return { type: TagType.Int, value: this.readInt() };
      case TagType.Long:
        return { type: TagType.Long, value: this.readLong() };
      case TagType.Float:
        return { type: TagType.Float, value: this.readFloat() };
      case TagType.Double:
        return { type: TagType.Double, value: this.readDouble() };
      case TagType.ByteArray: {
        const len = this.readInt();
        if (len < 0) throw new Error(`Invalid ByteArray length: ${len}`);
        this.ensure(len);
        const arr = new Int8Array(len);
        arr.set(new Int8Array(this.bytes.buffer, this.bytes.byteOffset + this.offset, len));
        this.offset += len;
        return { type: TagType.ByteArray, value: arr };
      }
      case TagType.String:
        return { type: TagType.String, value: this.readString() };
      case TagType.List: {
        const itemType = this.readUByte() as TagType;
        const len = this.readInt();
        if (len < 0) throw new Error(`Invalid List length: ${len}`);
        const value: NbtTag[] = new Array(len);
        for (let i = 0; i < len; i++) {
          value[i] = this.readPayload(itemType, depth + 1);
        }
        return { type: TagType.List, itemType, value };
      }
      case TagType.Compound: {
        const value = new Map<string, NbtTag>();
        while (true) {
          const entryType = this.readUByte() as TagType;
          if (entryType === TagType.End) break;
          const name = this.readString();
          value.set(name, this.readPayload(entryType, depth + 1));
        }
        return { type: TagType.Compound, value };
      }
      case TagType.IntArray: {
        const len = this.readInt();
        if (len < 0) throw new Error(`Invalid IntArray length: ${len}`);
        this.ensure(len * 4);
        const arr = new Int32Array(len);
        for (let i = 0; i < len; i++) {
          arr[i] = this.view.getInt32(this.offset, false);
          this.offset += 4;
        }
        return { type: TagType.IntArray, value: arr };
      }
      case TagType.LongArray: {
        const len = this.readInt();
        if (len < 0) throw new Error(`Invalid LongArray length: ${len}`);
        this.ensure(len * 8);
        const arr = new BigInt64Array(len);
        for (let i = 0; i < len; i++) {
          arr[i] = this.view.getBigInt64(this.offset, false);
          this.offset += 8;
        }
        return { type: TagType.LongArray, value: arr };
      }
      default:
        throw new Error(`Unknown NBT tag type: ${type} at byte ${this.offset}`);
    }
  }

  readRoot(): { name: string; value: NbtCompound } {
    const rootType = this.readUByte() as TagType;
    if (rootType !== TagType.Compound) {
      throw new Error(`Invalid NBT root tag type: expected Compound (10), got ${rootType}`);
    }
    const name = this.readString();
    const value = this.readPayload(TagType.Compound, 0) as NbtCompound;
    return { name, value };
  }
}

class NbtWriter {
  private buffer: ArrayBuffer;
  private view: DataView;
  private bytes: Uint8Array;
  private offset = 0;

  constructor(initialCapacity = 4096) {
    this.buffer = new ArrayBuffer(initialCapacity);
    this.view = new DataView(this.buffer);
    this.bytes = new Uint8Array(this.buffer);
  }

  private ensure(extra: number) {
    const needed = this.offset + extra;
    if (needed <= this.buffer.byteLength) return;
    let nextCap = this.buffer.byteLength * 2;
    while (nextCap < needed) nextCap *= 2;
    const nextBuf = new ArrayBuffer(nextCap);
    const nextBytes = new Uint8Array(nextBuf);
    nextBytes.set(this.bytes.subarray(0, this.offset));
    this.buffer = nextBuf;
    this.bytes = nextBytes;
    this.view = new DataView(this.buffer);
  }

  writeByte(v: number) {
    this.ensure(1);
    this.view.setInt8(this.offset++, v);
  }

  writeUByte(v: number) {
    this.ensure(1);
    this.view.setUint8(this.offset++, v);
  }

  writeShort(v: number) {
    this.ensure(2);
    this.view.setInt16(this.offset, v, false);
    this.offset += 2;
  }

  writeUShort(v: number) {
    this.ensure(2);
    this.view.setUint16(this.offset, v, false);
    this.offset += 2;
  }

  writeInt(v: number) {
    this.ensure(4);
    this.view.setInt32(this.offset, v, false);
    this.offset += 4;
  }

  writeLong(v: bigint) {
    this.ensure(8);
    this.view.setBigInt64(this.offset, v, false);
    this.offset += 8;
  }

  writeFloat(v: number) {
    this.ensure(4);
    this.view.setFloat32(this.offset, v, false);
    this.offset += 4;
  }

  writeDouble(v: number) {
    this.ensure(8);
    this.view.setFloat64(this.offset, v, false);
    this.offset += 8;
  }

  writeString(str: string) {
    const encoded = textEncoder.encode(str);
    if (encoded.byteLength > 65535) {
      throw new Error(`NBT string exceeds 65535 bytes: ${str.slice(0, 48)}...`);
    }
    this.writeUShort(encoded.byteLength);
    this.ensure(encoded.byteLength);
    this.bytes.set(encoded, this.offset);
    this.offset += encoded.byteLength;
  }

  writePayload(tag: NbtTag) {
    switch (tag.type) {
      case TagType.Byte:
        this.writeByte(tag.value);
        break;
      case TagType.Short:
        this.writeShort(tag.value);
        break;
      case TagType.Int:
        this.writeInt(tag.value);
        break;
      case TagType.Long:
        this.writeLong(tag.value);
        break;
      case TagType.Float:
        this.writeFloat(tag.value);
        break;
      case TagType.Double:
        this.writeDouble(tag.value);
        break;
      case TagType.ByteArray: {
        const arr = tag.value;
        this.writeInt(arr.length);
        this.ensure(arr.length);
        this.bytes.set(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), this.offset);
        this.offset += arr.length;
        break;
      }
      case TagType.String:
        this.writeString(tag.value);
        break;
      case TagType.List: {
        const itemType = tag.value.length === 0 ? tag.itemType : tag.value[0].type;
        this.writeUByte(itemType);
        this.writeInt(tag.value.length);
        for (let i = 0; i < tag.value.length; i++) {
          this.writePayload(tag.value[i]);
        }
        break;
      }
      case TagType.Compound: {
        for (const [k, v] of tag.value.entries()) {
          this.writeUByte(v.type);
          this.writeString(k);
          this.writePayload(v);
        }
        this.writeUByte(TagType.End);
        break;
      }
      case TagType.IntArray: {
        const arr = tag.value;
        this.writeInt(arr.length);
        this.ensure(arr.length * 4);
        for (let i = 0; i < arr.length; i++) {
          this.view.setInt32(this.offset, arr[i], false);
          this.offset += 4;
        }
        break;
      }
      case TagType.LongArray: {
        const arr = tag.value;
        this.writeInt(arr.length);
        this.ensure(arr.length * 8);
        for (let i = 0; i < arr.length; i++) {
          this.view.setBigInt64(this.offset, arr[i], false);
          this.offset += 8;
        }
        break;
      }
    }
  }

  writeRoot(name: string, root: NbtCompound): Uint8Array {
    this.writeUByte(TagType.Compound);
    this.writeString(name);
    this.writePayload(root);
    return this.bytes.slice(0, this.offset);
  }
}

export function parseNbt(rawBytes: Uint8Array): NbtRoot {
  if (!rawBytes || rawBytes.byteLength === 0) {
    throw new Error('File is empty (0 bytes).');
  }
  let data: Uint8Array;
  let compression: CompressionType;
  try {
    const res = decompressNbt(rawBytes);
    data = res.data;
    compression = res.compression;
  } catch (err) {
    throw new Error(
      `Failed to decompress NBT data: ${err instanceof Error ? err.message : String(err)}`
    );
  }
  if (data.byteLength < 3) {
    throw new Error('Decompressed NBT payload is too small to be valid.');
  }
  const reader = new NbtReader(data);
  const { name, value } = reader.readRoot();
  return { name, value, compression };
}

export function serializeNbt(root: NbtRoot, overrideCompression?: CompressionType): Uint8Array {
  const writer = new NbtWriter(8192);
  const raw = writer.writeRoot(root.name, root.value);
  const comp = overrideCompression ?? root.compression;
  return compressNbt(raw, comp);
}

// Helper constructors & safe getters
export const nbt = {
  byte: (value: number): NbtTag => ({ type: TagType.Byte, value }),
  short: (value: number): NbtTag => ({ type: TagType.Short, value }),
  int: (value: number): NbtTag => ({ type: TagType.Int, value }),
  long: (value: bigint): NbtTag => ({ type: TagType.Long, value }),
  float: (value: number): NbtTag => ({ type: TagType.Float, value }),
  double: (value: number): NbtTag => ({ type: TagType.Double, value }),
  byteArray: (value: Int8Array): NbtTag => ({ type: TagType.ByteArray, value }),
  string: (value: string): NbtTag => ({ type: TagType.String, value }),
  list: (itemType: TagType, value: NbtTag[]): NbtTag => ({ type: TagType.List, itemType, value }),
  compound: (entries?: Iterable<[string, NbtTag]>): NbtCompound => ({
    type: TagType.Compound,
    value: new Map(entries),
  }),
  intArray: (value: Int32Array): NbtTag => ({ type: TagType.IntArray, value }),
  longArray: (value: BigInt64Array): NbtTag => ({ type: TagType.LongArray, value }),
};

export function getCompound(c: NbtCompound, key: string): NbtCompound | undefined {
  const t = c.value.get(key);
  return t && t.type === TagType.Compound ? t : undefined;
}

export function getInt(c: NbtCompound, key: string): number | undefined {
  const t = c.value.get(key);
  if (!t) return undefined;
  if (t.type === TagType.Int || t.type === TagType.Short || t.type === TagType.Byte) {
    return t.value;
  }
  return undefined;
}

export function getString(c: NbtCompound, key: string): string | undefined {
  const t = c.value.get(key);
  return t && t.type === TagType.String ? t.value : undefined;
}

export function getByteArray(c: NbtCompound, key: string): Int8Array | undefined {
  const t = c.value.get(key);
  return t && t.type === TagType.ByteArray ? t.value : undefined;
}

export function getIntArray(c: NbtCompound, key: string): Int32Array | undefined {
  const t = c.value.get(key);
  return t && t.type === TagType.IntArray ? t.value : undefined;
}

export function getList(c: NbtCompound, key: string): { itemType: TagType; value: NbtTag[] } | undefined {
  const t = c.value.get(key);
  return t && t.type === TagType.List ? { itemType: t.itemType, value: t.value } : undefined;
}

export function cloneTag<T extends NbtTag>(tag: T): T {
  switch (tag.type) {
    case TagType.ByteArray:
      return { type: TagType.ByteArray, value: new Int8Array(tag.value) } as T;
    case TagType.IntArray:
      return { type: TagType.IntArray, value: new Int32Array(tag.value) } as T;
    case TagType.LongArray:
      return { type: TagType.LongArray, value: new BigInt64Array(tag.value) } as T;
    case TagType.List:
      return {
        type: TagType.List,
        itemType: tag.itemType,
        value: tag.value.map((item) => cloneTag(item)),
      } as T;
    case TagType.Compound: {
      const m = new Map<string, NbtTag>();
      for (const [k, v] of tag.value.entries()) {
        m.set(k, cloneTag(v));
      }
      return { type: TagType.Compound, value: m } as T;
    }
    default:
      return { ...tag } as T;
  }
}

export function cloneRoot(root: NbtRoot): NbtRoot {
  return {
    name: root.name,
    compression: root.compression,
    value: cloneTag(root.value),
  };
}
