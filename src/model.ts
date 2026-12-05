export type Ded = 'cc' | 'unemp' | 'fp' | 'mei' | 'irpf';
export const DEDS: Ded[] = ['cc', 'unemp', 'fp', 'mei', 'irpf'];
export const DL: Record<Ded, string> = { cc: 'Contingencias comunes', unemp: 'Desempleo', fp: 'Formación profesional', mei: 'M.E.I.', irpf: 'IRPF' };
export const DS: Record<Ded, string> = { cc: 'CC', unemp: 'Desemp.', fp: 'FP', mei: 'MEI', irpf: 'IRPF' };
export type Flags = Record<Ded, boolean>;
export interface Concept { id: string; label: string; unit: string; price: number | null; flags: Flags; hours?: boolean }
export interface Custom {
  id: string; kind: 'income' | 'deduction'; name: string; mode: 'fixed' | 'unit';
  amount: number; qty: number; price: number; flags: Flags;
  reducesSS: boolean; reducesIRPF: boolean; habitual: boolean; notes: string;
}
export interface Settings {
  annual: number; pays: number; salaryFlags: Flags; rates: Record<Ded, number>;
  baseSS: number | null; baseIRPF: number | null; concepts: Concept[]; library: Custom[];
}
export interface Month { id: string; inputs: Record<string, number>; custom: Custom[]; settings: Settings; updated: number }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const all = (v: boolean): Flags => ({ cc: v, unemp: v, fp: v, mei: v, irpf: v });

export const DEFAULTS: Settings = {
  annual: 26000, pays: 12, salaryFlags: all(true),
  rates: { cc: 4.7, unemp: 1.55, fp: 0.1, mei: 0.15, irpf: 20 },
  baseSS: null, baseIRPF: null, library: [],
  concepts: [
    { id: 'overnight', label: 'Pernoctas', unit: 'noche', price: 75, flags: all(false) },
    { id: 'sunday', label: 'Domingos trabajados', unit: 'domingo', price: 50, flags: all(true) },
    { id: 'guardWeek', label: 'Guardias entre semana', unit: 'guardia', price: 25, flags: all(true) },
    { id: 'guardWeekend', label: 'Guardias fin de semana', unit: 'guardia', price: 40, flags: all(true) },
    { id: 'km', label: 'Kilómetros', unit: 'km', price: 0.2, flags: all(true) },
    { id: 'otOrd', label: 'Horas extras ordinarias', unit: 'hora', price: null, flags: all(true), hours: true },
    { id: 'otFM', label: 'Horas extras fuerza mayor', unit: 'hora', price: null, flags: all(true), hours: true }
  ]
};
export const newCustom = (kind: 'income' | 'deduction'): Custom => ({
  id: uid(), kind, name: '', mode: 'fixed', amount: 0, qty: 1, price: 0, flags: all(false),
  reducesSS: false, reducesIRPF: false, habitual: false, notes: ''
});
