// 🏆 Cuadro de honor (media general): los mejores promedios de un lapso o del año, en toda media general y en cada
// salón (año y sección: el mejor, o los 3, 5 o 10 mejores), y qué año tiene el mejor promedio. Lo usan el director
// y los docentes (📝 Notas → 🏆 Cuadro de honor), y se imprime para la cartelera o el acto.
// Para que sea justo, solo entra quien ya tiene nota en todas sus materias en ese período; por defecto tampoco quien
// tiene una materia reprobada (se puede incluir). Los empatados comparten el puesto. Cálculos: calificaciones.js.

const PERIODOS_HONOR = [["anio", "Todo el año"], ...LAPSOS.map((l) => [l, l])];
const MEDALLAS = ["🥇", "🥈", "🥉"];
const periodoHonor = () => (PERIODOS_HONOR.some(([k]) => k === filtros.honorPeriodo) ? filtros.honorPeriodo : "anio");
const conReprobadasHonor = () => filtros.honorReprobadas === true;
// Cuántos de cada salón (año y sección): 3 por defecto
const POR_SALON_HONOR = [1, 3, 5, 10];
const porSalonHonor = () =>
  POR_SALON_HONOR.includes(Number(filtros.honorPorSalon)) ? Number(filtros.honorPorSalon) : 3;
// Sin sección es la «U», como en la boleta y la ficha (seccionDe, calificaciones.js): así no sale un salón aparte
const nombreSalon = (est) => (est.grado || "") + " " + seccionDe(est);
const nombrePeriodoHonor = (p) => (p === "anio" ? "año escolar completo" : p);

// Nota de cada materia del estudiante en el período: la definitiva, o la del lapso (null = sin nota)
const notasPeriodoHonor = (est, periodo) =>
  getAreas(est.grado).map((m) => (periodo === "anio" ? definitivaDe(est, m).nota : notaLapsoDe(est, m, periodo).nota));

// Los primeros n puestos (los empatados comparten el puesto, así que pueden ser más de n estudiantes). Con el mismo
// promedio, el destacado en el desempate (servicios/calificaciones.js) va antes.
function puestosHonor(lista, n, periodo) {
  const d = (x) => (periodo && estaDestacado(x.est, periodo) ? 1 : 0);
  const orden = [...lista].sort((a, b) => b.promedio - a.promedio || d(b) - d(a) || ordenNombre(a.est, b.est));
  const r = [];
  for (let i = 0; i < orden.length; i++) {
    const igual = i > 0 && orden[i].promedio === orden[i - 1].promedio && d(orden[i]) === d(orden[i - 1]);
    const puesto = igual ? r[i - 1].puesto : i + 1;
    if (puesto > n) break;
    r.push({ ...orden[i], puesto });
  }
  return r;
}

// Promedio de cada año de media general en el período, del mejor al más bajo: el promedio de sus estudiantes (cada uno
// con las notas que ya tiene). Aquí cuentan todos, también los que tienen materias reprobadas.
// [{grado, promedio, conNotas, inscritos, reprobados}] (reprobados: estudiantes con alguna materia por debajo de 10)
function promediosPorAnio(periodo) {
  const porGrado = new Map();
  estudiantes
    .filter((e) => activo(e) && e.grado && getNivel(e.grado) === "media")
    .forEach((est) => {
      const g = porGrado.get(est.grado) || { grado: est.grado, proms: [], inscritos: 0, reprobados: 0 };
      g.inscritos++;
      const n = notasPeriodoHonor(est, periodo).filter((x) => x !== null);
      if (n.length) {
        g.proms.push(n.reduce((a, b) => a + b, 0) / n.length);
        if (n.some((x) => x < 10)) g.reprobados++;
      }
      porGrado.set(est.grado, g);
    });
  return [...porGrado.values()]
    .filter((g) => g.proms.length)
    .map((g) => ({
      grado: g.grado,
      promedio: unDecimal(g.proms.reduce((a, b) => a + b, 0) / g.proms.length),
      conNotas: g.proms.length,
      inscritos: g.inscritos,
      reprobados: g.reprobados,
    }))
    .sort((a, b) => b.promedio - a.promedio || ordenGrados(a.grado, b.grado));
}

