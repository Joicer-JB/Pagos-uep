// 📝 Notas → 📋 Sábana de notas (media general): todas las notas de la sección por materia (1er, 2do y 3er lapso,
// definitiva y promedio), el detalle de cada evaluación que puso el profesor, los cambios del consejo (solo el
// director) y el plan de evaluación con porcentajes.
//
// Uso: node --test tests/e2e/sabana.test.js
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const semilla = require("./datos/semilla");
const { abrirNavegador } = require("./entorno");

// 1er Año: Matemáticas, Lengua y Literatura e Inglés. Luis (est2) y dos estudiantes más.
const datos = JSON.parse(JSON.stringify(semilla));
const col = datos.colecciones;
const nuevo = (nombre, cedula) => ({ ...col.estudiantes.est2, nombre, cedula, estado: "alsaldo", seccion: "A" });
col.estudiantes.est2.seccion = "A";
col.estudiantes.est7 = nuevo("Andrea Blanco", "V-30777888");
col.estudiantes.est8 = nuevo("Pedro Zambrano", "V-30888999");
const ts = { seconds: 1791000000, nanoseconds: 0 };
col.notas["plan__1er Año"] = {
  tipo: "plan",
  grado: "1er Año",
  materias: {
    Matemáticas: {
      "Lapso 1": {
        ultimoN: 3,
        evals: [
          { n: 1, nombre: "Prueba escrita", peso: 40 },
          { n: 2, nombre: "Taller", peso: 30 },
          { n: 3, nombre: "Exposición", peso: 30 },
        ],
      },
    },
  },
  updatedAt: ts,
};
const lapso = (estId, l, notas) => ({ estId, lapso: l, ...notas, updatedAt: ts });
Object.assign(col.notas, {
  // Luis: Matemáticas 1er lapso = 18×40% + 15×30% + 12×30% = 15,3
  "est2_Lapso 1": lapso("est2", "Lapso 1", {
    Matemáticas_1: "18",
    Matemáticas_2: "15",
    Matemáticas_3: "12",
    Inglés_1: "16",
    Inglés_2: "17",
    Inglés_3: "18",
  }),
  "est2_Lapso 2": lapso("est2", "Lapso 2", { Matemáticas_1: "14", Matemáticas_2: "16", Inglés_1: "15" }),
  // Andrea: reprobó Matemáticas en el 1er lapso (9 × 100% de lo evaluado = 9) y le falta una evaluación
  "est7_Lapso 1": lapso("est7", "Lapso 1", { Matemáticas_1: "9", Matemáticas_2: "9", Inglés_1: "20" }),
  "est8_Lapso 1": lapso("est8", "Lapso 1", { Matemáticas_1: "20", Matemáticas_2: "20", Matemáticas_3: "20" }),
  // Pedro: el consejo ya le fijó la definitiva de Inglés
  est8_Definitiva: {
    estId: "est8",
    lapso: "Definitiva",
    consejo: {
      Inglés: {
        nota: 19,
        original: null,
        motivo: "Constancia",
        acta: "",
        por: "herrerajoicer@gmail.com",
        fecha: "2026-10-05",
      },
    },
    updatedAt: ts,
  },
});
semilla.ponerFichas(datos);

let nav, s;
const llamar = (c) => s.pagina.evaluate(c);
const notaDoc = (id) => llamar(`JSON.parse(JSON.stringify(__DATOS_FALSOS__.notas.get(${JSON.stringify(id)}) || null))`);
const fila = (nombre) => s.pagina.locator(".sabana-wrap .sab-tabla tbody tr", { hasText: nombre });

async function entrar(correo) {
  s = await nav.nuevaPagina();
  await s.pagina.goto(nav.base);
  await s.pagina.waitForSelector("#l-email");
  await s.pagina.fill("#l-email", correo);
  await s.pagina.fill("#l-pwd", "prueba123");
  await s.pagina.click("#login-btn");
  await s.pagina.waitForSelector(".tabs .tab");
  await llamar(`NOTAS_DETALLADAS = true`); // esta prueba usa las evaluaciones y el plan de evaluación
}
async function abrirSabana() {
  await llamar(`setTab("notas")`);
  await s.pagina.click("text=Sábana de notas");
  await s.pagina.waitForSelector(".sab-tabla");
}

