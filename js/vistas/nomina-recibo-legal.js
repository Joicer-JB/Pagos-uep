// Nómina: recibo legal de pago (art. 106 de la LOTTT), pedido del contador nuevo. Lleva los datos del patrono (nombre,
// RIF y dirección), los del trabajador (cédula, RIF, cargo y fecha de ingreso), el período con sus fechas, el salario,
// el cestaticket y los bonos por separado, las deducciones, el neto en bolívares y en letras, la declaración de
// recibido y la firma y huella del trabajador. Sale en una hoja carta: original (trabajador) y copia (colegio).
// El recibo de siempre (nomina-recibos.js) no cambia.

// ---- Montos en letras: 1234,5 → «MIL DOSCIENTOS TREINTA Y CUATRO BOLÍVARES CON 50/100»
const LETRAS_UNIDADES = [
  "",
  "UNO",
  "DOS",
  "TRES",
  "CUATRO",
  "CINCO",
  "SEIS",
  "SIETE",
  "OCHO",
  "NUEVE",
  "DIEZ",
  "ONCE",
  "DOCE",
  "TRECE",
  "CATORCE",
  "QUINCE",
  "DIECISÉIS",
  "DIECISIETE",
  "DIECIOCHO",
  "DIECINUEVE",
  "VEINTE",
  "VEINTIUNO",
  "VEINTIDÓS",
  "VEINTITRÉS",
  "VEINTICUATRO",
  "VEINTICINCO",
  "VEINTISÉIS",
  "VEINTISIETE",
  "VEINTIOCHO",
  "VEINTINUEVE",
];
const LETRAS_DECENAS = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
const LETRAS_CENTENAS = [
  "",
  "CIENTO",
  "DOSCIENTOS",
  "TRESCIENTOS",
  "CUATROCIENTOS",
  "QUINIENTOS",
  "SEISCIENTOS",
  "SETECIENTOS",
  "OCHOCIENTOS",
  "NOVECIENTOS",
];
// 0 a 999 (uno = «UNO»; delante de «MIL» o «MILLONES» se cambia a «UN»)
function letrasCentenas(n) {
  if (n === 100) return "CIEN";
  const c = Math.floor(n / 100),
    r = n % 100;
  const resto =
    r < 30 ? LETRAS_UNIDADES[r] : LETRAS_DECENAS[Math.floor(r / 10)] + (r % 10 ? " Y " + LETRAS_UNIDADES[r % 10] : "");
  return [LETRAS_CENTENAS[c], resto].filter(Boolean).join(" ");
}
const apocope = (t) => t.replace(/VEINTIUNO$/, "VEINTIÚN").replace(/UNO$/, "UN");
function enteroEnLetras(n) {
  if (n === 0) return "CERO";
  const millones = Math.floor(n / 1e6),
    miles = Math.floor((n % 1e6) / 1000),
    resto = n % 1000;
  const partes = [];
  if (millones) partes.push(millones === 1 ? "UN MILLÓN" : apocope(enteroEnLetras(millones)) + " MILLONES");
  if (miles) partes.push(miles === 1 ? "MIL" : apocope(letrasCentenas(miles)) + " MIL");
  if (resto) partes.push(letrasCentenas(resto));
  return partes.join(" ");
}
function bolivaresEnLetras(monto) {
  const cent = Math.round((Number(monto) || 0) * 100);
  const entero = Math.floor(cent / 100),
    dec = cent % 100;
  const t = enteroEnLetras(entero);
  return (
    (entero === 1 ? "UN BOLÍVAR" : apocope(t) + (/(MILLÓN|MILLONES)$/.test(t) ? " DE" : "") + " BOLÍVARES") +
    " CON " +
    String(dec).padStart(2, "0") +
    "/100"
  );
}

// Fechas del período: 1ra quincena del 1 al 15, 2da del 16 al último día, mes completo del 1 al último
function fechasPeriodo(periodo) {
  const x = partesPeriodo(periodo);
  if (!x) return null;
  const ultimo = new Date(Number(x.ym.slice(0, 4)), Number(x.ym.slice(5, 7)), 0).getDate();
  return {
    desde: x.ym + "-" + (x.tipo === "Q2" ? "16" : "01"),
    hasta: x.ym + "-" + (x.tipo === "Q1" ? "15" : String(ultimo)),
  };
}
// Grupos del recibo: salario (salario base y horas de clase), cestaticket (bono de alimentación) y bonos y otros
function grupoAsignacion(concepto) {
  if (concepto === "Salario base" || /^Horas de /.test(concepto || "")) return "salario";
  if (concepto === "Bono alimentación" || concepto === "Tarjeta integral") return "cestaticket";
  return "bonos";
}
const GRUPOS_RECIBO_LEGAL = [
  ["salario", "Salario"],
  ["cestaticket", "Cestaticket y tarjeta integral (no salariales)"],
  ["bonos", "Bonos y otros conceptos"],
];
const nombreConceptoLegal = (c) =>
  c === "Salario base"
    ? "Salario"
    : c === "Bono alimentación"
      ? "Cestaticket (bono de alimentación)"
      : c === "Tarjeta integral"
        ? "Tarjeta integral (art. 105 LOTTT)"
        : c;

