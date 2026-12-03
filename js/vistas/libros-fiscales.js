// Finanzas → 📚 Libros fiscales (plantilla del contador): libro de ventas y libro de compras del mes en Excel, la
// lista de proveedores y la factura del proveedor dentro del formulario de gasto. Ver servicios/libros-fiscales.js.

// ---- Proveedores (config/proveedores, solo el director)
async function cargarProveedores() {
  try {
    const s = await db.collection("config").doc("proveedores").get();
    proveedores = s.exists && Array.isArray(s.data().lista) ? s.data().lista : [];
  } catch (e) {
    console.error(e);
  }
}
async function guardarListaProveedores(lista) {
  await db.collection("config").doc("proveedores").set({ lista });
  proveedores = lista;
}
let provEditando = ""; // RIF del proveedor que se está editando en el modal
function renderModalProveedores() {
  const p = provEditando ? proveedorPorRif(provEditando) || {} : {};
  return `<div class="modal-bg"><div class="modal">
    <div class="modal-header"><div><h3>🏢 Proveedores</h3><p>Para el libro de compras · ${proveedores.length} registrado${proveedores.length === 1 ? "" : "s"}</p></div><button class="modal-close-x" onclick="cerrarModal()">✕</button></div>
    <div class="modal-body"><div class="form-grid">
      <div class="form-row">
        <div class="field"><label class="field-label">R.I.F. *</label><input class="inp" id="prov-rif" placeholder="J-12345678-9" value="${escHtml(p.rif || "")}" ${provEditando ? "readonly" : ""}/></div>
        <div class="field"><label class="field-label">Teléfono</label><input class="inp" id="prov-tel" value="${escHtml(p.telefono || "")}" placeholder="0414-1234567"/></div>
      </div>
      <div class="field"><label class="field-label">Nombre o razón social *</label><input class="inp" id="prov-nombre" value="${escHtml(p.nombre || "")}" placeholder="Como sale en la factura"/></div>
      <div class="field"><label class="field-label">Dirección</label><input class="inp" id="prov-dir" value="${escHtml(p.direccion || "")}" placeholder="Dirección fiscal"/></div>
      <div id="prov-err"></div>
      <div style="display:flex;gap:0.5rem">
        <button class="btn btn-primary btn-sm" style="flex:1" onclick="guardarProveedor()">${provEditando ? "💾 Guardar cambios" : "+ Agregar proveedor"}</button>
        ${provEditando ? `<button class="btn btn-gray btn-sm" onclick="provEditando='';render()">Cancelar</button>` : ""}
      </div>
      <div class="lista-proveedores">${
        proveedores
          .map(
            (
              x
            ) => `<div class="info-row"><span style="font-size:0.8rem"><strong>${escHtml(x.nombre)}</strong><br/><span style="color:#888">${escHtml(x.rif)}${x.telefono ? " · " + escHtml(x.telefono) : ""}</span></span>
          <span style="white-space:nowrap"><button class="btn btn-gray btn-sm" title="Editar" onclick="provEditando='${escJs(x.rif)}';render()">✏️</button>
          <button class="btn btn-danger btn-sm" title="Quitar" onclick="quitarProveedor('${escJs(x.rif)}')">🗑️</button></span></div>`
          )
          .join("") || `<p style="font-size:0.8rem;color:#aaa;text-align:center">Todavía no hay proveedores</p>`
      }</div>
    </div></div>
    <div class="modal-actions"><button class="btn btn-gray" style="flex:1" onclick="provEditando='';cerrarModal()">Cerrar</button></div>
  </div></div>`;
}
async function guardarProveedor() {
  const err = (m) => mostrarError("prov-err", m);
  const p = {
    rif: normalizarRif(document.getElementById("prov-rif").value),
    nombre: document.getElementById("prov-nombre").value.trim(),
    direccion: document.getElementById("prov-dir").value.trim(),
    telefono: document.getElementById("prov-tel").value.trim(),
  };
  if (!p.rif || !rifValido(p.rif)) return err("El RIF no es válido (ej: J-12345678-9)");
  if (!p.nombre) return err("Falta el nombre o razón social");
  if (!provEditando && proveedorPorRif(p.rif)) return err("Ya hay un proveedor con ese RIF");
  try {
    await guardarListaProveedores(listaConProveedor(proveedores, p));
    provEditando = "";
    mostrarToast("✅ Proveedor guardado");
    render();
  } catch (e) {
    err(e.message);
  }
}
async function quitarProveedor(rif) {
  const p = proveedorPorRif(rif);
  if (!p || !confirm("¿Quitar a " + p.nombre + " de la lista? Las facturas ya registradas no cambian.")) return;
  try {
    await guardarListaProveedores(proveedores.filter((x) => x.rif !== rif));
    render();
  } catch (e) {
    alert("Error: " + e.message);
  }
}

