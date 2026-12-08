// Carga de datos desde Firestore y protección de solo lectura para años escolares anteriores.

// Carga de Firestore todo lo que necesita el rol actual y dibuja la pantalla.
// Los docentes solo cargan las fichas de los estudiantes (sin datos privados, ver servicios/fichas-docentes.js)
// y las notas; la administradora, estudiantes y pagos (lo que necesita para cobrar); el director además finanzas,
// nómina y notas del año escolar que está viendo. En el año actual, pagos, estudiantes y finanzas
// quedan en tiempo real (ver servicios/tiempo-real.js).
async function cargarTodo() {
  document.getElementById("app").innerHTML = pantallaCarga("Cargando los datos del colegio…");
  detenerTiempoReal();
  try {
    let sp, se, st, sf, sn;
    if (rolUsuario === "docente") {
      // Control de estudio: la copia de los estudiantes sin nada financiero, y el año escolar y la estructura de
      // costos para poner sola la mensualidad de su grado a los que inscribe (no la ve)
      const control = esControlEstudio();
      if (control) await Promise.all([cargarAnioEsc(), cargarCobCfg()]);
      // En vivo: las notas que otro profesor guarda, y los estudiantes que se inscriben, aparecen sin volver a entrar
      [se, sn] = await Promise.all([
        control ? leerEstudiantesControl(true) : leerFichasDocente(true),
        escucharEnVivo(db.collection("notas"), aplicarNotas),
      ]);
      pagos = [];
      trabajadores = [];
      finanzas = [];
    } else {
      await Promise.all([cargarAnioEsc(), cargarTasas(), cargarCobCfg()]);
      const av = anioVistaObj();
      const director = rolUsuario === "director";
      const notasQ = soloLectura()
        ? db.collection("notas_historial").where("anioArchivo", "==", anioVista).get()
        : null;
      const vivo = !soloLectura(); // los años anteriores no cambian: se leen una sola vez
      const leer = (q, aplicar) => (vivo ? escucharEnVivo(q, aplicar) : q.get());
      // La administradora solo cobra: no lee finanzas, nómina ni notas (las reglas de Firestore tampoco la dejan)
      const vacio = Promise.resolve({ docs: [] });
      [sp, se, st, sf, sn] = await Promise.all([
        leer(qRango("pagos", av), aplicarPagos),
        leer(db.collection("estudiantes").orderBy("nombre"), aplicarEstudiantes),
        director ? db.collection("trabajadores").orderBy("nombre").get() : vacio,
        director ? leer(qRango("finanzas", av), aplicarFinanzas) : vacio,
        director ? notasQ || escucharEnVivo(db.collection("notas"), aplicarNotas) : vacio,
      ]);
      pagos = sp.docs.map((d) => ({ id: d.id, ...d.data() })).sort(porTimestampDesc);
      if (director)
        cargarCuentasPagar(); // no detiene la carga: los avisos aparecen al llegar
      else cuentasPagar = [];
      trabajadores = st.docs.map((d) => ({ id: d.id, ...d.data() }));
      finanzas = sf.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    estudiantes = se.docs.map((d) => ({ id: d.id, ...d.data() }));
    notas = {};
    sn.docs.forEach((d) => {
      const x = d.data();
      const k = soloLectura() && x.clave ? x.clave : d.id;
      notas[k] = { ...x };
    });
    for (const k in notasCambiadas) delete notasCambiadas[k]; // otra sesión: nada queda pendiente de la anterior
    await cargarConfig();
    render();
    animarEntradaPestana();
    sincronizarFichasDocentes(); // director y administradora: pone al día las fichas de los docentes
    numerarRecibosPendientes(); // recibos cobrados sin conexión que aún no tienen su número
  } catch (e) {
    document.getElementById("app").innerHTML =
      `<div class="loading">❌ Error: ${escHtml(e.message)}<br><br><button onclick="cargarTodo()" class="btn btn-primary">🔄 Reintentar</button></div>`;
  }
}
// Para ordenar del más reciente al más antiguo según la marca de tiempo de Firestore
// (con la fracción de segundo: dos pagos guardados en el mismo segundo quedan en el orden en que se hicieron)
const porTimestampDesc = (a, b) => {
  const t = (x) => x.timestamp || {};
  return (t(b).seconds || 0) - (t(a).seconds || 0) || (t(b).nanoseconds || 0) - (t(a).nanoseconds || 0);
};
// Consulta pagos/finanzas del año que se está viendo (filtra por fecha; sin config = todo, como antes)
function qRango(col, a) {
  const base = db.collection(col);
  if (!a) return col === "pagos" ? base.orderBy("timestamp", "desc") : base.orderBy("fecha", "desc");
  let q = base;
  const desde = a.inicio || "",
    hasta = a === escCfg.actual ? "" : a.fin || "";
  if (desde) q = q.where("fecha", ">=", desde);
  if (hasta) q = q.where("fecha", "<=", hasta);
  return q.orderBy("fecha", "desc");
}
// Protección: en un año anterior no se puede registrar ni editar nada (solo consulta)
(function () {
  try {
    const msg = "Estás viendo un año escolar anterior (solo consulta). Vuelve al año actual para registrar o editar.";
    const envolver = (proto, name) => {
      const o = proto[name];
      if (typeof o !== "function") return;
      proto[name] = function (...a) {
        if (soloLectura()) return Promise.reject(new Error(msg));
        return o.apply(this, a);
      };
    };
    envolver(firebase.firestore.DocumentReference.prototype, "set");
    envolver(firebase.firestore.DocumentReference.prototype, "update");
    envolver(firebase.firestore.DocumentReference.prototype, "delete");
    envolver(firebase.firestore.CollectionReference.prototype, "add");
    envolver(firebase.firestore.WriteBatch.prototype, "commit");
  } catch (e) {
    console.warn("No se pudo activar la protección de solo lectura:", e.message);
  }
})();

// Cuentas por pagar: todas (son pocas); si las reglas de Firestore aún no la permiten, la lista queda vacía
async function cargarCuentasPagar() {
  try {
    const s = await db.collection("cuentas_pagar").get();
    cuentasPagar = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (tabActual === "dashboard" || tabActual === "finanzas") renderTabContent();
  } catch (e) {
    cuentasPagar = [];
    console.warn("Cuentas por pagar:", e.message);
  }
}