before(async () => {
  nav = await abrirNavegador({ datos });
  await entrar("herrerajoicer@gmail.com");
});
after(async () => nav && nav.cerrar());

test("todo el año: por materia 1er, 2do y 3er lapso, definitiva y M (la del consejo), y el promedio", async () => {
  await abrirSabana();
  // Solo años de media general: 1er Año primero
  assert.deepEqual(await s.pagina.$$eval("#sab-grado option", (o) => o.map((x) => x.value)), ["1er Año", "5to Año"]);
  const cab = await s.pagina.textContent(".sab-tabla thead");
  for (const m of ["Matemáticas", "Lengua y Literatura", "Inglés", "Promedio", "1° L", "Def.", "M"])
    assert.match(cab, new RegExp(m));
  // En orden alfabético, con su número y cédula
  const nombres = await s.pagina.$$eval(".sab-tabla tbody .sab-nombre", (t) => t.map((x) => x.textContent.trim()));
  assert.deepEqual(nombres, ["Andrea Blanco", "Luis Alberto Gómez", "Pedro Zambrano"]);
  // Luis, Matemáticas: 1er lapso 15,3 (con porcentajes) · 2do 15 (sin plan: promedio) · definitiva 15,2
  const luis = await fila("Luis Alberto Gómez").locator("td").allTextContents();
  // y la M vacía (el consejo no la cambió)
  assert.deepEqual(luis.slice(3, 8), ["15,3", "15", "-", "15,2", ""]);
  // Le falta el 3er lapso: la Def. es provisional (cursiva)
  const defLuis = fila("Luis Alberto Gómez").locator("td").nth(6);
  assert.match(await defLuis.getAttribute("class"), /sab-parcial/);
  assert.match(await defLuis.getAttribute("title"), /Provisional: faltan lapsos/);
  // Inglés: 17 y 15 → 16. Lengua sin notas. Promedio: (15,2 + 16) / 2 = 15,6
  assert.deepEqual(luis.slice(13, 18), ["17", "15", "-", "16", ""]);
  assert.equal(luis.at(-1), "15,6");
  // Andrea reprobó Matemáticas en el 1er lapso (rojo) y le falta la exposición (cursiva)
  const celda = fila("Andrea Blanco").locator("td").nth(3);
  assert.equal(await celda.textContent(), "9");
  assert.match(await celda.getAttribute("class"), /sab-rep/);
  assert.match(await celda.getAttribute("class"), /sab-parcial/);
  assert.match(await celda.getAttribute("title"), /Faltan 1 evaluación/);
  // Pie: promedio de la sección en cada columna y reprobados
  const pie = await s.pagina.$$eval(".sab-tabla tfoot tr", (t) =>
    t.map((r) => [...r.children].map((c) => c.textContent))
  );
  assert.equal(pie[0][0], "Promedio de la sección");
  assert.equal(pie[0][1], "14,8"); // (9 + 15,3 + 20) / 3
  assert.equal(pie[1][1], "1");
  assert.deepEqual(s.errores, []);
});