// ---- Factura del proveedor dentro de «Nuevo gasto»
const campoBs = (id, valor, oninput) =>
  `<div style="position:relative"><span style="position:absolute;left:0.8rem;top:50%;transform:translateY(-50%);color:#888;font-weight:700;font-size:0.8rem">Bs.</span><input class="inp" id="${id}" placeholder="0,00" inputmode="decimal" autocomplete="off" style="padding-left:2.6rem" value="${valor || ""}" oninput="fmtInput(this);${oninput || "calcFacturaForm()"}"/></div>`;
function htmlFacturaCompraForm() {
  return `<div class="factura-compra" style="border:1px solid #dbe4f0;border-radius:10px;padding:0.6rem 0.75rem">
    <label style="display:flex;gap:0.5rem;align-items:center;font-size:0.85rem;font-weight:700;color:#003366">
      <input type="checkbox" id="fc-on" onchange="document.getElementById('fc-campos').style.display=this.checked?'block':'none';calcFacturaForm()"/> 🧾 Tiene factura del proveedor (va al libro de compras)</label>
    <div id="fc-campos" style="display:none;margin-top:0.6rem"><div class="form-grid">
      <div class="field"><label class="field-label">Proveedor *</label>
        <select class="inp" id="fc-prov" onchange="selProveedorFactura()">
          <option value="">-- Elegir --</option>
          ${proveedores.map((p) => `<option value="${escHtml(p.rif)}">${escHtml(p.nombre)} · ${escHtml(p.rif)}</option>`).join("")}
          <option value="__nuevo">➕ Proveedor nuevo</option>
        </select></div>
      <div id="fc-prov-nuevo" style="display:none"><div class="form-grid">
        <div class="form-row">
          <div class="field"><label class="field-label">R.I.F. *</label><input class="inp" id="fc-rif" placeholder="J-12345678-9"/></div>
          <div class="field"><label class="field-label">Teléfono</label><input class="inp" id="fc-tel" placeholder="0414-1234567"/></div>
        </div>
        <div class="field"><label class="field-label">Nombre o razón social *</label><input class="inp" id="fc-nombre" placeholder="Como sale en la factura"/></div>
        <div class="field"><label class="field-label">Dirección</label><input class="inp" id="fc-dir" placeholder="Dirección fiscal"/></div>
      </div></div>
      <div class="form-row">
        <div class="field"><label class="field-label">Documento</label><select class="inp" id="fc-tipo" onchange="document.getElementById('fc-afectado-campo').style.display=this.value==='C'?'none':'block'">${Object.entries(
          TIPOS_DOC_COMPRA
        )
          .map(([k, l]) => `<option value="${k}">${l}</option>`)
          .join("")}</select></div>
        <div class="field"><label class="field-label">Fecha de la factura *</label><input class="inp" type="date" id="fc-fecha" max="${todayStr()}" value="${todayStr()}"/></div>
      </div>
      <div class="form-row">
        <div class="field"><label class="field-label">N° de factura *</label><input class="inp" id="fc-numero" autocomplete="off"/></div>
        <div class="field"><label class="field-label">N° de control *</label><input class="inp" id="fc-control" autocomplete="off" placeholder="00-000000"/></div>
      </div>
      <div class="field" id="fc-afectado-campo" style="display:none"><label class="field-label">Factura a la que corresponde la nota *</label><input class="inp" id="fc-afectado" autocomplete="off"/></div>
      <div class="form-row">
        <div class="field"><label class="field-label">Base imponible</label>${campoBs("fc-base", "", "calcFacturaForm(true)")}</div>
        <div class="field"><label class="field-label">Alícuota IVA</label><select class="inp" id="fc-alic" onchange="calcFacturaForm(true)">${ALICUOTAS_IVA.map((a) => `<option value="${a}">${a} %${a === 16 ? " (general)" : " (reducida)"}</option>`).join("")}</select></div>
      </div>
      <div class="form-row">
        <div class="field"><label class="field-label">IVA <span style="font-weight:400;color:#888">(como dice la factura)</span></label>${campoBs("fc-iva", "", "fcIvaEditado=true;calcFacturaForm()")}</div>
        <div class="field"><label class="field-label">Monto exento</label>${campoBs("fc-exento")}</div>
      </div>
      <label style="display:flex;gap:0.5rem;align-items:center;font-size:0.8rem"><input type="checkbox" id="fc-igtf-on" onchange="calcFacturaForm(true)"/> Se pagó en divisas: IGTF ${TASA_IGTF} %</label>
      <div class="field" id="fc-igtf-campo" style="display:none"><label class="field-label">IGTF</label>${campoBs("fc-igtf")}</div>
      <div id="fc-total" style="background:#f0f4ff;border-radius:8px;padding:0.5rem 0.7rem;font-size:0.8rem;color:#003366"></div>
      <div id="fc-aviso"></div>
    </div></div>
  </div>`;
}
let fcIvaEditado = false; // si el IVA se escribió a mano, ya no se calcula solo
function selProveedorFactura() {
  const v = (document.getElementById("fc-prov") || {}).value;
  const box = document.getElementById("fc-prov-nuevo");
  if (box) box.style.display = v === "__nuevo" ? "block" : "none";
}
// Lee la factura del formulario: null si no está marcada «Tiene factura»
function leerFacturaForm() {
  const on = document.getElementById("fc-on");
  if (!on || !on.checked) return null;
  const val = (id) => ((document.getElementById(id) || {}).value || "").trim();
  const monto = (id) => r2(parseFmt(val(id) || "0"));
  const sel = val("fc-prov");
  const nuevo = sel === "__nuevo";
  const p = nuevo
    ? { rif: normalizarRif(val("fc-rif")), nombre: val("fc-nombre"), direccion: val("fc-dir"), telefono: val("fc-tel") }
    : proveedorPorRif(sel) || { rif: "", nombre: "" };
  const tipo = val("fc-tipo") || "C";
  const factura = {
    tipo,
    fecha: val("fc-fecha"),
    numero: val("fc-numero"),
    control: val("fc-control"),
    rif: p.rif,
    proveedor: p.nombre,
    exento: monto("fc-exento"),
    base: monto("fc-base"),
    alicuota: Number(val("fc-alic")) || 16,
    iva: monto("fc-iva"),
    igtf: (document.getElementById("fc-igtf-on") || {}).checked ? monto("fc-igtf") : 0,
  };
  if (tipo !== "C") factura.afectado = val("fc-afectado");
  return { factura, proveedorNuevo: nuevo ? p : null };
}
// Calcula el IVA (si no se escribió a mano), el IGTF y el total de la factura
function calcFacturaForm(recalcular) {
  const on = document.getElementById("fc-on");
  if (!on || !on.checked) return;
  const base = r2(parseFmt((document.getElementById("fc-base") || {}).value || "0")),
    alic = Number((document.getElementById("fc-alic") || {}).value) || 16;
  const ivaEl = document.getElementById("fc-iva");
  if (ivaEl && recalcular && !fcIvaEditado) ivaEl.value = base > 0 ? fmtNumero(r2((base * alic) / 100)) : "";
  const igtfOn = (document.getElementById("fc-igtf-on") || {}).checked;
  const igtfCampo = document.getElementById("fc-igtf-campo");
  if (igtfCampo) igtfCampo.style.display = igtfOn ? "block" : "none";
  const x = (leerFacturaForm() || {}).factura || {};
  const c = calcFacturaCompra({ ...x, igtf: 0 });
  const igtfEl = document.getElementById("fc-igtf");
  if (igtfOn && igtfEl && recalcular) igtfEl.value = c.igtfCalculado > 0 ? fmtNumero(c.igtfCalculado) : "";
  const tot = calcFacturaCompra(x);
  const box = document.getElementById("fc-total");
  if (box)
    box.innerHTML = `Total de la factura: <strong>${fmtBs(tot.total)}</strong>${tot.igtf > 0 ? ` · con IGTF: <strong>${fmtBs(tot.totalIgtf)}</strong>` : ""}`;
  const aviso = document.getElementById("fc-aviso");
  if (aviso) {
    const a = avisoFacturaCompra(x);
    aviso.innerHTML = a ? `<div class="alert-item alert-mora" style="font-size:0.75rem">⚠️ ${escHtml(a)}</div>` : "";
  }
}
// «1.234,56» sin símbolo (para llenar campos)
const fmtNumero = (n) => fmtBs(n).replace(/^Bs\.\s*/, "");

