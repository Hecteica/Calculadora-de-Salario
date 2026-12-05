import { useEffect, useMemo, useState } from 'react';
import { Concept, Custom, DEDS, DEFAULTS, DL, DS, Flags, Month, Settings, newCustom, uid } from './model';
import { calculate, eur, toC } from './calc';
import * as db from './db';

type Tab = 'calc' | 'hist' | 'set';
const nowYM = () => new Date().toISOString().slice(0, 7);
const monthName = (id: string) => { const [y, m] = id.split('-'); return new Date(+y, +m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }); };
const clone = <T,>(v: T): T => structuredClone(v);

const Num = ({ v, on, ph }: { v: number | null | undefined; on: (n: number | null) => void; ph?: string }) => (
  <input type="number" inputMode="decimal" min="0" step="any" placeholder={ph ?? '0'} value={v ?? ''}
    onChange={e => on(e.target.value === '' ? null : Math.max(0, parseFloat(e.target.value) || 0))} />
);
const FlagRow = ({ f, on }: { f: Flags; on: (f: Flags) => void }) => (
  <div className="flags">{DEDS.map(d => (
    <label key={d}><input type="checkbox" checked={f[d]} onChange={e => on({ ...f, [d]: e.target.checked })} />{DS[d]}</label>))}</div>
);
const treat = (f?: Flags) => { const a = DEDS.filter(d => f?.[d]).map(d => DS[d]); return a.length ? a.join(', ') : 'exento'; };
function download(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function App() {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [months, setMonths] = useState<Record<string, Month>>({});
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('calc');
  const [ym, setYm] = useState(nowYM());
  const [ed, setEd] = useState<{ c: Custom; target: 'month' | 'library' } | null>(null);

  useEffect(() => {
    (async () => {
      const st = await db.getSettings(); if (st) setS({ ...DEFAULTS, ...st });
      setMonths(Object.fromEntries((await db.allMonths()).map(m => [m.id, m])));
      setReady(true); navigator.storage?.persist?.();
    })();
  }, []);

  const saveS = (fn: (x: Settings) => void) => { const n = clone(s); fn(n); setS(n); db.putSettings(n); };
  const cur: Month = months[ym] ?? { id: ym, inputs: {}, custom: [], settings: s, updated: 0 };
  const edit = (fn: (m: Month) => void) => {
    const m = clone(cur); fn(m); m.updated = Date.now(); db.putMonth(m); setMonths(p => ({ ...p, [m.id]: m }));
  };
  const res = useMemo(() => calculate(cur.settings, cur.inputs, cur.custom), [cur]);
  const saved = !!months[ym];

  const saveCustom = () => {
    if (!ed) return; const c = ed.c;
    const up = (l: Custom[]) => { const i = l.findIndex(x => x.id === c.id); i >= 0 ? (l[i] = c) : l.push(c); };
    if (ed.target === 'library') saveS(x => up(x.library));
    else {
      edit(m => up(m.custom));
      if (c.habitual && !s.library.some(x => x.id === c.id)) saveS(x => x.library.push(c));
    }
    setEd(null);
  };

  if (!ready) return <div className="boot">Cargando…</div>;

  return (
    <div className="app">
      <main>
        {tab === 'calc' && <>
          <header>
            <h1>Calculadora de Salario</h1>
            <div className="row">
              <input className="month" type="month" value={ym} onChange={e => e.target.value && setYm(e.target.value)} />
              <button className="ghost" onClick={() => setTab('hist')}>Meses anteriores</button>
            </div>
          </header>

          <section className="card">
            <div className="line big"><span>Salario fijo mensual</span><b>{eur(res.salary)} brutos</b></div>
            {cur.settings.concepts.map((c: Concept) => (
              <label className="field" key={c.id}>
                <span>{c.label}<small>{c.price == null ? 'pendiente de configurar' : `× ${c.price.toLocaleString('es-ES')} €`}</small></span>
                {c.hours ? (
                  <div className="hm">
                    <input type="number" inputMode="numeric" min="0" placeholder="0" aria-label="horas"
                      value={cur.inputs[c.id] ? Math.floor(cur.inputs[c.id] / 60) : ''}
                      onChange={e => edit(m => { m.inputs[c.id] = Math.max(0, +e.target.value || 0) * 60 + ((m.inputs[c.id] || 0) % 60); })} /><i>h</i>
                    <input type="number" inputMode="numeric" min="0" max="59" placeholder="0" aria-label="minutos"
                      value={cur.inputs[c.id] ? cur.inputs[c.id] % 60 : ''}
                      onChange={e => edit(m => { m.inputs[c.id] = Math.floor((m.inputs[c.id] || 0) / 60) * 60 + Math.min(59, Math.max(0, +e.target.value || 0)); })} /><i>min</i>
                  </div>
                ) : <Num v={cur.inputs[c.id]} on={n => edit(m => { m.inputs[c.id] = n ?? 0; })} />}
                <em>{res.income.find(l => l.id === c.id) ? eur(res.income.find(l => l.id === c.id)!.amount) : '—'}</em>
              </label>
            ))}
            {res.pending.length > 0 && <p className="warn">Pendiente de configurar en Ajustes: {res.pending.join(', ')}. No suman nada hasta entonces.</p>}
          </section>

          <section className="card">
            <h2>Ingresos adicionales</h2>
            {cur.custom.filter(c => c.kind === 'income').map(c => <CustomRow key={c.id} c={c} res={res}
              onEdit={() => setEd({ c: clone(c), target: 'month' })} onDel={() => edit(m => { m.custom = m.custom.filter(x => x.id !== c.id); })} />)}
            <div className="row">
              <button onClick={() => setEd({ c: newCustom('income'), target: 'month' })}>Añadir ingreso</button>
              <LibPick s={s} kind="income" onPick={c => edit(m => { m.custom.push({ ...clone(c), id: uid() }); })} />
            </div>
            <h2>Deducciones adicionales</h2>
            {cur.custom.filter(c => c.kind === 'deduction').map(c => <CustomRow key={c.id} c={c} res={res}
              onEdit={() => setEd({ c: clone(c), target: 'month' })} onDel={() => edit(m => { m.custom = m.custom.filter(x => x.id !== c.id); })} />)}
            <div className="row">
              <button onClick={() => setEd({ c: newCustom('deduction'), target: 'month' })}>Añadir deducción</button>
              <LibPick s={s} kind="deduction" onPick={c => edit(m => { m.custom.push({ ...clone(c), id: uid() }); })} />
            </div>
          </section>

          <section className="card">
            <h2>Resumen</h2>
            <div className="line"><span>Salario fijo bruto</span><b>{eur(res.salary)}</b></div>
            <div className="line"><span>Complementos variables</span><b>{eur(res.variable)}</b></div>
            <div className="line"><span>Horas extras</span><b>{eur(res.extras)}</b></div>
            <div className="line"><span>Ingresos adicionales</span><b>{eur(res.customIncome)}</b></div>
            <div className="line strong"><span>Total bruto mensual</span><b>{eur(res.gross)}</b></div>
            <div className="line muted"><span>Base de cotización</span><b>{eur(res.bases.cc)}</b></div>
            <div className="line muted"><span>Base sujeta a IRPF</span><b>{eur(res.bases.irpf)}</b></div>
            {res.deds.map(d => <div className="line" key={d.ded}><span>{d.ded === 'irpf' ? 'Retención de IRPF' : d.label}</span><b>−{eur(d.amount)}</b></div>)}
            {res.customDeds.map(d => <div className="line" key={d.id}><span>{d.label}</span><b>−{eur(d.amount)}</b></div>)}
            <div className="line strong"><span>Total deducciones</span><b>−{eur(res.totalDeds)}</b></div>
            <div className="net"><span>Salario neto estimado a cobrar</span><b>{eur(res.net)}</b>
              <small>Estimación según tus ajustes; puede diferir de la nómina real.</small></div>
            <details>
              <summary>Ver detalle del cálculo</summary>
              <h3>Ingresos</h3>
              {res.income.map(l => <div className="line sm" key={l.id}><span>{l.label}<small>{l.detail}</small></span><b>+{eur(l.amount)}</b></div>)}
              <h3>Bases y porcentajes</h3>
              {res.deds.map(d => <div className="line sm" key={d.ded}><span>{d.label}<small>{eur(d.base)} × {d.rate.toLocaleString('es-ES')} %</small></span><b>−{eur(d.amount)}</b></div>)}
              {res.customDeds.length > 0 && <h3>Deducciones personalizadas (tras retenciones)</h3>}
              {res.customDeds.map(l => <div className="line sm" key={l.id}><span>{l.label}<small>{l.detail}</small></span><b>−{eur(l.amount)}</b></div>)}
              <div className="line sm"><span>Neto = {eur(res.gross)} − {eur(res.totalDeds)}</span><b>{eur(res.net)}</b></div>
            </details>
            <div className="row">
              {saved && <button className="ghost" onClick={() => { if (confirm('¿Recalcular este mes con los ajustes actuales?')) edit(m => { m.settings = clone(s); }); }}>Recalcular con ajustes actuales</button>}
              {saved && <button className="danger" onClick={() => { if (confirm(`¿Eliminar ${monthName(ym)}?`)) { db.delMonth(ym); setMonths(p => { const n = { ...p }; delete n[ym]; return n; }); } }}>Eliminar mes</button>}
            </div>
            <p className="hint">{saved ? 'Mes guardado automáticamente con los parámetros usados.' : 'Se guardará al introducir el primer dato.'}</p>
          </section>
        </>}

        {tab === 'hist' && <>
          <header><h1>Historial</h1></header>
          <section className="card">
            {Object.keys(months).length === 0 && <p className="hint">Aún no hay meses guardados. Introduce datos en Calcular.</p>}
            <table><thead><tr><th>Mes</th><th>Bruto</th><th>Deduc.</th><th>Neto</th></tr></thead><tbody>
              {Object.values(months).sort((a, b) => b.id.localeCompare(a.id)).map(m => {
                const r = calculate(m.settings, m.inputs, m.custom);
                return <tr key={m.id} onClick={() => { setYm(m.id); setTab('calc'); }}>
                  <td>{monthName(m.id)}</td><td>{eur(r.gross)}</td><td>{eur(r.totalDeds)}</td><td><b>{eur(r.net)}</b></td></tr>;
              })}
            </tbody></table>
            <p className="hint">Toca un mes para ver y editar su desglose.</p>
          </section>
        </>}

        {tab === 'set' && <SettingsView s={s} saveS={saveS} months={months} setMonths={setMonths} setS={setS} setEd={setEd} />}
      </main>

      <nav>{([['calc', 'Calcular'], ['hist', 'Historial'], ['set', 'Ajustes']] as [Tab, string][]).map(([k, l]) =>
        <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>

      {ed && <CustomEditor c={ed.c} setC={c => setEd({ ...ed, c })} onSave={saveCustom} onCancel={() => setEd(null)} lib={ed.target === 'library'} />}
    </div>
  );
}

function CustomRow({ c, res, onEdit, onDel }: { c: Custom; res: ReturnType<typeof calculate>; onEdit: () => void; onDel: () => void }) {
  const amount = (c.kind === 'income' ? res.income : res.customDeds).find(l => l.id === c.id)?.amount ?? 0;
  const sub = c.kind === 'income' ? treat(c.flags) : [c.reducesSS && 'reduce base cotización', c.reducesIRPF && 'reduce base IRPF'].filter(Boolean).join(', ') || 'no modifica bases';
  return <div className="crow"><div><b>{c.name || 'Sin nombre'}</b><small>{sub}{c.habitual ? ' · habitual' : ''}</small></div>
    <span>{c.kind === 'income' ? '+' : '−'}{eur(amount)}</span><button className="ghost" onClick={onEdit}>Editar</button><button className="danger" onClick={onDel}>Eliminar</button></div>;
}
function LibPick({ s, kind, onPick }: { s: Settings; kind: Custom['kind']; onPick: (c: Custom) => void }) {
  const l = s.library.filter(c => c.kind === kind); if (!l.length) return null;
  return <select value="" onChange={e => { const c = l.find(x => x.id === e.target.value); if (c) onPick(c); }}>
    <option value="">Añadir habitual…</option>{l.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>;
}

function CustomEditor({ c, setC, onSave, onCancel, lib }: { c: Custom; setC: (c: Custom) => void; onSave: () => void; onCancel: () => void; lib: boolean }) {
  const inc = c.kind === 'income'; const set = (p: Partial<Custom>) => setC({ ...c, ...p });
  return <div className="modal"><div className="sheet">
    <h2>{inc ? 'Ingreso' : 'Deducción'}</h2>
    <label className="f">Nombre<input value={c.name} onChange={e => set({ name: e.target.value })} placeholder={inc ? 'Ej.: Gratificación' : 'Ej.: Adelanto'} /></label>
    <label className="f">Tipo de cálculo<select value={c.mode} onChange={e => set({ mode: e.target.value as Custom['mode'] })}>
      <option value="fixed">Importe fijo</option><option value="unit">Cantidad × precio</option></select></label>
    {c.mode === 'fixed' ? <label className="f">Importe (€)<Num v={c.amount} on={n => set({ amount: n ?? 0 })} /></label> :
      <div className="row"><label className="f">Cantidad<Num v={c.qty} on={n => set({ qty: n ?? 0 })} /></label><label className="f">Precio (€)<Num v={c.price} on={n => set({ price: n ?? 0 })} /></label></div>}
    {inc ? <div className="f">Deducciones que se le aplican <small>(sin marcar = exento de todo)</small><FlagRow f={c.flags} on={flags => set({ flags })} /></div> :
      <div className="f">No reduce las bases salvo que lo marques
        <div className="flags"><label><input type="checkbox" checked={c.reducesSS} onChange={e => set({ reducesSS: e.target.checked })} />Reduce base cotización</label>
          <label><input type="checkbox" checked={c.reducesIRPF} onChange={e => set({ reducesIRPF: e.target.checked })} />Reduce base IRPF</label></div></div>}
    {!lib && <label className="chk"><input type="checkbox" checked={c.habitual} onChange={e => set({ habitual: e.target.checked })} />Habitual: guardar en la biblioteca (no se aplica solo cada mes)</label>}
    <label className="f">Observaciones<textarea rows={2} value={c.notes} onChange={e => set({ notes: e.target.value })} /></label>
    <div className="row"><button onClick={onSave}>Guardar</button><button className="ghost" onClick={onCancel}>Cancelar</button></div>
  </div></div>;
}

function SettingsView({ s, saveS, months, setMonths, setS, setEd }: {
  s: Settings; saveS: (fn: (x: Settings) => void) => void; months: Record<string, Month>;
  setMonths: (m: Record<string, Month>) => void; setS: (s: Settings) => void; setEd: (e: { c: Custom; target: 'library' }) => void;
}) {
  const restore = () => { if (confirm('¿Restaurar los valores iniciales? Los meses guardados no cambian.')) saveS(x => Object.assign(x, clone({ ...DEFAULTS, library: x.library }))); };
  const importFile = async (f?: File) => {
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d.settings || !Array.isArray(d.months)) throw new Error();
      if (!confirm(`Se sobrescribirán todos los datos actuales con la copia (${d.months.length} meses). ¿Continuar?`)) return;
      await db.replaceAll(d.settings, d.months); setS({ ...DEFAULTS, ...d.settings });
      setMonths(Object.fromEntries((d.months as Month[]).map(m => [m.id, m]))); alert('Copia restaurada.');
    } catch { alert('El archivo no es una copia de seguridad válida.'); }
  };
  const csv = () => {
    const rows = Object.values(months).sort((a, b) => a.id.localeCompare(b.id)).map(m => {
      const r = calculate(m.settings, m.inputs, m.custom); const f = (c: number) => (c / 100).toFixed(2).replace('.', ',');
      return [m.id, f(r.gross), f(r.totalDeds), f(r.net)].join(';');
    });
    download('historial-salario.csv', '\ufeffMes;Bruto;Deducciones;Neto\n' + rows.join('\n'), 'text/csv');
  };
  return <>
    <header><h1>Ajustes</h1></header>
    <section className="card"><h2>Salario fijo</h2>
      <label className="field"><span>Salario bruto anual (€)</span><Num v={s.annual} on={n => saveS(x => { x.annual = n ?? 0; })} /></label>
      <label className="field"><span>Número de pagas</span><Num v={s.pays} on={n => saveS(x => { x.pays = Math.max(1, n ?? 1); })} /></label>
      <div className="line strong"><span>Bruto fijo mensual</span><b>{eur(calculate(s, {}, []).salary)}</b></div>
      <div className="f">Deducciones que se aplican al salario fijo<FlagRow f={s.salaryFlags} on={f => saveS(x => { x.salaryFlags = f; })} /></div>
    </section>
    <section className="card"><h2>Complementos y horas extras</h2>
      {s.concepts.map((c, i) => <div className="concept" key={c.id}>
        <label className="field"><span>{c.label}<small>€ por {c.unit}</small></span>
          <Num v={c.price} ph="pendiente" on={n => saveS(x => { x.concepts[i].price = n; })} /></label>
        <FlagRow f={c.flags} on={f => saveS(x => { x.concepts[i].flags = f; })} />
      </div>)}
      <p className="hint">Marca a qué deducciones está sujeto cada concepto. Sin marcar = exento.</p>
    </section>
    <section className="card"><h2>Porcentajes de deducción</h2>
      {DEDS.map(d => <label className="field" key={d}><span>{DL[d]} (%)</span><Num v={s.rates[d]} on={n => saveS(x => { x.rates[d] = n ?? 0; })} /></label>)}
      <h3>Bases manuales (opcional)</h3>
      <label className="field"><span>Base de cotización (€)<small>vacío = automática</small></span><Num v={s.baseSS} ph="auto" on={n => saveS(x => { x.baseSS = n; })} /></label>
      <label className="field"><span>Base IRPF (€)<small>vacío = automática</small></span><Num v={s.baseIRPF} ph="auto" on={n => saveS(x => { x.baseIRPF = n; })} /></label>
      <p className="hint">Los porcentajes iniciales proceden de tu nómina; el resultado es una estimación.</p>
    </section>
    <section className="card"><h2>Conceptos habituales</h2>
      {s.library.length === 0 && <p className="hint">Vacía. Marca «Habitual» al crear un ingreso o deducción.</p>}
      {s.library.map(c => <div className="crow" key={c.id}><div><b>{c.name || 'Sin nombre'}</b><small>{c.kind === 'income' ? 'Ingreso' : 'Deducción'}</small></div><span />
        <button className="ghost" onClick={() => setEd({ c: clone(c), target: 'library' })}>Editar</button>
        <button className="danger" onClick={() => saveS(x => { x.library = x.library.filter(l => l.id !== c.id); })}>Eliminar</button></div>)}
      <div className="row"><button onClick={() => setEd({ c: newCustom('income'), target: 'library' })}>Nuevo ingreso</button>
        <button onClick={() => setEd({ c: newCustom('deduction'), target: 'library' })}>Nueva deducción</button></div>
    </section>
    <section className="card"><h2>Copias de seguridad</h2>
      <div className="row"><button onClick={() => download(`copia-salario-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ version: 1, settings: s, months: Object.values(months) }, null, 1), 'application/json')}>Exportar copia (JSON)</button>
        <label className="btn ghost">Importar copia<input type="file" accept="application/json" hidden onChange={e => { importFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <button className="ghost" onClick={csv}>Exportar historial (CSV)</button></div>
      <p className="hint">Todo se guarda solo en este dispositivo. Haz copias de vez en cuando.</p>
      <button className="danger" onClick={restore}>Restaurar valores iniciales</button>
    </section>
  </>;
}
