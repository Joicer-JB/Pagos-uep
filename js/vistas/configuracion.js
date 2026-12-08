// Pestaña Configuración: docentes, materias, indicadores y datos de la institución.

let configDocentes = [];
let configMaterias = {}; // {grado: [materias]} — media general, una lista por año
let configAreas = {}; // {primaria: [áreas], preescolar: [áreas]} — config/areas; vacío = las de siempre
let configIndicadores = {}; // {grado__lapso__área: [indicadores], grado__área: [...] (todo el año), proyecto__grado__lapso: nombre}
let configInst = {};
let configProfesores = {}; // {grado: {materia: nombre}} — config/profesores; en Primaria e Inicial, «Docente de aula»
let configLogos = {}; // {ministerio: "data:image/png;base64,…"} — logos que sube el director (config/logos)
let configRespaldo = null; // { ultimo: "YYYY-MM-DD" } — fecha del último respaldo descargado (solo la ve el director)
// Materias, indicadores y datos de la institución los usan todos los roles (notas, boletines, recibos).
// La lista de docentes solo la carga el director: las reglas de Firestore no dejan leer "usuarios" a los demás.
async function cargarConfig() {
  try {
    // El logo del Ministerio lo usan los boletines y constancias, que también imprimen docentes y control de estudio
    const [instSnap, matSnap, indSnap, logosSnap, areasSnap, profSnap] = await Promise.all([
      db.collection("config").doc("institucion").get(),
      db.collection("config").doc("materias").get(),
      db.collection("config").doc("indicadores").get(),
      db.collection("config").doc("logos").get(),
      db.collection("config").doc("areas").get(),
      db.collection("config").doc("profesores").get(),
    ]);
    configProfesores = profSnap.exists ? profSnap.data() || {} : {};
    configAreas = areasSnap.exists ? areasSnap.data() : {};
    if (instSnap.exists) configInst = instSnap.data();
    if (matSnap.exists) configMaterias = matSnap.data();
    if (indSnap.exists) configIndicadores = indSnap.data();
    configLogos = logosSnap.exists ? logosSnap.data() : {};
    if (rolUsuario === "director") {
      const [docsSnap, respSnap, rqSnap] = await Promise.all([
        db.collection("usuarios").where("rol", "==", "docente").get(),
        db.collection("config").doc("respaldo").get(),
        db.collection("config").doc("resumenQuincenal").get(),
      ]);
      configDocentes = docsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      configRespaldo = respSnap.exists ? respSnap.data() : { ultimo: "" };
      configResumenQ = rqSnap.exists ? rqSnap.data() : { visto: "" };
      await cargarProveedores();
    }
  } catch (e) {
    console.error(e);
  }
}
// Control de estudio entra a Configuración solo para cargar materias e indicadores (las reglas de Firestore solo le
// dejan escribir config/materias, config/areas y config/indicadores). Docentes, institución, año escolar, bitácora
// y avisos siguen siendo del director.
const SUBPESTANAS_CONFIG_CONTROL = ["materias", "indicadores"];
const subPestanaConfigPermitida = (k) =>
  !(typeof esControlEstudio === "function" && esControlEstudio()) || SUBPESTANAS_CONFIG_CONTROL.includes(k);
function renderConfig() {
  if (!subPestanaConfigPermitida(subTab.config || "docentes")) subTab.config = SUBPESTANAS_CONFIG_CONTROL[0];
  const st = subTab.config || "docentes";
  const tabs = [
    ["docentes", "👨‍🏫 Docentes"],
    ["materias", "📚 Materias"],
    ["indicadores", "📋 Indicadores"],
    ["profesores", "👤 Profesores"],
    ["institucion", "🏫 Institución"],
    ["anio", "📅 Año escolar"],
    ["bitacora", "🕵️ Bitácora"],
    ["avisos", "📲 Avisos"],
  ].filter(([k]) => subPestanaConfigPermitida(k));
  return `<div class="card">
    <div class="card-title"><div class="card-bar"></div><h2>⚙️ Configuración</h2></div>
    <div class="stabs">
      ${tabs.map(([k, l]) => `<button class="stab ${st === k ? "active" : ""}" onclick="subTab.config='${k}';renderTabContent()">${l}</button>`).join("")}
    </div>
    ${
      st === "docentes"
        ? renderConfigDocentes()
        : st === "materias"
          ? renderConfigMaterias()
          : st === "indicadores"
            ? renderConfigIndicadores()
            : st === "profesores"
              ? renderConfigProfesores()
              : st === "anio"
                ? renderConfigAnio()
                : st === "bitacora"
                  ? renderConfigBitacora()
                  : st === "avisos"
                    ? renderConfigAvisos()
                    : renderConfigInstitucion()
    }
  </div>`;
}
// ── DOCENTES ──

