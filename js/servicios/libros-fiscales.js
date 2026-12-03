// Libros fiscales con la plantilla del contador (diciembre 2026): libro de ventas, libro de compras y proveedores.
// Todo en bolívares. El libro de ventas sale de los recibos (un renglón por recibo; mientras no haya factura digital,
// el «número de documento» es el número del recibo). El libro de compras sale de los gastos que tienen su factura
// anotada (campo «factura» del gasto). Ver vistas/libros-fiscales.js.

const RIF_COLEGIO = "J-40312687-9"; // el del libro de contabilidad del contador; Configuración → Institución lo cambia
const rifColegio = () => (typeof configInst === "object" && configInst && configInst.rif) || RIF_COLEGIO;
const ALICUOTAS_IVA = [16, 8]; // general y reducida
const TASA_IGTF = 3; // % sobre lo pagado en divisas
const TIPOS_DOC_COMPRA = { C: "Factura", ND: "Nota de débito", NC: "Nota de crédito" };
// Proveedores del colegio (config/proveedores = {lista}): [{rif, nombre, direccion, telefono}]
let proveedores = [];
const proveedorPorRif = (rif) => proveedores.find((p) => p.rif === rif) || null;
// Agrega o actualiza un proveedor (por RIF) y devuelve la lista nueva ordenada por nombre
function listaConProveedor(lista, p) {
  const otros = (lista || []).filter((x) => x.rif !== p.rif);
  return [...otros, p].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
}

// ---- Factura de compra (se guarda en el gasto, montos en Bs.):
// { tipo: "C" | "ND" | "NC", fecha, numero, control, afectado, rif, proveedor, exento, exonerado, sinCredito, base,
//   alicuota: 16 | 8, iva, igtf }
// Como en la plantilla: «gravado» = base + IVA (Total compras con IVA), «total» = gravado + exento + exonerado + sin
// derecho a crédito (Total compras de la factura), IGTF aparte (Total con IGTF).
const num0 = (v) => r2(Number(v) || 0);
function calcFacturaCompra(x) {
  const base = num0(x.base),
    iva = num0(x.iva),
    exento = num0(x.exento),
    exonerado = num0(x.exonerado),
    sinCredito = num0(x.sinCredito),
    igtf = num0(x.igtf);
  const gravado = r2(base + iva);
  const total = r2(gravado + exento + exonerado + sinCredito);
  return {
    base,
    iva,
    exento,
    exonerado,
    sinCredito,
    igtf,
    gravado,
    total,
    totalIgtf: r2(total + igtf),
    ivaCalculado: r2((base * (Number(x.alicuota) || 0)) / 100),
    igtfCalculado: r2(((gravado + exento + exonerado) * TASA_IGTF) / 100),
  };
}
// Lo que impide guardar la factura ("" = está bien)
function revisarFacturaCompra(x) {
  if (!TIPOS_DOC_COMPRA[x.tipo]) return "Elige el tipo de documento";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.fecha || "")) return "Falta la fecha de la factura";
  if (!String(x.numero || "").trim()) return "Falta el número de la factura";
  if (!String(x.control || "").trim()) return "Falta el número de control de la factura";
  if (!x.rif || !rifValido(x.rif)) return "El RIF del proveedor no es válido (ej: J-12345678-9)";
  if (!String(x.proveedor || "").trim()) return "Falta el nombre o razón social del proveedor";
  if (x.tipo !== "C" && !String(x.afectado || "").trim())
    return "Escribe el número de la factura a la que corresponde la nota";
  const montos = ["exento", "exonerado", "sinCredito", "base", "iva", "igtf"];
  if (montos.some((k) => (Number(x[k]) || 0) < 0)) return "Los montos no pueden ser negativos";
  const c = calcFacturaCompra(x);
  if (c.base > 0 && !ALICUOTAS_IVA.includes(Number(x.alicuota))) return "Elige la alícuota del IVA (16 % u 8 %)";
  if (c.base > 0 && !(c.iva > 0)) return "Falta el IVA de la factura";
  if (c.base <= 0 && c.iva > 0) return "Hay IVA pero falta la base imponible";
  if (!(c.total > 0)) return "Escribe los montos de la factura";
  return "";
}
// Avisos que no impiden guardar (el IVA de la factura no es la base × alícuota)
function avisoFacturaCompra(x) {
  const c = calcFacturaCompra(x);
  if (c.base > 0 && Math.abs(c.iva - c.ivaCalculado) > 0.01)
    return (
      "El IVA escrito (" +
      fmtBs(c.iva) +
      ") no es el " +
      x.alicuota +
      " % de la base (" +
      fmtBs(c.ivaCalculado) +
      "). Revisa que esté igual que en la factura."
    );
  return "";
}