test("un lapso y el detalle por materia, con cada evaluación y su porcentaje", async () => {
  await s.pagina.selectOption("#sab-ver", "Lapso 1");
  await s.pagina.waitForSelector(".sab-tabla >> text=Promedio del lapso");
  const luis = await fila("Luis Alberto Gómez").locator("td").allTextContents();
  assert.deepEqual(luis.slice(3), ["15,3", "-", "17", "16,2"]);

  await s.pagina.selectOption("#sab-ver", "materia");
  await s.pagina.waitForSelector("#sab-materia");
  const cab = await s.pagina.textContent(".sab-tabla thead");
  assert.match(cab, /Prueba escrita 40%.*Taller 30%.*Exposición 30%/);
  const t = await fila("Luis Alberto Gómez").locator("td").allTextContents();
  // 1er lapso: 18, 15, 12 → 15,3 · 2do lapso (3 evaluaciones sin plan): 14, 16, - → 15
  assert.deepEqual(t.slice(3, 11), ["18", "15", "12", "15,3", "14", "16", "-", "15"]);
  assert.equal(t.at(-1), "15,2");
  await s.pagina.selectOption("#sab-materia", "Inglés");
  assert.match(await s.pagina.textContent(".sab-tabla thead"), /Eval 1.*Eval 2.*Eval 3/);

  // Al tocar el nombre: todas sus evaluaciones
  await s.pagina.click(".sab-est >> text=Luis Alberto Gómez");
  await s.pagina.waitForSelector(".sab-detalle");
  const det = await s.pagina.textContent(".modal-body");
  assert.match(det, /Prueba escrita 40%: 18/);
  assert.match(det, /Promedio: 15,6/);
  await s.pagina.click(".modal >> text=Imprimir");
  assert.match(await llamar(`window.__IMPRESIONES__.at(-1).html`), /DETALLE DE EVALUACIONES[\s\S]*Taller 30%/);
  await llamar(`cerrarModal()`);
  assert.deepEqual(s.errores, []);
});

test("al final de los 3 lapsos el director cambia la nota por decisión del consejo: va en la columna M", async () => {
  await s.pagina.selectOption("#sab-ver", "anio");
  await s.pagina.waitForSelector(".sab-tabla >> text=Def.");
  // Las notas de los lapsos no se tocan: solo la Def. y la M
  assert.doesNotMatch((await fila("Andrea Blanco").locator("td").nth(3).getAttribute("class")) || "", /sab-toca/);
  // Andrea, Matemáticas: definitiva 9, el consejo la sube a 10
  await fila("Andrea Blanco").locator("td").nth(6).click();
  await s.pagina.waitForSelector("#aj-nota");
  assert.match(await s.pagina.textContent(".modal-body"), /Nota que dan las evaluaciones\s*9/);
  await s.pagina.fill("#aj-nota", "10");
  await s.pagina.click("text=Guardar");
  assert.match(await s.pagina.textContent("#aj-res"), /motivo/); // sin motivo no se guarda
  await s.pagina.fill("#aj-motivo", "Consejo de sección: buen desempeño en el lapso");
  await s.pagina.fill("#aj-acta", "Acta N° 1");
  await s.pagina.click("text=Guardar");
  await s.pagina.waitForSelector(".sab-ajustes >> text=Andrea Blanco");

  const doc = await notaDoc("est7_Definitiva");
  assert.equal(doc.consejo.Matemáticas.nota, 10);
  assert.equal(doc.consejo.Matemáticas.original, 9);
  assert.equal(doc.consejo.Matemáticas.por, "herrerajoicer@gmail.com");
  assert.equal(doc.consejo.Matemáticas.acta, "Acta N° 1");
  assert.equal((await notaDoc("est7_Lapso 1")).Matemáticas_1, "9"); // lo que puso el profesor no se toca

  // Def. sigue diciendo 9 (en rojo); la M dice 10
  const def = fila("Andrea Blanco").locator("td").nth(6);
  assert.equal(await def.textContent(), "9");
  assert.match(await def.getAttribute("class"), /sab-rep/);
  const m = fila("Andrea Blanco").locator("td").nth(7);
  assert.equal(await m.textContent(), "10");
  assert.match(await m.getAttribute("class"), /sab-mod/);
  assert.doesNotMatch(await m.getAttribute("class"), /sab-rep/);
  assert.match(await m.getAttribute("title"), /Modificada por el consejo \(antes 9\)/);
  const aj = await s.pagina.textContent(".sab-ajustes");
  assert.match(aj, /Andrea Blanco\s*Matemáticas\s*Definitiva\s*9\s*10\s*Consejo de sección/);

  // También tocando la M vacía: Luis, Matemáticas de 15,2 a 16
  await fila("Luis Alberto Gómez").locator("td").nth(7).click();
  await s.pagina.fill("#aj-nota", "16");
  await s.pagina.fill("#aj-motivo", "Revisión del consejo final");
  await s.pagina.click("text=Guardar");
  await s.pagina.waitForSelector(".sab-ajustes >> text=Revisión del consejo final");
  assert.equal((await notaDoc("est2_Definitiva")).consejo.Matemáticas.original, 15.2);
  assert.equal(await fila("Luis Alberto Gómez").locator("td").last().textContent(), "16"); // el promedio cuenta la M: (16 + 16) / 2

  // El boletín del representante ya sale con la nota del consejo
  await llamar(`imprimirBoletin("est2")`);
  const bol = await llamar(`window.__IMPRESIONES__.at(-1).html`);
  assert.match(bol, /<div class="b-def"><strong class="">16<\/strong>/);

  // Guardar notas del profesor después no borra el cambio del consejo
  await llamar(`guardarNotas("est7", "Lapso 1")`);
  const esc = await llamar(`__ESCRITURAS__.filter((e) => e.ruta === "notas/est7_Lapso 1").at(-1)`);
  assert.equal(esc.op, "set-merge");
  assert.equal("consejo" in esc.datos, false);
  assert.equal((await notaDoc("est7_Definitiva")).consejo.Matemáticas.nota, 10);

  // Y se puede quitar
  await fila("Andrea Blanco").locator("td").nth(7).click();
  await s.pagina.click("text=Quitar el cambio");
  await s.pagina.waitForFunction(() => !document.querySelector(".modal"));
  assert.equal((await notaDoc("est7_Definitiva")).consejo.Matemáticas, undefined);
  assert.equal(await fila("Andrea Blanco").locator("td").nth(7).textContent(), "");
  assert.deepEqual(s.errores, []);
});

