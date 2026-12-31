/* Galeria em IndexedDB; cai para memória (avisando) se indisponível */
(() => {
let db = null; const mem = new Map(); RC.storeOK = true;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
RC.store = {
  async open() {
    try {
      const r = indexedDB.open('retrocam', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('media', {keyPath:'id'});
      db = await req(r);
    } catch (e) { RC.storeOK = false; }
  },
  tx(mode) { return db.transaction('media', mode).objectStore('media'); },
  async put(it) {
    if (!db) { mem.set(it.id, it); return; }
    /* ArrayBuffer evita falhas do Safari ao guardar Blob */
    const rec = {...it, buf: await it.blob.arrayBuffer(), type: it.blob.type}; delete rec.blob;
    await new Promise((ok, no) => { const t = db.transaction('media','readwrite'); t.objectStore('media').put(rec);
      t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  },
  async ids() { return (db ? await req(this.tx('readonly').getAllKeys()) : [...mem.keys()]).sort((a,b)=>a-b); },
  async get(id) {
    if (!db) return mem.get(id);
    const r = await req(this.tx('readonly').get(id));
    if (r) r.blob = new Blob([r.buf], {type:r.type});
    return r;
  },
  async del(id) { if (!db) { mem.delete(id); return; } await req(this.tx('readwrite').delete(id)); }
};
})();
