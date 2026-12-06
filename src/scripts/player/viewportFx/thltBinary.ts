import type { ThltBinaryTrack } from './theaterTypes';

export { sampleThltEdgeLights } from './thltSample';

const HEADER_BYTES = 16;

/** Parses a `THLT-v1` little-endian binary lighting buffer without copying frame data. */
export function parseThltBinary(buffer: ArrayBuffer): ThltBinaryTrack | null {
  if (buffer.byteLength < HEADER_BYTES) return null;
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  const version = view.getUint8(4);
  if (magic !== 'THLT' || version !== 1) return null;

  const fps = view.getUint8(5);
  const perimeterCount = view.getUint8(6);
  const gridCols = view.getUint8(7);
  const gridRows = view.getUint8(8);
  const scalarCount = view.getUint8(9);
  const frameStride = view.getUint16(10, true);
  const frameCount = view.getUint32(12, true);
  if (fps <= 0 || frameCount === 0 || buffer.byteLength < HEADER_BYTES + frameStride * frameCount) {
    return null;
  }

  return {
    fps,
    perimeterCount,
    gridCols,
    gridRows,
    scalarCount,
    frameStride,
    frameCount,
    data: new Uint8Array(buffer, HEADER_BYTES, frameStride * frameCount),
  };
}
