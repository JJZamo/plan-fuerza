/**
 * Servicio de sincronización del plan de fuerza (genérico).
 * Guarda cualquier registro de la app ({t: marca de tiempo, ...campos}) y, por cada clave,
 * se queda con el más reciente. Así la app puede agregar funciones sin tocar este script.
 * Publicar como: Implementar > Nueva implementación > Aplicación web
 *   Ejecutar como: Yo   ·   Quién tiene acceso: Cualquier usuario
 * La app manda la clave como ?k=CLAVE al final de la dirección /exec; sin ella no responde datos.
 */
const CLAVE = 'CAMBIA_ESTA_CLAVE';
const P = PropertiesService.getScriptProperties();
const KEY_OK = /^[A-Za-z0-9_-]{1,40}$/;   // nombres de registro seguros
const MAX_REG = 2000;                       // caracteres por registro (las propiedades admiten ~9 KB)
const MAX_REGS = 1500;                      // tope de registros para no llenar el almacén (~500 KB)

function permitido(e) {
  return CLAVE !== 'CAMBIA_ESTA_CLAVE' && e && e.parameter && e.parameter.k === CLAVE;
}

function denegado() {
  return ContentService.createTextOutput(JSON.stringify({ error: 'forbidden' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  if (!permitido(e)) return denegado();
  return out(read());
}

function doPost(e) {
  if (!permitido(e)) return denegado();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000); // evita que dos teléfonos escriban al mismo tiempo
  try {
    let inc = {};
    try { inc = (JSON.parse((e && e.postData && e.postData.contents) || '{}').items) || {}; } catch (err) {}
    const cur = read();
    const upd = {};
    let total = Object.keys(cur).length;
    Object.keys(inc).forEach(function (k) {
      const r = inc[k];
      if (!KEY_OK.test(k) || !r || typeof r !== 'object' || Array.isArray(r)) return;
      const s = JSON.stringify(r);
      if (s.length > MAX_REG) return;
      const c = cur[k];
      if (!c && total >= MAX_REGS) return;
      if (!c || (Number(r.t) || 0) > (Number(c.t) || 0)) { // gana el cambio más reciente de cada registro
        if (!c) total++;
        cur[k] = r;
        upd[k] = s;
      }
    });
    if (Object.keys(upd).length) P.setProperties(upd);
    return out(cur);
  } finally {
    lock.releaseLock();
  }
}

function read() {
  const all = P.getProperties();
  const o = {};
  Object.keys(all).forEach(function (k) {
    if (!KEY_OK.test(k)) return;
    try { o[k] = JSON.parse(all[k]); } catch (err) {}
  });
  return o;
}

function out(items) {
  return ContentService
    .createTextOutput(JSON.stringify({ app: 'plan-fuerza', v: 4, items: items }))
    .setMimeType(ContentService.MimeType.JSON);
}
