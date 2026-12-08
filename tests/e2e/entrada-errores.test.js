// Pantalla de entrada: cada falla dice su causa (antes todo decía «Correo o contraseña incorrectos»), la contraseña
// escrita con un espacio de más también entra, y el director puede mandarle a un docente el enlace de contraseña nueva.
//
// Uso: node --test tests/e2e/entrada-errores.test.js
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = "1";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrirNavegador } = require("./entorno");
const semilla = require("./datos/semilla");

const datos = JSON.parse(JSON.stringify(semilla));
semilla.ponerFichas(datos);

let nav;
before(async () => (nav = await abrirNavegador({ datos })));
after(async () => nav && nav.cerrar());

async function intentar(correo, clave, falla) {
  const s = await nav.nuevaPagina();
  await s.pagina.goto(nav.base);
  await s.pagina.waitForSelector("#l-email");
  if (falla) await s.pagina.evaluate((f) => (window.__FALLA_ENTRADA__ = f), falla);
  await s.pagina.fill("#l-email", correo);
  await s.pagina.fill("#l-pwd", clave);
  await s.pagina.click("#login-btn");
  return s;
}
const textoError = async (s) => {
  await s.pagina.waitForFunction(() => document.getElementById("login-err")?.textContent.trim());
  return s.pagina.textContent("#login-err");
};

test("contraseña equivocada sigue diciendo «incorrectos» y sugiere «¿Olvidaste tu contraseña?»", async () => {
  const s = await intentar("docente.prueba@example.com", "otra-clave");
  assert.match(await textoError(s), /Correo o contraseña incorrectos.*Olvidaste/);
});

test("las otras fallas dicen su causa, no «contraseña incorrecta»", async () => {
  const casos = [
    ["auth/network-request-failed", /Sin conexión a internet/],
    ["auth/user-disabled", /desactivada en Firebase/],
    ["auth/firebase-app-check-token-is-invalid", /verificación de seguridad.*app-check/],
    ["auth/internal-error", /No se pudo entrar \(auth\/internal-error\)/],
  ];
  for (const [codigo, esperado] of casos) {
    const s = await intentar("docente.prueba@example.com", "prueba123", codigo);
    const t = await textoError(s);
    assert.match(t, esperado, codigo);
    assert.doesNotMatch(t, /incorrectos/, codigo);
    await s.pagina.close();
  }
});

test("la contraseña con un espacio de más al final también entra", async () => {
  const s = await intentar("docente.prueba@example.com", "prueba123 ");
  await s.pagina.waitForSelector(".tabs .tab");
  assert.equal(await s.pagina.evaluate("rolUsuario"), "docente");
});

test("el director le manda a un docente el enlace para poner contraseña nueva", async () => {
  const s = await intentar("herrerajoicer@gmail.com", "prueba123");
  await s.pagina.waitForSelector(".tabs .tab");
  await s.pagina.evaluate(() => abrirModalEditarDocente("uid-docente"));
  await s.pagina.click("#doc-enlace-clave");
  await s.pagina.waitForFunction(() => (window.__CLAVE_OLVIDADA__ || []).length === 1);
  assert.deepEqual(await s.pagina.evaluate("window.__CLAVE_OLVIDADA__"), ["docente.prueba@example.com"]);
});
