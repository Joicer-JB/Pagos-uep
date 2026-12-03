// Libros fiscales con la plantilla del contador (js/servicios/libros-fiscales.js) y montos en letras del recibo legal
// de nómina (js/vistas/nomina-recibo-legal.js)
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar");

const app = cargar(
  "js/config.js",
  "js/utils/formato.js",
  "js/utils/texto.js",
  "js/utils/grados.js",
  "js/estado.js",
  "js/servicios/tasa-bcv.js",
  "js/servicios/nomina-calculo.js",
  "js/servicios/contabilidad.js",
  "js/servicios/libros-fiscales.js",
  "js/vistas/nomina-recibos.js",
  "js/vistas/nomina-recibo-legal.js"
);
const f = (codigo) => {
  const v = app.evaluar(codigo);
  return v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v;
};
const poner = (nombre, valor) => {
  app.__valor = valor;
  app.evaluar(`${nombre} = __valor`);
};
const factura = (x) => ({
  tipo: "C",
  fecha: "2026-12-02",
  numero: "000123",
  control: "00-004567",
  rif: "J-50032880-0",
  proveedor: "Papelería El Lápiz, C.A.",
  base: 1000,
  alicuota: 16,
  iva: 160,
  exento: 0,
  igtf: 0,
  ...x,
});

beforeEach(() => {
  poner("estudiantes", [{ id: "e1", nombre: "Ana", acudiente: "María Pérez", cedulaAcudiente: "V-12345678" }]);
  poner("pagos", [
    {
      id: "p1",
      estId: "e1",
      factura: "FAC-000010",
      nombre: "Ana",
      fecha: "2026-12-01",
      concepto: "Mensualidad",
      mes: "Diciembre",
      total: 50,
      tasa: 400,
      totalBs: 20000,
    },
    {
      id: "p2",
      estId: "e1",
      factura: "FAC-000010",
      nombre: "Ana",
      fecha: "2026-12-01",
      concepto: "Uniformes",
      total: 10,
      tasa: 400,
      totalBs: 4000,
    },
    { id: "p3", factura: "FAC-000011", nombre: "Sin ficha", fecha: "2026-12-05", concepto: "Mensualidad", total: 50 },
    {
      id: "p4",
      factura: "FAC-000009",
      nombre: "Ana",
      estId: "e1",
      fecha: "2026-11-30",
      concepto: "Mensualidad",
      total: 50,
      tasa: 390,
      totalBs: 19500,
    },
  ]);
  poner("finanzas", [
    { id: "g1", tipo: "gasto", fecha: "2026-12-03", descripcion: "Resmas", factura: factura({}) },
    {
      id: "g2",
      tipo: "gasto",
      fecha: "2026-12-04",
      descripcion: "Agua potable",
      factura: factura({ numero: "77", base: 0, iva: 0, exento: 500, fecha: "2026-12-01", igtf: 15 }),
    },
    {
      id: "g3",
      tipo: "gasto",
      fecha: "2026-12-10",
      descripcion: "Devolución",
      factura: factura({
        tipo: "NC",
        numero: "NC-5",
        afectado: "000123",
        base: 100,
        iva: 8,
        alicuota: 8,
        fecha: "2026-12-09",
      }),
    },
    { id: "g4", tipo: "gasto", fecha: "2026-12-05", descripcion: "Sin factura" },
    {
      id: "g5",
      tipo: "gasto",
      fecha: "2026-11-28",
      descripcion: "Otro mes",
      factura: factura({ fecha: "2026-11-28" }),
    },
  ]);
});

test("factura de compra: total, IVA calculado e IGTF como en la plantilla", () => {
  const c = f(`calcFacturaCompra(${JSON.stringify(factura({ exento: 200 }))})`);
  assert.deepEqual([c.gravado, c.total, c.ivaCalculado, c.igtfCalculado], [1160, 1360, 160, 40.8]);
});

test("factura de compra: lo que falta o está mal no deja guardar", () => {
  const r = (x) => f(`revisarFacturaCompra(${JSON.stringify(factura(x))})`);
  assert.equal(r({}), "");
  assert.match(r({ control: "" }), /control/);
  assert.match(r({ numero: " " }), /número de la factura/);
  assert.match(r({ rif: "123" }), /RIF/);
  assert.match(r({ tipo: "NC" }), /nota/);
  assert.equal(r({ tipo: "NC", afectado: "000123" }), "");
  assert.match(r({ iva: 0 }), /IVA/);
  assert.match(r({ base: 0, iva: 0 }), /montos/);
  assert.match(r({ exento: -1 }), /negativos/);
  assert.match(r({ alicuota: 12 }), /alícuota/);
  assert.equal(f(`avisoFacturaCompra(${JSON.stringify(factura({ iva: 161 }))})`).length > 0, true);
  assert.equal(f(`avisoFacturaCompra(${JSON.stringify(factura({}))})`), "");
});

