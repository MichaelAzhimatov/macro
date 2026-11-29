// 4.3 barcode — scanning with the browser's BarcodeDetector and the rear camera; the camera is off again as soon as a code is read or `stop()` is called
import { normalizeBarcode } from './barcode';

export interface Detector { detect(v: unknown): Promise<{ rawValue: string }[]> }
export interface ScanEnv {
  BarcodeDetector?: new (o: { formats: string[] }) => Detector;
  mediaDevices?: { getUserMedia(c: unknown): Promise<{ getTracks(): { stop(): void }[] }> };
  setInterval?: (f: () => void, ms: number) => unknown; clearInterval?: (h: unknown) => void;
}
export type Scan = { ok: true; stop: () => void } | { ok: false; message: string };
interface VideoLike { srcObject: unknown; play?: () => Promise<void> | void }

export const browserEnv = (): ScanEnv => ({
  BarcodeDetector: (globalThis as { BarcodeDetector?: ScanEnv['BarcodeDetector'] }).BarcodeDetector, mediaDevices: globalThis.navigator?.mediaDevices as ScanEnv['mediaDevices'],
  setInterval: (f, ms) => globalThis.setInterval(f, ms), clearInterval: (h) => globalThis.clearInterval(h as number),
});
export const canScan = (env: ScanEnv = browserEnv()) => !!env.BarcodeDetector && !!env.mediaDevices;

/** Start the rear camera into `video` and call `onCode` once with the first valid barcode seen (then stop). Typing the number always works instead. */
export async function startScan(video: VideoLike, onCode: (code: string) => void, env: ScanEnv = browserEnv()): Promise<Scan> {
  if (!canScan(env)) return { ok: false, message: "This browser can't scan barcodes. Type the number instead." };
  let stream: Awaited<ReturnType<NonNullable<ScanEnv['mediaDevices']>['getUserMedia']>>;
  try { stream = await env.mediaDevices!.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch (e) {
    const denied = ['NotAllowedError', 'SecurityError', 'PermissionDeniedError'].includes((e as Error).name);
    return { ok: false, message: denied ? 'Camera blocked. Allow it in your browser settings, or type the number.' : 'No camera available. Type the number instead.' };
  }
  const detector = new env.BarcodeDetector!({ formats: ['ean_13', 'ean_8', 'upc_a'] });
  let handle: unknown, live = true;
  const stop = () => { if (!live) return; live = false; if (handle !== undefined) env.clearInterval?.(handle); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  video.srcObject = stream;
  try { await video.play?.(); } catch { /* autoplay is on; some browsers refuse play() until later */ }
  let busy = false;
  handle = env.setInterval?.(async () => {
    if (!live || busy) return;
    busy = true;
    try {
      const hit = (await detector.detect(video)).map((b) => b.rawValue).find((v) => normalizeBarcode(v).ok);
      if (hit && live) { stop(); onCode(hit); }
    } catch { /* a frame that cannot be read is skipped */ } finally { busy = false; }
  }, 300);
  return { ok: true, stop };
}
