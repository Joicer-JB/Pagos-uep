// 📋 Sábana de notas (solo media general): todas las notas de una sección en una tabla, para el consejo de sección con
// los docentes (el boletín es para los representantes). Tres formas de verla:
// · Todo el año: por materia, 1er, 2do y 3er lapso y la definitiva; al final, el promedio del estudiante.
// · Un lapso: la nota de ese lapso en cada materia y el promedio del lapso.
// · Una materia: cada evaluación que puso el profesor (con su %), la nota de cada lapso y la definitiva.
// Al tocar el nombre de un estudiante se ve su detalle completo. El director cambia una nota tocándola (ajuste del
// consejo: queda la nota original, el motivo, quién y cuándo). Los cálculos están en servicios/calificaciones.js.

// El detalle por materia (cada evaluación del profesor) solo con las notas detalladas (NOTAS_DETALLADAS, config.js)
const vistasSabana = () => [
  ["anio", "Todo el año"],
  ...LAPSOS.map((l) => [l, l]),
  ...(NOTAS_DETALLADAS ? [["materia", "Detalle por materia"]] : []),
];

function gradosSabana() {
  const g = new Set(
    estudiantes
      .filter(activo)
      .map((e) => e.grado)
      .filter((x) => x && getNivel(x) === "media")
  );
  Object.keys(configMaterias || {}).forEach((x) => getNivel(x) === "media" && g.add(x));
  return [...g].filter(veGrado).sort(ordenGrados); // un docente, solo los años donde da clase
}
const seccionesSabana = (grado) =>
  [...new Set(estudiantes.filter((e) => activo(e) && e.grado === grado).map((e) => e.seccion || ""))].sort();
const estudiantesSabana = (grado, seccion) =>
  estudiantes
    .filter((e) => activo(e) && e.grado === grado && (!seccion || (e.seccion || "") === seccion))
    .sort(ordenNombre);
const puedeAjustarConsejo = () => rolUsuario === "director" && !soloLectura();
const promedioDeNotas = (lista) => {
  const v = lista.filter((x) => x !== null && x !== undefined);
  return v.length ? unDecimal(v.reduce((a, b) => a + b, 0) / v.length) : null;
};

// Lo que muestra la sábana, igual para la pantalla, la impresión y el Excel:
// {cabecera: [[{t, cs, rs}]], filas: [{est, celdas: [{v, ajuste, faltan, lapso, materia, tipo}]}], pie: [[...]]}
function datosSabana(grado, seccion, ver, materia) {
  const lista = estudiantesSabana(grado, seccion);
  const areas = getAreas(grado);
  const fijas = [
    { t: "N°", rs: 2 },
    { t: "Estudiante", rs: 2 },
    { t: "Cédula", rs: 2 },
  ];
  const nota = (info, m, lapso, tipo) => ({
    v: info.nota,
    ajuste: info.ajuste,
    calculada: info.calculada,
    faltan: info.faltan || 0,
    materia: m,
    lapso,
    tipo: tipo || "nota",
  });
  let cabecera, filas;
  if (ver === "materia") {
    const m = areas.includes(materia) ? materia : areas[0];
    const planes = LAPSOS.map((l) => planEvaluacion(grado, m, l));
    cabecera = [
      [...fijas, ...LAPSOS.map((l, i) => ({ t: l, cs: planes[i].length + 1 })), { t: "Definitiva", rs: 2 }],
      planes.flatMap((p) => [
        ...p.map((ev) => ({ t: ev.nombre + (Number(ev.peso) > 0 ? " " + ev.peso + "%" : "") })),
        { t: "Nota" },
      ]),
    ];
    filas = lista.map((est) => {
      const d = definitivaDe(est, m);
      return {
        est,
        celdas: [
          ...d.lapsos.flatMap((x, i) => [
            ...x.evaluaciones.map((ev) => ({ v: ev.nota, tipo: "eval" })),
            nota(x, m, LAPSOS[i], "lapso"),
          ]),
          nota(d, m, LAPSO_DEF, "def"),
        ],
      };
    });
  } else if (LAPSOS.includes(ver)) {
    cabecera = [
      [
        ...fijas.map((c) => ({ ...c, rs: 1 })),
        ...areas.map((m) => ({ t: m, sub: profesorDe(grado, m) })),
        { t: "Promedio del lapso", tipo: "prom" },
      ],
    ];
    filas = lista.map((est) => {
      const celdas = areas.map((m) => nota(notaLapsoDe(est, m, ver), m, ver));
      return { est, celdas: [...celdas, { v: promedioDeNotas(celdas.map((c) => c.v)), tipo: "prom" }] };
    });
  } else {
    cabecera = [
      [
        ...fijas,
        ...areas.map((m) => ({ t: m, sub: profesorDe(grado, m), cs: LAPSOS.length + 2 })),
        { t: "Promedio", rs: 2 },
      ],
      areas.flatMap(() => [...LAPSOS.map((l, i) => ({ t: i + 1 + "° L" })), { t: "Def." }, { t: "M" }]),
    ];
    // Def.: la que dan los 3 lapsos. M: la que fija el consejo al terminar el año (vacía si no la cambió). El
    // promedio cuenta la final (M si la hay).
    filas = lista.map((est) => ({
      est,
      celdas: [
        ...areas.flatMap((m) => {
          const d = definitivaDe(est, m);
          return [
            ...d.lapsos.map((x, i) => nota(x, m, LAPSOS[i])),
            // mientras falte algún lapso, la Def. es provisional (en cursiva)
            {
              v: d.calculada,
              faltanLapsos: d.calculada !== null && !d.completa,
              materia: m,
              lapso: LAPSO_DEF,
              tipo: "def",
            },
            {
              v: d.ajuste ? d.nota : null,
              ajuste: d.ajuste,
              calculada: d.calculada,
              materia: m,
              lapso: LAPSO_DEF,
              tipo: "mod",
            },
          ];
        }),
        { v: promedioEstudiante(est, areas), tipo: "prom" },
      ],
    }));
  }
  // Pie: promedio de cada columna y cuántos quedaron por debajo de 10 (en la columna M, solo las cambiadas: no cuenta)
  const tipos = filas.length ? filas[0].celdas.map((c) => c.tipo) : [];
  const col = (i) => filas.map((f) => f.celdas[i].v).filter((v) => v !== null);
  const pie = [
    {
      t: "Promedio de la sección",
      celdas: tipos.map((t, i) => (t === "mod" ? null : promedioDeNotas(col(i)))),
    },
    {
      t: "Reprobados (menos de 10)",
      celdas: tipos.map((t, i) => (t === "mod" ? null : col(i).filter((v) => v < 10).length)),
    },
  ];
  const mat = ver === "materia" ? (areas.includes(materia) ? materia : areas[0]) : "";
  return { cabecera, filas, pie, materia: mat, profesor: mat ? profesorDe(grado, mat) : "" };
}