test("libro de compras: facturas del mes por su fecha, notas de crédito restan, alícuota reducida aparte", () => {
  const C = f(`libroComprasFiscal("2026-12-01", "2026-12-31")`);
  assert.deepEqual(
    C.filas.map((r) => [
      r.n,
      r.fecha,
      r.numero,
      r.tipo,
      r.gravado,
      r.totalFactura,
      r.exento,
      r.baseGeneral,
      r.baseReducida,
      r.ivaGeneral,
      r.ivaReducida,
      r.igtf,
      r.totalIgtf,
    ]),
    [
      [1, "2026-12-01", "77", "C", 0, 500, 500, 0, 0, 0, 0, 15, 515],
      [2, "2026-12-02", "000123", "C", 1160, 1160, 0, 1000, 0, 160, 0, 0, 1160],
      [3, "2026-12-09", "NC-5", "NC", -108, -108, 0, 0, -100, 0, -8, 0, -108],
    ]
  );
  assert.equal(C.filas[2].afectado, "000123");
  assert.deepEqual(C.tot, {
    gravado: 1052,
    totalFactura: 1552,
    sinCredito: 0,
    exento: 500,
    exonerado: 0,
    baseGeneral: 1000,
    baseReducida: -100,
    ivaGeneral: 160,
    ivaReducida: -8,
    igtf: 15,
    totalIgtf: 1567,
  });
  assert.deepEqual(C.resumen.at(-1), ["Totales Generales", 1400, 152]);
});

test("libro de ventas: un renglón por recibo, exento, con el representante; sin tasa va en 0 con nota", () => {
  const V = f(`libroVentasFiscal("2026-12-01", "2026-12-31")`);
  assert.deepEqual(
    V.filas.map((r) => [r.n, r.documento, r.rif, r.nombre, r.total, r.exento, r.concepto]),
    [
      [1, "FAC-000010", "V-12345678", "María Pérez", 24000, 24000, "Mensualidad Diciembre + Uniformes"],
      [2, "FAC-000011", "", "", 0, 0, "Mensualidad"],
    ]
  );
  assert.match(V.filas[0].obs, /Uniformes/);
  assert.match(V.filas[1].obs, /SIN TASA/);
  assert.match(V.filas[1].obs, /Sin representante/);
  assert.equal(V.totalExento, 24000);
  assert.deepEqual(V.resumen[0], ["Total Ventas Internas No Gravadas", 24000, ""]);
  assert.deepEqual([V.sinTasa, V.sinRepresentante, V.revisarIva], [1, 1, 1]);
});

test("proveedores: agregar o actualizar por RIF, en orden de nombre", () => {
  const l = f(`listaConProveedor([{rif:"J-1",nombre:"Zeta"},{rif:"J-2",nombre:"Beta"}], {rif:"J-1",nombre:"Alfa"})`);
  assert.deepEqual(
    l.map((p) => p.nombre),
    ["Alfa", "Beta"]
  );
});

test("RIF del colegio: el de Configuración o el del libro del contador", () => {
  poner("configInst", {});
  assert.equal(f("rifColegio()"), "J-40312687-9");
  poner("configInst", { rif: "J-11111111-1" });
  assert.equal(f("rifColegio()"), "J-11111111-1");
});

test("recibo legal: montos en letras", () => {
  const l = (n) => f(`bolivaresEnLetras(${n})`);
  assert.equal(l(130), "CIENTO TREINTA BOLÍVARES CON 00/100");
  assert.equal(l(1), "UN BOLÍVAR CON 00/100");
  assert.equal(l(21), "VEINTIÚN BOLÍVARES CON 00/100");
  assert.equal(l(100), "CIEN BOLÍVARES CON 00/100");
  assert.equal(l(1234.5), "MIL DOSCIENTOS TREINTA Y CUATRO BOLÍVARES CON 50/100");
  assert.equal(l(21000), "VEINTIÚN MIL BOLÍVARES CON 00/100");
  assert.equal(l(101345.07), "CIENTO UN MIL TRESCIENTOS CUARENTA Y CINCO BOLÍVARES CON 07/100");
  assert.equal(l(1000000), "UN MILLÓN DE BOLÍVARES CON 00/100");
  assert.equal(l(2500000.99), "DOS MILLONES QUINIENTOS MIL BOLÍVARES CON 99/100");
});