// {general: top 10, porSalon: [{salon, lista: los n mejores, inscritos, sinNota, faltan, reprobada}],
//  anios: promediosPorAnio, incompletos, conReprobada}
// Cada salón dice por qué no entran sus estudiantes: cuántos no tienen nota en todas sus materias (y en cuáles
// falta, {materia: cuántos}) y cuántos tienen alguna reprobada. Así se ve qué falta cargar cuando un año no sale.
function cuadroHonor(periodo, incluirReprobadas, porSalon = 3) {
  const candidatos = [];
  const salonesMap = new Map();
  let incompletos = 0,
    conReprobada = 0;
  estudiantes
    .filter((e) => activo(e) && e.grado && getNivel(e.grado) === "media")
    .forEach((est) => {
      const nombre = nombreSalon(est);
      const sal = salonesMap.get(nombre) || { est, inscritos: 0, sinNota: 0, faltan: {}, reprobada: 0 };
      salonesMap.set(nombre, sal);
      sal.inscritos++;
      const materias = getAreas(est.grado);
      const n = notasPeriodoHonor(est, periodo);
      if (!n.length || n.some((x) => x === null)) {
        if (n.some((x) => x !== null)) incompletos++;
        sal.sinNota++;
        n.forEach((x, i) => x === null && (sal.faltan[materias[i]] = (sal.faltan[materias[i]] || 0) + 1));
        return;
      }
      const reprobadas = n.filter((x) => x < 10).length;
      if (reprobadas && !incluirReprobadas) {
        conReprobada++;
        sal.reprobada++;
        return;
      }
      candidatos.push({ est, promedio: unDecimal(n.reduce((a, b) => a + b, 0) / n.length), reprobadas });
    });
  // Cada salón: año y sección (si el año tiene una sola sección, es el año)
  const salones = [...salonesMap.entries()].sort(
    (a, b) =>
      ordenGrados(a[1].est.grado, b[1].est.grado) ||
      String(seccionDe(a[1].est)).localeCompare(String(seccionDe(b[1].est)))
  );
  return {
    general: puestosHonor(candidatos, 10, periodo),
    porSalon: salones.map(([salon, sal]) => ({
      salon,
      lista: puestosHonor(
        candidatos.filter((c) => nombreSalon(c.est) === salon),
        porSalon,
        periodo
      ),
      inscritos: sal.inscritos,
      sinNota: sal.sinNota,
      faltan: sal.faltan,
      reprobada: sal.reprobada,
    })),
    anios: promediosPorAnio(periodo),
    incompletos,
    conReprobada,
  };
}