// ---- Libro de compras: un renglón por factura (por su fecha), con las columnas de la plantilla. Las notas de crédito
// restan.
function libroComprasFiscal(desde, hasta) {
  const filas = finanzas
    .filter((f) => f.tipo === "gasto" && f.factura && f.factura.fecha >= desde && f.factura.fecha <= hasta)
    .map((f) => ({ f, x: f.factura }))
    .sort((a, b) =>
      a.x.fecha < b.x.fecha ? -1 : a.x.fecha > b.x.fecha ? 1 : String(a.x.numero).localeCompare(String(b.x.numero))
    )
    .map(({ f, x }, i) => {
      const c = calcFacturaCompra(x);
      const s = x.tipo === "NC" ? -1 : 1;
      const v = (n) => r2(s * n);
      const general = Number(x.alicuota) !== 8;
      return {
        n: i + 1,
        gastoId: f.id,
        fecha: x.fecha,
        mes: Number(x.fecha.slice(5, 7)),
        rif: x.rif,
        proveedor: x.proveedor,
        numero: x.numero,
        control: x.control,
        tipo: x.tipo,
        afectado: x.tipo === "C" ? "" : x.afectado || "",
        gravado: v(c.gravado),
        totalFactura: v(c.total),
        sinCredito: v(c.sinCredito),
        exento: v(c.exento),
        exonerado: v(c.exonerado),
        baseGeneral: general ? v(c.base) : 0,
        baseReducida: general ? 0 : v(c.base),
        alicuota: c.base > 0 ? Number(x.alicuota) : "",
        ivaGeneral: general ? v(c.iva) : 0,
        ivaReducida: general ? 0 : v(c.iva),
        igtf: v(c.igtf),
        totalIgtf: v(c.totalIgtf),
        descripcion: f.descripcion || "",
      };
    });
  const t = (k) => r2(filas.reduce((s, r) => s + (r[k] || 0), 0));
  const tot = {
    gravado: t("gravado"),
    totalFactura: t("totalFactura"),
    sinCredito: t("sinCredito"),
    exento: t("exento"),
    exonerado: t("exonerado"),
    baseGeneral: t("baseGeneral"),
    baseReducida: t("baseReducida"),
    ivaGeneral: t("ivaGeneral"),
    ivaReducida: t("ivaReducida"),
    igtf: t("igtf"),
    totalIgtf: t("totalIgtf"),
  };
  // Resumen del período, con los renglones de la plantilla (créditos fiscales en Bs.). El colegio no es agente de
  // retención (dicho por el director, a confirmar con el contador): retenciones en 0.
  const resumen = [
    ["Total de las Compras Internas afectadas sólo en alícuota General", tot.baseGeneral, tot.ivaGeneral],
    ["Total de las Compras de Internas afectadas en alícuota Reducida", tot.baseReducida, tot.ivaReducida],
    ["Total de las Compras Exentas Internas", tot.exento, ""],
    ["Totales de las Compras Exoneradas", tot.exonerado, ""],
    ["Total de las Compras Sin derecho a Crédito", tot.sinCredito, ""],
    [
      "Totales Generales",
      r2(tot.baseGeneral + tot.baseReducida + tot.exento + tot.exonerado + tot.sinCredito),
      r2(tot.ivaGeneral + tot.ivaReducida),
    ],
  ];
  return { filas, tot, resumen };
}

// ---- Libro de ventas con la plantilla del contador: un renglón por recibo (sale de libroVentas, el del contador
// anterior, que junta los conceptos de cada recibo y busca al representante). Todo va como venta exenta (servicio
// educativo); el contador confirma los conceptos que no sean de enseñanza (uniformes…).
const CONCEPTOS_A_REVISAR_IVA = ["Uniformes"];
function libroVentasFiscal(desde, hasta) {
  const V = libroVentas(desde, hasta);
  const filas = V.filas.map((r, i) => {
    const revisar = r.conceptos.filter((c) => CONCEPTOS_A_REVISAR_IVA.some((x) => c.startsWith(x)));
    const obs = [
      r.sinTasa ? "SIN TASA BCV: no se sumó" : "",
      r.provisional ? "Recibo provisional (sin número definitivo)" : "",
      r.representante ? "" : "Sin representante en la ficha",
      revisar.length ? "Revisar con el contador si lleva IVA: " + revisar.join(", ") : "",
    ].filter(Boolean);
    const monto = r.sinTasa ? 0 : r.bs;
    return {
      n: i + 1,
      fecha: r.fecha,
      mes: Number(r.fecha.slice(5, 7)),
      rif: r.cedula,
      nombre: r.representante,
      documento: r.recibo,
      total: monto,
      exento: monto,
      estudiantes: r.estudiantes.join(", "),
      concepto: r.conceptos.join(" + "),
      sinTasa: r.sinTasa,
      revisarIva: revisar.length > 0,
      obs: obs.join(" · "),
    };
  });
  const totalExento = r2(filas.reduce((s, r) => s + r.exento, 0));
  return {
    filas,
    totalExento,
    sinTasa: V.sinTasa,
    sinRepresentante: V.sinRepresentante,
    revisarIva: filas.filter((r) => r.revisarIva).length,
    resumen: [
      ["Total Ventas Internas No Gravadas", totalExento, ""],
      ["Total Ventas Exportacion", 0, ""],
      ["Total de las Ventas afectadas en alícuota General", 0, 0],
      ["Total de las Ventas Internas Afectadas en alícuota Reducida", 0, 0],
      ["Total Ventas afectadas en alícuota General + Adicional", 0, 0],
      ["IVA Retenido (por el Comprador)", 0, ""],
      ["Total Ventas", totalExento, 0],
    ],
  };
}