function imprimirReciboLegalNomina(movId) {
  const r = datosReciboNomina(null, movId);
  if (!r || !r.mov) return;
  if (r.tipo !== "pago") return alert("El recibo legal es para los pagos de nómina (no adelantos ni préstamos)");
  const w = abrirVentanaImpresion("width=820,height=900");
  if (!w) return alert("Permite las ventanas emergentes para imprimir");
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"/>
  <title>Recibo de pago - ${escHtml(r.t.nombre)}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Segoe UI',Arial,sans-serif;background:#fff;color:#222;max-width:780px;margin:0 auto;font-size:11px}
    .copia{border:1px solid #003366;border-radius:4px;padding:0.05rem 0.4rem;font-size:0.55rem;font-weight:800;letter-spacing:1.5px;color:#003366;white-space:nowrap}
    .tit{font-size:0.62rem;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#003366;margin:0.45rem 0 0.15rem}
    .dato{display:flex;justify-content:space-between;gap:0.5rem;padding:0.12rem 0;border-bottom:1px dotted #ddd}
    .dato span{color:#666}.dato strong{text-align:right}
    table{width:100%;border-collapse:collapse}td{padding:0.16rem 0.1rem;border-bottom:1px dashed #ccc;vertical-align:top}
    td.n{text-align:right;white-space:nowrap;font-weight:600}tr.sub td{font-weight:700;border-bottom:1px solid #999}
    .neto{border:1.5px solid #003366;border-radius:6px;padding:0.4rem 0.6rem;margin:0.4rem 0;display:flex;justify-content:space-between;align-items:center}
    .letras{font-size:0.62rem;color:#333;margin-top:0.2rem}
    .decl{font-size:0.62rem;line-height:1.35;text-align:justify;margin-top:0.4rem;color:#333}
    .firmas{display:grid;grid-template-columns:1fr auto;gap:0.6rem;margin-top:0.6rem;align-items:end}
    .fline{border-top:1px solid #444;margin-top:1.8rem;padding-top:2px;text-align:center;font-size:0.58rem;color:#555}
    .huella{width:58px;height:70px;border:1px solid #777;border-radius:4px;font-size:0.5rem;color:#888;display:flex;align-items:flex-end;justify-content:center;padding-bottom:2px}
    ${CSS_DOS_POR_HOJA}
    @media print{.no-print{display:none}}
  </style></head><body>
  ${htmlDosPorHoja((etiqueta) => cuerpoReciboLegal(r, etiqueta === "ORIGINAL" ? "ORIGINAL · TRABAJADOR" : "COPIA · COLEGIO"))}
  <div class="no-print" style="text-align:center;padding:0.75rem">
    <button onclick="window.print()" style="background:#003366;color:#fff;border:none;padding:0.65rem 1.5rem;border-radius:8px;cursor:pointer;font-weight:700;font-size:0.9rem;font-family:inherit">🖨️ Imprimir / Guardar PDF</button>
  </div>
  </body></html>`);
  w.document.close();
}
function cuerpoReciboLegal(r, etiqueta) {
  const { mov, t } = r;
  const inst = configInst || {};
  // Todo en Bs. (ver datosReciboNomina)
  const bsL = (x) => (r.bsDe(x) == null ? "—" : fmtBs(r.bsDe(x)));
  const bsT = (v) => (v == null ? "—" : fmtBs(v));
  const periodo = (mov.nomina && mov.nomina.periodo) || periodoDePago(mov);
  const fp = fechasPeriodo(periodo);
  const netoBs = r.netoBs;
  const filasGrupo = GRUPOS_RECIBO_LEGAL.map(([g, titulo]) => {
    const l = r.asignaciones.filter((a) => grupoAsignacion(a.concepto) === g);
    if (!l.length) return "";
    return `<tr><td colspan="2" style="font-weight:700;color:#1a9e5c;border-bottom:none;padding-top:0.3rem">${titulo}</td></tr>${l
      .map(
        (a) =>
          `<tr><td>${escHtml(nombreConceptoLegal(a.concepto))}${a.horas ? ` <span style="color:#666">(${escHtml(String(a.horas).replace(".", ","))} h)</span>` : ""}</td><td class="n">${bsL(a)}</td></tr>`
      )
      .join("")}`;
  }).join("");
  const cuenta = mov.cuentaPago ? cuentaCorta(mov.cuentaPago) : "";
  const dato = (l, v) => `<div class="dato"><span>${l}</span><strong>${v || "—"}</strong></div>`;
  return `<div class="izq">
    <div style="display:flex;gap:0.6rem;align-items:center;border-bottom:2px solid #003366;padding-bottom:0.35rem">
      <img src="data:image/png;base64,${LOGO}" style="width:40px;height:40px;object-fit:contain" alt="Logo"/>
      <div style="flex:1">
        <div style="font-size:0.85rem;font-weight:800;color:#003366">RECIBO DE PAGO</div>
        <div style="font-size:0.75rem;font-family:Georgia,serif;color:#003366">${escHtml(inst.nombre || EMPRESA)}</div>
        <div style="font-size:0.58rem;color:#555">R.I.F. ${escHtml(rifColegio())}${inst.direccion ? " · " + escHtml(inst.direccion) : ""}</div>
      </div>
      <div class="copia">${etiqueta}</div>
    </div>
    <div class="tit">Trabajador(a)</div>
    ${dato("Nombre", "<span style='font-size:0.8rem'>" + escHtml(t.nombre) + "</span>")}
    ${dato("Cédula", escHtml(t.cedula))}
    ${t.rif ? dato("R.I.F.", escHtml(t.rif)) : ""}
    ${dato("Cargo", escHtml(t.cargo))}
    ${dato("Fecha de ingreso", t.fechaIngreso ? escHtml(fechaCorta(t.fechaIngreso)) : "")}
    <div class="tit">Pago</div>
    ${dato("N° de recibo", numReciboNomina(mov))}
    ${dato("Período", escHtml(r.periodo) + (fp ? "<br/><span style='font-weight:400'>del " + escHtml(fechaCorta(fp.desde)) + " al " + escHtml(fechaCorta(fp.hasta)) + "</span>" : ""))}
    ${dato("Fecha de pago", escHtml(fechaCorta(mov.fecha)))}
    ${dato("Forma de pago", mov.moneda === "USD" ? "Efectivo (divisas)" : r.depositos.length ? "Transferencia a dos cuentas" : cuenta ? "Transferencia · " + escHtml(cuenta) : "Bolívares")}
    ${
      r.depositos.length && mov.moneda !== "USD"
        ? `<div class="tit">Depósitos</div>${r.depositos.map((d) => dato(escHtml(d.etq) + "<br/><span style='font-size:0.58rem'>" + escHtml(cuentaCorta(d.cuenta)) + "</span>", fmtBs(d.bs))).join("")}`
        : ""
    }
  </div><div class="der">
    <div class="tit" style="margin-top:0">Asignaciones</div>
    <table>${filasGrupo}
      <tr class="sub"><td>Total asignaciones</td><td class="n">${bsT(r.totalAsigBs)}</td></tr></table>
    ${
      r.deducciones.length
        ? `<div class="tit" style="color:#c0392b">Deducciones</div><table>${r.deducciones
            .map((d) => `<tr><td>${escHtml(d.concepto)}</td><td class="n">- ${bsL(d)}</td></tr>`)
            .join("")}<tr class="sub"><td>Total deducciones</td><td class="n">- ${bsT(r.totalDedBs)}</td></tr></table>`
        : ""
    }
    <div class="neto"><span style="font-size:0.62rem;font-weight:700;color:#003366;text-transform:uppercase">Neto pagado</span>
      <strong style="font-size:1rem">${netoBs != null ? fmtBs(netoBs) : "—"}</strong></div>
    ${netoBs != null ? `<div class="letras">Son: ${bolivaresEnLetras(netoBs)}</div>` : `<div class="letras" style="color:#c0392b">Falta la tasa BCV de esta fecha</div>`}
    <div class="decl">Recibí de ${escHtml(inst.nombre || EMPRESA)} la cantidad indicada como neto pagado, por los conceptos detallados en este recibo, correspondientes al período señalado (art. 106 de la Ley Orgánica del Trabajo, los Trabajadores y las Trabajadoras).</div>
    <div class="firmas">
      <div><div class="fline">Firma del trabajador(a) · C.I. ${escHtml(t.cedula) || "__________"}</div><div class="fline">Por el colegio (firma y sello)</div></div>
      <div class="huella">Huella</div>
    </div>
  </div>`;
}
