// ⚙️ Config → 👤 Profesores: quién da cada materia. «🪄 Llenar solo» propone los nombres (Nómina y fotos de los
// horarios) sin guardar; avisa lo dudoso en vez de adivinar; «💾 Guardar» los escribe en config/profesores, y desde
// ahí salen en Notas y en la sábana para todos (también para quien no ve la nómina).
//
// Uso: node --test tests/e2e/profesores.test.js
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const semilla = require("./datos/semilla");
const { abrirNavegador } = require("./entorno");

const datos = JSON.parse(JSON.stringify(semilla));
const col = datos.colecciones;
// En las fotos: Inglés de 1er Año = «Angel»; Castellano de 1er Año = «Kenny» (no está en Nómina)
col.trabajadores.trab3 = { nombre: "Angel José Rivas", cargo: "Profesor", salario: 100, activo: true };
semilla.ponerFichas(datos);

let nav;
async function entrar(correo) {
  const s = await nav.nuevaPagina();
  await s.pagina.goto(nav.base);
  await s.pagina.waitForSelector("#l-email");
  await s.pagina.fill("#l-email", correo);
  await s.pagina.fill("#l-pwd", "prueba123");
  await s.pagina.click("#login-btn");
  await s.pagina.waitForSelector(".tabs .tab");
  s.llamar = (c) => s.pagina.evaluate(c);
  return s;
}
before(async () => {
  nav = await abrirNavegador({ datos });
});
after(async () => nav && nav.cerrar());

test("Llenar solo propone, avisa lo dudoso y solo Guardar escribe", async () => {
  const s = await entrar("herrerajoicer@gmail.com");
  await s.llamar(`setTab("config"); subTab.config = "profesores"; renderTabContent()`);
  await s.pagina.waitForSelector("#prof-llenar");
  const antes = await s.llamar(`__ESCRITURAS__.length`);
  await s.pagina.click("#prof-llenar");
  const valor = (i) => s.pagina.inputValue("#prof-" + i);
  // 1er Año: Matemáticas, Lengua y Literatura, Inglés; luego el docente de aula de cada grado
  assert.equal(await valor(0), "Profesora Prueba"); // su perfil dice Matemáticas
  assert.equal(await valor(1), "Kenny"); // de la foto, pero no está en Nómina: avisa
  assert.equal(await valor(2), "Angel José Rivas"); // de la foto, encontrado en Nómina
  const texto = await s.pagina.textContent(".card");
  assert.match(texto, /«Kenny» no está en Nómina/);
  assert.match(texto, /de las fotos de horarios/);
  const i3 = await s.llamar(`window._filasProf.findIndex((f) => f.grado === "3er Grado")`);
  assert.equal(await valor(i3), "Profesora Prueba");
  // Nada se guardó todavía
  assert.equal(await s.llamar(`__ESCRITURAS__.length`), antes);

  await s.pagina.fill("#prof-1", "Kenny Martínez");
  await s.pagina.dispatchEvent("#prof-1", "input");
  await s.pagina.click("#prof-guardar");
  await s.pagina.waitForFunction(() => configProfesores["1er Año"]);
  const guardado = await s.llamar(`JSON.parse(JSON.stringify(__DATOS_FALSOS__.config.get("profesores")))`);
  assert.deepEqual(guardado["1er Año"], {
    Matemáticas: "Profesora Prueba",
    "Lengua y Literatura": "Kenny Martínez",
    Inglés: "Angel José Rivas",
  });
  assert.equal(guardado["3er Grado"]["Docente de aula"], "Profesora Prueba");

  // La sábana ya dice quién da cada materia
  await s.llamar(`setTab("notas"); filtros.notasVista = "sabana"; renderTabContent()`);
  await s.pagina.waitForSelector(".sab-tabla");
  const cab = await s.pagina.textContent(".sab-tabla thead");
  assert.match(cab, /Lengua y LiteraturaKenny Martínez/);
  assert.match(cab, /InglésAngel José Rivas/);
  assert.deepEqual(s.errores, []);
});

test("quien no ve la nómina también ve los nombres guardados", async () => {
  // Otra sesión con la lista ya guardada
  col.config.profesores = { "1er Año": { Inglés: "Angel José Rivas", Matemáticas: "Profesora Prueba" } };
  await nav.cerrar();
  nav = await abrirNavegador({ datos });
  const s = await entrar("docente.prueba@example.com");
  await s.llamar(`setTab("notas"); filtros.notasVista = "sabana"; renderTabContent()`);
  await s.pagina.waitForSelector(".sab-tabla");
  assert.match(await s.pagina.textContent(".sab-tabla thead"), /InglésAngel José Rivas/);
  assert.deepEqual(s.errores, []);
});