// Por qué no entran los estudiantes de un salón: «12 sin nota en Química (12), Física (3) · 2 con materia reprobada»
function motivosSalonHonor(a) {
  const est = (n) => `${n} estudiante${n > 1 ? "s" : ""}`;
  const faltan = Object.entries(a.faltan)
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .map(([m, n]) => `${escHtml(m)} (${n})`)
    .join(", ");
  return [
    a.sinNota ? `${est(a.sinNota)} sin nota en: ${faltan}` : "",
    a.reprobada ? `${est(a.reprobada)} con alguna materia reprobada` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

const medallaHonor = (p) => MEDALLAS[p - 1] || p + "°";
function filaHonor(x, conAnio) {
  return `<tr><td class="honor-puesto">${medallaHonor(x.puesto)}</td><td style="text-align:left"><strong>${escHtml(x.est.nombre)}</strong>${
    x.reprobadas ? ` <span class="badge badge-red">${x.reprobadas} reprobada${x.reprobadas > 1 ? "s" : ""}</span>` : ""
  }</td>${conAnio ? `<td>${escHtml(nombreSalon(x.est))}</td>` : ""}<td class="honor-prom">${textoNota(x.promedio)}</td></tr>`;
}
function htmlAniosHonor(anios) {
  if (!anios.length) return "";
  let puesto = 0;
  return `<div class="section-title">Años con mejor promedio</div>
    <table class="sab-tabla honor-tabla honor-anios-tabla"><thead><tr><th>Puesto</th><th style="text-align:left">Año</th><th>Promedio</th><th>Con notas</th><th>Con materias reprobadas</th></tr></thead>
    <tbody>${anios
      .map((a, i) => {
        puesto = i > 0 && a.promedio === anios[i - 1].promedio ? puesto : i + 1;
        return `<tr><td class="honor-puesto">${medallaHonor(puesto)}</td><td style="text-align:left"><strong>${escHtml(a.grado)}</strong></td><td class="honor-prom">${textoNota(a.promedio)}</td><td>${a.conNotas} de ${a.inscritos}</td><td>${a.reprobados || "-"}</td></tr>`;
      })
      .join("")}</tbody></table>`;
}
// En pantalla cada salón dice quiénes no entran y por qué; impreso solo van los salones con estudiantes en el cuadro
function htmlSalonesHonor(c, pantalla) {
  const salones = c.porSalon.filter((a) => a.lista.length || pantalla);
  if (!salones.length) return "";
  return `<div class="section-title">Los mejores de cada salón</div>
    <div class="honor-anios">${salones
      .map((a) => {
        const motivos = pantalla ? motivosSalonHonor(a) : "";
        return `<div class="honor-anio"><div class="section-title">${escHtml(a.salon)}</div>
      ${a.lista.length ? `<table class="sab-tabla honor-tabla"><tbody>${a.lista.map((x) => filaHonor(x, false)).join("")}</tbody></table>` : `<div class="honor-nadie">Todavía no entra nadie de este salón.</div>`}${
        motivos ? `<div class="ayuda honor-motivos">No entran: ${motivos}.</div>` : ""
      }</div>`;
      })
      .join("")}</div>`;
}
function htmlCuadroHonor(c, pantalla) {
  if (!c.general.length)
    return `${htmlAniosHonor(c.anios)}<div class="empty-state" style="padding:0.8rem">Los mejores promedios aparecen cuando haya estudiantes con nota en todas sus materias.</div>${pantalla ? htmlSalonesHonor(c, true) : ""}`;
  return `${htmlAniosHonor(c.anios)}<div class="section-title">Mejores promedios de media general</div>
    <table class="sab-tabla honor-tabla"><thead><tr><th>Puesto</th><th style="text-align:left">Estudiante</th><th>Año</th><th>Promedio</th></tr></thead>
    <tbody>${c.general.map((x) => filaHonor(x, true)).join("")}</tbody></table>
    ${htmlSalonesHonor(c, pantalla)}`;
}
function notaExcluidosHonor(c) {
  return [
    c.incompletos
      ? `${c.incompletos} estudiante${c.incompletos > 1 ? "s" : ""} todavía sin nota en todas sus materias`
      : "",
    c.conReprobada ? `${c.conReprobada} con alguna materia reprobada` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function renderCuadroHonor() {
  const periodo = periodoHonor();
  const c = cuadroHonor(periodo, conReprobadasHonor(), porSalonHonor());
  const fuera = notaExcluidosHonor(c);
  return `<div class="card">
    <div class="card-title"><div class="card-bar"></div><h2>🏆 Cuadro de honor</h2>
      ${c.general.length || c.anios.length ? `<button class="btn btn-gray btn-sm" style="margin-left:auto" onclick="imprimirCuadroHonor()">🖨️ Imprimir</button>` : ""}
    </div>
    <div class="form-grid">
      <div class="field"><label class="field-label">Período</label>
        <select class="inp" id="honor-periodo" onchange="filtros.honorPeriodo=this.value;renderTabContent()">${PERIODOS_HONOR.map(
          ([k, t]) => `<option value="${k}" ${k === periodo ? "selected" : ""}>${t}</option>`
        ).join("")}</select></div>
      <div class="field"><label class="field-label">De cada salón</label>
        <select class="inp" id="honor-por-salon" onchange="filtros.honorPorSalon=this.value;renderTabContent()">${POR_SALON_HONOR.map(
          (n) =>
            `<option value="${n}" ${n === porSalonHonor() ? "selected" : ""}>${n === 1 ? "El mejor" : "Los " + n + " mejores"}</option>`
        ).join("")}</select></div>
    </div>
    <label style="display:flex;gap:0.5rem;align-items:center;font-size:0.8rem;margin-top:0.5rem;cursor:pointer"><input type="checkbox" id="honor-reprobadas" ${conReprobadasHonor() ? "checked" : ""} onchange="filtros.honorReprobadas=this.checked;renderTabContent()"/> Incluir a quienes tienen alguna materia reprobada</label>
    <div class="ayuda" style="margin-top:0.4rem">El promedio de cada año es el de todos sus estudiantes con notas. En los mejores promedios solo entra quien ya tiene nota en todas sus materias en el ${escHtml(nombrePeriodoHonor(periodo))}. Los empatados comparten el puesto.${fuera ? " No entran: " + escHtml(fuera) + "." : ""}</div>
  </div>
  <div class="card cuadro-honor">${
    c.general.length || c.anios.length
      ? htmlCuadroHonor(c, true)
      : `<div class="empty-state">🏆 Todavía no hay estudiantes de media general con nota en todas sus materias en el ${escHtml(nombrePeriodoHonor(periodo))}.</div>${htmlSalonesHonor(c, true)}`
  }</div>`;
}

function imprimirCuadroHonor() {
  const periodo = periodoHonor();
  const c = cuadroHonor(periodo, conReprobadasHonor(), porSalonHonor());
  const w = abrirVentanaImpresion();
  w.document
    .write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Cuadro de honor</title><style>${ESTILOS_CARTA}
    .honor-tabla{margin-bottom:10px}.honor-puesto{font-size:15px;width:60px}.honor-prom{font-weight:800;font-size:13px;color:#003366;width:80px}
    .honor-anios{display:grid;grid-template-columns:1fr 1fr;gap:10px}.honor-anio{break-inside:avoid}
    h2.titulo{text-align:center;color:#003366;font-size:20px;margin:10px 0 2px}p.sub{text-align:center;margin:0 0 12px;color:#555}</style></head><body>
    <button class="no-print" onclick="window.print()">🖨️ Imprimir</button>
    ${encabezadoSabana("Media general", escHtml(nombrePeriodoHonor(periodo)))}
    <h2 class="titulo">🏆 CUADRO DE HONOR</h2><p class="sub">${periodo === "anio" ? "Año escolar" : escHtml(periodo)} · Media general</p>
    ${htmlCuadroHonor(c)}
    <div class="firmas"><div>Coordinación</div><div>Dirección</div></div>
  </body></html>`);
  w.document.close();
}
