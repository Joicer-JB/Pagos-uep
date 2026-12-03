// 💰 Finanzas → 📚 Libros fiscales (plantilla del contador): la factura del proveedor en «Nuevo gasto», los
// proveedores, el libro de compras y el de ventas en Excel. Y el recibo legal de nómina.
//
// Uso: node --test tests/e2e/libros-fiscales.test.js
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const { abrirNavegador } = require("./entorno");

let nav, s;
const llamar = (codigo) => s.pagina.evaluate(codigo);

before(async () => {
  nav = await abrirNavegador();
  s = await nav.nuevaPagina();
  await s.pagina.goto(nav.base);
  await s.pagina.waitForSelector("#l-email");
  await s.pagina.fill("#l-email", "herrerajoicer@gmail.com");
  await s.pagina.fill("#l-pwd", "prueba123");
  await s.pagina.click("#login-btn");
  await s.pagina.waitForSelector(".tabs .tab");
  await llamar(
    `filtros.mes = "Octubre"; filtros.anio = "2026"; setTab("finanzas"); subTab.finanzas = "fiscales"; renderTabContent()`
  );
  await s.pagina.waitForSelector(".libros-fiscales");
});
after(async () => nav && nav.cerrar());

test("un gasto con factura de un proveedor nuevo: pide los datos, calcula el IVA y guarda el proveedor", async () => {
  assert.match(await s.pagina.textContent(".libro-compras-tabla"), /Sin facturas de compra en Octubre 2026/);
  await llamar(`abrirModal({ tipo: "nuevo-finanza", subtipo: "gasto" })`);
  await s.pagina.fill("#fin-desc", "Resmas de papel");
  await s.pagina.fill("#fin-monto", "1.160");
  await s.pagina.check("#fc-on");
  await s.pagina.selectOption("#fc-prov", "__nuevo");
  await s.pagina.fill("#fc-rif", "j500328800");
  await s.pagina.fill("#fc-nombre", "Papelería El Lápiz, C.A.");
  await s.pagina.fill("#fc-numero", "000123");
  await s.pagina.fill("#fc-fecha", "2026-10-05");
  await s.pagina.fill("#fc-base", "1.000");
  assert.equal(await s.pagina.inputValue("#fc-iva"), "160,00");
  assert.match(await s.pagina.textContent("#fc-total"), /Total de la factura: Bs\. 1\.160,00/);
  // sin número de control no se guarda
  await llamar(`guardarFinanza("gasto")`);
  assert.match(await s.pagina.textContent("#fin-err"), /número de control/);
  await s.pagina.fill("#fc-control", "00-004567");
  await llamar(`guardarFinanza("gasto")`);
  await s.pagina.waitForSelector(".modal-bg", { state: "detached" });
  const g = await llamar(`JSON.parse(JSON.stringify(finanzas.find((f) => f.descripcion === "Resmas de papel")))`);
  assert.deepEqual(
    [g.factura.rif, g.factura.numero, g.factura.control, g.factura.base, g.factura.iva, g.factura.alicuota],
    ["J-50032880-0", "000123", "00-004567", 1000, 160, 16]
  );
  assert.deepEqual(await llamar(`proveedores.map((p) => p.rif)`), ["J-50032880-0"]);
  // en «Ver gasto» sale la factura
  await llamar(`abrirModal({ tipo: "ver-finanza", id: ${JSON.stringify(g.id)} })`);
  assert.match(await s.pagina.textContent(".factura-gasto"), /Papelería El Lápiz[\s\S]*000123 · 00-004567/);
  await llamar(`cerrarModal()`);
});