test("se imprime en hoja horizontal y se descarga en Excel, con los cambios del consejo", async () => {
  await s.pagina.click("text=Imprimir");
  const html = await llamar(`window.__IMPRESIONES__.at(-1).html`);
  assert.match(html, /SÁBANA DE NOTAS/);
  assert.match(html, /@page\{size:330mm 216mm;margin:7mm 10mm 7mm 16mm\}/); // hoja oficio horizontal (21,6 × 33 cm, no la «legal» de 35,6 cm)
  assert.match(html, /class="enc-escudo" src="data:image\/png;base64,iVBOR/); // con el escudo del colegio
  assert.match(html, /background:#0b3d91;color:#fff[^"]*">(<span[^>]*>★<\/span>){8}/); // franja con las 8 estrellas
  assert.match(html, /Pedro Zambrano/);
  assert.match(html, /Cambios del consejo[\s\S]*Revisión del consejo final/);
  assert.doesNotMatch(html, /onclick="abrirAjusteConsejo/); // en papel no hay toques

  const [descarga] = await Promise.all([s.pagina.waitForEvent("download"), s.pagina.click("text=Excel")]);
  assert.equal(descarga.suggestedFilename(), "sabana_1er_Ano_anio.xlsx");
  const wb = XLSX.readFile(await descarga.path());
  assert.deepEqual(wb.SheetNames, ["Sábana", "Cambios del consejo"]);
  const filas = XLSX.utils.sheet_to_json(wb.Sheets["Sábana"], { header: 1 });
  assert.deepEqual(filas[0].slice(0, 4), ["N°", "Estudiante", "Cédula", "Matemáticas"]);
  assert.deepEqual(filas[1].slice(3, 8), ["1° L", "2° L", "3° L", "Def.", "M"]);
  const luis = filas.find((f) => f[1] === "Luis Alberto Gómez");
  assert.deepEqual(
    [3, 4, 5, 6, 7].map((i) => luis[i]),
    [15.3, 15, undefined, 15.2, 16]
  ); // 3er lapso vacío; M del consejo
  assert.ok(wb.Sheets["Sábana"]["!merges"].some((m) => m.s.c === 3 && m.e.c === 7)); // «Matemáticas» sobre sus 5 columnas
});

test("la sábana impresa va en UNA hoja oficio, a lo ancho y legible, aunque el año tenga muchas materias", async () => {
  // 13 materias, como 4to y 5to año. Antes se cortaba por la derecha (en la app instalada no corría el ajuste de la
  // letra) y luego se partía en dos hojas. Ahora todas las materias van en una sola hoja que cabe a lo ancho.
  const antes = await llamar(`JSON.stringify(configMaterias["1er Año"])`);
  const MATERIAS = [
    "Castellano",
    "Matemáticas",
    "Biología",
    "Química",
    "Física",
    "GHC",
    "FSN",
    "Educ. Física",
    "Inglés",
    "Portugués",
    "CRP",
    "Fotografía y Turismo",
    "Orientación y Convivencia",
  ];
  const hoja = Math.floor((304 / 25.4) * 96); // 33 cm menos los márgenes de los lados (16 y 10 mm), en píxeles
  const medir = (tablas, hoja) =>
    [...tablas].map((t) => {
      t.closest("body, .cuerpo").style.width = hoja + "px"; // como en la hoja
      return {
        ancho: Math.ceil(t.getBoundingClientRect().width),
        letra: parseFloat(t.style.fontSize) * (Number(t.style.zoom) || 1),
        titulos: [...t.querySelectorAll("thead tr:first-child th")].map((th) => th.childNodes[0].textContent),
        subtitulos: [...t.querySelectorAll("thead tr:nth-child(2) th")].map((th) => th.textContent),
      };
    });
  const revisar = ([t, ...otras], donde, letraMin) => {
    assert.equal(otras.length, 0, `${donde}: una sola tabla`);
    assert.deepEqual(t.titulos.slice(3, -1), MATERIAS, `${donde}: todas las materias`);
    assert.ok(t.ancho <= hoja, `${donde}: cabe a lo ancho (${t.ancho} de ${hoja})`);
    assert.ok(t.letra >= letraMin, `${donde}: letra legible (${t.letra} px)`);
    return t;
  };
  const enVentana = async (html) => {
    const ventana = await s.pagina.context().newPage();
    await ventana.setViewportSize({ width: 1920, height: 900 }); // más ancha que la hoja
    await ventana.setContent(html);
    const r = await ventana.locator("table[data-ancho-mm]").evaluateAll(medir, hoja);
    await ventana.close();
    return r;
  };
  await llamar(`configMaterias["1er Año"] = ${JSON.stringify(MATERIAS)}`);

  // Un lapso: letra de 9 px o más, sin achicar la tabla
  await llamar(`filtros.sabVer = "Lapso 1"; imprimirSabana()`);
  let html = await llamar(`window.__IMPRESIONES__.at(-1).html`);
  assert.match(html, /<table class="sab-tabla" data-ancho-mm="304"/);
  assert.doesNotMatch(html, /Hoja 1 de/);
  revisar(await enVentana(html), "lapso, en la computadora", 9);

  // Todo el año: 13 materias × 4 notas en una sola hoja; la M vacía no sale en papel (solo la de Matemáticas, que
  // el consejo cambió a Luis, y la de Inglés, a Pedro)
  await llamar(`filtros.sabVer = "anio"; imprimirSabana()`);
  html = await llamar(`window.__IMPRESIONES__.at(-1).html`);
  const t = revisar(await enVentana(html), "todo el año, en la computadora", 7);
  assert.equal(t.subtitulos.filter((x) => x === "M").length, 2);
  assert.equal(t.subtitulos.filter((x) => x === "Def.").length, 13);

  // En la app instalada: el documento se muestra encima de la app (ahí no corren sus <script>)
  await llamar(`window.__matchMediaOriginal = window.matchMedia;
    window.matchMedia = (q) => (q.includes("standalone") ? { matches: true } : window.__matchMediaOriginal(q));
    filtros.sabVer = "Lapso 1"; imprimirSabana()`);
  revisar(
    await s.pagina.evaluate(
      ([f, hoja]) =>
        eval(f)(document.querySelector(".impresion-hoja").shadowRoot.querySelectorAll("table[data-ancho-mm]"), hoja),
      [medir.toString(), hoja]
    ),
    "lapso, en la app instalada",
    9
  );
  await llamar(`window.matchMedia = window.__matchMediaOriginal; document.querySelector('[data-accion="volver"]').click();
    configMaterias["1er Año"] = ${antes}; filtros.sabVer = "anio"; renderTabContent()`);
  assert.deepEqual(s.errores, []);
});

test("plan de evaluación: nombres y porcentajes que deben sumar 100%, en uno o en los 3 lapsos", async () => {
  await llamar(
    `filtros.notasVista = "estudiante"; filtros.estSelId = "est2"; filtros.lapso = "Lapso 1"; renderTabContent()`
  );
  await s.pagina.waitForSelector("text=Prueba escrita · 40%");
  await llamar(`abrirPlanEvaluacion("1er Año", "Inglés", "Lapso 1")`);
  await s.pagina.waitForSelector("#plan-nombre-0");
  await s.pagina.fill("#plan-nombre-0", "Quiz");
  await s.pagina.dispatchEvent("#plan-nombre-0", "change");
  await s.pagina.fill("#plan-peso-0", "50");
  await s.pagina.fill("#plan-peso-1", "30");
  await s.pagina.click("text=Guardar plan");
  assert.match(await s.pagina.textContent("#plan-res"), /suman 80%/);
  await s.pagina.fill("#plan-peso-2", "20");
  assert.match(await s.pagina.textContent("#plan-suma"), /suman 100%/);
  await s.pagina.check("#plan-todos");
  await s.pagina.click("text=Guardar plan");
  await s.pagina.waitForFunction(() => !document.querySelector(".modal"));
  const plan = await notaDoc("plan__1er Año");
  for (const l of ["Lapso 1", "Lapso 2", "Lapso 3"])
    assert.deepEqual(
      plan.materias.Inglés[l].evals.map((e) => [e.nombre, e.peso]),
      [
        ["Quiz", 50],
        ["Eval 2", 30],
        ["Eval 3", 20],
      ]
    );
  assert.equal(plan.materias.Matemáticas["Lapso 1"].evals.length, 3); // lo demás del plan se conserva
  // Inglés de Luis en el 1er lapso: 16×50% + 17×30% + 18×20% = 16,7
  assert.equal(await llamar(`notaLapsoDe(estudiantes.find((e) => e.id === "est2"), "Inglés", "Lapso 1").nota`), 16.7);
  assert.ok(await s.pagina.isVisible("text=Quiz · 50%"));
  assert.deepEqual(s.errores, []);
});

test("los docentes ven la sábana pero no pueden cambiar notas por consejo", async () => {
  await entrar("docente.prueba@example.com");
  await abrirSabana();
  assert.equal(await s.pagina.locator(".sab-toca").count(), 0);
  assert.doesNotMatch(await s.pagina.textContent(".ayuda"), /toca su/);
  // Las notas del consejo sí las ven (Pedro, Inglés: la M)
  assert.equal(await fila("Pedro Zambrano").locator("td").nth(17).textContent(), "19");
  await llamar(`abrirAjusteConsejo("est2", "Matemáticas", "Lapso 1")`);
  assert.equal(await s.pagina.locator("#aj-nota").count(), 0);
  await assert.rejects(
    llamar(`guardarAjusteConsejo(estudiantes.find((e) => e.id === "est2"), "Matemáticas", "Lapso 1", 20, "x")`),
    /Solo el director/
  );
  // El plan de evaluación sí lo pueden armar
  await llamar(`filtros.notasVista = "estudiante"; filtros.estSelId = "est2"; renderTabContent()`);
  assert.ok((await s.pagina.locator("text=Plan").count()) > 0);
  assert.deepEqual(s.errores, []);
});
