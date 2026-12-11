"use client";

import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Negocio = {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string | null;
  precio: string | null;
  ubicacion: string | null;
  logo_url: string | null;
  fotos: string[];
  color_primario: string;
  whatsapp: string;
  plantilla_mensaje: string;
  duracion_min: number;
  texto_boton: string;
  vocabulario: string;
};
type Reserva = {
  id: string;
  inicio: string;
  cliente_nombre: string;
  cliente_telefono: string | null;
  estado: "pendiente" | "confirmada" | "cancelada";
  creada_el: string;
};
type Regla = { id: string; dia: number; hora_desde: string; hora_hasta: string };
type Excepcion = {
  id: string;
  fecha: string;
  tipo: "bloqueo" | "extra";
  hora_desde: string | null;
  hora_hasta: string | null;
};

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");
const fmtInicio = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  });
const colores = {
  pendiente: "bg-yellow-100 text-yellow-800",
  confirmada: "bg-green-100 text-green-800",
  cancelada: "bg-gray-200 text-gray-600",
};
const btn = "rounded border border-white/20 px-3 py-1 text-sm hover:bg-white/10";
const input = "rounded border border-white/20 bg-transparent p-2 text-sm";

export default function Panel() {
  const [session, setSession] = useState<Session | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setCargando(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <div className="panel-oscuro">
      {cargando ? <p className="p-6">Cargando…</p> : session ? <Dashboard /> : <Login />}
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError("Email o contraseña incorrectos.");
  };

  return (
    <form onSubmit={entrar} className="mx-auto mt-20 flex max-w-sm flex-col gap-3 p-6">
      <h1 className="text-2xl font-bold">Panel del dueño</h1>
      <input className={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className={input} type="password" placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button className="rounded bg-white p-2 font-medium text-black hover:bg-gray-200">Entrar</button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}

function Dashboard() {
  const [negocio, setNegocio] = useState<Negocio | null>(null);
  const [vacio, setVacio] = useState(false);
  const [tab, setTab] = useState<"reservas" | "disponibilidad" | "negocio">("reservas");

  useEffect(() => {
    supabase
      .from("negocio")
      .select("*")
      .limit(1)
      .maybeSingle()
      .then(({ data }) => (data ? setNegocio(data) : setVacio(true)));
  }, []);

  return (
    <main className="mx-auto max-w-6xl p-6 lg:p-10">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{negocio?.nombre ?? "Panel"}</h1>
        <div className="flex gap-2">
          {negocio && (
            <a className={btn} href={`/${negocio.slug}`} target="_blank">
              Ver página
            </a>
          )}
          <button className={btn} onClick={() => supabase.auth.signOut()}>
            Salir
          </button>
        </div>
      </header>
      {vacio && <p>Este usuario no tiene un negocio asociado.</p>}
      {negocio && (
        <>
          <nav className="mb-4 flex gap-2">
            {(["reservas", "disponibilidad", "negocio"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`${btn} ${tab === t ? "bg-white text-black hover:bg-white" : ""}`}
              >
                {t === "negocio" ? "Mi negocio" : t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </nav>
          {tab === "reservas" && <Reservas negocioId={negocio.id} />}
          {tab === "disponibilidad" && <Disponibilidad negocioId={negocio.id} />}
          {tab === "negocio" && <EditarNegocio negocio={negocio} onGuardado={setNegocio} />}
        </>
      )}
    </main>
  );
}

function Reservas({ negocioId }: { negocioId: string }) {
  const [lista, setLista] = useState<Reserva[]>([]);
  const [soloProximas, setSoloProximas] = useState(true);

  const cargar = useCallback(async () => {
    const { data } = await supabase
      .from("reserva")
      .select("id,inicio,cliente_nombre,cliente_telefono,estado,creada_el")
      .eq("negocio_id", negocioId)
      .order("inicio", { ascending: true });
    setLista(data ?? []);
  }, [negocioId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const cambiar = async (id: string, estado: Reserva["estado"]) => {
    await supabase.from("reserva").update({ estado }).eq("id", id);
    cargar();
  };

  const ahora = new Date().toISOString();
  const visibles = lista.filter((r) => !soloProximas || r.inicio >= ahora);

  return (
    <section>
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={soloProximas} onChange={(e) => setSoloProximas(e.target.checked)} />
        Solo próximas
      </label>
      {visibles.length === 0 && <p className="text-sm text-gray-500">No hay reservas.</p>}
      <ul className="flex flex-col gap-2">
        {visibles.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/20 p-3">
            <div>
              <p className="font-medium">{fmtInicio(r.inicio)} hs</p>
              <p className="text-sm">
                {r.cliente_nombre}
                {r.cliente_telefono && ` · ${r.cliente_telefono}`}
              </p>
              <p className="text-xs text-gray-500">Pedida el {fmtInicio(r.creada_el)}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`rounded px-2 py-1 text-xs ${colores[r.estado]}`}>{r.estado}</span>
              {r.estado === "pendiente" && (
                <button className={btn} onClick={() => cambiar(r.id, "confirmada")}>Confirmar</button>
              )}
              {r.estado !== "cancelada" && (
                <button className={btn} onClick={() => cambiar(r.id, "cancelada")}>Cancelar</button>
              )}
              {r.estado === "cancelada" && (
                <button className={btn} onClick={() => cambiar(r.id, "pendiente")}>Reactivar</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Disponibilidad({ negocioId }: { negocioId: string }) {
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [excs, setExcs] = useState<Excepcion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [rDia, setRDia] = useState(1);
  const [rDesde, setRDesde] = useState("14:00");
  const [rHasta, setRHasta] = useState("18:00");
  const [eFecha, setEFecha] = useState("");
  const [eTipo, setETipo] = useState<"bloqueo" | "extra">("bloqueo");
  const [eDesde, setEDesde] = useState("");
  const [eHasta, setEHasta] = useState("");

  const cargar = useCallback(async () => {
    const [r, e] = await Promise.all([
      supabase.from("regla_semanal").select("id,dia,hora_desde,hora_hasta").eq("negocio_id", negocioId).order("dia").order("hora_desde"),
      supabase.from("excepcion").select("id,fecha,tipo,hora_desde,hora_hasta").eq("negocio_id", negocioId).order("fecha"),
    ]);
    setReglas(r.data ?? []);
    setExcs(e.data ?? []);
  }, [negocioId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const guardar = async (q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q;
    setError(error ? error.message : null);
    cargar();
  };

  const agregarRegla = () => {
    if (rHasta <= rDesde) return setError("La hora hasta debe ser mayor que desde.");
    guardar(supabase.from("regla_semanal").insert({ negocio_id: negocioId, dia: rDia, hora_desde: rDesde, hora_hasta: rHasta }));
  };

  const agregarExc = () => {
    if (!eFecha) return setError("Elegí una fecha.");
    if (eTipo === "extra" && (!eDesde || !eHasta || eHasta <= eDesde))
      return setError("Un turno extra necesita horario desde/hasta válido.");
    guardar(
      supabase.from("excepcion").insert({
        negocio_id: negocioId,
        fecha: eFecha,
        tipo: eTipo,
        hora_desde: eDesde || null,
        hora_hasta: eHasta || null,
      }),
    );
  };

  return (
    <section className="grid items-start gap-8 lg:grid-cols-2">
      {error && <p className="text-sm text-red-600 lg:col-span-2">{error}</p>}

      <div>
        <h2 className="mb-2 font-semibold">Horarios semanales</h2>
        <ul className="mb-3 flex flex-col gap-1">
          {reglas.length === 0 && <li className="text-sm text-gray-500">Sin horarios cargados.</li>}
          {reglas.map((r) => (
            <li key={r.id} className="flex items-center justify-between rounded border p-2 text-sm">
              <span>{DIAS[r.dia]} · {hhmm(r.hora_desde)} a {hhmm(r.hora_hasta)}</span>
              <button className={btn} onClick={() => guardar(supabase.from("regla_semanal").delete().eq("id", r.id))}>Borrar</button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <select className={input} value={rDia} onChange={(e) => setRDia(+e.target.value)}>
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
          <input className={input} type="time" value={rDesde} onChange={(e) => setRDesde(e.target.value)} />
          <input className={input} type="time" value={rHasta} onChange={(e) => setRHasta(e.target.value)} />
          <button className={btn} onClick={agregarRegla}>Agregar</button>
        </div>
      </div>

      <div>
        <h2 className="mb-2 font-semibold">Excepciones por fecha</h2>
        <ul className="mb-3 flex flex-col gap-1">
          {excs.length === 0 && <li className="text-sm text-gray-500">Sin excepciones.</li>}
          {excs.map((x) => (
            <li key={x.id} className="flex items-center justify-between rounded border p-2 text-sm">
              <span>
                {x.fecha} · {x.tipo === "bloqueo" ? "Bloqueo" : "Turno extra"} ·{" "}
                {x.hora_desde ? `${hhmm(x.hora_desde)} a ${hhmm(x.hora_hasta)}` : "todo el día"}
              </span>
              <button className={btn} onClick={() => guardar(supabase.from("excepcion").delete().eq("id", x.id))}>Borrar</button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <input className={input} type="date" value={eFecha} onChange={(e) => setEFecha(e.target.value)} />
          <select className={input} value={eTipo} onChange={(e) => setETipo(e.target.value as "bloqueo" | "extra")}>
            <option value="bloqueo">Bloquear</option>
            <option value="extra">Turno extra</option>
          </select>
          <input className={input} type="time" value={eDesde} onChange={(e) => setEDesde(e.target.value)} />
          <input className={input} type="time" value={eHasta} onChange={(e) => setEHasta(e.target.value)} />
          <button className={btn} onClick={agregarExc}>Agregar</button>
        </div>
        <p className="mt-1 text-xs text-gray-500">Para bloquear el día completo, dejá las horas vacías.</p>
      </div>
    </section>
  );
}

function EditarNegocio({
  negocio,
  onGuardado,
}: {
  negocio: Negocio;
  onGuardado: (n: Negocio) => void;
}) {
  const [f, setF] = useState({
    nombre: negocio.nombre,
    descripcion: negocio.descripcion ?? "",
    precio: negocio.precio ?? "",
    ubicacion: negocio.ubicacion ?? "",
    logo_url: negocio.logo_url ?? "",
    fotos: (negocio.fotos ?? []).join("\n"),
    color_primario: negocio.color_primario,
    whatsapp: negocio.whatsapp,
    plantilla_mensaje: negocio.plantilla_mensaje,
    duracion_min: String(negocio.duracion_min),
    texto_boton: negocio.texto_boton,
    vocabulario: negocio.vocabulario,
  });
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const whatsapp = f.whatsapp.replace(/\D/g, "");
    const duracion = Number(f.duracion_min);
    if (!f.nombre.trim()) return setMsg({ ok: false, texto: "El nombre es obligatorio." });
    if (whatsapp.length < 10)
      return setMsg({ ok: false, texto: "WhatsApp: poné código de país y número, solo dígitos (ej. 5491112345678)." });
    if (!Number.isInteger(duracion) || duracion < 5 || duracion > 480)
      return setMsg({ ok: false, texto: "La duración debe ser entre 5 y 480 minutos." });

    setGuardando(true);
    const cambios = {
      nombre: f.nombre.trim(),
      descripcion: f.descripcion.trim() || null,
      precio: f.precio.trim() || null,
      ubicacion: f.ubicacion.trim() || null,
      logo_url: f.logo_url.trim() || null,
      fotos: f.fotos.split("\n").map((x) => x.trim()).filter(Boolean),
      color_primario: f.color_primario,
      whatsapp,
      plantilla_mensaje: f.plantilla_mensaje,
      duracion_min: duracion,
      texto_boton: f.texto_boton.trim() || "Reservar",
      vocabulario: f.vocabulario.trim() || "turno",
    };
    const { data, error } = await supabase
      .from("negocio")
      .update(cambios)
      .eq("id", negocio.id)
      .select("*")
      .single();
    setGuardando(false);
    if (error) return setMsg({ ok: false, texto: error.message });
    onGuardado(data);
    setMsg({ ok: true, texto: "Guardado." });
  };

  const campo = "flex flex-col gap-1 text-sm font-medium";
  return (
    <form onSubmit={guardar} className="grid gap-4 lg:grid-cols-2">
      <label className={campo}>Nombre
        <input className={input} value={f.nombre} onChange={set("nombre")} required />
      </label>
      <label className={campo}>WhatsApp (código de país + número, solo dígitos)
        <input className={input} value={f.whatsapp} onChange={set("whatsapp")} placeholder="5491112345678" required />
      </label>
      <label className={`${campo} lg:col-span-2`}>Descripción
        <textarea className={input} rows={3} value={f.descripcion} onChange={set("descripcion")} />
      </label>
      <label className={campo}>Precio
        <input className={input} value={f.precio} onChange={set("precio")} placeholder="$10.000/hora" />
      </label>
      <label className={campo}>Ubicación
        <input className={input} value={f.ubicacion} onChange={set("ubicacion")} />
      </label>
      <label className={campo}>Duración del turno (minutos)
        <input className={input} type="number" min={5} max={480} value={f.duracion_min} onChange={set("duracion_min")} />
      </label>
      <label className={campo}>Color principal
        <input className="h-10 w-24 rounded border" type="color" value={f.color_primario} onChange={set("color_primario")} />
      </label>
      <label className={campo}>Texto del botón
        <input className={input} value={f.texto_boton} onChange={set("texto_boton")} placeholder="Reservar sala" />
      </label>
      <label className={campo}>Vocabulario (cómo llamás a cada reserva)
        <input className={input} value={f.vocabulario} onChange={set("vocabulario")} placeholder="turno, clase, sala…" />
      </label>
      <label className={`${campo} lg:col-span-2`}>Mensaje de WhatsApp (usá {"{turno}"} y {"{nombre}"})
        <textarea className={input} rows={2} value={f.plantilla_mensaje} onChange={set("plantilla_mensaje")} />
      </label>
      <label className={campo}>URL del logo
        <input className={input} value={f.logo_url} onChange={set("logo_url")} placeholder="https://…" />
      </label>
      <label className={campo}>URLs de fotos (una por línea)
        <textarea className={input} rows={3} value={f.fotos} onChange={set("fotos")} />
      </label>
      <div className="flex items-center gap-3 lg:col-span-2">
        <button disabled={guardando} className="rounded bg-white px-4 py-2 font-medium text-black hover:bg-gray-200 disabled:opacity-50">
          {guardando ? "Guardando…" : "Guardar cambios"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.texto}</span>}
        <span className="ml-auto text-xs text-gray-500">Enlace público: /{negocio.slug}</span>
      </div>
    </form>
  );
}