// Lo que sale en «Ver gasto»
function htmlFacturaDeGasto(f) {
  const x = f && f.factura;
  if (!x) return "";
  const c = calcFacturaCompra(x);
  const fila = (l, v) =>
    `<div class="info-row"><span style="color:#888;font-size:0.8rem">${l}</span><span style="font-weight:600;font-size:0.82rem">${v}</span></div>`;
  return `<div class="factura-gasto" style="margin-top:0.85rem;border:1px solid #dbe4f0;border-radius:10px;padding:0.5rem 0.75rem">
    <div style="font-size:0.72rem;font-weight:700;color:#003366;text-transform:uppercase;letter-spacing:1px">🧾 ${escHtml(TIPOS_DOC_COMPRA[x.tipo] || "Factura")} (libro de compras)</div>
    ${fila("Proveedor", escHtml(x.proveedor) + " · " + escHtml(x.rif))}
    ${fila("N° / control", escHtml(x.numero) + " · " + escHtml(x.control))}
    ${x.afectado ? fila("Factura afectada", escHtml(x.afectado)) : ""}
    ${fila("Fecha de la factura", escHtml(fechaCorta(x.fecha)))}
    ${c.base > 0 ? fila("Base imponible (" + escHtml(String(x.alicuota)) + " %)", fmtBs(c.base)) + fila("IVA", fmtBs(c.iva)) : ""}
    ${c.exento > 0 ? fila("Exento", fmtBs(c.exento)) : ""}
    ${c.igtf > 0 ? fila("IGTF", fmtBs(c.igtf)) : ""}
    ${fila("Total de la factura", "<strong>" + fmtBs(c.totalIgtf) + "</strong>")}
  </div>`;
}