// Ajustes del consejo de los estudiantes de la sábana (para la lista de abajo y el acta)
function ajustesSabana(grado, seccion) {
  const r = [];
  estudiantesSabana(grado, seccion).forEach((est) =>
    [...LAPSOS, LAPSO_DEF].forEach((l) => {
      const c = (notas[`${est.id}_${l}`] || {}).consejo || {};
      Object.entries(c).forEach(([m, a]) => a && r.push({ est, materia: m, lapso: l, a }));
    })
  );
  return r;
}

const tituloCelda = (c) =>
  c.ajuste
    ? `${c.tipo === "mod" ? "Modificada" : "Cambiada"} por el consejo (antes ${c.ajuste.original ?? "-"}): ${c.ajuste.motivo || ""}`
    : c.faltan
      ? `Faltan ${c.faltan} evaluación(es) por nota`
      : c.faltanLapsos
        ? "Provisional: faltan lapsos por nota"
        : "";
const textoNota = (v) => (v === null || v === undefined ? "-" : String(v).replace(".", ","));

// HTML de la tabla. enPantalla: con los toques (detalle del estudiante y ajuste del consejo). atributos: los de <table> (al imprimir, el ancho de la hoja)
function htmlTablaSabana(d, enPantalla, atributos = "") {
  const ajustar = enPantalla && puedeAjustarConsejo();
  const th = (c) =>
    `<th${c.cs > 1 ? ` colspan="${c.cs}"` : ""}${c.rs > 1 ? ` rowspan="${c.rs}"` : ""}>${escHtml(c.t)}${c.sub ? `<small class="sab-prof">${escHtml(c.sub)}</small>` : ""}</th>`;
  const td = (c) => {
    if (c.tipo === "eval")
      return `<td class="sab-eval${c.v !== null && c.v < 10 ? " sab-rep" : ""}">${textoNota(c.v)}</td>`;
    const clases = [
      "sab-n",
      c.tipo === "def" ? "sab-def" : "",
      c.tipo === "mod" ? "sab-mod" : "",
      c.tipo === "lapso" ? "sab-lapso" : "",
      c.tipo === "prom" ? "sab-prom" : "",
      c.v !== null && c.v < 10 ? "sab-rep" : "",
      c.ajuste ? "sab-aj" : "",
      c.faltan || c.faltanLapsos ? "sab-parcial" : "",
      ajustar && c.materia && c.lapso === LAPSO_DEF ? "sab-toca" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const t = tituloCelda(c);
    // El consejo cambia la nota final, al terminar los 3 lapsos: se toca la Def. o la M
    const clic =
      ajustar && c.materia && c.lapso === LAPSO_DEF
        ? ` onclick="abrirAjusteConsejo('${c.estId}','${escJs(c.materia)}','${c.lapso}')"`
        : "";
    const texto = c.tipo === "mod" && c.v === null ? "" : textoNota(c.v);
    return `<td class="${clases}"${t ? ` title="${escHtml(t)}"` : ""}${clic}>${texto}${c.ajuste && c.tipo !== "mod" ? "<sup>C</sup>" : ""}</td>`;
  };
  return `<table class="sab-tabla"${atributos}>
    <thead>${d.cabecera.map((fila) => `<tr>${fila.map(th).join("")}</tr>`).join("")}</thead>
    <tbody>${d.filas
      .map(
        (f, i) =>
          `<tr><td class="sab-num">${i + 1}</td><td class="sab-nombre">${
            enPantalla
              ? `<button class="sab-est" onclick="abrirModal({tipo:'sabana-estudiante',id:'${f.est.id}'})">${escHtml(f.est.nombre)}</button>`
              : escHtml(f.est.nombre)
          }</td><td class="sab-ced">${escHtml(f.est.cedula || "")}</td>${f.celdas.map((c) => td({ ...c, estId: f.est.id })).join("")}</tr>`
      )
      .join("")}</tbody>
    <tfoot>${d.pie
      .map(
        (p) =>
          `<tr><td colspan="3" class="sab-pie-t">${escHtml(p.t)}</td>${p.celdas.map((v) => `<td>${typeof v === "number" ? textoNota(v) : "-"}</td>`).join("")}</tr>`
      )
      .join("")}</tfoot>
  </table>`;
}
function htmlAjustesSabana(lista, enPantalla) {
  if (!lista.length) return "";
  return `<div class="section-title" style="margin-top:0.9rem">🏛️ Cambios del consejo (${lista.length})</div>
    <table class="sab-tabla sab-ajustes"><thead><tr><th>Estudiante</th><th>Materia</th><th>Nota</th><th>Antes</th><th>Ahora</th><th>Motivo</th><th>Acta</th><th>Quién y cuándo</th></tr></thead>
    <tbody>${lista
      .map(
        (
          x
        ) => `<tr${enPantalla && puedeAjustarConsejo() ? ` class="sab-toca" onclick="abrirAjusteConsejo('${x.est.id}','${escJs(x.materia)}','${x.lapso}')"` : ""}>
        <td style="text-align:left">${escHtml(x.est.nombre)}</td><td style="text-align:left">${escHtml(x.materia)}</td><td>${escHtml(x.lapso)}</td>
        <td>${textoNota(x.a.original)}</td><td><strong>${textoNota(notaNum(x.a.nota))}</strong></td>
        <td style="text-align:left">${escHtml(x.a.motivo || "")}</td><td>${escHtml(x.a.acta || "")}</td>
        <td>${escHtml(nombreUsuario(x.a.por))} · ${escHtml(fechaCorta(x.a.fecha || ""))}</td></tr>`
      )
      .join("")}</tbody></table>`;
}

// Área a revisar: cada materia con definitiva por debajo de 10 (la entera del boletín) y la nota de la revisión. La
// cargan el director o control de estudio; los demás solo la ven.
function revisionesSabana(grado, seccion) {
  const r = [];
  estudiantesSabana(grado, seccion).forEach((est) =>
    getAreas(grado).forEach((m) => {
      const def = notaEntera(definitivaDe(est, m).nota);
      if (def !== null && def < 10) r.push({ est, materia: m, def, rev: notaRevisionDe(est, m) });
    })
  );
  return r;
}
function htmlRevisionSabana(lista, enPantalla) {
  if (!lista.length) return "";
  const editar = enPantalla && puedeCargarRevision();
  return `<div class="section-title" style="margin-top:0.9rem">📝 Área a revisar (${lista.length})</div>
    ${editar ? `<div class="ayuda" style="margin-bottom:0.4rem">Escribe la nota que sacó en la revisión (1 a 20) y se guarda sola. Sale en el boletín junto a la definitiva.</div>` : ""}
    <table class="sab-tabla sab-revision"><thead><tr><th>Estudiante</th><th>Materia</th><th>Definitiva</th><th>Nota de revisión</th></tr></thead>
    <tbody>${lista
      .map(
        (
          x
        ) => `<tr><td style="text-align:left">${escHtml(x.est.nombre)}</td><td style="text-align:left">${escHtml(x.materia)}</td>
        <td class="sab-rep">${textoNota(x.def)}</td>
        <td>${
          editar
            ? `<input class="nota-input" type="number" min="1" max="20" step="0.1" style="width:70px" value="${x.rev === null ? "" : escHtml(x.rev)}" placeholder="-" onchange="cambiarNotaRevision(this,'${x.est.id}','${escJs(x.materia)}')"/>`
            : `<span class="${x.rev !== null && x.rev < 10 ? "sab-rep" : ""}">${textoNota(x.rev)}</span>`
        }</td></tr>`
      )
      .join("")}</tbody></table>`;
}
async function cambiarNotaRevision(el, estId, materia) {
  const est = estudiantes.find((e) => e.id === estId);
  if (!est || !puedeCargarRevision()) return;
  const txt = String(el.value).trim().replace(",", ".");
  const nota = txt === "" ? null : notaNum(txt);
  if (txt !== "" && (nota === null || nota < 1 || nota > 20)) {
    const antes = notaRevisionDe(est, materia);
    el.value = antes === null ? "" : antes;
    return mostrarToast("⚠️ La nota de revisión debe ser de 1 a 20");
  }
  try {
    await guardarNotaRevision(est, materia, nota === null ? null : unDecimal(nota));
    mostrarToast(nota === null ? "Nota de revisión borrada" : "✅ Nota de revisión guardada");
  } catch (e) {
    mostrarToast("No se pudo guardar: " + e.message);
  }
}

// ⭐ Empates: estudiantes de media general con el mismo promedio en el período (año o lapso), con al menos uno de esta
// sábana. El director o control de estudio destacan a quien va adelante en el puesto (por su conducta, por ejemplo).
function htmlEmpatesSabana(grado, seccion, ver) {
  const periodo = ver === "anio" ? "anio" : LAPSOS.includes(ver) ? ver : null;
  if (!periodo) return "";
  const grupos = empatesPeriodo(periodo, estudiantesSabana(grado, seccion));
  if (!grupos.length) return "";
  const editar = puedeDesempatar();
  return `<div class="section-title" style="margin-top:0.9rem">⭐ Empates en el puesto (${periodo === "anio" ? "año completo" : escHtml(periodo)})</div>
    <div class="ayuda" style="margin-bottom:0.4rem">Tienen el mismo promedio, así que comparten el puesto en el boletín y el cuadro de honor.${editar ? " Marca <strong>Destacar</strong> a quien deba quedar adelante (por su conducta, por ejemplo)." : ""} Cuentan los estudiantes de toda media general con todas sus notas del período.</div>
    <table class="sab-tabla sab-empates"><thead><tr><th>Promedio</th><th>Estudiante</th><th>Año</th><th>Destacar</th></tr></thead>
    <tbody>${grupos
      .map(({ promedio, ests }) =>
        ests
          .map(
            (
              { est, destacado },
              i
            ) => `<tr>${i === 0 ? `<td rowspan="${ests.length}"><strong>${textoNota(promedio)}</strong></td>` : ""}
          <td style="text-align:left">${escHtml(est.nombre)}</td><td>${escHtml(est.grado)} «${escHtml(seccionDe(est))}»</td>
          <td>${editar ? `<label style="cursor:pointer"><input type="checkbox" ${destacado ? "checked" : ""} onchange="cambiarDesempate(this,'${est.id}','${escJs(periodo)}')"/> ⭐</label>` : destacado ? "⭐" : ""}</td></tr>`
          )
          .join("")
      )
      .join("")}</tbody></table>`;
}
async function cambiarDesempate(el, estId, periodo) {
  const est = estudiantes.find((e) => e.id === estId);
  if (!est || !puedeDesempatar()) return;
  try {
    await guardarDesempate(est, periodo, el.checked);
    mostrarToast(el.checked ? "⭐ Destacado en el desempate" : "Desempate quitado");
  } catch (e) {
    el.checked = !el.checked;
    mostrarToast("No se pudo guardar: " + e.message);
  }
}

function renderSabana() {
  const grados = gradosSabana();
  if (!grados.length)
    return `<div class="card"><div class="empty-state">📋 La sábana es para media general y todavía no hay estudiantes de media general.</div></div>`;
  const grado = grados.includes(filtros.sabGrado) ? filtros.sabGrado : grados[0];
  const secciones = seccionesSabana(grado);
  const seccion = secciones.includes(filtros.sabSeccion) ? filtros.sabSeccion : "";
  const ver = vistasSabana().some(([k]) => k === filtros.sabVer) ? filtros.sabVer : "anio";
  const d = datosSabana(grado, seccion, ver, filtros.sabMateria);
  const ajustes = ajustesSabana(grado, seccion);
  const opcion = (v, t, sel) => `<option value="${escHtml(v)}" ${v === sel ? "selected" : ""}>${escHtml(t)}</option>`;
  return `<div class="card">
    <div class="card-title"><div class="card-bar"></div><h2>📋 Sábana de notas</h2>
      <div style="margin-left:auto;display:flex;gap:0.4rem;flex-wrap:wrap">
        <button class="btn btn-gray btn-sm" onclick="imprimirSabana()">🖨️ Imprimir</button>
        <button class="btn btn-gray btn-sm" onclick="exportarSabanaExcel()">📥 Excel</button>
      </div>
    </div>
    <div class="form-grid">
      <div class="field"><label class="field-label">Año</label>
        <select class="inp" id="sab-grado" onchange="filtros.sabGrado=this.value;filtros.sabSeccion='';renderTabContent()">${grados.map((g) => opcion(g, g, grado)).join("")}</select></div>
      ${secciones.length > 1 ? `<div class="field"><label class="field-label">Sección</label><select class="inp" id="sab-seccion" onchange="filtros.sabSeccion=this.value;renderTabContent()">${opcion("", "Todas", seccion)}${secciones.map((s) => opcion(s, s || "(sin sección)", seccion)).join("")}</select></div>` : ""}
      <div class="field"><label class="field-label">Ver</label>
        <select class="inp" id="sab-ver" onchange="filtros.sabVer=this.value;renderTabContent()">${vistasSabana()
          .map(([k, t]) => opcion(k, t, ver))
          .join("")}</select></div>
      ${
        ver === "materia"
          ? `<div class="field"><label class="field-label">Materia</label><select class="inp" id="sab-materia" onchange="filtros.sabMateria=this.value;renderTabContent()">${getAreas(
              grado
            )
              .map((m) => opcion(m, m, d.materia))
              .join(
                ""
              )}</select>${d.profesor ? `<div class="item-sub" style="margin-top:3px">👤 ${escHtml(d.profesor)}</div>` : ""}</div>`
          : ""
      }
    </div>
    <div class="ayuda" style="margin-top:0.5rem">Toca el nombre de un estudiante para ver todas sus evaluaciones.${puedeAjustarConsejo() ? " Al terminar los 3 lapsos, para cambiar la nota final por decisión del consejo, toca su <strong>Def.</strong> o su <strong>M</strong> (en «Todo el año»)." : ""} <span class="sab-rep">Rojo</span>: menos de 10 · <strong>M</strong>: nota modificada por el consejo · <em>cursiva</em>: faltan evaluaciones o lapsos (nota provisional).</div>
  </div>
  <div class="card" style="padding:0.6rem">
    ${d.filas.length ? `<div class="sabana-wrap">${htmlTablaSabana(d, true)}</div>` : `<div class="empty-state">No hay estudiantes activos en ${escHtml(grado)}.</div>`}
    ${htmlAjustesSabana(ajustes, true)}
    ${ver === "anio" ? htmlRevisionSabana(revisionesSabana(grado, seccion), true) : ""}
    ${htmlEmpatesSabana(grado, seccion, ver)}
  </div>`;
}

// ---- Detalle de un estudiante: cada evaluación de cada materia ----
function htmlDetalleEstudiante(est, enPantalla) {
  const ajustar = enPantalla && puedeAjustarConsejo();
  const areas = getAreas(est.grado);
  const toque = (m, l) =>
    ajustar ? ` class="sab-toca" onclick="abrirAjusteConsejo('${est.id}','${escJs(m)}','${l}',true)"` : "";
  const marca = (x) =>
    x.ajuste
      ? ` <span class="sab-aj-nota">Consejo · antes ${textoNota(x.ajuste.original)}${x.ajuste.motivo ? ": " + escHtml(x.ajuste.motivo) : ""}</span>`
      : "";
  return (
    areas
      .map((m) => {
        const d = definitivaDe(est, m);
        return `<div class="sab-detalle">
        <div class="sab-detalle-t"><strong>${escHtml(m)}</strong><span${toque(m, LAPSO_DEF)}>Definitiva: <strong class="${d.calculada !== null && d.calculada < 10 ? "sab-rep" : ""}">${textoNota(d.calculada)}</strong>${d.ajuste ? ` · M: <strong class="${d.nota !== null && d.nota < 10 ? "sab-rep" : ""}">${textoNota(d.nota)}</strong>` : ""}</span></div>
        ${d.ajuste ? `<div class="item-sub">${marca(d)}</div>` : ""}
        ${d.lapsos
          .map(
            (x, i) => `<div class="sab-detalle-l"><span class="sab-detalle-lapso">${LAPSOS[i]}</span>
            <span class="sab-detalle-evals">${(NOTAS_DETALLADAS && !x.directa ? x.evaluaciones : [])
              .map(
                (ev) =>
                  `<span class="sab-chip${ev.nota !== null && ev.nota < 10 ? " sab-rep" : ""}">${escHtml(ev.nombre)}${Number(ev.peso) > 0 ? " " + ev.peso + "%" : ""}: <strong>${textoNota(ev.nota)}</strong></span>`
              )
              .join("")}</span>
            <span>Nota: <strong class="${x.nota !== null && x.nota < 10 ? "sab-rep" : ""}">${textoNota(x.nota)}</strong>${x.ajuste ? "<sup>C</sup>" : ""}${marca(x)}</span></div>`
          )
          .join("")}
      </div>`;
      })
      .join("") +
    `<div class="sab-detalle-prom">Promedio: <strong>${textoNota(promedioEstudiante(est, areas))}</strong></div>`
  );
}
function renderModalSabanaEstudiante(m) {
  const est = estudiantes.find((e) => e.id === m.id);
  if (!est) return "";
  return `<div class="modal-bg" onclick="if(event.target.classList.contains('modal-bg'))cerrarModal()">
    <div class="modal" style="max-width:640px">
      <div class="modal-header"><div><h3>📋 ${escHtml(est.nombre)}</h3><p>${escHtml(est.grado || "")}${est.seccion ? " · Sección " + escHtml(est.seccion) : ""} · ${escHtml(est.cedula || "")}</p></div>
        <button class="modal-close-x" onclick="cerrarModal()">✕</button></div>
      <div class="modal-body">
        ${htmlDetalleEstudiante(est, true)}
        <div style="display:flex;gap:0.5rem;margin-top:0.8rem">
          <button class="btn btn-gray" style="flex:1" onclick="cerrarModal()">Cerrar</button>
          <button class="btn btn-primary" style="flex:1" onclick="imprimirDetalleEstudiante('${est.id}')">🖨️ Imprimir</button>
        </div>
      </div>
    </div></div>`;
}

// ---- Ajuste del consejo (solo el director) ----
function abrirAjusteConsejo(estId, materia, lapso, desdeDetalle) {
  if (!puedeAjustarConsejo()) return;
  abrirModal({
    tipo: "ajuste-consejo",
    estId,
    materia,
    lapso,
    volver: desdeDetalle ? { tipo: "sabana-estudiante", id: estId } : null,
  });
}
function volverDeAjuste() {
  const v = modalActual && modalActual.volver;
  if (v) abrirModal(v);
  else cerrarModal();
}
function renderModalAjusteConsejo(m) {
  const est = estudiantes.find((e) => e.id === m.estId);
  if (!est) return "";
  const info = m.lapso === LAPSO_DEF ? definitivaDe(est, m.materia) : notaLapsoDe(est, m.materia, m.lapso);
  const a = info.ajuste;
  return `<div class="modal-bg" onclick="if(event.target.classList.contains('modal-bg'))volverDeAjuste()">
    <div class="modal">
      <div class="modal-header"><div><h3>🏛️ Cambio por decisión del consejo</h3><p>${escHtml(est.nombre)} · ${escHtml(m.materia)} · ${m.lapso === LAPSO_DEF ? "Nota definitiva" : escHtml(m.lapso)}</p></div>
        <button class="modal-close-x" onclick="volverDeAjuste()">✕</button></div>
      <div class="modal-body">
        <div class="info-row"><span>Nota que dan las evaluaciones</span><strong>${textoNota(info.calculada)}</strong></div>
        ${
          a
            ? `<div class="info-row"><span>Nota del consejo</span><strong>${textoNota(notaNum(a.nota))}</strong></div>
        <div class="item-sub" style="margin:0.3rem 0">Cambiada por ${escHtml(nombreUsuario(a.por))} el ${escHtml(fechaCorta(a.fecha || ""))}${a.acta ? " · " + escHtml(a.acta) : ""}</div>
        ${a.original !== info.calculada ? `<div class="alert-item alert-info"><div>⚠️ Las notas del profesor cambiaron después del consejo: cuando se cambió era ${textoNota(a.original)} y ahora es ${textoNota(info.calculada)}.</div></div>` : ""}`
            : ""
        }
        <div class="field" style="margin-top:0.6rem"><label class="field-label">Nota nueva (0 a 20)</label>
          <input class="inp" type="number" min="0" max="20" step="0.1" id="aj-nota" value="${a ? escHtml(a.nota) : ""}" placeholder="${textoNota(info.calculada)}"/></div>
        <div class="field"><label class="field-label">Motivo (obligatorio)</label>
          <textarea class="inp" id="aj-motivo" rows="2" placeholder="Ej.: El consejo de sección consideró su desempeño y asistencia">${a ? escHtml(a.motivo || "") : ""}</textarea></div>
        <div class="field"><label class="field-label">Acta o fecha del consejo (opcional)</label>
          <input class="inp" id="aj-acta" value="${a ? escHtml(a.acta || "") : ""}" placeholder="Ej.: Acta N° 3 del 12/12/2026"/></div>
        <div id="aj-res"></div>
        <div style="display:flex;gap:0.5rem;margin-top:0.8rem;flex-wrap:wrap">
          <button class="btn btn-gray" style="flex:1" onclick="volverDeAjuste()">Cancelar</button>
          ${a ? `<button class="btn btn-danger" style="flex:1" onclick="quitarAjusteModal()">Quitar el cambio</button>` : ""}
          <button class="btn btn-primary" style="flex:2" onclick="guardarAjusteModal()">💾 Guardar</button>
        </div>
      </div>
    </div></div>`;
}
async function guardarAjusteModal() {
  const m = modalActual;
  const est = estudiantes.find((e) => e.id === m.estId);
  const txt = document.getElementById("aj-nota").value.trim().replace(",", ".");
  const nota = notaNum(txt);
  const motivo = document.getElementById("aj-motivo").value.trim();
  const acta = document.getElementById("aj-acta").value.trim();
  if (nota === null || nota < 0 || nota > 20) return mostrarError("aj-res", "Escribe una nota de 0 a 20");
  if (motivo.length < 3) return mostrarError("aj-res", "Escribe el motivo del cambio");
  try {
    await guardarAjusteConsejo(est, m.materia, m.lapso, unDecimal(nota), motivo, acta);
    volverDeAjuste();
    mostrarToast("✅ Nota cambiada por el consejo");
  } catch (e) {
    mostrarError("aj-res", "No se pudo guardar: " + e.message);
  }
}
async function quitarAjusteModal() {
  const m = modalActual;
  const est = estudiantes.find((e) => e.id === m.estId);
  if (!confirm("¿Quitar el cambio del consejo? Vuelve a contar la nota que dan las evaluaciones.")) return;
  try {
    await guardarAjusteConsejo(est, m.materia, m.lapso, null);
    volverDeAjuste();
    mostrarToast("Cambio del consejo quitado");
  } catch (e) {
    mostrarError("aj-res", "No se pudo quitar: " + e.message);
  }
}

// ---- Imprimir y Excel ----
function estadoSabana() {
  const grados = gradosSabana();
  const grado = grados.includes(filtros.sabGrado) ? filtros.sabGrado : grados[0];
  const seccion = seccionesSabana(grado).includes(filtros.sabSeccion) ? filtros.sabSeccion : "";
  const ver = vistasSabana().some(([k]) => k === filtros.sabVer) ? filtros.sabVer : "anio";
  return { grado, seccion, ver };
}
// Lo impreso usa el mismo diseño de la pantalla (azul del colegio, Def. y promedio resaltados, rojo debajo de 10) con
// el escudo y la franja amarilla, azul y roja arriba. La sábana va en UNA hoja oficio horizontal (21,6 × 33 cm), con la
// letra lo más grande que quepa a lo ancho (ver ajustarTablaAlAncho en js/utils/impresion.js). El detalle y el cuadro de honor, en carta.
const ESTILOS_SABANA_BASE = `*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:"Segoe UI",Arial,sans-serif;font-size:11px;color:#1c2333;padding:10px;margin:0;background:#fff}
  .enc{display:flex;align-items:center;gap:12px}
  .enc-escudo{width:64px;height:64px;object-fit:contain;flex-shrink:0}
  .enc-inst{flex:1}.enc-rep{font-size:8px;letter-spacing:.12em;text-transform:uppercase;color:#5b6577}
  .enc h1{font-family:Georgia,"Times New Roman",serif;font-size:19px;color:#003366;margin:2px 0}
  .enc p{margin:1px 0;color:#5b6577;font-size:10px}
  .enc-sello{flex-shrink:0;text-align:center;border-radius:10px;padding:6px 14px;background:linear-gradient(180deg,#003366,#00509e);color:#fff}
  .enc-sello strong{display:block;font-family:Georgia,serif;font-size:14px;color:#ffd700;letter-spacing:.04em}
  .enc-sello span{display:block;font-size:10px;margin-top:2px}.enc-sello em{display:block;font-style:normal;font-size:9px;opacity:.85}
  table{border-collapse:collapse;width:100%;margin-bottom:8px}
  th,td{border:1px solid #c9d3e3;padding:5px 3px;text-align:center;white-space:nowrap}
  th{background:#003366;color:#fff;font-weight:700}
  thead tr:nth-child(2) th{background:#00509e;font-size:.9em}
  th small.sab-prof{display:block;font-weight:400;font-size:.8em;opacity:.85}
  td.sab-nombre,td.sab-pie-t{text-align:left}td.sab-nombre{font-weight:600;color:#003366}
  .sab-num,.sab-ced{color:#6b7385}
  tbody tr:nth-child(even) td{background:#f7f9fd}
  tbody td.sab-def,tbody td.sab-prom{font-weight:800;background:#e8eefc}
  .sab-lapso{font-weight:700;background:#f7f9ff}.sab-eval{color:#555}
  .sab-rep{color:#c0392b!important;font-weight:700}.sab-parcial{font-style:italic;color:#888}
  tbody td.sab-aj{background:#fff8e1}tbody td.sab-mod{font-weight:800;color:#7a5c00;background:#fffdf5;border-left:2px solid #f0d77a}
  sup{font-size:.7em;color:#7a5c00;font-weight:800}
  tfoot td{font-weight:700;background:#eef2f9}
  .leyenda{font-size:9px;color:#5b6577;margin-bottom:6px}
  .section-title{font-weight:700;color:#003366;margin:10px 0 4px;font-size:12px}
  .sab-ajustes td,.sab-revision td{white-space:normal}
  .sab-detalle{border:1px solid #d9e2f1;border-radius:6px;padding:5px;margin-bottom:5px;break-inside:avoid}
  .sab-detalle-t{display:flex;justify-content:space-between}.sab-detalle-l{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:3px}
  .sab-detalle-lapso{font-weight:700;min-width:50px}.sab-chip{border:1px solid #ddd;border-radius:3px;padding:0 4px}
  .sab-aj-nota{color:#7a5c00}.sab-detalle-prom{text-align:right;font-size:12px;margin-top:6px}
  .firmas{display:flex;justify-content:space-around;margin-top:34px;break-inside:avoid}.firmas div{border-top:1px solid #333;width:190px;text-align:center;padding-top:3px;font-size:10px}
  .no-print{margin-bottom:8px;padding:6px 14px;background:#003366;color:#fff;border:none;border-radius:8px;cursor:pointer}
  @media print{.no-print{display:none}body{padding:0}}`;
// Márgenes a los lados: las impresoras del colegio no llegan a imprimir pegado al borde y cortaban la columna N° con
// 7 mm; a la izquierda se deja más porque es donde cortaban (las fotos de Joicer, 07/12/2026)
const MARGEN_IZQUIERDO_MM = 16,
  MARGEN_DERECHO_MM = 10;
const ESTILOS_SABANA =
  ESTILOS_SABANA_BASE +
  // Los nombres de las materias pasan a dos líneas en vez de ensanchar sus columnas; una fila no se parte entre hojas
  `thead tr:first-child th{white-space:normal;line-height:1.15}tr{break-inside:avoid}
  .sab-hoja th,.sab-hoja td{padding:2px 4px;line-height:1.15}.sab-hoja .firmas{margin-top:22px}.sab-hoja .leyenda{margin:3px 0 0}.sab-hoja table{margin-bottom:2px}.sab-hoja tfoot{display:table-row-group}
  /* N°, estudiante y cédula al ancho justo de su texto (completo): el espacio que sobra es para las notas */
  .sab-hoja td.sab-num,.sab-hoja td.sab-nombre,.sab-hoja td.sab-ced{width:1%}
  /* Todo el año (muchas columnas): las notas con menos relleno a los lados */
  .sab-anio th,.sab-anio td{padding:2px 1.5px}
  @page{size:330mm 216mm;margin:7mm ${MARGEN_DERECHO_MM}mm 7mm ${MARGEN_IZQUIERDO_MM}mm}`;
// La hoja oficio de aquí mide 21,6 × 33 cm: no es la «legal» de CSS (21,6 × 35,6 cm). Con «legal» el navegador armaba
// la página 2,6 cm más ancha que el papel y la impresora cortaba los lados; por eso va la medida exacta.
// Ancho útil de la hoja oficio horizontal: 33 cm menos los márgenes de los lados
const ANCHO_UTIL_OFICIO_MM = 330 - MARGEN_IZQUIERDO_MM - MARGEN_DERECHO_MM;
// Alto para la tabla en la hoja oficio horizontal: 21,6 cm menos los márgenes y el encabezado (escudo y franja)
const ALTO_TABLA_OFICIO_MM = 216 - 14 - 42;
const ALTO_FIRMAS_MM = 18; // la leyenda y las firmas, debajo de la tabla
// Letra más pequeña de la tabla impresa (px), para que las notas se sigan leyendo bien
const LETRA_MIN_SABANA = 9;
// …y la más grande (con secciones grandes se achica, sin bajar de la mínima, para que quepa en la hoja)
const LETRA_MAX_SABANA = 12;
const ESTILOS_CARTA = ESTILOS_SABANA_BASE + "@page{size:letter;margin:9mm}";
function encabezadoSabana(titulo, detalle) {
  const inst = configInst || {};
  return `<header class="enc">
    <img class="enc-escudo" src="data:image/png;base64,${LOGO}" alt="Escudo"/>
    <div class="enc-inst">
      <div class="enc-rep">República Bolivariana de Venezuela · Ministerio del Poder Popular para la Educación</div>
      <h1>${escHtml(inst.nombre || EMPRESA)}</h1>
      <p>${escHtml(inst.direccion || "Turumo - Caucagüita, Estado Miranda")} · Código del plantel ${escHtml(inst.codigo || "PD13831519")}</p>
    </div>
    <div class="enc-sello"><strong>${escHtml(titulo)}</strong><span>${detalle}</span><em>Año escolar ${escHtml(inst.anioEscolar || "")} · Impresa el ${fechaCorta(todayStr())}</em></div>
  </header>
  ${franjaBandera("8px 0 10px")}`;
}
// En papel, la columna M (la nota que cambió el consejo) de una materia sale solo si alguien la tiene: vacía no dice
// nada y quita espacio a las notas. Así todo el año cabe en una sola hoja con letra que se lee.
function sinColumnasMVacias(d) {
  const tipos = d.filas.length ? d.filas[0].celdas.map((c) => c.tipo) : [];
  const quitar = new Set(tipos.map((t, i) => (t === "mod" && d.filas.every((f) => f.celdas[i].v === null) ? i : -1)));
  quitar.delete(-1);
  if (!quitar.size || d.cabecera.length < 2) return d;
  const filtrar = (lista) => lista.filter((x, i) => !quitar.has(i));
  // Cada materia ocupa sus columnas seguidas en la 2.ª fila del título: se le resta la M si se quitó
  let col = 0;
  const fila0 = d.cabecera[0].map((c, j) => {
    if (j < 3 || !c.cs) return c;
    const desde = col;
    col += c.cs;
    let cs = 0;
    for (let i = desde; i < col; i++) if (!quitar.has(i)) cs++;
    return { ...c, cs };
  });
  return {
    ...d,
    cabecera: [fila0, filtrar(d.cabecera[1])],
    filas: d.filas.map((f) => ({ ...f, celdas: filtrar(f.celdas) })),
    pie: d.pie.map((p) => ({ ...p, celdas: filtrar(p.celdas) })),
  };
}
function imprimirSabana() {
  const { grado, seccion, ver } = estadoSabana();
  if (!grado) return;
  const d = datosSabana(grado, seccion, ver, filtros.sabMateria);
  const vista =
    ver === "materia"
      ? d.materia + (d.profesor ? " · Prof. " + d.profesor : "")
      : (vistasSabana().find(([k]) => k === ver) || [])[1];
  const detalle = `${escHtml(grado)}${seccion ? " · Sección " + escHtml(seccion) : ""} · ${escHtml(vista || "")}`;
  const ajustes = htmlAjustesSabana(ajustesSabana(grado, seccion), false),
    revision = ver === "anio" ? htmlRevisionSabana(revisionesSabana(grado, seccion), false) : "";
  const conAnexos = !!(ajustes + revision).trim(); // las firmas van al final, después de los cambios del consejo
  const alto = ALTO_TABLA_OFICIO_MM - (conAnexos ? 0 : ALTO_FIRMAS_MM);
  const w = abrirVentanaImpresion();
  w.document
    .write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Sábana ${escHtml(grado)}</title><style>${ESTILOS_SABANA}</style></head><body>
    <button class="no-print" onclick="window.print()">🖨️ Imprimir</button>
    <section class="sab-hoja${ver === "anio" ? " sab-anio" : ""}">
    ${encabezadoSabana("SÁBANA DE NOTAS", detalle)}
    ${htmlTablaSabana(sinColumnasMVacias(d), false, ` data-ancho-mm="${ANCHO_UTIL_OFICIO_MM}" data-letra-min="${LETRA_MIN_SABANA}" data-letra-max="${LETRA_MAX_SABANA}" data-alto-mm="${alto}"`)}
    <div class="leyenda">Def.: definitiva de los 3 lapsos · M: nota modificada por el consejo · Rojo: menos de 10 · cursiva: faltan evaluaciones o lapsos (nota provisional).</div>
    ${conAnexos ? "" : FIRMAS_SABANA}
    </section>
    ${conAnexos ? ajustes + revision + FIRMAS_SABANA : ""}
    ${SCRIPT_AJUSTAR_TABLAS}
  </body></html>`);
  w.document.close();
}
const FIRMAS_SABANA = `<div class="firmas"><div>Docente guía</div><div>Coordinación</div><div>Dirección</div></div>`;
function imprimirDetalleEstudiante(estId) {
  const est = estudiantes.find((e) => e.id === estId);
  if (!est) return;
  const w = abrirVentanaImpresion();
  w.document
    .write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Notas ${escHtml(est.nombre)}</title><style>${ESTILOS_CARTA}</style></head><body>
    <button class="no-print" onclick="window.print()">🖨️ Imprimir</button>
    ${encabezadoSabana("DETALLE DE EVALUACIONES", `${escHtml(est.nombre)} · ${escHtml(est.cedula || "")} · ${escHtml(est.grado || "")}${est.seccion ? " · Sección " + escHtml(est.seccion) : ""}`)}
    ${htmlDetalleEstudiante(est, false)}
  </body></html>`);
  w.document.close();
}
// Excel: las mismas filas y columnas de la pantalla (los títulos agrupados quedan combinados)
async function exportarSabanaExcel() {
  const { grado, seccion, ver } = estadoSabana();
  if (!grado) return;
  await cargarXLSX();
  const d = datosSabana(grado, seccion, ver, filtros.sabMateria);
  const filas = [],
    merges = [],
    ocupado = new Set();
  d.cabecera.forEach((fila, r) => {
    filas[r] = filas[r] || [];
    let c = 0;
    fila.forEach((x) => {
      while (ocupado.has(r + "," + c)) c++;
      const cs = x.cs || 1,
        rs = x.rs || 1;
      filas[r][c] = x.t;
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) ocupado.add(r + i + "," + (c + j));
      if (cs > 1 || rs > 1) merges.push({ s: { r, c }, e: { r: r + rs - 1, c: c + cs - 1 } });
      c += cs;
    });
  });
  for (let r = 0; r < filas.length; r++)
    for (let c = 0; c < filas[r].length; c++) if (filas[r][c] === undefined) filas[r][c] = "";
  d.filas.forEach((f, i) => filas.push([i + 1, f.est.nombre, f.est.cedula || "", ...f.celdas.map((x) => x.v)]));
  d.pie.forEach((p) => filas.push([p.t, "", "", ...p.celdas.map((v) => (typeof v === "number" ? v : null))]));
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!merges"] = merges;
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Sábana");
  const aj = ajustesSabana(grado, seccion);
  if (aj.length)
    XLSX.utils.book_append_sheet(
      libro,
      XLSX.utils.aoa_to_sheet([
        ["Estudiante", "Materia", "Nota", "Antes", "Ahora", "Motivo", "Acta", "Quién", "Fecha"],
        ...aj.map((x) => [
          x.est.nombre,
          x.materia,
          x.lapso,
          x.a.original ?? "",
          notaNum(x.a.nota),
          x.a.motivo || "",
          x.a.acta || "",
          nombreUsuario(x.a.por),
          x.a.fecha || "",
        ]),
      ]),
      "Cambios del consejo"
    );
  const nombre = ("sabana " + grado + (seccion ? " " + seccion : "") + " " + (ver === "materia" ? d.materia : ver))
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w-]+/g, "_");
  XLSX.writeFile(libro, nombre + ".xlsx");
}
