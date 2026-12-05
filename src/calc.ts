import { DEDS, DL, Ded, Flags, Settings, Custom } from './model';

/** Todo el cálculo se hace en céntimos enteros para evitar errores de coma flotante. */
export const toC = (e: number) => Math.round(e * 100);
export const eur = (c: number) => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const rd = (a: number, b: number) => Math.floor((2 * a + b) / (2 * b)); // división redondeada (a,b ≥ 0)
const num = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

export interface Line { id: string; label: string; amount: number; detail: string; group: 'fixed' | 'var' | 'extra' | 'custom'; flags?: Flags }
export interface DedLine { ded: Ded; label: string; base: number; rate: number; amount: number }
export interface Result {
  income: Line[]; pending: string[]; salary: number; variable: number; extras: number; customIncome: number; gross: number;
  bases: Record<Ded, number>; deds: DedLine[]; customDeds: Line[]; legalTotal: number; customDedTotal: number; totalDeds: number; net: number;
}

export function calculate(s: Settings, inputs: Record<string, number>, custom: Custom[]): Result {
  const income: Line[] = []; const pending: string[] = [];
  const salary = rd(toC(s.annual), Math.max(1, s.pays));
  income.push({ id: 'salary', label: 'Salario fijo', amount: salary, group: 'fixed', flags: s.salaryFlags,
    detail: `${num(s.annual)} € ÷ ${s.pays} pagas` });
  for (const c of s.concepts) {
    const q = Math.max(0, inputs[c.id] || 0);
    if (q <= 0) continue;
    if (c.price == null) { pending.push(c.label); continue; }
    const p = toC(c.price);
    const amount = c.hours ? rd(Math.round(q) * p, 60) : Math.round(q * p);
    const qt = c.hours ? `${Math.floor(q / 60)} h ${Math.round(q % 60)} min` : `${num(q)} ${c.unit}`;
    income.push({ id: c.id, label: c.label, amount, flags: c.flags, group: c.hours ? 'extra' : 'var', detail: `${qt} × ${num(c.price)} €` });
  }
  const cAmount = (c: Custom) => (c.mode === 'fixed' ? toC(c.amount) : Math.round(c.qty * toC(c.price)));
  const cDetail = (c: Custom) => (c.mode === 'fixed' ? 'importe fijo' : `${num(c.qty)} × ${num(c.price)} €`);
  for (const c of custom.filter(x => x.kind === 'income'))
    income.push({ id: c.id, label: c.name || 'Ingreso', amount: cAmount(c), flags: c.flags, group: 'custom', detail: cDetail(c) });
  const customDeds: Line[] = custom.filter(x => x.kind === 'deduction')
    .map(c => ({ id: c.id, label: c.name || 'Deducción', amount: cAmount(c), group: 'custom' as const, detail: cDetail(c) }));
  const sum = (l: Line[]) => l.reduce((a, b) => a + b.amount, 0);
  const variable = sum(income.filter(l => l.group === 'var'));
  const extras = sum(income.filter(l => l.group === 'extra'));
  const customIncome = sum(income.filter(l => l.group === 'custom'));
  const gross = sum(income);

  const bases = {} as Record<Ded, number>;
  for (const d of DEDS) {
    const reduce = custom.filter(c => c.kind === 'deduction' && (d === 'irpf' ? c.reducesIRPF : c.reducesSS))
      .reduce((a, c) => a + cAmount(c), 0);
    bases[d] = Math.max(0, income.filter(l => l.flags?.[d]).reduce((a, l) => a + l.amount, 0) - reduce);
    const ov = d === 'irpf' ? s.baseIRPF : s.baseSS;
    if (ov != null) bases[d] = toC(ov);
  }
  const deds: DedLine[] = DEDS.map(d => {
    const bp = Math.round(s.rates[d] * 100);
    return { ded: d, label: DL[d], base: bases[d], rate: s.rates[d], amount: rd(bases[d] * bp, 10000) };
  });
  const legalTotal = deds.reduce((a, d) => a + d.amount, 0);
  const customDedTotal = sum(customDeds);
  const totalDeds = legalTotal + customDedTotal;
  return { income, pending, salary, variable, extras, customIncome, gross, bases, deds, customDeds, legalTotal, customDedTotal, totalDeds, net: gross - totalDeds };
}
