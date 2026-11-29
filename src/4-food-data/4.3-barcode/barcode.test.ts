// 4.3 barcode — tests: reading numbers, the lookup order and the scanner, all with fakes (no network, no camera)
import { describe, expect, it } from 'vitest';
import type { Food } from '../../0-core/0.1-data-model';
import type { UsdaClient, UsdaRow } from '../4.1-usda/4.1.2-client';
import type { OffResult } from '../4.2-open-food-facts';
import { lookupBarcode, normalizeBarcode, startScan, variants, type ScanEnv } from './index';

const EAN13 = '4006381333931', UPCA = '036000291452', EAN8 = '96385074';

describe('4.3 normalizeBarcode', () => {
  it('accepts EAN-13, UPC-A and EAN-8 with a good check digit, ignoring spaces and hyphens', () => {
    expect(normalizeBarcode(EAN13)).toEqual({ ok: true, code: EAN13, format: 'ean13' });
    expect(normalizeBarcode('0 36000-29145 2')).toEqual({ ok: true, code: UPCA, format: 'upca' });
    expect(normalizeBarcode(EAN8)).toEqual({ ok: true, code: EAN8, format: 'ean8' });
  });
  it('says why it refuses: not digits, wrong length, wrong check digit', () => {
    expect(normalizeBarcode('40063813339A1')).toMatchObject({ ok: false, reason: expect.stringMatching(/digits only/) });
    expect(normalizeBarcode('12345')).toMatchObject({ ok: false, reason: expect.stringMatching(/8, 12 or 13/) });
    expect(normalizeBarcode('4006381333932')).toMatchObject({ ok: false, reason: expect.stringMatching(/last digit/) });
  });
  it('lists the forms a database may hold: a UPC-A also with a leading 0', () => {
    expect(variants(UPCA)).toEqual([UPCA, `0${UPCA}`, `00${UPCA}`]);
    expect(variants(EAN8)).toEqual([EAN8]);
  });
});

