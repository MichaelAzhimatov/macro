// 4.2 open-food-facts — tests with an injected fetch: no network
import { describe, expect, it } from 'vitest';
import { lookupOff, OFF_NOTE } from './index';

const reply = (body: unknown, status = 200) => (async () => ({ ok: status < 400, status, json: async () => body })) as unknown as typeof fetch;
const product = { status: 1, product: { code: '5000000000017', product_name: ' Oat bar ', brands: 'Acme, Other', serving_quantity: '40', nutriments: {
  'energy-kcal_100g': 420, proteins_100g: 8.5, carbohydrates_100g: 60, fat_100g: 15, sugars_100g: 20, fiber_100g: 0, 'vitamin-c_100g': 0.0015, iron_100g: 0.0021, 'vitamin-d_100g': 0.000002, sodium_100g: 0.3, 'omega-3-fat_100g': 0.4,
} } };

describe('4.2 lookupOff', () => {
  it('turns a product into a per-100 g draft with micros in our units and the check-it note', async () => {
    const r = await lookupOff('5000000000017', { fetch: reply(product) });
    if (!r.ok) throw new Error(r.message);
    expect(r.draft).toMatchObject({ code: '5000000000017', name: 'Oat bar', brand: 'Acme', serving_g: 40, note: OFF_NOTE,
      per100: { cal: 420, protein: 8.5, carb: 60, fat: 15, sugar: 20, fiber: 0 } });
    expect(r.draft.micros).toEqual({ vitC: 1.5, iron: 2.1, vitD: 2, sodium: 300, omega3: 0.4 });
  });
  it('leaves what is not reported unknown: null, never 0, and no micro key', async () => {
    const r = await lookupOff('5000000000017', { fetch: reply({ status: 1, product: { product_name: 'Mystery', nutriments: { 'energy_100g': 418.4, proteins_100g: 'x', fat_100g: -1 } } }) });
    if (!r.ok) throw new Error(r.message);
    expect(r.draft.per100).toEqual({ cal: 100, protein: null, carb: null, fat: null, sugar: null, fiber: null });
    expect(r.draft.micros).toEqual({});
    expect(r.draft.serving_g).toBeNull();
  });
  it('asks for the right URL with a generic User-Agent and no personal details', async () => {
    let url = '', headers: Record<string, string> = {};
    await lookupOff('5000000000017', { fetch: (async (u: string, o: { headers: Record<string, string> }) => { url = u; headers = o.headers; return { ok: true, status: 200, json: async () => product }; }) as never });
    expect(url).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/5000000000017\.json\?fields=/);
    expect(headers['User-Agent']).toBe('macro-app/1 (personal food log)');
  });
  it('turns every failure into a friendly status', async () => {
    expect(await lookupOff('5000000000017', { fetch: reply({ status: 0, product: null }) })).toMatchObject({ ok: false, status: 'not-found' });
    expect(await lookupOff('5000000000017', { fetch: reply({}, 404) })).toMatchObject({ ok: false, status: 'not-found' });
    expect(await lookupOff('5000000000017', { fetch: reply({}, 500) })).toMatchObject({ ok: false, status: 'server' });
    expect(await lookupOff('5000000000017', { fetch: (async () => { throw new TypeError('network'); }) as never })).toMatchObject({ ok: false, status: 'offline' });
    expect(await lookupOff('5000000000017', { fetch: (async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } })) as never })).toMatchObject({ ok: false, status: 'server' });
    expect(await lookupOff('abc', { fetch: reply(product) })).toMatchObject({ ok: false, status: 'bad-input' });
  });
});
