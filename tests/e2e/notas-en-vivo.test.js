// Notas en vivo: lo que un profesor guarda en su equipo aparece en la pantalla de control de estudio (y en la del
// director) sin volver a entrar. Lo que se está escribiendo aquí y aún no se guardó no se pierde.
//
// Uso: node --test tests/e2e/notas-en-vivo.test.js
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const semilla = require("./datos/semilla");
const { cargar } = require("../unidad/cargar");
const { abrirNavegador } = require("./entorno");

const fichaControl = cargar("js/servicios/fichas-docentes.js").evaluar("fichaControl");
const datos = JSON.parse(JSON.stringify(semilla));
const col = datos.colecciones;
datos.usuarios.push({ uid: "uid-control", email: "control@example.com", password: "prueba123" });
col.usuarios["uid-control"] = {
  nombre: "Control de Estudio",
  correo: "control@example.com",
  rol: "docente",
  activo: true,
  controlEstudio: true,
};
col.autorizaciones["uid-control"] = { rol: "control", hasta: 4102444800000 };
semilla.ponerFichas(datos);
col.estudiantes_control = Object.fromEntries(Object.entries(col.estudiantes).map(([id, e]) => [id, fichaControl(e)]));

let nav, s;
const llamar = (c) => s.pagina.evaluate(c);
const espera = (ms = 600) => s.pagina.waitForTimeout(ms);

before(async () => {
  nav = await abrirNavegador({ datos });
  s = await nav.nuevaPagina();
  await s.pagina.goto(nav.base);
  await s.pagina.waitForSelector("#l-email");
  await s.pagina.fill("#l-email", "control@example.com");
  await s.pagina.fill("#l-pwd", "prueba123");
  await s.pagina.click("#login-btn");
  await s.pagina.waitForSelector(".tabs .tab");
  await espera(200);
});
after(async () => nav && nav.cerrar());

test("control de estudio queda escuchando las notas y su lista de estudiantes", async () => {
  assert.equal(await llamar(`__OTRO_EQUIPO__.oyentes("notas")`), 1);
  assert.equal(await llamar(`__OTRO_EQUIPO__.oyentes("estudiantes_control")`), 1);
});

test("una nota que guarda un profesor en otro equipo aparece sola en la sábana", async () => {
  await llamar(`setTab("notas"); filtros.notasVista = "sabana"; renderTabContent()`);
  await llamar(
    `__OTRO_EQUIPO__.escribir("notas", "est2_Lapso 2", { estId: "est2", lapso: "Lapso 2", Matemáticas_lapso: "17" })`
  );
  await espera();
  assert.equal(await llamar(`notas["est2_Lapso 2"].Matemáticas_lapso`), "17");
  assert.equal(await llamar(`!!document.getElementById("aviso-cambios")`), false, "se redibuja sola");
});

test("lo que se escribe aquí sin guardar no se pierde cuando otro profesor guarda", async () => {
  await llamar(`updateNotaLocal("est2", "Lapso 1", "Castellano", "14")`);
  await llamar(`__OTRO_EQUIPO__.escribir("notas", "est2_Lapso 1", { Inglés: "19" })`);
  await espera();
  assert.equal(await llamar(`notas["est2_Lapso 1"].Castellano`), "14", "lo que escribe control sigue ahí");
  assert.equal(await llamar(`notas["est2_Lapso 1"].Inglés`), "19", "y llega lo del profesor");
  await llamar(`guardarNotas("est2", "Lapso 1")`).catch(() => {});
  await espera();
  assert.equal(await llamar(`!!document.getElementById("aviso-cambios")`), false, "su propio guardado no es aviso");
});

test("un estudiante que inscribe el director aparece en la lista sin volver a entrar", async () => {
  await llamar(`__OTRO_EQUIPO__.escribir("estudiantes_control", "nuevo1", { nombre: "Zoe Nueva", grado: "1er Año" })`);
  await espera();
  assert.equal(await llamar(`estudiantes.some((e) => e.id === "nuevo1")`), true);
  assert.equal(await llamar(`estudiantes.some((e) => "mensualidad" in e)`), false);
  assert.deepEqual(s.errores, []);
});
