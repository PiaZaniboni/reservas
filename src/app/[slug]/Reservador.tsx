"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Excepcion,
  Ocupado,
  Regla,
  estadoDia,
  textoSobre,
  hoyAR,
  instante,
  sumarDias,
  turnosLibres,
} from "@/lib/slots";

type Negocio = {
  slug: string;
  nombre: string;
  whatsapp: string;
  plantilla_mensaje: string;
  duracion_min: number;
  texto_boton: string;
  vocabulario: string;
  color_primario: string;
};

const DIAS = 60;
const MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const ETIQUETA = {
  libre: "Con turnos libres",
  completo: "Completo",
  bloqueado: "No disponible",
  cerrado: "Sin atención",
};
const ESTILO_DIA = {
  libre: "bg-green-100 text-green-900 hover:bg-green-200",
  completo: "bg-orange-100 text-orange-700",
  bloqueado: "bg-red-100 text-red-400 line-through",
  cerrado: "bg-gray-100 text-gray-300",
};
const SEMANA = ["L","M","M","J","V","S","D"];
const fmtDia = (f: string) =>
  new Date(`${f}T12:00:00Z`).toLocaleDateString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export default function Reservador({
  negocio,
  reglas,
  excepciones,
}: {
  negocio: Negocio;
  reglas: Regla[];
  excepciones: Excepcion[];
}) {
  const hoy = hoyAR();
  const [fecha, setFecha] = useState(hoy);
  const [ocupados, setOcupados] = useState<Ocupado[]>([]);
  const [hora, setHora] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargarOcupados = async () => {
    const { data } = await supabase.rpc("turnos_ocupados", {
      p_slug: negocio.slug,
      p_desde: instante(hoy, "00:00").toISOString(),
      p_hasta: instante(sumarDias(hoy, DIAS + 1), "00:00").toISOString(),
    });
    setOcupados(data ?? []);
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
    cargarOcupados();
  }, []);

  const ultimo = sumarDias(hoy, DIAS);
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const celdas = useMemo(() => {
    const primero = `${mes}-01`;
    const offset = (new Date(`${primero}T12:00:00Z`).getUTCDay() + 6) % 7;
    const n = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5), 0)).getUTCDate();
    return [
      ...Array<null>(offset).fill(null),
      ...Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`),
    ];
  }, [mes]);
  const mover = (delta: number) => {
    const d = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5) - 1 + delta, 1));
    setMes(d.toISOString().slice(0, 7));
  };
  const estado = (d: string) =>
    d < hoy || d > ultimo
      ? "cerrado"
      : estadoDia(d, negocio.duracion_min, reglas, excepciones, ocupados);
  const libres = turnosLibres(fecha, negocio.duracion_min, reglas, excepciones, ocupados);

  const reservar = async () => {
    if (!hora || !nombre.trim()) return;
    setEnviando(true);
    setError(null);
    const { error } = await supabase.rpc("crear_reserva", {
      p_slug: negocio.slug,
      p_inicio: instante(fecha, hora).toISOString(),
      p_nombre: nombre,
      p_telefono: telefono,
    });
    if (error) {
      setEnviando(false);
      setError("Ese horario ya no está disponible. Elegí otro.");
      setHora(null);
      cargarOcupados();
      return;
    }
    const turno = `${fmtDia(fecha)} ${hora} hs`;
    const msg = negocio.plantilla_mensaje
      .replaceAll("{turno}", turno)
      .replaceAll("{nombre}", nombre.trim());
    window.location.href = `https://wa.me/${negocio.whatsapp}?text=${encodeURIComponent(msg)}`;
  };

  const estilo = { backgroundColor: negocio.color_primario, color: textoSobre(negocio.color_primario) };

  return (
    <section className="grid gap-6 lg:grid-cols-2">
      <div>
        <h2 className="mb-3 text-lg font-semibold">1. Elegí un día</h2>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <button onClick={() => mover(-1)} disabled={mes <= hoy.slice(0, 7)} className="rounded px-3 py-1 text-xl text-gray-700 hover:bg-gray-100 disabled:opacity-30">‹</button>
            <span className="font-semibold text-gray-900">{MESES[+mes.slice(5) - 1]} {mes.slice(0, 4)}</span>
            <button onClick={() => mover(1)} disabled={mes >= ultimo.slice(0, 7)} className="rounded px-3 py-1 text-xl text-gray-700 hover:bg-gray-100 disabled:opacity-30">›</button>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {SEMANA.map((d, i) => (
              <div key={i} className="text-xs font-medium text-gray-500">{d}</div>
            ))}
            {celdas.map((d, i) => {
              if (d === null) return <div key={i} />;
              const e = estado(d);
              const sel = d === fecha;
              return (
                <button
                  key={d}
                  disabled={e !== "libre"}
                  onClick={() => {
                    setFecha(d);
                    setHora(null);
                  }}
                  title={ETIQUETA[e]}
                  className={`aspect-square rounded-lg text-sm font-medium ${ESTILO_DIA[e]} ${d === hoy ? "ring-2 ring-gray-400" : ""}`}
                  style={sel ? estilo : undefined}
                >
                  {+d.slice(8)}
                </button>
              );
            })}
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-600">
            {(["libre", "completo", "bloqueado", "cerrado"] as const).map((k) => (
              <li key={k} className="flex items-center gap-2">
                <span className={`inline-block h-4 w-4 rounded ${ESTILO_DIA[k]}`} />
                {ETIQUETA[k]}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold">2. Elegí un horario · {fmtDia(fecha)}</h2>
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          {libres.length === 0 ? (
            <p className="text-sm text-gray-500">
              {estado(fecha) === "libre"
                ? "No hay horarios libres este día."
                : `Este día: ${ETIQUETA[estado(fecha)].toLowerCase()}. Elegí otro en el calendario.`}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {libres.map((h) => (
                <button
                  key={h}
                  onClick={() => setHora(h)}
                  className="rounded-lg border border-gray-300 bg-white py-2 font-medium text-gray-900 hover:bg-gray-100"
                  style={h === hora ? estilo : undefined}
                >
                  {h}
                </button>
              ))}
            </div>
          )}

          {hora && (
            <div className="mt-5 flex flex-col gap-2 border-t pt-4">
              <h3 className="font-semibold">3. Tus datos</h3>
              <input
                className="rounded-lg border p-2.5"
                placeholder="Tu nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
              <input
                className="rounded-lg border p-2.5"
                placeholder="Tu teléfono (opcional)"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
              />
              <button
                onClick={reservar}
                disabled={enviando || !nombre.trim()}
                className="rounded-lg p-3 font-semibold disabled:opacity-50"
                style={estilo}
              >
                {negocio.texto_boton} · {fmtDia(fecha)} {hora} hs
              </button>
            </div>
          )}
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        </div>
      </div>
    </section>
  );
}
