(function(){
var App = {};
App.AppError = function (mensaje) {
this.name = "AppError";
this.message = mensaje;
};
App.AppError.prototype = Object.create(Error.prototype);
App.crypto = (function () {
const enc = new TextEncoder();
const dec = new TextDecoder();
const ID_PREFIX = enc.encode("lcc-lookup-v1");
const KEY_PREFIX = enc.encode("lcc-aeskey-v1");
function b64ToBytes(b64) {
const bin = atob(b64);
const out = new Uint8Array(bin.length);
for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
return out;
}
function bytesToHex(buf) {
return Array.from(new Uint8Array(buf))
.map((b) => b.toString(16).padStart(2, "0"))
.join("");
}
function concat(prefix, bytes) {
const out = new Uint8Array(prefix.length + bytes.length);
out.set(prefix, 0);
out.set(bytes, prefix.length);
return out;
}
function isSupported() {
return typeof crypto !== "undefined" && !!crypto.subtle;
}
async function derive(dni, saltB64, kdf) {
const base = await crypto.subtle.importKey("raw", enc.encode(dni), "PBKDF2", false, [
"deriveBits",
]);
const material = new Uint8Array(
await crypto.subtle.deriveBits(
{
name: "PBKDF2",
salt: b64ToBytes(saltB64),
iterations: kdf.iter,
hash: kdf.hash,
},
base,
kdf.dkBits
)
);
const idBits = await crypto.subtle.digest("SHA-256", concat(ID_PREFIX, material));
const keyBits = await crypto.subtle.digest("SHA-256", concat(KEY_PREFIX, material));
const aesKey = await crypto.subtle.importKey("raw", keyBits, "AES-GCM", false, ["decrypt"]);
return { lookupId: bytesToHex(idBits), aesKey };
}
async function open(aesKey, registro, aad) {
try {
const claro = await crypto.subtle.decrypt(
{ name: "AES-GCM", iv: b64ToBytes(registro.iv), additionalData: enc.encode(aad) },
aesKey,
b64ToBytes(registro.ct)
);
return JSON.parse(dec.decode(claro));
} catch (e) {
return null;
}
}
return { isSupported, derive, open };
})();
App.store = (function () {
const DATA_URL = "./data/grades.enc.json";
let db = null;
async function load() {
if (db) return db;
let res;
try {
res = await fetch(DATA_URL, { cache: "no-cache" });
} catch (e) {
throw new App.AppError("No se pudo conectar para cargar las notas. Revisa tu conexión a internet e intenta de nuevo.");
}
if (!res.ok) {
throw new App.AppError("No se pudieron cargar las notas en este momento. Intenta de nuevo en unos minutos.");
}
try {
db = await res.json();
} catch (e) {
throw new App.AppError("Los datos de notas están dañados. Avisa a tu docente.");
}
if (!db || db.v !== 1 || !Array.isArray(db.unidades)) {
db = null;
throw new App.AppError("Los datos de notas están dañados. Avisa a tu docente.");
}
return db;
}
function unidades() {
return db ? db.unidades : [];
}
function unidad(id) {
return unidades().find((u) => u.id === id) || null;
}
function institucion() {
return (db && db.institucion) || {};
}
function escala() {
return (db && db.escala) || { aprobatoria: 13, max: 20 };
}
async function consultar(unitId, dni) {
const u = unidad(unitId);
if (!u) throw new App.AppError("La unidad didáctica seleccionada ya no está disponible.");
const { lookupId, aesKey } = await App.crypto.derive(dni, u.salt, db.kdf);
const registro = u.registros[lookupId];
if (!registro) return null;
const datos = await App.crypto.open(aesKey, registro, u.id);
if (!datos) throw new App.AppError("No se pudo leer tu registro. Avisa a tu docente.");
return datos;
}
return { load, unidades, unidad, institucion, escala, consultar };
})();
(function () {
"use strict";
const $ = (id) => document.getElementById(id);
const el = {
form: $("query-form"),
units: $("units"),
unitsError: $("units-error"),
dni: $("dni"),
dniError: $("dni-error"),
submit: $("submit-btn"),
viewForm: $("view-form"),
viewResult: $("view-result"),
reset: $("reset-btn"),
year: $("footer-year"),
};
const DNI_RE = /^\d{8}$/;
function mostrarError(nodo, mensaje, campo) {
nodo.textContent = mensaje;
nodo.hidden = false;
if (campo) campo.setAttribute("aria-invalid", "true");
}
function limpiarError(nodo, campo) {
nodo.hidden = true;
nodo.textContent = "";
if (campo) campo.removeAttribute("aria-invalid");
}
function ocupado(activo) {
el.form.setAttribute("aria-busy", String(activo));
el.submit.disabled = activo;
el.submit.classList.toggle("is-busy", activo);
el.submit.querySelector(".btn__label").textContent = activo
? "Consultando…"
: "Consultar mi nota";
}
function periodo(u) {
return "Semestre " + u.semestre + " · " + (u.periodo || u.anio);
}
function pintarUnidades(unidades) {
el.units.textContent = "";
const seleccion = $("periodo").value;
unidades.filter(u => seleccion === "anteriores" ? !u.periodo : u.periodo === seleccion).forEach(function (u, i) {
const label = document.createElement("label");
label.className = "unit";
const input = document.createElement("input");
input.className = "unit__input";
input.type = "radio";
input.name = "unidad";
input.value = u.id;
if (i === 0) input.checked = true;
const box = document.createElement("span");
box.className = "unit__box";
const dot = document.createElement("span");
dot.className = "unit__semester";
dot.textContent = u.semestre;
dot.setAttribute("aria-hidden", "true");
const texto = document.createElement("span");
texto.className = "unit__copy";
const nombre = document.createElement("span");
nombre.className = "unit__name";
nombre.textContent = u.unidad;
const meta = document.createElement("span");
meta.className = "unit__meta";
meta.textContent = (u.modulo ? u.modulo + " · " : "") + periodo(u);
texto.appendChild(nombre);
texto.appendChild(meta);
box.appendChild(dot);
box.appendChild(texto);
const check = document.createElement("span");
check.className = "unit__check";
check.textContent = "✓";
check.setAttribute("aria-hidden", "true");
box.appendChild(check);
label.appendChild(input);
label.appendChild(box);
el.units.appendChild(label);
});
}
function unidadElegida() {
const marcado = el.units.querySelector("input[name='unidad']:checked");
return marcado ? marcado.value : null;
}
function pintarResultado(datos, unidad, dni) {
const minima = App.store.escala().aprobatoria;
const provisional = datos.estado === "Provisional";
const dpi = datos.condicion === "DPI";
const nota = datos.notaFinal ?? datos.promedioRedondeado;
const aprobado = !dpi && nota >= minima;
const condicion = dpi ? "DPI" : aprobado ? "Aprobado" : nota >= 7 ? "Recuperación" : "Sin derecho a recuperación";
$("r-nombre").textContent = datos.nombre;
$("r-dni").textContent = dni;
$("r-unidad").textContent = unidad.unidad;
$("r-meta").textContent = periodo(unidad) + " · " + unidad.programa;
$("r-caption").textContent = dpi ? "Situación académica" : provisional ? "Promedio provisional" : datos.recuperacion != null ? "Nota final tras recuperación" : "Nota final";
$("r-nota").textContent = dpi ? "DPI" : String(nota);
$("r-max").hidden = dpi;
$("r-letras").textContent = dpi ? "Desaprobado por inasistencia" : datos.letras;
$("r-condicion").textContent = condicion + (provisional && !dpi ? " (provisional)" : "");
$("r-promedio").textContent = typeof datos.promedio === "number" ? datos.promedio.toLocaleString("es-PE",{minimumFractionDigits:2,maximumFractionDigits:2}) : String(datos.promedio ?? "Sin nota");
$("r-modulo").textContent = unidad.modulo || "No consignado en el registro";
$("r-modulo-row").hidden = !unidad.modulo;
$("r-estado").textContent = datos.pendiente || datos.ajuste || (datos.recuperacion != null ? "Recuperación registrada por el docente tras la exposición. El promedio anterior se conserva como antecedente." : "");
$("r-estado").hidden = !$("r-estado").textContent;
$("r-recuperacion-row").hidden = datos.recuperacion == null;
$("r-recuperacion").textContent = datos.recuperacion == null ? "" : String(datos.recuperacion);
const detalle = $("r-componentes");
detalle.textContent = "";
(datos.componentes || []).forEach(c => {
const row = document.createElement("div");row.className = "detail__row";
const dt = document.createElement("dt");dt.textContent = c.actividad;
const dd = document.createElement("dd");dd.textContent = typeof c.nota === "number" ? c.nota.toLocaleString("es-PE",{maximumFractionDigits:2}) : "Sin calificación identificada";
row.append(dt,dd);detalle.append(row);
});
detalle.hidden = !detalle.children.length;
$("r-componentes-section").hidden = detalle.hidden;
$("r-score").classList.toggle("score--fail", !aprobado);
$("r-score").classList.toggle("score--pending", provisional && !dpi);
el.viewForm.hidden = true;
el.viewResult.hidden = false;
el.viewResult.focus();
}
function volverAlFormulario() {
el.viewResult.hidden = true;
el.viewForm.hidden = false;
el.dni.value = "";
limpiarError(el.dniError, el.dni);
el.dni.focus();
}
async function consultar(evento) {
evento.preventDefault();
limpiarError(el.dniError, el.dni);
limpiarError(el.unitsError);
const unitId = unidadElegida();
if (!unitId) {
mostrarError(el.unitsError, "Selecciona la unidad didáctica que quieres consultar.");
return;
}
const dni = el.dni.value.trim();
if (!dni) {
mostrarError(el.dniError, "Ingresa tu número de DNI.", el.dni);
el.dni.focus();
return;
}
if (!DNI_RE.test(dni)) {
mostrarError(el.dniError, "El DNI debe tener exactamente 8 dígitos, sin puntos ni espacios.", el.dni);
el.dni.focus();
return;
}
ocupado(true);
try {
const datos = await App.store.consultar(unitId, dni);
const unidad = App.store.unidad(unitId);
if (!datos) {
mostrarError(
el.dniError,
"El DNI " + dni + " no figura en «" + unidad.unidad + "». Verifica el número o elige otra unidad didáctica.",
el.dni
);
el.dni.focus();
return;
}
pintarResultado(datos, unidad, dni);
} catch (error) {
const mensaje =
error instanceof App.AppError
? error.message
: "Ocurrió un problema al procesar tu consulta. Vuelve a intentarlo en unos minutos.";
mostrarError(el.dniError, mensaje, el.dni);
} finally {
ocupado(false);
}
}
async function iniciar() {
el.dni.addEventListener("input", function () {
const limpio = el.dni.value.replace(/\D/g, "").slice(0, 8);
if (limpio !== el.dni.value) el.dni.value = limpio;
limpiarError(el.dniError, el.dni);
});
el.form.addEventListener("submit", consultar);
el.reset.addEventListener("click", volverAlFormulario);
if (!App.crypto.isSupported()) {
el.units.textContent = "";
mostrarError(
el.unitsError,
"Tu navegador no puede procesar la consulta de forma segura. Abre esta página con https:// o usa un navegador actualizado."
);
el.submit.disabled = true;
return;
}
try {
const db = await App.store.load();
pintarUnidades(db.unidades);
el.submit.disabled = false;
$("periodo").addEventListener("change",()=>{pintarUnidades(db.unidades);limpiarError(el.unitsError);});
el.year.textContent = db.actualizado ? "Notas actualizadas el " + db.actualizado : "";
const inst = App.store.institucion();
if (inst.nombre) document.title = "Consulta de Nota Final — " + inst.nombre;
} catch (error) {
el.units.textContent = "";
mostrarError(
el.unitsError,
error instanceof App.AppError
? error.message
: "No se pudieron cargar las unidades didácticas. Intenta de nuevo más tarde."
);
el.submit.disabled = true;
}
}
document.addEventListener("DOMContentLoaded", iniciar);
})();
})();
