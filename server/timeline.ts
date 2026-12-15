// FFmpeg's fragmented MP4 muxer starts tfdt at zero after an input seek.
// It describes the original per-track start in an edit list. Browsers need
// absolute decode times for MSE, including the keyframe *before* the seek.
// Only inspect FFmpeg's own fixed muxer output, never the input file.
interface Box {
  type: string;
  start: number;
  end: number;
}

function* boxes(data: Buffer, start: number, end: number): Generator<Box> {
  while (start < end) {
    const size = data.readUInt32BE(start);
    if (size < 8 || start + size > end) throw new Error("Malformed MP4 box");
    yield { type: data.toString("ascii", start + 4, start + 8), start, end: start + size };
    start += size;
  }
}

function child(data: Buffer, parent: Box, type: string): Box {
  for (const box of boxes(data, parent.start + 8, parent.end)) {
    if (box.type === type) return box;
  }
  throw new Error(`Missing ${type} in FFmpeg output`);
}

// tkhd and mdhd both have creation/modification timestamps before the field we need.
function trackField(data: Buffer, box: Box): number {
  return data.readUInt32BE(box.start + (data[box.start + 8] === 1 ? 28 : 20));
}

function adjust(data: Buffer, starts: Map<number, bigint>) {
  const root = { start: 0, end: data.length, type: data.toString("ascii", 4, 8) };
  for (const track of boxes(data, 8, data.length)) {
    if (root.type === "moov" && track.type === "trak") {
      const id = trackField(data, child(data, track, "tkhd"));
      const scale = trackField(data, child(data, child(data, track, "mdia"), "mdhd"));
      const edits = child(data, track, "edts");
      const list = child(data, edits, "elst");
      const wide = data[list.start + 8] === 1;
      const count = data.readUInt32BE(list.start + 12);
      const entry = list.start + 16;
      const width = wide ? 8 : 4;
      const read = (pos: number) =>
        wide ? Number(data.readBigInt64BE(pos)) : data.readInt32BE(pos);
      const empty = count === 2 && read(entry + width) === -1;
      if (count !== 1 && !empty) throw new Error("Unexpected MP4 edits");
      // The empty edit is in movie ticks (microseconds), media time in track ticks.
      const delay = empty ? read(entry) / 1_000_000 : 0;
      const trim = read(entry + width + (empty ? 2 * width + 4 : 0));
      starts.set(id, BigInt(Math.max(0, Math.round(delay * scale) - trim)));
      data.write("free", edits.start + 4, "ascii"); // retain box sizes and offsets
    } else if (root.type === "moof" && track.type === "traf") {
      const id = data.readUInt32BE(child(data, track, "tfhd").start + 12);
      const start = starts.get(id);
      const time = child(data, track, "tfdt").start;
      if (start === undefined || data[time + 8] !== 1) throw new Error("Unexpected MP4 track");
      data.writeBigUInt64BE(data.readBigUInt64BE(time + 12) + start, time + 12);
    }
  }
}

/** Retain only metadata boxes. Even a huge mdat passes through in pipe-sized pieces. */
export async function* normalizeTimeline(input: AsyncIterable<Buffer>): AsyncGenerator<Buffer> {
  const starts = new Map<number, bigint>();
  let pending: Buffer = Buffer.alloc(0);
  let pass = 0;
  for await (const chunk of input) {
    let bytes: Buffer = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    pending = Buffer.alloc(0);
    while (bytes.length) {
      if (pass) {
        const n = Math.min(pass, bytes.length);
        yield bytes.subarray(0, n);
        bytes = bytes.subarray(n);
        pass -= n;
        continue;
      }
      if (bytes.length < 8) {
        pending = bytes;
        break;
      }
      const size = bytes.readUInt32BE(0);
      const type = bytes.toString("ascii", 4, 8);
      if (size < 8) throw new Error("Invalid MP4 fragment");
      if (type !== "moov" && type !== "moof") {
        pass = size;
        continue;
      }
      if (size > 4 * 1024 * 1024) throw new Error("Unexpected MP4 header size");
      if (bytes.length < size) {
        pending = bytes;
        break;
      }
      const header = bytes.subarray(0, size);
      adjust(header, starts);
      yield header;
      bytes = bytes.subarray(size);
    }
  }
  if (pending.length || pass) throw new Error("Incomplete MP4 stream");
}
