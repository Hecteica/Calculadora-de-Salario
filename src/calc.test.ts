import { describe, it, expect } from 'vitest';
import { calculate, toC } from './calc';
import { DEFAULTS, newCustom } from './model';

const ex = { overnight: 3, sunday: 2, guardWeek: 4, guardWeekend: 1, km: 150 };
const S = () => structuredClone(DEFAULTS);

describe('cálculo salarial', () => {
  it('salario mensual 26.000/12 = 2.166,67', () => expect(calculate(S(), {}, []).salary).toBe(216667));
  it('importes del ejemplo', () => {
    const r = calculate(S(), ex, []);
    const a = (id: string) => r.income.find(l => l.id === id)!.amount;
    expect([a('overnight'), a('sunday'), a('guardWeek'), a('guardWeekend'), a('km')]).toEqual([22500, 10000, 10000, 4000, 3000]);
  });
  it('pernoctas exentas: no entran en bases', () => {
    const r = calculate(S(), ex, []);
    expect(r.bases.cc).toBe(243667); expect(r.bases.irpf).toBe(243667); expect(r.gross).toBe(266167);
  });
  it('deducciones redondeadas por línea y neto', () => {
    const r = calculate(S(), ex, []);
    expect(r.deds.map(d => d.amount)).toEqual([11452, 3777, 244, 366, 48733]);
    expect(r.totalDeds).toBe(64572); expect(r.net).toBe(201595);
  });
  it('horas extras sin tarifa: pendientes y sin importe', () => {
    const r = calculate(S(), { otOrd: 90 }, []);
    expect(r.pending).toEqual(['Horas extras ordinarias']); expect(r.extras).toBe(0);
  });
  it('horas extras con tarifa (1 h 30 min × 15 €)', () => {
    const s = S(); s.concepts.find(c => c.id === 'otOrd')!.price = 15;
    expect(calculate(s, { otOrd: 90 }, []).extras).toBe(2250);
  });
  it('ingreso personalizado exento no toca las bases', () => {
    const c = newCustom('income'); c.amount = 100;
    const r = calculate(S(), {}, [c]);
    expect(r.gross).toBe(216667 + 10000); expect(r.bases.cc).toBe(216667);
  });
  it('multa se resta una vez y no reduce bases', () => {
    const c = newCustom('deduction'); c.amount = 50;
    const base = calculate(S(), {}, []); const r = calculate(S(), {}, [c]);
    expect(r.net).toBe(base.net - 5000); expect(r.bases.irpf).toBe(base.bases.irpf);
  });
  it('deducción que reduce base IRPF solo si se configura', () => {
    const c = newCustom('deduction'); c.amount = 100; c.reducesIRPF = true;
    expect(calculate(S(), {}, [c]).bases.irpf).toBe(216667 - 10000);
  });
  it('base manual sustituye a la automática', () => {
    const s = S(); s.baseIRPF = 1000;
    expect(calculate(s, {}, []).deds[4].amount).toBe(toC(200));
  });
});
