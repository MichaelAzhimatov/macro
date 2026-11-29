// 6.0 design — tests: Table marks numeric columns and renders head, rows and foot
import { describe, expect, it } from 'vitest';
import { Table } from './parts';

type V = { type?: unknown; props?: { class?: string; children?: unknown } };
const find = (v: unknown, tag: string, out: V[] = []): V[] => {
  if (Array.isArray(v)) v.forEach((x) => find(x, tag, out));
  else if (v && typeof v === 'object') { const n = v as V; if (n.type === tag) out.push(n); find(n.props?.children, tag, out); }
  return out;
};

describe('6.0 Table', () => {
  const t = Table({ head: ['A', 'B'], rows: [['x', '1'], ['y', '2']], foot: ['Total', '3'], numeric: [1], scroll: true });
  it('renders head, rows and foot', () => {
    expect(find(t, 'th')).toHaveLength(2);
    expect(find(t, 'td')).toHaveLength(6);
    expect(find(t, 'tfoot')).toHaveLength(1);
  });
  it('right-aligns only numeric columns', () => {
    expect(find(t, 'td').map((c) => c.props?.class)).toEqual([undefined, 'num r', undefined, 'num r', undefined, 'num r']);
  });
  it('scrolls only when asked', () => {
    expect((t as unknown as V).props?.class).toContain('scroll');
    expect((Table({ head: ['A'], rows: [] }) as unknown as V).props?.class).toBe('tbl-wrap');
  });
});