// ---- Pestaña 📚 Libros fiscales (mes elegido arriba)
function renderLibrosFiscales(anio, mesPad) {
  const desde = anio + "-" + mesPad + "-01",
    hasta = anio + "-" + mesPad + "-31",
    nombre = MESES[Number(mesPad) - 1] + " " + anio;
  const V = libroVentasFiscal(desde, hasta),
    C = libroComprasFiscal(desde, hasta);
  const gastosSinFactura = finanzas.filter(
    (f) =>
      f.tipo === "gasto" &&
      !f.factura &&
      f.fecha >= desde &&
      f.fecha <= hasta &&
      f.categoria !== "Nómina" &&
      f.categoria !== CATEGORIA_PRESTAMOS
  ).length;
  const avisos = [
    !configInst.rif ? `Falta el RIF en Configuración → Institución: se usa ${RIF_COLEGIO}.` : "",
    V.sinTasa ? `${V.sinTasa} recibo(s) sin tasa BCV: van en el libro con monto 0 y una nota.` : "",
    V.sinRepresentante ? `${V.sinRepresentante} recibo(s) sin representante en la ficha del estudiante.` : "",
    V.revisarIva ? `${V.revisarIva} recibo(s) de uniformes: el contador debe decir si llevan IVA.` : "",
    gastosSinFactura ? `${gastosSinFactura} gasto(s) del mes sin factura anotada (no van al libro de compras).` : "",
  ].filter(Boolean);
  return `
  <div class="card libros-fiscales" style="padding:0.75rem 0.9rem">
    <div style="font-size:0.85rem;font-weight:700;color:#003366">📚 Libros fiscales · ${escHtml(nombre)}</div>
    <div style="font-size:0.72rem;color:#888;margin:0.2rem 0 0.5rem">Con la plantilla del contador, en bolívares. R.I.F. ${escHtml(rifColegio())}.</div>
    <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
      <button class="btn btn-success btn-sm" onclick="exportarLibroVentasFiscal('${anio}','${mesPad}')">📥 Libro de ventas</button>
      <button class="btn btn-success btn-sm" onclick="exportarLibroComprasFiscal('${anio}','${mesPad}')">📥 Libro de compras</button>
      <button class="btn btn-gray btn-sm" onclick="provEditando='';abrirModal({tipo:'proveedores'})">🏢 Proveedores (${proveedores.length})</button>
    </div>
  </div>
  <div class="stats-grid">
    <div class="stat-card green"><div class="stat-val">${fmtBs(V.totalExento)}</div><div class="stat-label">Ventas exentas · ${V.filas.length} recibo(s)</div></div>
    <div class="stat-card red"><div class="stat-val">${fmtBs(C.tot.totalFactura)}</div><div class="stat-label">Compras · ${C.filas.length} factura(s)</div></div>
    <div class="stat-card"><div class="stat-val">${fmtBs(r2(C.tot.baseGeneral + C.tot.baseReducida))}</div><div class="stat-label">Base imponible de compras</div></div>
    <div class="stat-card blue"><div class="stat-val">${fmtBs(r2(C.tot.ivaGeneral + C.tot.ivaReducida))}</div><div class="stat-label">IVA de compras</div></div>
  </div>
  ${avisos.length ? `<div class="card" style="padding:0.6rem 0.9rem">${avisos.map((a) => `<div style="font-size:0.75rem;color:#b8860b;margin:2px 0">⚠️ ${escHtml(a)}</div>`).join("")}</div>` : ""}
  <div class="card" style="padding:0.5rem">
    <div class="card-title"><div class="card-bar"></div><h2>Facturas de compra del mes</h2></div>
    <div style="font-size:0.72rem;color:#888;margin:-0.3rem 0 0.4rem 0.3rem">Se anotan al registrar el gasto (📉 + Gasto → «Tiene factura del proveedor»).</div>
    <div style="overflow-x:auto"><table class="libro-compras-tabla" style="width:100%;border-collapse:collapse;font-size:0.72rem;min-width:560px">
      <tr style="text-align:left;color:#555;border-bottom:1.5px solid #003366"><th>Fecha</th><th>Proveedor</th><th>Factura</th><th>Control</th><th style="text-align:right">Base</th><th style="text-align:right">IVA</th><th style="text-align:right">Total</th></tr>
      ${
        C.filas
          .map(
            (r) =>
              `<tr style="border-bottom:1px dashed #e2e8f0"><td>${escHtml(fechaCorta(r.fecha))}</td><td>${escHtml(r.proveedor)}<div style="color:#999">${escHtml(r.rif)}</div></td><td>${r.tipo !== "C" ? escHtml(r.tipo) + " " : ""}${escHtml(r.numero)}</td><td>${escHtml(r.control)}</td><td style="text-align:right">${fmtBs(r2(r.baseGeneral + r.baseReducida))}</td><td style="text-align:right">${fmtBs(r2(r.ivaGeneral + r.ivaReducida))}</td><td style="text-align:right;font-weight:700">${fmtBs(r.totalIgtf)}</td></tr>`
          )
          .join("") ||
        `<tr><td colspan="7" style="text-align:center;color:#aaa;padding:1rem">Sin facturas de compra en ${escHtml(nombre)}</td></tr>`
      }
    </table></div>
  </div>`;
}
// Encabezado común de los dos libros (como en la plantilla)
const encabezadoLibroFiscal = (titulo, nombreMes) => [
  [titulo],
  [(configInst.nombre || EMPRESA).toUpperCase()],
  ["R.I.F.: " + rifColegio()],
  ["Período: " + nombreMes],
  [],
];
async function exportarLibroVentasFiscal(anio, mesPad) {
  await cargarXLSX();
  const nombre = MESES[Number(mesPad) - 1] + " " + anio;
  const V = libroVentasFiscal(anio + "-" + mesPad + "-01", anio + "-" + mesPad + "-31");
  const filas = [
    ...encabezadoLibroFiscal("LIBRO DE VENTAS", nombre),
    [
      "Nº Operación",
      "Fecha Documento",
      "MES",
      "N° R.I.F. / C.I.",
      "Nombre o Razón Social",
      "Número de Documento (recibo)",
      "Número Planilla de Exportación",
      "Talonario",
      "Número de Control",
      "Número Nota de Débito",
      "Número Nota de Crédito",
      "Tipo de Transacción",
      "Número Documento Afectado",
      "Fecha Comprobante Retención",
      "Número Comprobante Retención",
      "Total Ventas Con IVA",
      "Ventas Exentas",
      "Ventas Exoneradas / No Sujetas",
      "Base Imponible",
      "% ALICUOTA",
      "Impuesto IVA",
      "Exportaciones",
      "IVA Retenido (por el Comprador)",
      "Estudiante(s)",
      "Concepto",
      "Observación",
    ],
    ...V.filas.map((r) => [
      r.n,
      fechaCorta(r.fecha),
      r.mes,
      r.rif,
      r.nombre || "SIN REPRESENTANTE",
      r.documento,
      "",
      "",
      "",
      "",
      "",
      "VENTA",
      "",
      "",
      "",
      r.total,
      r.exento,
      0,
      0,
      "",
      0,
      0,
      0,
      r.estudiantes,
      r.concepto,
      r.obs,
    ]),
    [
      "Totales:",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      V.totalExento,
      V.totalExento,
      0,
      0,
      "",
      0,
      0,
      0,
    ],
    [],
    ["Resumen del Período", "", "", "", "", "Base Imponibles", "Débito Fiscal"],
    ...V.resumen.map(([l, b, d]) => [l, "", "", "", "", b, d]),
    [],
    [
      "Nota: todos los cobros van como ventas exentas (servicio educativo). Mientras no haya factura digital, el número de documento es el del recibo de la plataforma.",
    ],
  ];
  const wb = XLSX.utils.book_new();
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!cols"] = [8, 11, 5, 14, 30, 14, 10, 9, 11, 9, 9, 9, 10, 10, 10, 14, 14, 10, 12, 7, 11, 9, 11, 28, 30, 34].map(
    (wch) => ({ wch })
  );
  XLSX.utils.book_append_sheet(wb, hoja, "VENTA");
  XLSX.writeFile(wb, "libro_ventas_" + anio + "-" + mesPad + ".xlsx");
}
async function exportarLibroComprasFiscal(anio, mesPad) {
  await cargarXLSX();
  const nombre = MESES[Number(mesPad) - 1] + " " + anio;
  const C = libroComprasFiscal(anio + "-" + mesPad + "-01", anio + "-" + mesPad + "-31");
  const t = C.tot;
  const filas = [
    ...encabezadoLibroFiscal("LIBRO DE COMPRAS", nombre),
    [
      "Nº Operación",
      "FECHA",
      "MES",
      "N° R.I.F.",
      "Nombre o Razón Social",
      "Número de Documento",
      "Número de Control",
      "Tipo de Transacción",
      "Número Documento Afectado",
      "Total Compras con IVA",
      "Total Compras (FACTURA)",
      "Compras Sin Derecho a Crédito",
      "Compras Exentas",
      "Compras Exoneradas",
      "Base Imponible Alicuota General",
      "Base Imponible Alicuota Reducida",
      "% ALICUOTA",
      "Impuesto IVA Alicuota General",
      "Impuesto IVA Alicuota Reducida",
      "PORCENTAJE DE RETENCION",
      "IVA Retenido (al Vendedor)",
      "IGTF",
      "TOTAL DE COMPRA CON IGTF",
      "Descripción del gasto",
    ],
    ...C.filas.map((r) => [
      r.n,
      fechaCorta(r.fecha),
      r.mes,
      r.rif,
      r.proveedor,
      r.numero,
      r.control,
      r.tipo,
      r.afectado,
      r.gravado,
      r.totalFactura,
      r.sinCredito,
      r.exento,
      r.exonerado,
      r.baseGeneral,
      r.baseReducida,
      r.alicuota,
      r.ivaGeneral,
      r.ivaReducida,
      "",
      0,
      r.igtf,
      r.totalIgtf,
      r.descripcion,
    ]),
    [
      "Totales:",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      t.gravado,
      t.totalFactura,
      t.sinCredito,
      t.exento,
      t.exonerado,
      t.baseGeneral,
      t.baseReducida,
      "",
      t.ivaGeneral,
      t.ivaReducida,
      "",
      0,
      t.igtf,
      t.totalIgtf,
    ],
    [],
    ["Créditos Fiscales en Bolívar", "", "", "", "", "", "", "", "", "Base Imponible", "Crédito Fiscal"],
    ...C.resumen.map(([l, b, c]) => [l, "", "", "", "", "", "", "", "", b, c]),
    ["Total Iva Retenido al Vendedor", "", "", "", "", "", "", "", "", "", 0],
  ];
  const wb = XLSX.utils.book_new();
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!cols"] = [8, 11, 5, 14, 30, 12, 12, 8, 12, 14, 14, 12, 12, 12, 14, 14, 7, 14, 14, 10, 12, 10, 14, 30].map(
    (wch) => ({ wch })
  );
  XLSX.utils.book_append_sheet(wb, hoja, "COMPRA");
  // Hoja de proveedores, como la PLANTILLA DE PROVEEDORES del contador
  const usados = [...new Set(C.filas.map((r) => r.rif))];
  const lista = [
    ["NRO.", "R.I.F.", "NOMBRE O RAZON SOCIAL", "DIRECCION", "TELEFONOS"],
    ...proveedores
      .filter((p) => usados.includes(p.rif))
      .map((p, i) => [i + 1, p.rif, p.nombre, p.direccion || "", p.telefono || ""]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lista), "PROVEEDORES");
  XLSX.writeFile(wb, "libro_compras_" + anio + "-" + mesPad + ".xlsx");
}