test("recibo legal: fechas del período y grupos (salario, cestaticket, bonos)", () => {
  assert.deepEqual(f(`fechasPeriodo("2026-02-Q2")`), { desde: "2026-02-16", hasta: "2026-02-28" });
  assert.deepEqual(f(`fechasPeriodo("2026-12-Q1")`), { desde: "2026-12-01", hasta: "2026-12-15" });
  assert.deepEqual(f(`fechasPeriodo("2026-12-M")`), { desde: "2026-12-01", hasta: "2026-12-31" });
  assert.deepEqual(
    ["Salario base", "Horas de Primaria", "Bono alimentación", "Tarjeta integral", "Bono productividad", "Guardia"].map(
      (c) => f(`grupoAsignacion(${JSON.stringify(c)})`)
    ),
    ["salario", "salario", "cestaticket", "cestaticket", "bonos", "bonos"]
  );
});

test("salario mínimo: fijo en Bs. (la mitad por quincena); en $ a la tasa de hoy; lo demás, como bonos", () => {
  poner("configInst", {});
  app.evaluar(`tasas = { [todayStr()]: 400 }`);
  const t = { salarioMinimo: true, salario: 99, bonoAlimentacion: 40, bonoProductividad: 20, frecuencia: "quincenal" };
  assert.equal(f(`devengadoMensual({ salarioMinimo: true, bonoAlimentacion: 40, tarjetaIntegral: 224 })`), 264.33);
  assert.equal(f(`salarioUsd(${JSON.stringify(t)})`), 0.33);
  assert.equal(f(`devengadoMensual(${JSON.stringify(t)})`), 60.33);
  assert.equal(f(`tipoPagoTrabajador({ salarioMinimo: true })`), "fijo");
  assert.equal(f(`textoSalario(${JSON.stringify(t)})`), "Bs. 130,00 (salario mínimo)");
  const s = f(`sugerenciaPago(${JSON.stringify({ id: "x", ...t })}, "2026-12-Q1")`);
  assert.deepEqual(s.asignaciones.slice(0, 3), [
    { concepto: "Salario base", monto: 0.16, montoBs: 65 },
    { concepto: "Bono alimentación", monto: 20 },
    { concepto: "Bono productividad", monto: 10 },
  ]);
  // otro salario mínimo en Configuración
  poner("configInst", { salarioMinimoBs: 200 });
  assert.equal(f(`sugerenciaPago(${JSON.stringify({ id: "x", ...t })}, "2026-12-M")`).asignaciones[0].montoBs, 200);
  poner("configInst", {});
});

test("pago con salario mínimo: neto en Bs. línea por línea y depósito a cada cuenta", () => {
  const asig = [
    { concepto: "Salario base", monto: 0.16, montoBs: 65 },
    { concepto: "Bono alimentación", monto: 20 },
    { concepto: "Bono productividad", monto: 10 },
  ];
  const ded = [{ concepto: "Adelanto", monto: 5 }];
  assert.equal(f(`netoBsDe(${JSON.stringify(asig)}, ${JSON.stringify(ded)}, 400.5)`), 10077.5);
  assert.equal(f(`hayLineaEnBs(${JSON.stringify(ded)})`), false);
  const mov = {
    id: "n1",
    tipo: "gasto",
    categoria: "Nómina",
    trabajadorId: "t9",
    fecha: "2026-12-15",
    monto: 25.16,
    montoBs: 10077.5,
    tasa: 400.5,
    moneda: "VES",
    cuentaPago: { banco: "Banesco", tipo: "Corriente", numero: "01340000000000000001" },
    cuentaPago2: { banco: "Venezuela", tipo: "Ahorro", numero: "01020000000000000002" },
    nomina: { tipo: "pago", periodo: "2026-12-Q1", asignaciones: asig, deducciones: ded },
  };
  poner("trabajadores", [{ id: "t9", nombre: "Docente", salarioMinimo: true }]);
  poner("finanzas", [mov]);
  const r = f(
    `(() => { const r = datosReciboNomina(null, "n1"); return { ...r, lineas: r.asignaciones.map(r.bsDe) }; })()`
  );
  assert.deepEqual(r.lineas, [65, 8010, 4005]);
  assert.deepEqual([r.totalAsigBs, r.totalDedBs, r.netoBs], [12080, 2002.5, 10077.5]);
  assert.deepEqual(
    r.depositos.map((d) => [d.etq, d.bs]),
    [
      ["Salario", 65],
      ["Cestaticket y bonos", 10012.5],
    ]
  );
  // a una sola cuenta, o en efectivo: sin depósitos
  poner("finanzas", [{ ...mov, cuentaPago2: undefined }]);
  assert.deepEqual(f(`datosReciboNomina(null, "n1").depositos`), []);
  poner("finanzas", [{ ...mov, moneda: "USD" }]);
  assert.deepEqual(f(`datosReciboNomina(null, "n1").depositos`), []);
});
