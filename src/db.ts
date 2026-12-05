import { Month, Settings } from './model';
const open = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('salario', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('settings'); r.result.createObjectStore('months', { keyPath: 'id' }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const d = await open();
  return new Promise<T>((res, rej) => {
    const t = d.transaction(store, mode); const rq = f(t.objectStore(store));
    t.oncomplete = () => { d.close(); res((rq ? rq.result : undefined) as T); }; t.onerror = () => rej(t.error);
  });
}
export const getSettings = () => run<Settings | undefined>('settings', 'readonly', s => s.get('main'));
export const putSettings = (v: Settings) => run<void>('settings', 'readwrite', s => { s.put(v, 'main'); });
export const allMonths = () => run<Month[]>('months', 'readonly', s => s.getAll());
export const putMonth = (m: Month) => run<void>('months', 'readwrite', s => { s.put(m); });
export const delMonth = (id: string) => run<void>('months', 'readwrite', s => { s.delete(id); });
export async function replaceAll(settings: Settings, months: Month[]) {
  await run<void>('months', 'readwrite', s => { s.clear(); });
  for (const m of months) await putMonth(m);
  await putSettings(settings);
}