test("el libro de compras del mes en pantalla y en Excel, con el resumen", async () => {
  await llamar(`renderTabContent()`);
  assert.match(await s.pagina.textContent(".libro-compras-tabla"), /Papelería El Lápiz[\s\S]*000123/);
  const [d] = await Promise.all([
    s.pagina.waitForEvent("download"),
    s.pagina.click("button[onclick^=exportarLibroComprasFiscal]"),
  ]);
  assert.equal(d.suggestedFilename(), "libro_compras_2026-10.xlsx");
  const wb = XLSX.readFile(await d.path());
  assert.deepEqual(wb.SheetNames, ["COMPRA", "PROVEEDORES"]);
  const filas = XLSX.utils.sheet_to_json(wb.Sheets.COMPRA, { header: 1 });
  assert.equal(filas[0][0], "LIBRO DE COMPRAS");
  assert.equal(filas[2][0], "R.I.F.: " + (await llamar(`rifColegio()`)));
  assert.equal(filas[5][0], "Nº Operación");
  const r = filas[6];
  assert.deepEqual(
    [r[0], r[1], r[3], r[5], r[6], r[7], r[9], r[10], r[14], r[16], r[17], r[22]],
    [1, "05/10/2026", "J-50032880-0", "000123", "00-004567", "C", 1160, 1160, 1000, 16, 160, 1160]
  );
  assert.deepEqual(
    filas.find((f) => f[0] === "Totales Generales"),
    ["Totales Generales", "", "", "", "", "", "", "", "", 1000, 160]
  );
  const prov = XLSX.utils.sheet_to_json(wb.Sheets.PROVEEDORES, { header: 1 });
  assert.deepEqual(prov[1].slice(0, 3), [1, "J-50032880-0", "Papelería El Lápiz, C.A."]);
});

test("el libro de ventas: un renglón por recibo, como ventas exentas, con el resumen", async () => {
  const V = await llamar(`JSON.parse(JSON.stringify(libroVentasFiscal("2026-10-01", "2026-10-31")))`);
  assert.ok(V.filas.length >= 1);
  const [d] = await Promise.all([
    s.pagina.waitForEvent("download"),
    s.pagina.click("button[onclick^=exportarLibroVentasFiscal]"),
  ]);
  assert.equal(d.suggestedFilename(), "libro_ventas_2026-10.xlsx");
  const filas = XLSX.utils.sheet_to_json(XLSX.readFile(await d.path()).Sheets.VENTA, { header: 1 });
  assert.equal(filas[0][0], "LIBRO DE VENTAS");
  assert.equal(filas[5][16], "Ventas Exentas");
  assert.equal(filas[6][5], V.filas[0].documento);
  assert.equal(filas[6][16], V.filas[0].exento);
  assert.deepEqual(filas.find((f) => f[0] === "Total Ventas").slice(5, 7), [V.totalExento, 0]);
  // la lista de proveedores se edita en su ventana
  await s.pagina.click("button[onclick*=proveedores]");
  assert.match(await s.pagina.textContent(".lista-proveedores"), /Papelería El Lápiz/);
  await llamar(`cerrarModal()`);
  assert.deepEqual(s.errores, []);
});

test("recibo legal de nómina: patrono con RIF, fecha de ingreso, período, neto en letras, firma y huella", async () => {
  await llamar(`imprimirReciboLegalNomina("fin3")`);
  const html = await llamar(`window.__IMPRESIONES__.at(-1).html`);
  const texto = html.replace(/<style[\s\S]*?<\/style>/g, "");
  assert.ok(texto.includes("R.I.F. " + (await llamar(`rifColegio()`))));
  assert.match(texto, /RECIBO DE PAGO/);
  assert.match(texto, /Docente Uno[\s\S]*V-15000111[\s\S]*Fecha de ingreso[\s\S]*15\/09\/2024/);
  assert.match(texto, /del 01\/09\/2026 al 30\/09\/2026/);
  assert.match(texto, /Neto pagado[\s\S]*Bs\. 27\.075,00[\s\S]*VEINTISIETE MIL SETENTA Y CINCO BOLÍVARES CON 00\/100/);
  assert.match(texto, /art\. 106/);
  assert.match(texto, /Huella/);
  assert.match(texto, /ORIGINAL · TRABAJADOR[\s\S]*COPIA · COLEGIO/);
  assert.doesNotMatch(texto, /\$ ?\d/);
  // el botón «📄 Legal» sale en los pagos del historial de nómina
  await llamar(`setTab("nomina"); subTab.nomina = "historial"; renderTabContent()`);
  assert.ok((await s.pagina.locator(".recibo-legal").count()) >= 1);
  assert.deepEqual(s.errores, []);
});

