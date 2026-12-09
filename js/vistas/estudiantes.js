// Pestaña Estudiantes: lista, ficha, registro y edición, unificación de grados y constancia de estudio.

// Datos que conviene completar (los estudiantes importados pueden llegar con alguno vacío)
function datosFaltantes(e) {
  const f = [];
  if (!e.cedula) f.push("cédula");
  if (!e.fechaNac) f.push("fecha de nacimiento");
  if (!e.acudiente) f.push("representante");
  if (!normalizarTelVE(e.telefonoAcudiente) && !normalizarTelVE(e.telefono)) f.push("teléfono");
  return f;
}
// Estudiantes cuyo grado está escrito de otra forma (ej: «Preescolar I» en vez de «Nivel I»): se pueden unificar con un clic
function gradosPorCorregir() {
  return estudiantes
    .filter((e) => e.grado && gradoCanon(e.grado) && gradoCanon(e.grado) !== e.grado)
    .map((e) => ({ id: e.id, de: e.grado, a: gradoCanon(e.grado) }));
}
function htmlAvisoGrados() {
  if (rolUsuario === "docente" || soloLectura()) return "";
  const c = gradosPorCorregir();
  if (!c.length) return "";
  const g = new Map();
  c.forEach((x) => {
    const k = x.de + " → " + x.a;
    g.set(k, (g.get(k) || 0) + 1);
  });
  return `<div class="alert-item alert-mora" style="display:block;margin-bottom:0.75rem">
    <div style="font-weight:700">🧹 ${c.length} estudiante${c.length === 1 ? "" : "s"} con el grado escrito de otra forma</div>
    <div style="font-size:0.76rem;margin:3px 0 6px">${[...g].map(([k, n]) => escHtml(k) + " (" + n + ")").join(" · ")}</div>
    <button class="btn btn-primary btn-sm" onclick="unificarGrados()">Unificar grados</button></div>`;
}
async function unificarGrados() {
  if (soloLectura()) {
    alert("Estás viendo un año anterior (solo lectura).");
    return;
  }
  const c = gradosPorCorregir();
  if (!c.length) {
    alert("Todos los grados ya están unificados");
    return;
  }
  const g = new Map();
  c.forEach((x) => {
    const k = x.de + " → " + x.a;
    g.set(k, (g.get(k) || 0) + 1);
  });
  if (
    !confirm(
      "Se corregirá el nombre del grado de " +
        c.length +
        " estudiantes:\n\n" +
        [...g].map(([k, n]) => "• " + k + " (" + n + ")").join("\n") +
        "\n\n¿Continuar?"
    )
  )
    return;
  try {
    for (let i = 0; i < c.length; i += 400) {
      const b = db.batch(),
        t = c.slice(i, i + 400);
      t.forEach((x) => b.update(db.collection("estudiantes").doc(x.id), { grado: x.a }));
      await b.commit();
      t.forEach((x) => {
        const k = estudiantes.findIndex((e) => e.id === x.id);
        if (k >= 0) estudiantes[k] = { ...estudiantes[k], grado: x.a };
      });
    }
    filtros.gradoEst = "";
    renderTabContent();
  } catch (e) {
    alert("No se pudo unificar: " + e.message);
    renderTabContent();
  }
}
// Matrícula por grado, para compararla con la oficial: inscritos (por sexo), retirados y graduados de cada grado
function matriculaPorGrado(lista) {
  const filas = new Map();
  lista.forEach((e) => {
    const g = e.grado || "(sin grado)";
    const f = filas.get(g) || { grado: g, inscritos: 0, F: 0, M: 0, sinSexo: 0, retirados: 0, graduados: 0 };
    if (e.graduado) f.graduados++;
    else if (e.estado === "retirado") f.retirados++;
    else {
      f.inscritos++;
      if (e.sexo === "F" || e.sexo === "M") f[e.sexo]++;
      else f.sinSexo++;
    }
    filas.set(g, f);
  });
  const orden = [...filas.values()].sort((a, b) => ordenGrados(a.grado, b.grado));
  const total = { grado: "Total", inscritos: 0, F: 0, M: 0, sinSexo: 0, retirados: 0, graduados: 0 };
  orden.forEach((f) => Object.keys(total).forEach((k) => k !== "grado" && (total[k] += f[k])));
  return { filas: orden, total };
}
function htmlMatriculaGrado() {
  const { filas, total } = matriculaPorGrado(estudiantes);
  if (!filas.length) return "";
  const fila = (f, pie) =>
    `<tr${pie ? ' style="font-weight:800;background:#f0f4ff"' : ""}><td style="text-align:left">${escHtml(f.grado)}</td><td><strong>${f.inscritos}</strong></td><td>${f.F}</td><td>${f.M}</td><td>${f.sinSexo || ""}</td><td>${f.retirados || ""}</td><td>${f.graduados || ""}</td></tr>`;
  return `<details class="card matricula-grado" style="padding:0.7rem 0.85rem;margin-bottom:0.75rem">
    <summary style="cursor:pointer;font-weight:700;color:#003366">📊 Matrícula por grado · ${total.inscritos} inscritos${total.retirados ? " · " + total.retirados + " retirados" : ""}${total.graduados ? " · " + total.graduados + " graduados" : ""}</summary>
    <div style="overflow-x:auto;margin-top:0.5rem"><table class="sab-tabla" style="width:100%">
      <thead><tr><th style="text-align:left">Grado</th><th>Inscritos</th><th>Niñas</th><th>Niños</th><th>Sin sexo</th><th>Retirados</th><th>Graduados</th></tr></thead>
      <tbody>${filas.map((f) => fila(f)).join("")}</tbody>
      <tfoot>${fila(total, true)}</tfoot>
    </table></div>
    <div class="ayuda" style="margin-top:0.4rem">Inscritos: los de este año (sin retirados ni graduados). Es la cifra que debe coincidir con la matrícula oficial.</div>
  </details>`;
}
const NOMBRE_ESTADO_EST = {
  activos: "activos",
  retirado: "retirados",
  graduado: "graduados",
  todos: "todos",
  mora: "en mora",
  alsaldo: "al saldo",
};
const enMoraEst = (e) => enMora(e);
const deudaEst = (e) => deudaDe(e);
function renderEstudiantes() {
  // Control de estudio: sin nada financiero (ni mora, ni deuda, ni mensualidad)
  const ctrl = esControlEstudio();
  const enMora = ctrl ? () => false : enMoraEst;
  const deudaDe = ctrl ? () => 0 : deudaEst;
  const mora = estudiantes.filter(enMora);
  const activos = estudiantes.filter(activo);
  // Control de estudio ve por defecto solo los activos (sin retirados ni graduados)
  const estadoSel = filtros.estado || (ctrl ? "activos" : "");
  let filtrados = estudiantes
    .filter((e) => {
      const mB =
        !filtros.busq ||
        e.nombre.toLowerCase().includes(filtros.busq.toLowerCase()) ||
        (e.cedula || "").includes(filtros.busq);
      const mE =
        estadoSel === "todos"
          ? true
          : estadoSel === "activos"
            ? activo(e)
            : estadoSel === "graduado"
              ? !!e.graduado
              : estadoSel === "retirado"
                ? e.estado === "retirado"
                : estadoSel === "mora"
                  ? enMora(e)
                  : estadoSel === "alsaldo"
                    ? activo(e) && !enMora(e)
                    : !e.graduado || enMora(e); // sin filtro: los graduados sin deuda no aparecen
      const mA = !filtros.anioEst || e.anioEscolar === filtros.anioEst;
      const mG = !filtros.gradoEst || e.grado === filtros.gradoEst;
      return mB && mE && mA && mG;
    })
    .sort(ordenNombre); // en orden alfabético
  return `
  <div class="stats-grid">
    <div class="stat-card"><div class="stat-val">${activos.length}</div><div class="stat-label">🎒 Inscritos</div></div>
    ${
      ctrl
        ? `<div class="stat-card gold"><div class="stat-val">${estudiantes.filter((e) => e.estado === "retirado").length}</div><div class="stat-label">🚪 Retirados</div></div>`
        : `<div class="stat-card green"><div class="stat-val">${activos.length - mora.length}</div><div class="stat-label">✅ Al Saldo</div></div>
    <div class="stat-card red"><div class="stat-val">${mora.length}</div><div class="stat-label">⚠️ En Mora</div></div>
    <div class="stat-card gold"><div class="stat-val">${fmt(mora.reduce((s, e) => s + deudaDe(e), 0))}</div><div class="stat-label">Total Mora</div></div>`
    }
  </div>
  ${htmlAvisoGrados()}
  ${ctrl ? "" : htmlAvisoDuplicados()}
  ${htmlMatriculaGrado()}
  <button class="btn btn-primary btn-full" style="margin-bottom:0.75rem" onclick="abrirModal({tipo:'nuevo-estudiante'})">➕ Agregar Estudiante</button>
  <div class="search-bar">
    <input class="inp" id="search-input" placeholder="🔍 Buscar estudiante..." value="${filtros.busq}" oninput="onBusqInput(this.value)"/>
  </div>
  <div style="display:flex;gap:0.5rem;margin-bottom:0.85rem;flex-wrap:wrap">
    <select class="inp" style="flex:1;padding:0.6rem 0.85rem;font-size:0.82rem" onchange="filtros.estado=this.value;renderTabContent()">
      ${
        ctrl
          ? `<option value="activos" ${estadoSel === "activos" ? "selected" : ""}>🎒 Activos</option>`
          : `<option value="">Todos los estados</option>
      <option value="activos" ${estadoSel === "activos" ? "selected" : ""}>🎒 Activos</option>
      <option value="alsaldo" ${estadoSel === "alsaldo" ? "selected" : ""}>✅ Al Saldo</option>
      <option value="mora" ${estadoSel === "mora" ? "selected" : ""}>⚠️ En Mora</option>`
      }
      <option value="retirado" ${estadoSel === "retirado" ? "selected" : ""}>🚪 Retirados</option>
      <option value="graduado" ${estadoSel === "graduado" ? "selected" : ""}>🎓 Graduados</option>
      <option value="todos" ${estadoSel === "todos" ? "selected" : ""}>👥 Todos (activos, retirados y graduados)</option>
    </select>
    <select class="inp" style="flex:1;padding:0.6rem 0.85rem;font-size:0.82rem" onchange="filtros.anioEst=this.value;renderTabContent()">
      <option value="">Todos los años</option>
      ${[...new Set([...estudiantes.map((e) => e.anioEscolar), escCfg && escCfg.actual.nombre].filter(Boolean))]
        .sort()
        .map((a) => `<option value="${escHtml(a)}" ${filtros.anioEst === a ? "selected" : ""}>${escHtml(a)}</option>`)
        .join("")}
    </select>
    <select class="inp" style="flex:1;padding:0.6rem 0.85rem;font-size:0.82rem" onchange="filtros.gradoEst=this.value;renderTabContent()">
      <option value="">Todos los grados</option>
      ${[...new Set(estudiantes.map((e) => e.grado).filter(Boolean))]
        .sort(ordenGrados)
        .map((g) => `<option value="${escHtml(g)}" ${filtros.gradoEst === g ? "selected" : ""}>${escHtml(g)}</option>`)
        .join("")}
    </select>
  </div>
  <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.5rem;padding:0.5rem 0.75rem;background:#e8f0fe;border-radius:8px">
    <span style="font-size:1.2rem;font-weight:800;color:#003366;min-width:32px;text-align:center">${filtrados.length}</span>
    <span style="font-size:0.78rem;color:#555">${filtrados.length === 1 ? "estudiante" : "estudiantes"}${filtros.gradoEst ? " en " + escHtml(filtros.gradoEst) : estadoSel ? " · " + (NOMBRE_ESTADO_EST[estadoSel] || escHtml(estadoSel)) : filtros.busq ? " encontrados" : ""}</span>
  </div>
  ${
    filtrados.length === 0
      ? `<div class="empty"><div class="empty-icon">👨‍🎓</div><p>No hay estudiantes</p></div>`
      : `<div class="list">${recortarLista("estudiantes", filtrados)
          .map(
            (e) => `
    <div class="list-item ${enMora(e) ? "mora" : e.estado === "retirado" ? "" : "alsaldo"}" onclick="abrirModal({tipo:'ver-estudiante',id:'${e.id}'})">
      <div class="item-row">
        <div style="flex:1;min-width:0">
          <div class="item-name">${escHtml(e.nombre)}</div>
          <div class="item-sub">${escHtml(e.grado) || ""} ${e.cedula ? "· CC " + escHtml(e.cedula) : ""}</div>
          <div class="item-sub">📞 ${escHtml(e.telefono) || "Sin teléfono"} ${e.acudiente ? "· 👤 " + escHtml(e.acudiente) : ""}</div>
          ${datosFaltantes(e).length && activo(e) ? `<div class="item-sub" style="color:#b7791f">⚠️ Falta: ${datosFaltantes(e).join(", ")}</div>` : ""}
          ${deudaDe(e) > 0 ? `<div style="font-size:0.72rem;color:#e53e3e;font-weight:700;margin-top:2px">Debe: ${fmt(deudaDe(e))}${tasaHoy() ? " · " + fmtBs(aBs(deudaDe(e))) : ""}</div>` : ""}
        </div>
        <div class="item-right">
          <span class="badge ${enMora(e) ? "badge-red" : e.estado === "retirado" ? "badge-gray" : e.graduado ? "badge-gold" : "badge-green"}">${enMora(e) ? "⚠️ Mora" : e.estado === "retirado" ? "🚪 Retirado" : e.graduado ? "🎓 Graduado" : ctrl ? "🎒 Inscrito" : "✅ Al Saldo"}</span>
          ${ctrl ? (e.seccion ? `<div style="font-size:0.7rem;color:#888;margin-top:3px">Sección ${escHtml(e.seccion)}</div>` : "") : `<div style="font-size:0.7rem;color:#888;margin-top:3px">${fmt(mensualidadDe(e))}/mes${becaDe(e) ? ` · 🎓 ${becaDe(e) >= 100 ? "Becado" : "Beca " + becaDe(e) + "%"}` : ""}</div>`}
        </div>
      </div>
    </div>`
          )
          .join("")}</div>${botonVerMas("estudiantes", filtrados.length)}`
  }`;
}
function renderModalEstudiante(e) {
  const isEdit = !!e.id;
  // Control de estudio no ve nada financiero: sin mensualidad, beca, estado de mora ni exoneraciones
  const ctrl = esControlEstudio();
  return `<div class="modal-bg"><div class="modal">
    <div class="modal-header"><div><h3>👨‍🎓 ${isEdit ? "Editar" : "Nuevo"} Estudiante</h3></div><button class="modal-close-x" onclick="cerrarModal()">✕</button></div>
    <div class="modal-body">
      <div class="form-grid">
        <div class="field"><label class="field-label">Nombre completo *</label><input class="inp" id="e-nombre" value="${escHtml(e.nombre) || ""}"/></div>
        <div class="form-row">
          <div class="field"><label class="field-label">Cédula</label><input class="inp" id="e-cedula" value="${escHtml(e.cedula) || ""}"/></div>
          <div class="field"><label class="field-label">Fecha Nacimiento</label><input class="inp" type="date" id="e-fn" value="${escHtml(e.fechaNac) || ""}"/></div>
        </div>
        <div class="form-row">
          <div class="field"><label class="field-label">Grado *</label>
            <select class="inp" id="e-grado" onchange="sugerirMensualidadEst()"><option value="">Seleccionar...</option>
              ${ESCALERA.map((g) => `<option value="${g}" ${(gradoCanon(e.grado) || e.grado) === g ? "selected" : ""}>${g}</option>`).join("")}
              ${e.grado && !gradoCanon(e.grado) ? `<option value="${escHtml(e.grado)}" selected>${escHtml(e.grado)} (revisar)</option>` : ""}
            </select></div>
          <div class="field"><label class="field-label">Sección</label><input class="inp" id="e-seccion" maxlength="3" placeholder="U" value="${escHtml(e.seccion || "")}"/></div>
          <div class="field"><label class="field-label">Jornada</label>
            <select class="inp" id="e-jornada"><option value="Mañana" ${e.jornada === "Mañana" ? "selected" : ""}>Mañana</option><option value="Tarde" ${e.jornada === "Tarde" ? "selected" : ""}>Tarde</option></select>
          </div>
        </div>
        <div class="field" id="e-horario-box" style="display:${getNivel(e.grado) === "preescolar" ? "block" : "none"}"><label class="field-label">Horario (inicial)</label>
          <select class="inp" id="e-horario" onchange="sugerirMensualidadEst(true)" ${ctrl && isEdit ? "disabled" : ""}><option value="completo" ${e.horario !== "medio" ? "selected" : ""}>Tiempo completo</option><option value="medio" ${e.horario === "medio" ? "selected" : ""}>Medio tiempo</option></select></div>
        <div class="form-row">
          <div class="field"><label class="field-label">Teléfono</label><input class="inp" id="e-tel" value="${escHtml(e.telefono) || ""}"/></div>
          </div>
        <div class="form-row">
          <div class="field"><label class="field-label">Acudiente</label><input class="inp" id="e-acud" placeholder="Nombre del acudiente" value="${escHtml(e.acudiente || "")}"/></div>
          <div class="field"><label class="field-label">Tel. Acudiente</label><input class="inp" id="e-telacud" value="${escHtml(e.telefonoAcudiente || "")}"/></div>
        </div>
        <div class="form-row">
          <div class="field"><label class="field-label">Cédula del acudiente</label><input class="inp" id="e-cedacud" value="${escHtml(e.cedulaAcudiente || "")}"/></div>
          <div class="field"><label class="field-label">Sexo</label>
            <select class="inp" id="e-sexo"><option value="">—</option><option value="M" ${e.sexo === "M" ? "selected" : ""}>Masculino</option><option value="F" ${e.sexo === "F" ? "selected" : ""}>Femenino</option></select></div>
        </div>
        <div class="field"><label class="field-label">Observaciones médicas (alergias, condiciones)</label>
          <textarea class="inp" id="e-med" rows="2" placeholder="Vacío = no padece">${escHtml(e.observacionesMedicas || "")}</textarea></div>
        ${htmlPendienteAnteriorForm(e)}
            <div class="field"><label class="field-label">Correo del acudiente (opcional)</label><input class="inp" id="e-correo-acud" type="email" placeholder="nombre@gmail.com" value="${escHtml(e.correoAcudiente) || ""}"/></div>
        ${
          ctrl
            ? ""
            : `<div class="field"><label class="field-label">Mensualidad ($)</label>
          <div style="position:relative"><span style="position:absolute;left:1rem;top:50%;transform:translateY(-50%);color:#003366;font-weight:700">$</span>
          <input class="inp" id="e-mens" placeholder="0,00" style="padding-left:2rem" value="${e.mensualidad ? String(e.mensualidad).replace(".", ",") : ""}" oninput="fmtInput(this)"/></div>
          <div id="e-mens-nota" style="font-size:0.68rem;color:#888;margin-top:2px">${notaMensualidadEst(e)}</div></div>
        <div class="field"><label class="field-label">Paga cuotas desde (opcional)</label>
          <input class="inp" type="month" id="e-cuota-desde" value="${escHtml(e.cuotaDesde) || ""}"/>
          <div style="font-size:0.68rem;color:#888;margin-top:2px">Déjalo vacío si paga desde la primera cuota. Úsalo para quien entró después de que empezó el año.</div></div>
        <div class="form-row">
          <div class="field"><label class="field-label">🎓 Beca (%)</label>
            <input class="inp" id="e-beca" type="number" min="0" max="100" step="1" placeholder="0" value="${becaDe(e) || ""}"/>
            <div style="font-size:0.68rem;color:#888;margin-top:2px">100 = becado todo el año (no paga mensualidades) · 50 = media beca. Para un solo mes, usa «🎁 Exonerar este mes» en su estado de cuenta.</div></div>
          <div class="field"><label class="field-label">Motivo de la beca</label>
            <input class="inp" id="e-beca-motivo" placeholder="Ej.: hijo del personal, excelencia" value="${escHtml(e.becaMotivo || "")}"/></div>
        </div>`
        }
        <div class="form-row">
          ${
            ctrl
              ? ""
              : `<div class="field"><label class="field-label">Estado</label>
            <select class="inp" id="e-estado" onchange="toggleMoraFields()">
              <option value="alsaldo" ${(e.estado || "alsaldo") === "alsaldo" ? "selected" : ""}>✅ Al Saldo</option>
              <option value="mora" ${e.estado === "mora" ? "selected" : ""}>⚠️ En Mora</option>
              <option value="retirado" ${e.estado === "retirado" ? "selected" : ""}>🚪 Retirado</option>
            </select>
          </div>`
          }
          <div class="field"><label class="field-label">Año Escolar</label><input class="inp" id="e-anio" value="${escHtml(e.anioEscolar) || (escCfg ? escHtml(escCfg.actual.nombre) : String(anioActual()))}"/></div>
        </div>
        ${
          ctrl
            ? `<div class="ayuda">${isEdit ? "" : "La mensualidad se pone sola según el grado y la estructura de costos del año. "}Lo financiero (mensualidad, becas, deuda) lo maneja la dirección.</div>`
            : `<label style="display:flex;gap:0.5rem;align-items:center;font-size:0.82rem;margin:0.4rem 0"><input type="checkbox" id="e-graduado" ${e.graduado ? "checked" : ""}/> 🎓 Graduado (egresado)</label>
        <label style="display:flex;gap:0.5rem;align-items:center;font-size:0.82rem;margin:0.4rem 0"><input type="checkbox" id="e-sinrec" ${e.sinRecargo ? "checked" : ""}/> 🤝 Exonerado de recargos por mora</label>
        <label style="display:flex;gap:0.5rem;align-items:center;font-size:0.82rem;margin:0.4rem 0"><input type="checkbox" id="e-sinins" ${e.sinInscripcion ? "checked" : ""}/> 🎟️ No paga inscripción: solo carnet y papelería (becado, hijo del personal…)</label>
        <div id="mora-fields" style="display:${e.estado === "mora" ? "flex" : "none"};flex-direction:column;gap:0.75rem;background:#fff5f5;border-radius:10px;padding:0.85rem;border-left:4px solid #e53e3e">
          <div class="field"><label class="field-label" style="color:#e53e3e">⚠️ Concepto de Mora</label>
            <textarea class="inp" id="e-mora-concepto" rows="2" placeholder="Ej: Mensualidad Enero y Febrero sin cancelar">${escHtml(e.moraConcepto) || ""}</textarea></div>
          <div class="field"><label class="field-label" style="color:#e53e3e">💰 Monto que debe</label>
            <div style="position:relative"><span style="position:absolute;left:1rem;top:50%;transform:translateY(-50%);color:#e53e3e;font-weight:700">$</span>
            <input class="inp" id="e-mora-monto" placeholder="0,00" style="padding-left:2rem;border-color:#ffcccc" value="${e.moraMonto ? String(e.moraMonto).replace(".", ",") : ""}" oninput="fmtInput(this)"/></div></div>
        </div>`
        }
        <div id="modal-err"></div>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary" style="flex:1" onclick="guardarEstudiante('${e.id || ""}')">✓ Guardar</button>
      ${isEdit && rolUsuario === "director" ? `<button class="btn btn-danger btn-sm" onclick="eliminarEstudiante('${e.id}')">🗑️</button>` : ""}
      <button class="btn btn-gray" onclick="cerrarModal()">Cancelar</button>
    </div>
  </div></div>`;
}
// Materia pendiente del año anterior (media general): sale en el boletín. Si aplica, la materia y su nota (la nota
// puede quedar vacía mientras no la presente).
function htmlPendienteAnteriorForm(e) {
  const p = e.pendienteAnterior || {};
  return `<div class="field"><label class="field-label">📚 Materia pendiente del año anterior</label>
    <select class="inp" id="e-pend-aplica" onchange="document.getElementById('e-pend-datos').style.display=this.value==='si'?'flex':'none'">
      <option value="no" ${p.aplica ? "" : "selected"}>No aplica</option><option value="si" ${p.aplica ? "selected" : ""}>Aplica</option></select>
    <div class="form-row" id="e-pend-datos" style="display:${p.aplica ? "flex" : "none"};margin-top:0.4rem">
      <div class="field"><label class="field-label">Materia</label><input class="inp" id="e-pend-materia" placeholder="Ej.: Matemáticas (1er Año)" value="${escHtml(p.materia || "")}"/></div>
      <div class="field"><label class="field-label">Nota (1 a 20)</label><input class="inp" id="e-pend-nota" type="number" min="1" max="20" step="1" placeholder="Sin nota aún" value="${escHtml(p.nota ?? "")}"/></div>
    </div></div>`;
}
function leerPendienteAnteriorForm() {
  const sel = document.getElementById("e-pend-aplica");
  if (!sel || sel.value !== "si") return { aplica: false };
  const n = notaNum((document.getElementById("e-pend-nota") || {}).value);
  return {
    aplica: true,
    materia: ((document.getElementById("e-pend-materia") || {}).value || "").trim(),
    nota: n !== null && n >= 1 && n <= 20 ? Math.round(n) : null,
  };
}
function toggleMoraFields() {
  const sel = document.getElementById("e-estado");
  const f = document.getElementById("mora-fields");
  if (sel && f) f.style.display = sel.value === "mora" ? "flex" : "none";
}
function renderModalVerEstudiante(m) {
  const e = estudiantes.find((x) => x.id === m.id);
  if (!e) return "";
  if (esControlEstudio()) return renderModalVerEstudianteControl(e);
  const suyos = new Set(pagosDeEstudiante(e));
  const pagosEst = pagos.filter((p) => suyos.has(p)); // en el mismo orden de la lista de pagos (más recientes primero)
  const totalPag = pagosEst.reduce((s, p) => s + p.total, 0);
  const edad = calcEdad(e.fechaNac);
  return `<div class="modal-bg" onclick="if(event.target.classList.contains('modal-bg'))cerrarModal()">
    <div class="modal">
      <div class="modal-header">
        <div><h3>👨‍🎓 ${escHtml(e.nombre)}</h3><p>${escHtml(e.grado) || ""} ${e.jornada ? "· " + escHtml(e.jornada) : ""}</p></div>
        <button class="modal-close-x" onclick="cerrarModal()">✕</button>
      </div>
      <div class="modal-body">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem">
          <span class="badge ${enMora(e) ? "badge-red" : e.estado === "retirado" ? "badge-gray" : e.graduado ? "badge-gold" : "badge-green"} " style="font-size:0.8rem;padding:0.3rem 0.75rem">${enMora(e) ? "⚠️ En Mora" : e.estado === "retirado" ? "🚪 Retirado" : e.graduado ? "🎓 Graduado" + (e.graduadoEn ? " · " + escHtml(e.graduadoEn) : "") : "✅ Al Saldo"}</span>
          <span style="font-size:0.75rem;color:#888">Año: ${escHtml(e.anioEscolar) || anioActual()}</span>
        </div>
        ${[
          ["📛 Cédula", e.cedula || "N/A"],
          ["🎂 Edad", edad ? edad + " años" : "N/A"],
          ["📞 Teléfono", e.telefono || "N/A"],
          ["🏠 Dirección", e.direccion || "N/A"],
          ["👤 Acudiente", e.acudiente || "N/A"],
          ["📞 Tel. Acudiente", e.telefonoAcudiente || "N/A"],
        ]
          .map(
            ([l, v]) => `
        <div class="info-row"><span style="color:#888;font-size:0.8rem">${l}</span><span style="font-weight:600;font-size:0.82rem;color:#333">${escHtml(v)}</span></div>`
          )
          .join("")}
        <hr class="divider"/>
        <div style="display:flex;gap:0.5rem;margin-bottom:0.75rem">
          <div style="flex:1;background:#f0f4ff;border-radius:10px;padding:0.75rem;text-align:center">
            <div style="font-size:0.62rem;color:#888">Mensualidad</div>
            <div style="font-weight:800;color:#003366">${fmt(mensualidadDe(e))}</div>${becaDe(e) ? `<div style="font-size:0.62rem;color:#1a7a4a">🎓 ${becaDe(e) >= 100 ? "Becado" : "Beca " + becaDe(e) + "% de " + fmt(mensualidadPlena(e))}</div>` : ""}
          </div>
          <div style="flex:1;background:#e6f7ef;border-radius:10px;padding:0.75rem;text-align:center">
            <div style="font-size:0.62rem;color:#888">Total Pagado</div>
            <div style="font-weight:800;color:#1a9e5c">${fmt(totalPag)}</div>
          </div>
        </div>
        ${htmlEstadoCuenta(e)}
        ${
          e.estado === "mora" && (e.moraConcepto || e.moraMonto)
            ? `
        <div class="mora-box">
          <div style="font-size:0.62rem;color:#e53e3e;text-transform:uppercase;letter-spacing:1px;font-weight:700;margin-bottom:5px">⚠️ Detalle de Mora</div>
          ${e.moraConcepto ? `<div style="font-size:0.85rem;color:#333;margin-bottom:4px">📋 ${escHtml(e.moraConcepto)}</div>` : ""}
          ${e.moraMonto ? `<div style="display:flex;justify-content:space-between;background:#ffe0e0;border-radius:8px;padding:0.5rem 0.75rem;margin-top:3px"><span style="font-size:0.8rem;color:#c0392b;font-weight:600">Adeuda</span><span style="font-weight:800;color:#e53e3e">${fmt(e.moraMonto)}</span></div>` : ""}
        </div>`
            : ""
        }
        <div style="font-size:0.72rem;color:#888;margin-bottom:0.4rem">Últimos pagos (${pagosEst.length})</div>
        ${pagosEst
          .slice(0, 4)
          .map(
            (p) =>
              `<div class="info-row"><span style="color:#555;font-size:0.8rem">${escHtml(p.fecha)} · ${escHtml(p.concepto) || "Pago"} ${p.mes ? "(" + escHtml(p.mes) + ")" : ""}</span><span style="font-weight:700;color:#003366;font-size:0.82rem">${fmt(p.total)}</span></div>`
          )
          .join("")}
        ${pagosEst.length === 0 ? '<p style="font-size:0.78rem;color:#aaa">Sin pagos registrados</p>' : ""}
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" style="flex:1" onclick="cerrarModal();pagoPrefill=null;subTab.pagos='nuevo';tabActual='pagos';_metodoPago='Dólares Efectivo';window._pagoEstId='${e.id}';window._pagoCedula='${escJs(e.cedula) || ""}';render();setTimeout(()=>{const n=document.getElementById('p-nombre');if(n)n.value='${escJs(e.nombre)}';const c=document.getElementById('p-cedula');if(c)c.value='${escJs(e.cedula) || ""}';const t=document.getElementById('p-tel');if(t)t.value='${escJs(e.telefono) || ""}';},150)">💰 Registrar Pago</button>
        <button class="btn btn-print btn-sm" onclick="imprimirEstadoCuenta('${e.id}')">🧾 Estado de cuenta</button>
        <button class="btn btn-whatsapp btn-sm" title="Estado de cuenta por WhatsApp" onclick="whatsappEstadoCuenta('${e.id}')">💬</button>
        <button class="btn btn-print btn-sm" onclick="imprimirConstancia('${e.id}')">📄 Constancia</button>
        <button class="btn btn-gray btn-sm" onclick="abrirModal({tipo:'editar-estudiante',id:'${e.id}'})">✏️</button>
        <button class="btn btn-gray" onclick="cerrarModal()">Cerrar</button>
      </div>
    </div>
  </div>`;
}
// Ficha para control de estudio: solo datos personales, del representante y la materia pendiente
function renderModalVerEstudianteControl(e) {
  const edad = calcEdad(e.fechaNac);
  const pa = e.pendienteAnterior;
  const filas = [
    ["📛 Cédula", e.cedula || "N/A"],
    ["🎂 Edad", edad ? edad + " años" : "N/A"],
    ["🏫 Sección", e.seccion || "U"],
    ["📞 Teléfono", e.telefono || "N/A"],
    ["👤 Representante", e.acudiente || "N/A"],
    ["🪪 Cédula del representante", e.cedulaAcudiente || "N/A"],
    ["📞 Tel. del representante", e.telefonoAcudiente || "N/A"],
    ["✉️ Correo del representante", e.correoAcudiente || "N/A"],
    ["🩺 Observaciones médicas", e.observacionesMedicas || "No padece"],
    [
      "📚 Materia pendiente del año anterior",
      !pa ? "Sin registrar" : pa.aplica ? `${pa.materia || "—"} · Nota: ${pa.nota ?? "por presentar"}` : "No aplica",
    ],
  ];
  return `<div class="modal-bg" onclick="if(event.target.classList.contains('modal-bg'))cerrarModal()">
    <div class="modal">
      <div class="modal-header">
        <div><h3>👨‍🎓 ${escHtml(e.nombre)}</h3><p>${escHtml(e.grado) || ""} ${e.jornada ? "· " + escHtml(e.jornada) : ""}</p></div>
        <button class="modal-close-x" onclick="cerrarModal()">✕</button>
      </div>
      <div class="modal-body">
        ${filas.map(([l, v]) => `<div class="info-row"><span style="color:#888;font-size:0.8rem">${l}</span><span style="font-weight:600;font-size:0.82rem;color:#333;text-align:right">${escHtml(v)}</span></div>`).join("")}
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" style="flex:1" onclick="abrirModal({tipo:'editar-estudiante',id:'${e.id}'})">✏️ Editar</button>
        <button class="btn btn-print btn-sm" onclick="imprimirConstancia('${e.id}')">📄 Constancia</button>
        <button class="btn btn-gray" onclick="cerrarModal()">Cerrar</button>
      </div>
    </div>
  </div>`;
}
function imprimirConstancia(estId) {
  const e = estudiantes.find((x) => x.id === estId);
  if (!e) return;
  const edad = calcEdad(e.fechaNac);
  const hoy = new Date();
  const meses = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const fechaLarga = `${hoy.getDate()} de ${meses[hoy.getMonth()]} de ${hoy.getFullYear()}`;
  const numConst = "CONST-" + Date.now().toString().slice(-6);

  const w = abrirVentanaImpresion("width=720,height:1000");
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"/>
  <title>Constancia - ${escHtml(e.nombre)}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Times New Roman',serif;background:#fff;color:#222;padding:2.5rem;max-width:720px;margin:0 auto;font-size:12pt;line-height:1.6}
    .membrete{display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem;padding-bottom:1rem;border-bottom:3px double #003366}
    .logo{width:75px;height:75px;object-fit:contain;flex-shrink:0}
    .logo-ministerio{width:auto;max-width:160px}
    .org-info{text-align:center;flex:1}
    .org-name{font-size:11pt;font-weight:bold;color:#003366;text-transform:uppercase;line-height:1.3}
    .org-sub{font-size:9pt;color:#555;margin-top:3px}
    .titulo{text-align:center;margin:1.5rem 0;font-size:14pt;font-weight:bold;color:#003366;text-transform:uppercase;letter-spacing:2px}
    .titulo-line{height:2px;background:linear-gradient(90deg,transparent,#003366,transparent);margin:0.5rem auto;width:80%}
    .num-const{text-align:right;font-size:9pt;color:#888;margin-bottom:1rem}
    .cuerpo{font-size:12pt;text-align:justify;line-height:2;margin:1.5rem 0}
    .nombre-est{font-weight:bold;text-transform:uppercase;color:#003366;border-bottom:1px solid #003366;padding:0 4px}
    .datos-box{background:#f8faff;border:1px solid #dde3f0;border-radius:8px;padding:1rem 1.5rem;margin:1rem 0;display:grid;grid-template-columns:1fr 1fr;gap:0.4rem}
    .dato{font-size:10pt}.dato span{color:#888;font-size:9pt;display:block}
    .firma-sec{margin-top:3rem;display:flex;justify-content:space-around}
    .firma-box{text-align:center;width:40%}
    .firma-line{border-top:1px solid #333;margin-bottom:5px;margin-top:2.5rem}
    .firma-label{font-size:9pt;color:#333;font-weight:bold}
    .firma-cargo{font-size:8pt;color:#666}
    .pie{text-align:center;font-size:8pt;color:#aaa;margin-top:2rem;padding-top:1rem;border-top:1px solid #eee}
    .sello{width:80px;height:80px;border:3px solid #003366;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 0.5rem;font-size:7pt;text-align:center;color:#003366;font-weight:bold;padding:8px}
    @media print{body{padding:1.5rem}button{display:none!important}}
  </style></head><body>

  <div class="membrete">
    <img src="data:image/png;base64,${LOGO}" class="logo" alt="Logo"/>
    <div class="org-info">
      <div style="font-size:8pt;color:#555">REPÚBLICA BOLIVARIANA DE VENEZUELA</div>
      <div style="font-size:8pt;color:#555">MINISTERIO DEL PODER POPULAR PARA LA EDUCACIÓN</div>
      <div class="org-name">${EMPRESA}</div>
      <div class="org-sub">${EMPRESA_SUB}${configInst.rif ? " · R.I.F.: " + escHtml(configInst.rif) : ""}</div>
    </div>
    ${
      logoSeguro(configLogos.ministerio)
        ? `<img src="${logoSeguro(configLogos.ministerio)}" class="logo logo-ministerio" alt="Ministerio del Poder Popular para la Educación"/>`
        : `<img src="data:image/png;base64,${LOGO}" class="logo" alt="Logo"/>`
    }
  </div>

  <div class="num-const">N° ${numConst} &nbsp;·&nbsp; Turumo, ${fechaLarga}</div>

  <div class="titulo">
    <div class="titulo-line"></div>
    Constancia de Estudio
    <div class="titulo-line"></div>
  </div>

  <div class="cuerpo">
    &nbsp;&nbsp;&nbsp;&nbsp;Quien suscribe, Director(a) de la <strong>${EMPRESA}</strong>, ubicada en ${EMPRESA_SUB}, hace constar por medio de la presente que el/la estudiante <span class="nombre-est">${escHtml(e.nombre)}</span>${edad ? `, de <strong>${edad} años</strong> de edad,` : ","} titular de la cédula escolar N° <strong>${escHtml(e.cedula) || "_____________"}</strong>, se encuentra debidamente inscrito(a) y cursando estudios regulares en esta institución en el <strong>${escHtml(e.grado) || "_____________"}</strong>, jornada <strong>${escHtml(e.jornada) || "_____________"}</strong>, correspondiente al año escolar <strong>${escHtml(e.anioEscolar) || anioActual()}</strong>.
  </div>

  <div class="datos-box">
    <div class="dato"><span>Estudiante</span>${escHtml(e.nombre)}</div>
    <div class="dato"><span>Cédula Escolar</span>${escHtml(e.cedula) || "N/A"}</div>
    <div class="dato"><span>Grado / Sección</span>${escHtml(e.grado) || "N/A"}</div>
    <div class="dato"><span>Jornada</span>${escHtml(e.jornada) || "N/A"}</div>
    <div class="dato"><span>Año Escolar</span>${escHtml(e.anioEscolar) || anioActual()}</div>
    <div class="dato"><span>Representante</span>${escHtml(e.acudiente) || "N/A"}</div>
  </div>

  <div class="cuerpo">
    &nbsp;&nbsp;&nbsp;&nbsp;Constancia que se expide a petición de la parte interesada, a los <strong>${hoy.getDate()} días</strong> del mes de <strong>${meses[hoy.getMonth()]}</strong> del año <strong>${hoy.getFullYear()}</strong>, en Turumo, Estado Miranda.
  </div>

  <div class="firma-sec">
    <div class="firma-box">
      <div class="sello">SELLO<br/>INSTITUCIÓN</div>
      <div class="firma-line"></div>
      <div class="firma-label">Director(a)</div>
      <div class="firma-cargo">${EMPRESA}</div>
    </div>
    <div class="firma-box">
      <div style="margin-top:2.5rem"></div>
      <div class="firma-line"></div>
      <div class="firma-label">Representante</div>
      <div class="firma-cargo">C.I.: _______________</div>
    </div>
  </div>

  <div class="pie">
    ${EMPRESA} · ${EMPRESA_SUB}<br/>
    Documento generado el ${new Date().toLocaleDateString("es-VE")} · N° ${numConst}
  </div>

  <div style="text-align:center;margin-top:1rem" class="no-print">
    <button onclick="window.print()" style="background:linear-gradient(135deg,#003366,#00509e);color:#ffd700;border:none;padding:0.65rem 1.5rem;border-radius:8px;cursor:pointer;font-weight:700;font-size:0.9rem;font-family:inherit">🖨️ Imprimir / Guardar PDF</button>
  </div>
  </body></html>`);
  w.document.close();
}
async function guardarEstudiante(editId) {
  const nombre = document.getElementById("e-nombre").value.trim();
  const cedula = document.getElementById("e-cedula").value.trim();
  const fechaNac = document.getElementById("e-fn").value;
  const gradoTxt = document.getElementById("e-grado").value.trim();
  const grado = gradoCanon(gradoTxt) || gradoTxt; // siempre el nombre oficial
  const telefono = document.getElementById("e-tel").value.trim();
  const acudiente = document.getElementById("e-acud").value.trim();
  const telAcud = document.getElementById("e-telacud").value.trim();
  const correoAcud = ((document.getElementById("e-correo-acud") || {}).value || "").trim().toLowerCase();
  const mensualidadRaw = (document.getElementById("e-mens") || {}).value;
  const anioEscolar = document.getElementById("e-anio").value.trim();
  // Obligatorios: lo mínimo para identificarlo y cobrarle. Cédula, fecha, teléfonos y acudiente pueden completarse después
  // (los estudiantes importados llegan con algunos vacíos y se marcan como «datos incompletos»).
  if (!nombre || !grado || !anioEscolar) {
    mostrarError("modal-err", "⚠️ Nombre, grado y año escolar son obligatorios");
    return;
  }
  if (correoAcud && !correoValido(correoAcud)) {
    mostrarError("modal-err", "⚠️ El correo del acudiente no es válido (ejemplo: nombre@gmail.com)");
    return;
  }
  const notaPend = ((document.getElementById("e-pend-nota") || {}).value || "").trim();
  if (
    (document.getElementById("e-pend-aplica") || {}).value === "si" &&
    notaPend &&
    !(Number(notaPend) >= 1 && Number(notaPend) <= 20)
  ) {
    mostrarError("modal-err", "⚠️ La nota de la materia pendiente debe ser de 1 a 20");
    return;
  }
  if (esControlEstudio()) {
    const horario =
      getNivel(grado) === "preescolar" ? (document.getElementById("e-horario") || {}).value || "completo" : "";
    return guardarEstudianteControl(
      editId,
      {
        nombre,
        cedula,
        fechaNac,
        grado,
        seccion: ((document.getElementById("e-seccion") || {}).value || "").trim().toUpperCase(),
        jornada: document.getElementById("e-jornada").value,
        sexo: (document.getElementById("e-sexo") || {}).value || "",
        telefono,
        acudiente,
        cedulaAcudiente: ((document.getElementById("e-cedacud") || {}).value || "").trim(),
        telefonoAcudiente: telAcud,
        correoAcudiente: correoAcud,
        observacionesMedicas: ((document.getElementById("e-med") || {}).value || "").trim(),
        pendienteAnterior: leerPendienteAnteriorForm(),
        anioEscolar,
      },
      horario
    );
  }
  const estado = document.getElementById("e-estado").value;
  const datos = {
    nombre,
    cedula,
    fechaNac,
    grado,
    jornada: document.getElementById("e-jornada").value,
    telefono,
    acudiente,
    telefonoAcudiente: telAcud,
    correoAcudiente: correoAcud,
    cedulaAcudiente: ((document.getElementById("e-cedacud") || {}).value || "").trim(),
    sexo: (document.getElementById("e-sexo") || {}).value || "",
    seccion: ((document.getElementById("e-seccion") || {}).value || "").trim().toUpperCase(),
    pendienteAnterior: leerPendienteAnteriorForm(),
    observacionesMedicas: ((document.getElementById("e-med") || {}).value || "").trim(),
    mensualidad: parseFloat(mensualidadRaw || 0),
    cuotaDesde: (document.getElementById("e-cuota-desde") || {}).value || "",
    graduado: !!(document.getElementById("e-graduado") || {}).checked,
    sinRecargo: !!(document.getElementById("e-sinrec") || {}).checked,
    sinInscripcion: !!(document.getElementById("e-sinins") || {}).checked,
    beca: Math.min(100, Math.max(0, Math.round(parseFloat((document.getElementById("e-beca") || {}).value) || 0))),
    becaMotivo: ((document.getElementById("e-beca-motivo") || {}).value || "").trim().slice(0, 120),
    horario: getNivel(grado) === "preescolar" ? (document.getElementById("e-horario") || {}).value || "completo" : "",
    anioEscolar,
    estado,
    moraConcepto: estado === "mora" ? document.getElementById("e-mora-concepto").value.trim() : "",
    moraMonto: estado === "mora" ? parseFmt(document.getElementById("e-mora-monto").value) : 0,
  };
  try {
    if (editId) {
      await db.collection("estudiantes").doc(editId).update(datos);
      const i = estudiantes.findIndex((e) => e.id === editId);
      if (i >= 0) estudiantes[i] = { ...estudiantes[i], ...datos };
    } else {
      const ref = await db.collection("estudiantes").add(datos);
      datos.id = ref.id;
      ponerEnLista(estudiantes, datos);
    }
    cerrarModal();
  } catch (e) {
    mostrarError("modal-err", e.message);
  }
}
// Control de estudio guarda en «estudiantes» solo sus campos (CAMPOS_EDITA_CONTROL) y en la misma operación pone al
// día su copia («estudiantes_control»). Al inscribir, la mensualidad es la de su grado en la estructura de costos del
// año (los aumentos se suman solos); el director la cambia si lleva beca o es un caso especial.
async function guardarEstudianteControl(editId, datos, horario) {
  const lote = db.batch();
  const ref = editId ? db.collection("estudiantes").doc(editId) : db.collection("estudiantes").doc();
  const copia = db.collection("estudiantes_control").doc(ref.id);
  let nuevo = null;
  if (editId) {
    lote.update(ref, datos);
    const antes = estudiantes.find((e) => e.id === editId) || {};
    nuevo = { ...antes, ...datos };
  } else {
    const c = costoDe({ grado: datos.grado, horario });
    nuevo = {
      ...datos,
      horario,
      mensualidad: c ? c.mensualidad : 0,
      estado: "alsaldo",
      inscritoPor: correoUsuario(),
    };
    lote.set(ref, nuevo);
  }
  lote.set(copia, fichaControl(nuevo));
  try {
    await lote.commit();
    const { mensualidad, inscritoPor, ...visible } = nuevo; // en su lista no queda nada financiero
    if (editId) {
      const i = estudiantes.findIndex((e) => e.id === editId);
      if (i >= 0) estudiantes[i] = visible;
    } else ponerEnLista(estudiantes, { ...visible, id: ref.id });
    cerrarModal();
    mostrarToast(editId ? "✅ Datos guardados" : "✅ Estudiante inscrito");
  } catch (e) {
    mostrarError("modal-err", e.message);
  }
}
async function eliminarEstudiante(id) {
  if (!confirm("¿Eliminar este estudiante?")) return;
  try {
    await borrarConBitacora(
      "estudiantes",
      id,
      estudiantes.find((e) => e.id === id)
    );
    estudiantes = estudiantes.filter((e) => e.id !== id);
    cerrarModal();
  } catch (e) {
    alert("Error: " + e.message);
  }
}

// Mensualidad e inscripción que corresponden a la ficha según la estructura de costos del año
function notaMensualidadEst(e) {
  const c = costoDe(e);
  const aum = ((cobCfg && cobCfg.aumentos) || [])
    .map((a) => `+${fmt(a.monto)} desde ${nombreMesYM(a.desde)}`)
    .join(", ");
  return (
    (c ? `Según la estructura de costos: mensualidad ${fmt(c.mensualidad)} · inscripción ${fmt(c.inscripcion)}` : "") +
    (aum ? `${c ? " · " : ""}📈 Aumento: ${aum} (se suma solo)` : "")
  );
}
// Al cambiar el grado o el horario: muestra el horario solo en inicial y llena la mensualidad si está vacía
// (o si se cambió el horario, que define el monto)
function sugerirMensualidadEst(forzar) {
  const grado = (document.getElementById("e-grado") || {}).value || "";
  const horario = (document.getElementById("e-horario") || {}).value || "completo";
  const caja = document.getElementById("e-horario-box");
  if (caja) caja.style.display = getNivel(grado) === "preescolar" ? "block" : "none";
  const ficha = { grado, horario };
  const nota = document.getElementById("e-mens-nota");
  if (nota) nota.textContent = notaMensualidadEst(ficha);
  const c = costoDe(ficha),
    mens = document.getElementById("e-mens");
  if (c && mens && (forzar || !mens.value.trim())) mens.value = String(c.mensualidad).replace(".", ",");
}

// ---- Perdonar el recargo de un mes (solo el director). Queda anotado el motivo, quién y cuándo.
async function guardarRecargosPerdonados(e, recargosPerdonados) {
  await db.collection("estudiantes").doc(e.id).update({ recargosPerdonados });
  const i = estudiantes.findIndex((x) => x.id === e.id);
  if (i >= 0) estudiantes[i] = { ...estudiantes[i], recargosPerdonados };
  render();
}
// Exonerar la mensualidad de un mes (solo el director, con su motivo): ese mes no se cobra
async function exonerarMes(estId, ym, motivo) {
  if (rolUsuario !== "director") return alert("Solo el director puede exonerar mensualidades.");
  const e = estudiantes.find((x) => x.id === estId);
  if (!e) return;
  if (motivo === undefined)
    motivo = prompt("¿Por qué se exonera la mensualidad de " + nombreMesYM(ym) + " a " + e.nombre + "?", "");
  if (motivo == null) return; // canceló
  motivo = String(motivo).trim().slice(0, 120);
  if (!motivo) return alert("Escribe el motivo para exonerar el mes.");
  await guardarMesesExonerados(e, {
    ...(e.mesesExonerados || {}),
    [ym]: { motivo, por: correoUsuario(), fecha: todayStr() },
  });
}
async function quitarExoneracionMes(estId, ym) {
  if (rolUsuario !== "director") return alert("Solo el director puede cambiar esto.");
  const e = estudiantes.find((x) => x.id === estId);
  if (!e || !confirm("¿Volver a cobrar la mensualidad de " + nombreMesYM(ym) + "?")) return;
  const resto = { ...(e.mesesExonerados || {}) };
  delete resto[ym];
  await guardarMesesExonerados(e, resto);
}
async function guardarMesesExonerados(e, mesesExonerados) {
  try {
    await db.collection("estudiantes").doc(e.id).update({ mesesExonerados });
    const i = estudiantes.findIndex((x) => x.id === e.id);
    if (i >= 0) estudiantes[i] = { ...estudiantes[i], mesesExonerados };
    render();
  } catch (ex) {
    alert("No se pudo guardar: " + ex.message);
  }
}
async function perdonarRecargo(estId, ym, motivo) {
  if (rolUsuario !== "director") return alert("Solo el director puede perdonar recargos.");
  const e = estudiantes.find((x) => x.id === estId);
  if (!e) return;
  if (motivo === undefined)
    motivo = prompt("¿Por qué se perdona el recargo de " + nombreMesYM(ym) + " a " + e.nombre + "?", "");
  if (motivo == null) return; // canceló
  motivo = String(motivo).trim().slice(0, 120);
  if (!motivo) return alert("Escribe el motivo para perdonar el recargo.");
  try {
    await guardarRecargosPerdonados(e, {
      ...(e.recargosPerdonados || {}),
      [ym]: { motivo, por: correoUsuario(), fecha: todayStr() },
    });
  } catch (ex) {
    alert("No se pudo guardar: " + ex.message);
  }
}
async function quitarPerdonRecargo(estId, ym) {
  if (rolUsuario !== "director") return alert("Solo el director puede cambiar esto.");
  const e = estudiantes.find((x) => x.id === estId);
  if (!e || !confirm("¿Volver a cobrar el recargo de " + nombreMesYM(ym) + "?")) return;
  const resto = { ...(e.recargosPerdonados || {}) };
  delete resto[ym];
  try {
    await guardarRecargosPerdonados(e, resto);
  } catch (ex) {
    alert("No se pudo guardar: " + ex.message);
  }
}
