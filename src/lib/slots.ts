export type Regla = { dia: number; hora_desde: string; hora_hasta: string };
export type Excepcion = {
  fecha: string;
  tipo: "bloqueo" | "extra";
  hora_desde: string | null;
  hora_hasta: string | null;
};
export type Ocupado = { inicio: string; fin: string };

// Argentina no tiene horario de verano, así que un offset fijo alcanza para V1.
const OFFSET = "-03:00";

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
const pad = (n: number) => String(n).padStart(2, "0");
const toTime = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** Instante de una fecha (YYYY-MM-DD) y hora (HH:MM) locales de Argentina. */
export const instante = (fecha: string, hora: string) =>
  new Date(`${fecha}T${hora}:00${OFFSET}`);

/** Fecha de hoy (YYYY-MM-DD) en hora argentina. */
export const hoyAR = () =>
  new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export const sumarDias = (fecha: string, dias: number) => {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

/** Turnos libres (HH:MM) de un día. */
export function turnosLibres(
  fecha: string,
  duracionMin: number,
  reglas: Regla[],
  excepciones: Excepcion[],
  ocupados: Ocupado[],
  ahora = new Date(),
): string[] {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  const delDia = excepciones.filter((e) => e.fecha === fecha);

  const ventanas: [number, number][] = [
    ...reglas
      .filter((r) => r.dia === dia)
      .map((r): [number, number] => [toMin(r.hora_desde), toMin(r.hora_hasta)]),
    ...delDia
      .filter((e) => e.tipo === "extra" && e.hora_desde && e.hora_hasta)
      .map((e): [number, number] => [toMin(e.hora_desde!), toMin(e.hora_hasta!)]),
  ];
  const bloqueos: [number, number][] = delDia
    .filter((e) => e.tipo === "bloqueo")
    .map((e): [number, number] => [
      e.hora_desde ? toMin(e.hora_desde) : 0,
      e.hora_hasta ? toMin(e.hora_hasta) : 24 * 60,
    ]);

  const libres = new Set<string>();
  for (const [desde, hasta] of ventanas) {
    for (let t = desde; t + duracionMin <= hasta; t += duracionMin) {
      if (bloqueos.some(([bd, bh]) => t < bh && t + duracionMin > bd)) continue;
      const ini = instante(fecha, toTime(t)).getTime();
      if (ini <= ahora.getTime()) continue;
      const fin = ini + duracionMin * 60_000;
      if (
        ocupados.some(
          (o) => new Date(o.inicio).getTime() < fin && new Date(o.fin).getTime() > ini,
        )
      )
        continue;
      libres.add(toTime(t));
    }
  }
  return [...libres].sort();
}

export type EstadoDia = "libre" | "completo" | "bloqueado" | "cerrado";

/** Estado de un día para mostrar en el calendario. */
export function estadoDia(
  fecha: string,
  duracionMin: number,
  reglas: Regla[],
  excepciones: Excepcion[],
  ocupados: Ocupado[],
): EstadoDia {
  if (turnosLibres(fecha, duracionMin, reglas, excepciones, ocupados).length > 0) return "libre";
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  const delDia = excepciones.filter((e) => e.fecha === fecha);
  const diaCompleto = delDia.some((e) => e.tipo === "bloqueo" && !e.hora_desde);
  const abre = reglas.some((r) => r.dia === dia) || delDia.some((e) => e.tipo === "extra");
  if (diaCompleto) return "bloqueado";
  if (!abre) return "cerrado";
  const sinReservas = turnosLibres(fecha, duracionMin, reglas, excepciones, [], new Date(0));
  return sinReservas.length === 0 ? "bloqueado" : "completo";
}

/** Blanco u oscuro, según cuál se lee mejor sobre el color de fondo. */
export function textoSobre(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#111827" : "#ffffff";
}