test("salario mínimo fijo en Bs. y pago a dos cuentas: el salario a una, el cestaticket y los bonos a la otra", async () => {
  await llamar(`tasas[todayStr()] = 400; editarTrabajador("trab2")`);
  await s.pagina.waitForSelector("#t-salmin");
  await s.pagina.check("#t-salmin");
  assert.equal(await s.pagina.isDisabled("#t-salario"), true);
  await s.pagina.fill("#t-tint", "224"); // tarjeta integral (art. 105 LOTTT), como en la ficha del contrato
  await s.pagina.fill("#t-c-num-0", "0134-0001-12-1234567890");
  await s.pagina.fill("#t-c-num-1", "0102-0001-12-1234567890");
  await llamar(`guardarTrabajador("trab2")`);
  await s.pagina.waitForSelector(".fila-trabajador:has-text('Conserje Dos')");
  const t = await llamar(`JSON.parse(JSON.stringify(trabajadores.find((t) => t.id === "trab2")))`);
  assert.deepEqual([t.salarioMinimo, t.salario, t.tarjetaIntegral, t.cuentas.length], [true, 0, 224, 2]);
  assert.match(await s.pagina.textContent(".fila-trabajador:has-text('Conserje Dos')"), /Base: Bs\. 130,00/);
  // el pago de la quincena: el salario va fijo en Bs. (la mitad)
  await llamar(`abrirModal({ tipo: "pago-nomina", trabId: "trab2", periodo: "2026-10-Q1" })`);
  assert.match(await s.pagina.textContent("#pn-monto-etq"), /Salario mínimo[\s\S]*Bs\. 65,00/);
  assert.equal(await s.pagina.getAttribute("#pn-monto", "readonly"), "");
  assert.equal(await s.pagina.inputValue("#pn-cuenta"), "0");
  assert.equal(await s.pagina.inputValue("#pn-cuenta2"), "1");
  await s.pagina.fill("#pn-tasa", "400");
  await llamar(`calcNetoNomina()`);
  assert.equal(await s.pagina.textContent("#pn-neto-bs"), "Bs. 48.865,00");
  await llamar(`guardarPagoNomina()`);
  await s.pagina.waitForSelector(".modal-bg", { state: "detached" });
  const m = await llamar(
    `JSON.parse(JSON.stringify(finanzas.find((f) => f.trabajadorId === "trab2" && f.nomina && f.nomina.periodo === "2026-10-Q1")))`
  );
  assert.equal(m.montoBs, 48865);
  assert.equal(m.nomina.asignaciones.find((a) => a.concepto === "Tarjeta integral").monto, 112);
  assert.deepEqual(m.nomina.asignaciones[0], { concepto: "Salario base", monto: 0.16, montoBs: 65 });
  assert.equal(m.cuentaPago2.banco, "Banco de Venezuela");
  // el recibo legal: cada línea en Bs. y lo depositado en cada cuenta
  await llamar(`imprimirReciboLegalNomina(${JSON.stringify(m.id)})`);
  const texto = (await llamar(`window.__IMPRESIONES__.at(-1).html`)).replace(/<style[\s\S]*?<\/style>/g, "");
  assert.match(texto, /Transferencia a dos cuentas/);
  assert.match(texto, /Depósitos[\s\S]*Salario[\s\S]*Bs\. 65,00[\s\S]*Cestaticket y bonos[\s\S]*Bs\. 48\.800,00/);
  assert.match(
    texto,
    /Neto pagado[\s\S]*Bs\. 48\.865,00[\s\S]*CUARENTA Y OCHO MIL OCHOCIENTOS SESENTA Y CINCO BOLÍVARES/
  );
  assert.match(
    texto,
    /Cestaticket y tarjeta integral[\s\S]*Tarjeta integral \(art\. 105 LOTTT\)[\s\S]*Bs\. 44\.800,00/
  );
  assert.deepEqual(s.errores, []);
});