const mineFood = (barcode: string): Food => ({ key: 'mine', per: 'g', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label', barcode });
const row = { fdc_id: 1, name: 'Branded oats', brand: 'Acme', barcode: UPCA, dataset: 'branded', category: null, serving_g: null, serving_text: null, usda_date: '2026-01-01', cal: 380, protein: 10, carb: 60, fat: 7, sugar: 1, fiber: 9, kind: 'branded' } as UsdaRow;
const offOk: OffResult = { ok: true, draft: { code: EAN13, name: 'Bar', brand: null, serving_g: null, per100: { cal: 1, protein: null, carb: null, fat: null, sugar: null, fiber: null }, micros: {}, note: 'n' } };
const usdaWith = (answer: (code: string) => Awaited<ReturnType<UsdaClient['byBarcode']>>, log: string[] = []) => ({ byBarcode: async (c: string) => { log.push(c); return answer(c); } });
const nf = { ok: false, status: 'not-found', message: '' } as const, off = { ok: false, status: 'offline', message: '' } as const;

describe('4.3 lookupBarcode order', () => {
  it('finds the user\'s own food first, by any form of the number, without asking anyone', async () => {
    const log: string[] = [];
    expect(await lookupBarcode(UPCA, { myFoods: [mineFood(`0${UPCA}`)], usda: usdaWith(() => nf, log), off: async () => offOk })).toMatchObject({ source: 'mine' });
    expect(log).toEqual([]);
  });
  it('then USDA, trying the number\'s other forms, then Open Food Facts', async () => {
    const log: string[] = [];
    const usda = usdaWith((c) => (c === `0${UPCA}` ? { ok: true, value: row } : nf), log);
    expect(await lookupBarcode(UPCA, { myFoods: [], usda, off: async () => offOk })).toMatchObject({ source: 'usda', row: { fdc_id: 1 } });
    expect(log).toEqual([UPCA, `0${UPCA}`]);
    const asked: string[] = [];
    expect(await lookupBarcode(EAN13, { myFoods: [], usda: usdaWith(() => nf), off: async (c) => { asked.push(c); return offOk; } })).toMatchObject({ source: 'off' });
    expect(asked).toEqual([EAN13]);
  });
  it('asks Open Food Facts for a UPC-A as 13 digits', async () => {
    const asked: string[] = [];
    await lookupBarcode(UPCA, { myFoods: [], off: async (c) => { asked.push(c); return offOk; } });
    expect(asked).toEqual([`0${UPCA}`]);
  });
  it('falls through a USDA outage to Open Food Facts', async () => {
    expect(await lookupBarcode(EAN13, { myFoods: [], usda: usdaWith(() => off), off: async () => offOk })).toMatchObject({ source: 'off' });
  });
  it('says what happened when nothing is found, or when every lookup was offline', async () => {
    const none = await lookupBarcode(EAN13, { myFoods: [], usda: usdaWith(() => nf), off: async () => ({ ok: false, status: 'not-found', message: '' }) });
    expect(none).toMatchObject({ source: 'none', message: expect.stringMatching(/Not found in your foods/) });
    const down = await lookupBarcode(EAN13, { myFoods: [], usda: usdaWith(() => off), off: async () => ({ ok: false, status: 'offline', message: '' }) });
    expect(down).toMatchObject({ source: 'none', message: expect.stringMatching(/Couldn't reach/) });
    expect(await lookupBarcode('123', { myFoods: [] })).toMatchObject({ source: 'invalid' });
  });
});

describe('4.3 startScan', () => {
  const track = () => { const t = { stopped: false, stop() { t.stopped = true; } }; return t; };
  function env(opts: { raw?: string[][]; deny?: string; none?: boolean } = {}) {
    const t = track(), frames = [...(opts.raw ?? [])];
    let tick: (() => void) | undefined, cleared = false;
    const e: ScanEnv = {
      BarcodeDetector: opts.none ? undefined : class { async detect() { return (frames.shift() ?? []).map((rawValue) => ({ rawValue })); } },
      mediaDevices: { getUserMedia: async () => { if (opts.deny) throw Object.assign(new Error('x'), { name: opts.deny }); return { getTracks: () => [t] }; } },
      setInterval: (f) => { tick = f; return 1; }, clearInterval: () => { cleared = true; },
    };
    return { e, t, tick: async () => { tick?.(); await new Promise((r) => setTimeout(r, 0)); }, cleared: () => cleared };
  }
  it('reads the first valid code once, then turns the camera off', async () => {
    const x = env({ raw: [[], ['junk'], ['junk', EAN13]] });
    const video = { srcObject: null as unknown }, got: string[] = [];
    const s = await startScan(video, (c) => got.push(c), x.e);
    expect(s.ok && video.srcObject).toBeTruthy();
    await x.tick(); await x.tick(); await x.tick();
    expect(got).toEqual([EAN13]);
    expect(x.t.stopped).toBe(true);
    expect(video.srcObject).toBeNull();
    expect(x.cleared()).toBe(true);
    await x.tick();
    expect(got).toHaveLength(1);
  });
  it('stop() turns the camera off at once, and twice is safe', async () => {
    const x = env(), video = { srcObject: null as unknown };
    const s = await startScan(video, () => {}, x.e);
    if (!s.ok) throw new Error(s.message);
    s.stop(); s.stop();
    expect(x.t.stopped).toBe(true);
    expect(video.srcObject).toBeNull();
  });
  it('explains a blocked camera, a missing camera and an unsupported browser, and points to typing', async () => {
    expect(await startScan({ srcObject: null }, () => {}, env({ deny: 'NotAllowedError' }).e)).toMatchObject({ ok: false, message: expect.stringMatching(/Camera blocked.*type the number/) });
    expect(await startScan({ srcObject: null }, () => {}, env({ deny: 'NotFoundError' }).e)).toMatchObject({ ok: false, message: expect.stringMatching(/No camera.*Type the number/) });
    expect(await startScan({ srcObject: null }, () => {}, env({ none: true }).e)).toMatchObject({ ok: false, message: expect.stringMatching(/can't scan.*Type the number/) });
  });
});