function buscarTrabajadorDoc(val) {
  const box = document.getElementById("doc-trab-sugerencias");
  if (!box) return;
  if (!val || val.length < 2) {
    box.style.display = "none";
    return;
  }
  const v = val.toLowerCase();
  const matches = trabajadores.filter((t) => t.nombre && t.nombre.toLowerCase().includes(v));
  if (matches.length === 0) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  box.innerHTML = matches
    .slice(0, 6)
    .map(
      (t) => `
    <div onclick="seleccionarTrabajadorDoc('${t.id}')" style="padding:0.65rem 1rem;cursor:pointer;border-bottom:1px solid #eef2f9;font-size:0.85rem;transition:background .15s" onmouseover="this.style.background='#e8f0fe'" onmouseout="this.style.background='#fff'">
      <div style="font-weight:700;color:#003366">${escHtml(t.nombre)}</div>
      <div style="font-size:0.72rem;color:#888">${escHtml(t.cargo) || "Sin cargo"} ${t.cedula ? "· CC " + escHtml(t.cedula) : ""}</div>
    </div>`
    )
    .join("");
}
function seleccionarTrabajadorDoc(trabId) {
  const t = trabajadores.find((w) => w.id === trabId);
  if (!t) return;
  const nombre = document.getElementById("doc-nombre");
  const cedula = document.getElementById("doc-cedula");
  const cargo = document.getElementById("doc-cargo");
  const box = document.getElementById("doc-trab-sugerencias");
  if (nombre) nombre.value = t.nombre;
  if (cedula) {
    cedula.value = t.cedula || "";
    cedula.style.background = "#e8f0fe";
  }
  if (cargo) {
    cargo.value = t.cargo || "";
    cargo.style.background = "#e8f0fe";
  }
  if (box) box.style.display = "none";
  // Guarda el trabajador elegido para vincularlo al docente
  window._docTrabId = trabId;
}
function renderConfigDocentes() {
  const activos = configDocentes.filter((d) => d.activo !== false);
  const inactivos = configDocentes.filter((d) => d.activo === false);
  return `${htmlAccesosHoy()}
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
    <div>
      <span style="font-weight:700;color:#003366;font-size:1rem">${activos.length} docentes activos</span>
      ${inactivos.length > 0 ? `<span style="font-size:0.78rem;color:#888;margin-left:0.5rem">(${inactivos.length} inactivos)</span>` : ""}
    </div>
    <button class="btn btn-primary btn-sm" onclick="abrirModalNuevoDocente()">+ Nuevo Docente</button>
  </div>
  ${
    configDocentes.length === 0
      ? `<div class="empty-state">No hay docentes registrados</div>`
      : `
  <div style="display:flex;flex-direction:column;gap:0.6rem">
    ${configDocentes
      .map(
        (d) => `
    <div style="background:${d.activo === false ? "#f5f5f5" : "#f8faff"};border-radius:12px;padding:0.85rem 1rem;border-left:4px solid ${d.activo === false ? "#ccc" : d.jornada === "mañana" ? "#f6ad55" : d.jornada === "tarde" ? "#667eea" : "#003366"};opacity:${d.activo === false ? "0.6" : "1"}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-weight:700;color:#003366;font-size:0.92rem">${escHtml(d.nombre)}</div>
          <div style="font-size:0.75rem;color:#666;margin-top:2px">${escHtml(d.correo)}${d.cedula ? " · CC " + escHtml(d.cedula) : ""}</div>
          ${d.trabajadorId ? `<div style="font-size:0.7rem;color:#1a9e5c;margin-top:1px">🔗 Vinculado a nómina</div>` : ""}
          <div style="display:flex;gap:0.4rem;margin-top:5px;flex-wrap:wrap">
            <span style="background:${d.jornada === "mañana" ? "#fff3e0" : d.jornada === "tarde" ? "#ede7f6" : "#e3f2fd"};color:${d.jornada === "mañana" ? "#e65100" : d.jornada === "tarde" ? "#4527a0" : "#0d47a1"};padding:2px 8px;border-radius:20px;font-size:0.7rem;font-weight:600">${d.jornada === "mañana" ? "🌅 Mañana" : d.jornada === "tarde" ? "🌆 Tarde" : "🌓 Ambas"}</span>
            ${d.controlEstudio ? `<span style="background:#fff8e1;color:#7a5c00;padding:2px 8px;border-radius:20px;font-size:0.7rem;font-weight:700">🗂️ Control de estudio (carga todas las notas)</span>` : ""}
            ${d.grado ? `<span style="background:#e8f5e9;color:#2e7d32;padding:2px 8px;border-radius:20px;font-size:0.7rem;font-weight:600">📚 ${escHtml(d.grado)}</span>` : ""}
            ${(d.materias || []).map((m) => `<span style="background:#e3f2fd;color:#0d47a1;padding:2px 8px;border-radius:20px;font-size:0.7rem">${escHtml(m)}</span>`).join("")}
          </div>
        </div>
        <div style="display:flex;gap:0.4rem;flex-shrink:0">
          <button class="btn btn-sm" style="background:#e8f0fe;color:#003366;padding:0.3rem 0.6rem;font-size:0.72rem" onclick="abrirModalEditarDocente('${d.id}')">✏️</button>
          <button class="btn btn-sm" style="background:${d.activo === false ? "#e8f5e9" : "#fff3e0"};color:${d.activo === false ? "#2e7d32" : "#e65100"};padding:0.3rem 0.6rem;font-size:0.72rem" onclick="toggleActivoDocente('${d.id}',${d.activo === false})">${d.activo === false ? "✅ Activar" : "⏸️ Desactivar"}</button>
          <button class="btn btn-danger btn-sm" style="padding:0.3rem 0.6rem;font-size:0.72rem" onclick="eliminarDocente('${d.id}')">🗑️</button>
        </div>
      </div>
    </div>`
      )
      .join("")}
  </div>`
  }`;
}
// En Materias se elige un año de media general o la lista de primaria (todos los grados) o de preescolar
const NIVELES_MATERIAS = [
  ["nivel:primaria", "Primaria (1er a 6to grado)"],
  ["nivel:preescolar", "Preescolar"],
];
const nivelDeClave = (clave) => (String(clave).startsWith("nivel:") ? clave.slice(6) : null);
const nombreListaMaterias = (clave) => (NIVELES_MATERIAS.find(([k]) => k === clave) || [clave, clave])[1];
// La lista que se está editando. La de primaria o preescolar arranca con la de siempre si nunca se guardó.
function listaMaterias(clave) {
  const nivel = nivelDeClave(clave);
  if (nivel) {
    if (!Array.isArray(configAreas[nivel]) || !configAreas[nivel].length) configAreas[nivel] = areasDeNivel(nivel);
    return configAreas[nivel];
  }
  if (!configMaterias[clave]) configMaterias[clave] = [];
  return configMaterias[clave];
}
function renderConfigMaterias() {
  const grado = filtros.gradoConfig || GRADOS_MG[0];
  const nivel = nivelDeClave(grado);
  const mats = nivel ? listaMaterias(grado) : configMaterias[grado] || [];
  const nombre = escHtml(nombreListaMaterias(grado));
  const chip = (g, texto, color) =>
    `<button onclick="filtros.gradoConfig='${g}';renderTabContent()" style="padding:0.4rem 0.85rem;border-radius:20px;border:2px solid ${grado === g ? color : "#dde3f0"};background:${grado === g ? color : "#f8faff"};color:${grado === g ? "#fff" : "#555"};font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">${escHtml(texto)}</button>`;
  return `
  <div style="margin-bottom:1rem">
    <label style="font-size:0.8rem;font-weight:700;color:#003366;display:block;margin-bottom:0.4rem">Selecciona el grado de Media General</label>
    <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
      ${GRADOS_MG.map((g) => chip(g, g, "#003366")).join("")}
    </div>
    <label style="font-size:0.8rem;font-weight:700;color:#1a9e5c;display:block;margin:0.75rem 0 0.4rem">O las áreas de Primaria y Preescolar</label>
    <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
      ${NIVELES_MATERIAS.map(([k, t]) => chip(k, t, "#1a9e5c")).join("")}
    </div>
  </div>
  ${
    nivel
      ? `<div class="ayuda" style="margin-bottom:0.75rem">Esta lista es la misma para todos los grados de ${nivel === "primaria" ? "primaria" : "preescolar"}: sale en Notas, en Indicadores y en la boleta, en este orden.
      Si quitas o le cambias el nombre a un área, las notas e indicadores que ya estaban cargados con el nombre anterior no se borran, pero dejan de verse; si la vuelves a poner con el mismo nombre, aparecen otra vez.${nivel === "primaria" ? " «Inglés» se imprime como «Inglés y Computación»." : ""}</div>`
      : ""
  }
  <div style="background:#f8faff;border-radius:12px;padding:1rem;margin-bottom:1rem">
    <div style="font-weight:700;color:#003366;margin-bottom:0.75rem;font-size:0.88rem">📚 ${nivel ? "Áreas" : "Materias"} de ${nombre} <span style="font-weight:400;color:#888">(${mats.length})</span></div>
    ${mats.length === 0 ? `<div style="color:#aaa;font-size:0.82rem;text-align:center;padding:1rem">Sin materias asignadas. Agrega la primera.</div>` : ""}
    <div style="display:flex;flex-direction:column;gap:0.4rem;margin-bottom:0.75rem">
      ${mats
        .map(
          (m, i) => `
      <div style="display:flex;align-items:center;gap:0.5rem;background:#fff;border-radius:8px;padding:0.5rem 0.75rem;border:1px solid #e0e8f0">
        <span style="font-size:0.82rem;color:#333;flex:1">${escHtml(m)}</span>
        <button onclick="moverMateria('${grado}',${i},-1)" style="padding:0.15rem 0.4rem;border:none;background:#f0f4ff;border-radius:4px;cursor:pointer;font-size:0.75rem" ${i === 0 ? "disabled" : ""}>▲</button>
        <button onclick="moverMateria('${grado}',${i},1)" style="padding:0.15rem 0.4rem;border:none;background:#f0f4ff;border-radius:4px;cursor:pointer;font-size:0.75rem" ${i === mats.length - 1 ? "disabled" : ""}>▼</button>
        <button onclick="eliminarMateria('${grado}',${i})" style="padding:0.15rem 0.5rem;border:none;background:#fef0f0;color:#e53e3e;border-radius:4px;cursor:pointer;font-size:0.75rem">✕</button>
      </div>`
        )
        .join("")}
    </div>
    <div style="display:flex;gap:0.5rem">
      <input class="inp" id="nueva-materia" placeholder="Nombre ${nivel ? "del área" : "de la materia"}..." style="flex:1;padding:0.5rem 0.75rem;font-size:0.82rem" onkeydown="if(event.key==='Enter')agregarMateria('${grado}')"/>
      <button class="btn btn-primary btn-sm" onclick="agregarMateria('${grado}')">+ Agregar</button>
    </div>
  </div>
  <button class="btn btn-primary" onclick="guardarMaterias('${grado}')">💾 Guardar ${nivel ? "áreas" : "materias"} de ${nombre}</button>
  ${nivel ? `<button class="btn btn-gray" style="margin-left:0.5rem" onclick="restaurarAreas('${grado}')">↺ Volver a la lista original</button>` : ""}`;
}
function renderConfigIndicadores() {
  const grado = filtros.gradoIndConfig || GRADOS_PRIM[0];
  const esMaternal = ["Maternal", "Nivel I", "Nivel II", "Nivel III"].includes(grado);
  const areas = areasDeNivel(esMaternal ? "preescolar" : "primaria");
  const area = filtros.areaIndConfig || areas[0];
  const lapso = filtros.lapsoIndConfig || LAPSOS[0];
  // Cada lapso tiene sus indicadores; si el lapso todavía no tiene lista propia se muestra la de todo el año y
  // se copia al lapso apenas se cambie algo (ver getIndicadores en vistas/notas.js)
  const key = claveIndicadores(grado, area, lapso);
  const base = claveIndicadores(grado, area);
  const inds = getIndicadores(grado, area, lapso);
  const heredada = !configIndicadores[key] && inds.length > 0;
  const proy = claveProyecto(grado, lapso);

  return `
  <div style="margin-bottom:1rem">
    <label style="font-size:0.8rem;font-weight:700;color:#003366;display:block;margin-bottom:0.4rem">Grado</label>
    <div style="display:flex;gap:0.3rem;flex-wrap:wrap;margin-bottom:0.75rem">
      ${GRADOS_PRIM.map((g) => `<button onclick="filtros.gradoIndConfig='${g}';filtros.areaIndConfig=null;renderTabContent()" style="padding:0.35rem 0.7rem;border-radius:20px;border:2px solid ${grado === g ? "#003366" : "#dde3f0"};background:${grado === g ? "#003366" : "#f8faff"};color:${grado === g ? "#fff" : "#555"};font-size:0.72rem;font-weight:600;cursor:pointer;font-family:inherit">${g}</button>`).join("")}
    </div>
    <label style="font-size:0.8rem;font-weight:700;color:#003366;display:block;margin-bottom:0.4rem">Área / Materia</label>
    <div style="display:flex;gap:0.3rem;flex-wrap:wrap">
      ${areas.map((a) => `<button onclick="filtros.areaIndConfig='${a}';renderTabContent()" style="padding:0.35rem 0.7rem;border-radius:20px;border:2px solid ${area === a ? "#1a9e5c" : "#dde3f0"};background:${area === a ? "#1a9e5c" : "#f8faff"};color:${area === a ? "#fff" : "#555"};font-size:0.72rem;font-weight:600;cursor:pointer;font-family:inherit">${escHtml(nombreArea(grado, a))}</button>`).join("")}
    </div>
    <label style="font-size:0.8rem;font-weight:700;color:#003366;display:block;margin:0.75rem 0 0.4rem">Lapso</label>
    <div class="stabs" style="margin-bottom:0">
      ${LAPSOS.map((l) => `<button class="stab ${lapso === l ? "active" : ""}" onclick="filtros.lapsoIndConfig='${l}';renderTabContent()">${l}</button>`).join("")}
    </div>
  </div>
  <div class="field" style="margin-bottom:1rem"><label class="field-label">📌 Nombre del proyecto de ${escHtml(grado)} en el ${escHtml(lapso)} <span style="font-weight:400;color:#888">(sale en la boleta; es el mismo para todas las áreas)</span></label>
    <input class="inp" id="proyecto-lapso" value="${escHtml(configIndicadores[proy] || "")}" placeholder="Ej.: Pensamiento Lógico Matemático: la clave para tomar mejores decisiones" oninput="configIndicadores['${escJs(proy)}'] = this.value.trim()"/></div>
  <div style="background:#f8faff;border-radius:12px;padding:1rem;margin-bottom:1rem">
    <div style="font-weight:700;color:#003366;margin-bottom:0.75rem;font-size:0.88rem">📋 Indicadores: ${escHtml(nombreArea(grado, area))} — ${escHtml(grado)} — ${escHtml(lapso)} <span style="font-weight:400;color:#888">(${inds.length})</span></div>
    ${heredada ? `<div class="ayuda" style="margin-bottom:0.6rem">Este lapso todavía usa los indicadores de todo el año. Si agregas o quitas uno, el cambio queda solo para el ${escHtml(lapso)}.</div>` : ""}
    ${inds.length === 0 ? `<div style="color:#aaa;font-size:0.82rem;text-align:center;padding:1rem">Sin indicadores. Agrega el primero.</div>` : ""}
    <div style="display:flex;flex-direction:column;gap:0.4rem;margin-bottom:0.75rem">
      ${inds
        .map(
          (ind, i) => `
      <div style="display:flex;align-items:center;gap:0.5rem;background:#fff;border-radius:8px;padding:0.5rem 0.75rem;border:1px solid #e0e8f0">
        <span style="font-size:0.75rem;font-weight:700;color:#888;min-width:20px">${i + 1}.</span>
        <span style="font-size:0.82rem;color:#333;flex:1">${escHtml(ind)}</span>
        <button onclick="eliminarIndicador('${escJs(key)}',${i},'${escJs(base)}')" style="padding:0.15rem 0.5rem;border:none;background:#fef0f0;color:#e53e3e;border-radius:4px;cursor:pointer;font-size:0.75rem">✕</button>
      </div>`
        )
        .join("")}
    </div>
    <div style="display:flex;gap:0.5rem">
      <input class="inp" id="nuevo-indicador" placeholder="Descripción del indicador..." style="flex:1;padding:0.5rem 0.75rem;font-size:0.82rem" onkeydown="if(event.key==='Enter')agregarIndicador('${escJs(key)}','${escJs(base)}')"/>
      <button class="btn btn-primary btn-sm" onclick="agregarIndicador('${escJs(key)}','${escJs(base)}')">+ Agregar</button>
    </div>
  </div>
  <button class="btn btn-primary" onclick="guardarIndicadores()">💾 Guardar indicadores y proyecto</button>`;
}
// ── PROFESORES: quién da cada materia (sale en Notas, en la sábana y en la boleta de Primaria) ──
// «🪄 Llenar solo» propone los nombres (servicios/horarios.js → sugerirProfesor) sin guardar nada: quedan en amarillo
// para revisarlos, y solo «💾 Guardar» los escribe en config/profesores.
let profBorrador = null; // {"grado::materia": nombre} mientras se edita; null = lo guardado
let profSugeridos = {}; // {"grado::materia": {fuente, aviso}} de la última vez que se llenó solo
function filasProfesores() {
  const media = [
    ...new Set([...GRADOS_MG, ...Object.keys(configMaterias || {}).filter((g) => getNivel(g) === "media")]),
  ]
    .sort(ordenGrados)
    .map((g) => ({ titulo: g, filas: (configMaterias[g] || []).map((m) => ({ grado: g, materia: m })) }));
  const aula = {
    titulo: "Inicial y Primaria (docente de aula)",
    filas: GRADOS_PRIM.map((g) => ({ grado: g, materia: DOCENTE_DE_AULA })),
  };
  return [...media, aula];
}
const claveProf = (f) => f.grado + "::" + f.materia;
const valorProf = (f) =>
  profBorrador && claveProf(f) in profBorrador ? profBorrador[claveProf(f)] : profesorGuardado(f.grado, f.materia);
function renderConfigProfesores() {
  const grupos = filasProfesores();
  let n = 0;
  const filas = [];
  const html = grupos
    .map((gr) => {
      if (!gr.filas.length)
        return `<div class="prof-grupo" style="margin-bottom:0.8rem"><div style="font-weight:700;color:#003366">${escHtml(gr.titulo)}</div><div style="font-size:0.78rem;color:#888">Sin materias: agrégalas primero en 📚 Materias.</div></div>`;
      return `<div class="prof-grupo" style="margin-bottom:0.8rem"><div style="font-weight:700;color:#003366;margin-bottom:0.3rem">${escHtml(gr.titulo)}</div>
      <table style="width:100%;border-collapse:collapse;font-size:0.8rem">${gr.filas
        .map((f) => {
          const i = n++;
          filas.push(f);
          const sug = profSugeridos[claveProf(f)];
          const nuevo = sug && sug.nombre && profBorrador && profBorrador[claveProf(f)] === sug.nombre;
          const etiqueta = sug
            ? (nuevo
                ? sug.fuente === "fotos"
                  ? "📷 de las fotos de horarios"
                  : "📋 de Nómina / perfil del docente"
                : "") + (sug.aviso ? `<div style="color:#c05621">⚠️ ${escHtml(sug.aviso)}</div>` : "")
            : "";
          return `<tr class="prof-fila" style="border-bottom:1px dashed #eef2f9">
          <td style="padding:0.3rem 0.4rem;width:42%">${escHtml(f.materia === DOCENTE_DE_AULA ? f.grado : f.materia)}</td>
          <td style="padding:0.25rem 0.4rem"><input class="inp prof-inp" id="prof-${i}" list="prof-nombres" value="${escHtml(valorProf(f))}" placeholder="Nombre del profesor" style="padding:0.35rem 0.6rem;font-size:0.8rem${nuevo || (sug && sug.aviso) ? ";background:#fff8e1" : ""}" oninput="cambiarProfesor(${i},this.value)"/>
          ${etiqueta ? `<div style="font-size:0.7rem;color:#7a5c00;margin-top:2px">${etiqueta}</div>` : ""}</td></tr>`;
        })
        .join("")}</table></div>`;
    })
    .join("");
  window._filasProf = filas;
  const nombres = [
    ...new Set(
      (trabajadores || [])
        .filter((t) => t.activo !== false)
        .map((t) => t.nombre)
        .filter(Boolean)
    ),
  ];
  return `<div class="ayuda" style="margin-bottom:0.75rem">El nombre de cada profesor sale debajo de su materia en Notas y en la sábana, y el docente de aula en la boleta de Primaria.
    Pulsa <strong>🪄 Llenar solo</strong>: pone los que faltan según Nómina («Clases que da») y las fotos de los horarios. No se guarda nada hasta que revises lo amarillo y pulses <strong>💾 Guardar</strong>.</div>
  <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.75rem">
    <button class="btn btn-primary btn-sm" id="prof-llenar" onclick="llenarProfesoresSolo()">🪄 Llenar solo lo que falta</button>
    ${profBorrador ? `<button class="btn btn-gray btn-sm" onclick="profBorrador=null;profSugeridos={};renderTabContent()">Descartar cambios</button>` : ""}
  </div>
  <datalist id="prof-nombres">${nombres.map((x) => `<option value="${escHtml(x)}"></option>`).join("")}</datalist>
  ${html}
  <div id="prof-err"></div>
  <button class="btn btn-primary" id="prof-guardar" onclick="guardarProfesores()">💾 Guardar profesores</button>`;
}
function cambiarProfesor(i, valor) {
  const f = (window._filasProf || [])[i];
  if (!f) return;
  profBorrador = profBorrador || {};
  profBorrador[claveProf(f)] = valor;
}
function llenarProfesoresSolo() {
  profBorrador = profBorrador || {};
  profSugeridos = {};
  let puestos = 0,
    avisos = 0;
  filasProfesores().forEach((gr) =>
    gr.filas.forEach((f) => {
      if (String(valorProf(f)).trim()) return; // lo que ya tiene nombre no se toca
      const s = sugerirProfesor(f.grado, f.materia);
      if (!s.nombre && !s.aviso) return;
      profSugeridos[claveProf(f)] = s;
      if (s.nombre) {
        profBorrador[claveProf(f)] = s.nombre;
        puestos++;
      }
      if (s.aviso) avisos++;
    })
  );
  renderTabContent();
  mostrarToast(
    puestos || avisos
      ? `🪄 ${puestos} nombre${puestos === 1 ? "" : "s"} puesto${puestos === 1 ? "" : "s"}${avisos ? " · " + avisos + " para revisar" : ""}. Revisa y guarda.`
      : "No encontré más profesores: escribe los que faltan"
  );
}
async function guardarProfesores() {
  const lista = {};
  filasProfesores().forEach((gr) =>
    gr.filas.forEach((f) => {
      const v = String(valorProf(f) || "").trim();
      if (!v) return;
      (lista[f.grado] = lista[f.grado] || {})[f.materia] = v;
    })
  );
  try {
    await db.collection("config").doc("profesores").set(lista);
    configProfesores = lista;
    profBorrador = null;
    profSugeridos = {};
    renderTabContent();
    mostrarToast("✅ Profesores guardados");
  } catch (e) {
    mostrarError("prof-err", "No se pudo guardar: " + e.message);
  }
}
// ── INSTITUCIÓN ──
function renderConfigInstitucion() {
  const inst = configInst;
  return `
  <div class="form-grid">
    <div class="field"><label class="field-label">Código del plantel</label>
      <input class="inp" id="inst-codigo" value="${escHtml(inst.codigo) || "PD13831519"}" placeholder="PD13831519"/></div>
    <div class="field"><label class="field-label">Nombre del plantel</label>
      <input class="inp" id="inst-nombre" value="${escHtml(inst.nombre) || "U.E.P. Josefa Joaquina Sánchez"}" placeholder="Nombre del plantel"/></div>
    <div class="field"><label class="field-label">Dirección</label>
      <input class="inp" id="inst-direccion" value="${escHtml(inst.direccion) || "Turumo - Caucagüita, Estado Miranda"}" placeholder="Dirección"/></div>
    <div class="field"><label class="field-label">RIF del plantel</label>
      <input class="inp" id="inst-rif" value="${escHtml(inst.rif) || RIF_COLEGIO}" placeholder="J-12345678-9"/></div>
    <div class="field"><label class="field-label">Salario mínimo mensual (Bs.) <span style="font-weight:400;color:#888">(para la nómina)</span></label>
      <input class="inp" id="inst-salmin" inputmode="decimal" value="${escHtml(String(inst.salarioMinimoBs || SALARIO_MINIMO_BS).replace(".", ","))}" placeholder="130"/></div>
    <div class="field"><label class="field-label">Directora</label>
      <input class="inp" id="inst-directora" value="${escHtml(inst.directora) || "Lic. Ligia Herrera"}" placeholder="Nombre y título"/></div>
    <div class="field"><label class="field-label">Cédula de la directora <span style="font-weight:400;color:#888">(para las constancias)</span></label>
      <input class="inp" id="inst-cedula-directora" value="${escHtml(inst.cedulaDirectora) || ""}" placeholder="V-12345678"/></div>
    <div class="field"><label class="field-label">Coordinadora de Media General</label>
      <input class="inp" id="inst-coordinador" value="${escHtml(inst.coordinador) || "Lic. Carlos Carrascal"}" placeholder="Nombre y título"/></div>
    <div class="field"><label class="field-label">Coordinadora de Primaria</label>
      <input class="inp" id="inst-coordinador-prim" value="${escHtml(inst.coordinadorPrimaria) || ""}" placeholder="Nombre y título"/></div>
    <div class="field"><label class="field-label">Coordinadora de Educación Inicial</label>
      <input class="inp" id="inst-coordinador-ini" value="${escHtml(inst.coordinadorInicial) || ""}" placeholder="Nombre y título"/></div>
    <div class="field" style="grid-column:1/-1"><label class="field-label">Profesores guía de Media General <span style="font-weight:400;color:#888">(firman el boletín)</span></label>
      <div class="form-grid">${[
        ...new Set([...GRADOS_MG, ...Object.keys(configMaterias || {}).filter((g) => getNivel(g) === "media")]),
      ]
        .sort(ordenGrados)
        .map(
          (g) =>
            `<div class="field" style="margin:0"><label class="field-label" style="font-weight:400">${escHtml(g)}</label><input class="inp inst-guia" data-grado="${escHtml(g)}" value="${escHtml((inst.guias || {})[g] || "")}" placeholder="Nombre del profesor guía"/></div>`
        )
        .join("")}</div></div>
    <div class="field" style="grid-column:1/-1"><label class="field-label">🏛️ Logo del Ministerio del Poder Popular para la Educación <span style="font-weight:400;color:#888">(sale en las constancias de estudio, arriba a la derecha)</span></label>
      <div style="display:flex;gap:0.75rem;align-items:center;flex-wrap:wrap">
        ${
          logoSeguro(configLogos.ministerio)
            ? `<img src="${logoSeguro(configLogos.ministerio)}" alt="Logo del Ministerio" class="logo-ministerio-vista" style="height:56px;max-width:200px;object-fit:contain;border:1px solid #e3e7ef;border-radius:6px;padding:4px;background:#fff"/>`
            : `<span style="font-size:0.75rem;color:#888">Todavía no hay logo</span>`
        }
        <input type="file" accept="image/png,image/jpeg,image/webp" id="inst-logo-min" class="inp" style="max-width:280px" onchange="subirLogoMinisterio(this)"/>
        ${logoSeguro(configLogos.ministerio) ? `<button class="btn btn-gray btn-sm" onclick="quitarLogoMinisterio()">Quitar</button>` : ""}
      </div>
      <div class="ayuda" style="margin-top:0.3rem">Puedes sacarlo del Word de la matrícula: clic derecho sobre el logo → «Guardar como imagen». Se guarda apenas lo eliges.</div></div>
    <div class="field"><label class="field-label">Año escolar actual</label>
      <input class="inp" id="inst-anio" value="${escHtml(inst.anioEscolar) || "2025-2026"}" placeholder="2025-2026"/></div>
  </div>
  <div style="margin-top:1rem">
    <button class="btn btn-primary" onclick="guardarInstitucion()">💾 Guardar datos institucionales</button>
  </div>`;
}
// ── Acciones de configuración: materias, indicadores, institución y docentes ──

function agregarMateria(grado) {
  const inp = document.getElementById("nueva-materia");
  if (!inp || !inp.value.trim()) return;
  const lista = listaMaterias(grado);
  const nombre = inp.value.trim();
  if (!lista.includes(nombre)) {
    lista.push(nombre);
    inp.value = "";
    renderTabContent();
  }
}
function eliminarMateria(grado, idx) {
  const aviso = nivelDeClave(grado)
    ? "¿Quitar esta área? Las notas e indicadores ya cargados no se borran, pero dejan de verse mientras no esté en la lista."
    : "¿Eliminar esta materia?";
  if (!confirm(aviso)) return;
  listaMaterias(grado).splice(idx, 1);
  renderTabContent();
}
function moverMateria(grado, idx, dir) {
  const arr = listaMaterias(grado);
  const newIdx = idx + dir;
  if (newIdx < 0 || newIdx >= arr.length) return;
  [arr[idx], arr[newIdx]] = [arr[newIdx], arr[idx]];
  renderTabContent();
}
async function guardarMaterias(grado) {
  const nivel = nivelDeClave(grado);
  try {
    if (nivel) {
      const lista = listaMaterias(grado);
      if (!lista.length) return alert("La lista no puede quedar vacía: agrega al menos un área.");
      await db
        .collection("config")
        .doc("areas")
        .set({ [nivel]: lista }, { merge: true });
    } else await db.collection("config").doc("materias").set(configMaterias, { merge: true });
    mostrarToast("✅ " + (nivel ? "Áreas" : "Materias") + " de " + nombreListaMaterias(grado) + " guardadas");
  } catch (e) {
    alert("Error: " + e.message);
  }
}
// Deja la lista de primaria o preescolar como venía en la app (sin guardar hasta que se toque «Guardar»)
function restaurarAreas(grado) {
  const nivel = nivelDeClave(grado);
  if (!nivel || !confirm("¿Volver a la lista original de áreas? Luego toca «Guardar» para que quede.")) return;
  configAreas[nivel] = [...(nivel === "preescolar" ? AREAS_MATERNAL : AREAS_PRIMARIA)];
  renderTabContent();
}
// La lista propia del lapso arranca como copia de la de todo el año (base), para no mover las notas ya cargadas
function listaIndicadores(key, base) {
  if (!configIndicadores[key]) configIndicadores[key] = [...((base && configIndicadores[base]) || [])];
  return configIndicadores[key];
}
function agregarIndicador(key, base) {
  const inp = document.getElementById("nuevo-indicador");
  if (!inp || !inp.value.trim()) return;
  listaIndicadores(key, base).push(inp.value.trim());
  inp.value = "";
  renderTabContent();
}
function eliminarIndicador(key, idx, base) {
  if (!confirm("¿Eliminar este indicador?")) return;
  listaIndicadores(key, base).splice(idx, 1);
  renderTabContent();
}
async function guardarIndicadores() {
  try {
    await db.collection("config").doc("indicadores").set(configIndicadores, { merge: true });
    mostrarToast("✅ Indicadores guardados");
  } catch (e) {
    alert("Error: " + e.message);
  }
}
async function guardarInstitucion() {
  const datos = {
    codigo: document.getElementById("inst-codigo").value.trim(),
    nombre: document.getElementById("inst-nombre").value.trim(),
    direccion: document.getElementById("inst-direccion").value.trim(),
    rif: normalizarRif(document.getElementById("inst-rif").value),
    directora: document.getElementById("inst-directora").value.trim(),
    cedulaDirectora: document.getElementById("inst-cedula-directora").value.trim(),
    coordinador: document.getElementById("inst-coordinador").value.trim(),
    coordinadorPrimaria: document.getElementById("inst-coordinador-prim").value.trim(),
    coordinadorInicial: document.getElementById("inst-coordinador-ini").value.trim(),
    guias: Object.fromEntries(
      [...document.querySelectorAll(".inst-guia")].map((i) => [i.dataset.grado, i.value.trim()]).filter(([, v]) => v)
    ),
    anioEscolar: document.getElementById("inst-anio").value.trim(),
    salarioMinimoBs: r2(parseFmt(document.getElementById("inst-salmin").value)) || SALARIO_MINIMO_BS,
  };
  try {
    await db.collection("config").doc("institucion").set(datos);
    configInst = datos;
    mostrarToast("✅ Datos institucionales guardados");
  } catch (e) {
    alert("Error: " + e.message);
  }
}
// Solo se muestra una imagen guardada por la propia plataforma (PNG o JPEG en base64)
const logoSeguro = (u) => (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u || "") ? u : "");
// Achica la imagen (máximo 480 px de lado) y la guarda en config/logos
function subirLogoMinisterio(input) {
  const archivo = input.files && input.files[0];
  if (!archivo) return;
  const lector = new FileReader();
  lector.onload = () => {
    const img = new Image();
    img.onload = async () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      let url = c.toDataURL("image/png");
      if (url.length > 600000) url = c.toDataURL("image/jpeg", 0.9);
      try {
        await db.collection("config").doc("logos").set({ ministerio: url }, { merge: true });
        configLogos.ministerio = url;
        renderTabContent();
        mostrarToast("✅ Logo del Ministerio guardado: ya sale en las constancias");
      } catch (e) {
        alert("No se pudo guardar el logo: " + e.message);
      }
    };
    img.onerror = () => alert("Ese archivo no es una imagen que se pueda leer. Usa PNG o JPG.");
    img.src = lector.result;
  };
  lector.readAsDataURL(archivo);
}
async function quitarLogoMinisterio() {
  if (!confirm("¿Quitar el logo del Ministerio de las constancias?")) return;
  try {
    await db.collection("config").doc("logos").set({ ministerio: "" }, { merge: true });
    configLogos.ministerio = "";
    renderTabContent();
  } catch (e) {
    alert("Error: " + e.message);
  }
}
async function toggleActivoDocente(id, activar) {
  try {
    await db.collection("usuarios").doc(id).update({ activo: activar });
    const d = configDocentes.find((d) => d.id === id);
    if (d) d.activo = activar;
    renderTabContent();
    mostrarToast(activar ? "✅ Docente activado" : "⏸️ Docente desactivado");
  } catch (e) {
    alert("Error: " + e.message);
  }
}
async function eliminarDocente(id) {
  if (!confirm("¿Eliminar este docente? Esta acción no se puede deshacer.")) return;
  try {
    await db.collection("usuarios").doc(id).delete();
    configDocentes = configDocentes.filter((d) => d.id !== id);
    renderTabContent();
    mostrarToast("🗑️ Docente eliminado");
  } catch (e) {
    alert("Error: " + e.message);
  }
}
function abrirModalNuevoDocente() {
  abrirModal({ tipo: "nuevo-docente" });
}
function abrirModalEditarDocente(id) {
  abrirModal({ tipo: "editar-docente", id });
}
function renderModalDocente(docenteId) {
  const isEdit = !!docenteId;
  const d = isEdit ? configDocentes.find((x) => x.id === docenteId) || {} : {};
  const jornada = d.jornada || "mañana";
  const grados_mg = ["1er Año", "2do Año", "3er Año", "4to Año", "5to Año"];

  return `<div class="modal-bg"><div class="modal">
    <div class="modal-header">
      <h3>${isEdit ? "✏️ Editar Docente" : "➕ Nuevo Docente"}</h3>
      <button class="modal-close-x" onclick="cerrarModal()">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-grid">
        <div class="field"><label class="field-label">Nombre completo *</label>
          <div style="position:relative">
            <input class="inp" id="doc-nombre" value="${escHtml(d.nombre) || ""}" placeholder="Escribe el nombre o selecciona de nómina..." oninput="buscarTrabajadorDoc(this.value)" autocomplete="off"/>
            <div id="doc-trab-sugerencias" style="position:absolute;top:100%;left:0;right:0;background:#fff;border:1.5px solid #003366;border-radius:0 0 10px 10px;z-index:99;display:none;max-height:180px;overflow-y:auto;box-shadow:0 8px 20px rgba(0,51,102,0.15)"></div>
          </div>
          <div style="font-size:0.72rem;color:#888;margin-top:3px">💡 Escribe el nombre para buscar en el personal de nómina</div>
        </div>
        <div class="field"><label class="field-label">Cédula</label>
          <input class="inp" id="doc-cedula" value="${escHtml(d.cedula) || ""}" placeholder="Se rellena automáticamente" readonly style="background:#f0f4ff;color:#003366"/></div>
        <div class="field"><label class="field-label">Cargo</label>
          <input class="inp" id="doc-cargo" value="${escHtml(d.cargo) || ""}" placeholder="Se rellena automáticamente" readonly style="background:#f0f4ff;color:#003366"/></div>
        <div class="field"><label class="field-label">Correo electrónico *</label>
          <input class="inp" id="doc-correo" type="email" value="${escHtml(d.correo) || ""}" placeholder="correo@ejemplo.com" ${isEdit ? "readonly style='background:#f0f4ff'" : ""}/></div>
        ${
          !isEdit
            ? `<div class="field"><label class="field-label">Contraseña temporal *</label>
          <input class="inp" id="doc-pass" type="password" placeholder="Mínimo 6 caracteres"/></div>`
            : ""
        }
        <label class="field" style="grid-column:1/-1;display:flex;gap:0.5rem;align-items:flex-start;cursor:pointer;background:#fff8e1;border-radius:10px;padding:0.6rem 0.75rem">
          <input type="checkbox" id="doc-control" ${d.controlEstudio ? "checked" : ""} style="margin-top:3px"/>
          <span><strong>🗂️ Control de estudio</strong><br/><span style="font-size:0.74rem;color:#666">Carga las notas de todos los grados y materias (no hace falta asignarle grado ni materias).</span></span>
        </label>
        <div class="field" style="grid-column:1/-1"><label class="field-label">Jornada *</label>
          <div style="display:flex;gap:0.5rem">
            ${[
              ["mañana", "🌅 Mañana (Primaria)"],
              ["tarde", "🌆 Tarde (Media General)"],
              ["ambas", "🌓 Ambas"],
            ]
              .map(
                ([v, l]) => `
            <button onclick="selJornadaDoc('${v}')" id="jorn-${v}" style="flex:1;padding:0.5rem;border-radius:8px;border:2px solid ${jornada === v ? "#003366" : "#dde3f0"};background:${jornada === v ? "#003366" : "#f8faff"};color:${jornada === v ? "#fff" : "#555"};font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">${l}</button>`
              )
              .join("")}
          </div>
        </div>
        <div class="field" style="grid-column:1/-1" id="doc-grado-box">
          <label class="field-label">Grado asignado (Primaria)</label>
          <select class="inp" id="doc-grado">
            <option value="">Sin grado específico</option>
            ${GRADOS_PRIM.map((g) => `<option value="${g}" ${d.grado === g ? "selected" : ""}>${g}</option>`).join("")}
          </select>
        </div>
        <div class="field" style="grid-column:1/-1" id="doc-mats-box">
          <label class="field-label">Materias asignadas (Media General)</label>
          <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.5rem" id="doc-mats-sel">
            ${Object.entries(configMaterias)
              .map(([grado, mats]) =>
                mats
                  .map((m) => {
                    const key = grado + "::" + m;
                    const sel = (d.materias || []).some((x) => x === key);
                    return `<button onclick="toggleMatDoc('${escJs(key)}',this)" style="padding:0.3rem 0.65rem;border-radius:20px;border:2px solid ${sel ? "#003366" : "#dde3f0"};background:${sel ? "#003366" : "#f8faff"};color:${sel ? "#fff" : "#555"};font-size:0.72rem;cursor:pointer;font-family:inherit;font-weight:600" data-sel="${sel}">${grado}: ${escHtml(m)}</button>`;
                  })
                  .join("")
              )
              .join("")}
          </div>
          ${Object.keys(configMaterias).length === 0 ? `<div style="font-size:0.78rem;color:#888">Primero configura las materias en la pestaña Materias</div>` : ""}
        </div>
      </div>
      <div id="doc-err"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary" style="flex:1" onclick="${isEdit ? `guardarEditarDocente('${docenteId}')` : "guardarNuevoDocente()"}">
        ${isEdit ? "💾 Guardar cambios" : "➕ Crear docente"}
      </button>
      <button class="btn btn-gray" onclick="cerrarModal()">Cancelar</button>
    </div>
  </div></div>`;
}
function selJornadaDoc(v) {
  ["mañana", "tarde", "ambas"].forEach((j) => {
    const btn = document.getElementById("jorn-" + j);
    if (btn) {
      btn.style.border = j === v ? "2px solid #003366" : "2px solid #dde3f0";
      btn.style.background = j === v ? "#003366" : "#f8faff";
      btn.style.color = j === v ? "#fff" : "#555";
    }
  });
}
function toggleMatDoc(key, btn) {
  const sel = btn.dataset.sel === "true";
  btn.dataset.sel = (!sel).toString();
  btn.style.border = !sel ? "2px solid #003366" : "2px solid #dde3f0";
  btn.style.background = !sel ? "#003366" : "#f8faff";
  btn.style.color = !sel ? "#fff" : "#555";
}
async function guardarNuevoDocente() {
  const nombre = document.getElementById("doc-nombre").value.trim();
  const correo = document.getElementById("doc-correo").value.trim();
  const pass = document.getElementById("doc-pass").value.trim();
  const grado = document.getElementById("doc-grado")?.value || "";
  const jornada =
    document.querySelector("[id^='jorn-'][style*='background: rgb(0']")?.id?.replace("jorn-", "") || "mañana";
  const mats = [...document.querySelectorAll("#doc-mats-sel button[data-sel='true']")].map(
    (b) => b.dataset.sel && b.textContent
  );
  const materias = [...document.querySelectorAll("#doc-mats-sel button")]
    .filter((b) => b.dataset.sel === "true")
    .map((b) => b.getAttribute("onclick").match(/'([^']+)'/)[1]);

  if (!nombre || !correo || !pass) {
    mostrarError("doc-err", "Completa nombre, correo y contraseña");
    return;
  }
  if (pass.length < 6) {
    mostrarError("doc-err", "La contraseña debe tener al menos 6 caracteres");
    return;
  }

  try {
    // La cuenta se crea con una app secundaria: así NO se cierra la sesión del director y el perfil se guarda con sus permisos
    const appSec =
      (firebase.apps || []).find((a) => a.name === "docentes") ||
      firebase.initializeApp(firebase.app().options, "docentes");
    const authSec = appSec.auth();
    const cred = await authSec.createUserWithEmailAndPassword(correo, pass);
    try {
      await authSec.signOut();
    } catch (_) {}
    const cedula = document.getElementById("doc-cedula")?.value || "";
    const cargo = document.getElementById("doc-cargo")?.value || "";
    const trabajadorId = window._docTrabId || null;
    const datos = {
      nombre,
      correo,
      cedula,
      cargo,
      controlEstudio: !!(document.getElementById("doc-control") || {}).checked,
      rol: "docente",
      jornada,
      grado,
      materias,
      activo: true,
      uid: cred.user.uid,
      trabajadorId,
    };
    window._docTrabId = null;
    try {
      await db.collection("usuarios").doc(cred.user.uid).set(datos);
    } catch (e2) {
      mostrarError(
        "doc-err",
        `La cuenta se creó pero no se pudo guardar su perfil (${e2.message}). Revisa las reglas de Firestore.`
      );
      return;
    }
    configDocentes.push({ id: cred.user.uid, ...datos });
    cerrarModal();
    renderTabContent();
    mostrarToast("✅ Docente " + nombre + " creado exitosamente");
  } catch (e) {
    const yaExiste = e && e.code === "auth/email-already-in-use";
    mostrarError(
      "doc-err",
      yaExiste
        ? "Ese correo ya tiene una cuenta. Si el docente no aparece en la lista, elimina esa cuenta en Firebase → Authentication y vuelve a crearlo."
        : e.message
    );
  }
}
async function guardarEditarDocente(id) {
  const nombre = document.getElementById("doc-nombre").value.trim();
  const grado = document.getElementById("doc-grado")?.value || "";
  const jornadaBtns = ["mañana", "tarde", "ambas"];
  let jornada = "mañana";
  for (const j of jornadaBtns) {
    const b = document.getElementById("jorn-" + j);
    if (b && b.style.background.includes("0, 51, 102")) {
      jornada = j;
      break;
    }
  }
  const materias = [...document.querySelectorAll("#doc-mats-sel button")]
    .filter((b) => b.dataset.sel === "true")
    .map((b) => b.getAttribute("onclick").match(/'([^']+)'/)[1]);

  if (!nombre) {
    mostrarError("doc-err", "El nombre es obligatorio");
    return;
  }
  try {
    const controlEstudio = !!(document.getElementById("doc-control") || {}).checked;
    await db.collection("usuarios").doc(id).update({ nombre, jornada, grado, materias, controlEstudio });
    const d = configDocentes.find((x) => x.id === id);
    if (d) {
      d.nombre = nombre;
      d.jornada = jornada;
      d.grado = grado;
      d.controlEstudio = controlEstudio;
      d.materias = materias;
    }
    cerrarModal();
    renderTabContent();
    mostrarToast("✅ Docente actualizado");
  } catch (e) {
    mostrarError("doc-err", e.message);
  }
}
