import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Reservador from "./Reservador";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await supabase
    .from("negocio")
    .select("nombre,descripcion")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return { title: "No encontrado" };
  return {
    title: { absolute: `${data.nombre} | Reservá tu turno` },
    description: data.descripcion ?? `Reservá tu turno en ${data.nombre}.`,
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const { data: negocio } = await supabase
    .from("negocio")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (!negocio) notFound();

  const [{ data: reglas }, { data: excepciones }] = await Promise.all([
    supabase.from("regla_semanal").select("dia,hora_desde,hora_hasta").eq("negocio_id", negocio.id),
    supabase
      .from("excepcion")
      .select("fecha,tipo,hora_desde,hora_hasta")
      .eq("negocio_id", negocio.id),
  ]);

  return (
    <main className="mx-auto grid max-w-6xl gap-8 p-6 lg:grid-cols-[340px_1fr] lg:p-10">
      <aside className="flex flex-col gap-4 lg:sticky lg:top-10 lg:self-start">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <header className="mb-4 flex items-center gap-4">
            {negocio.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={negocio.logo_url} alt="" className="h-16 w-16 rounded-full object-cover" />
            )}
            <h1 className="text-2xl font-bold" style={{ color: negocio.color_primario }}>
              {negocio.nombre}
            </h1>
          </header>
          {negocio.descripcion && <p className="mb-4 whitespace-pre-line text-gray-700">{negocio.descripcion}</p>}
          <ul className="flex flex-col gap-1 text-sm text-gray-600">
            {negocio.precio && <li>💲 {negocio.precio}</li>}
            {negocio.ubicacion && <li>📍 {negocio.ubicacion}</li>}
            <li>⏱️ Turnos de {negocio.duracion_min} min</li>
          </ul>
        </div>
        {negocio.fotos?.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {negocio.fotos.map((f: string) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={f} src={f} alt="" className="aspect-video w-full rounded-lg object-cover" />
            ))}
          </div>
        )}
      </aside>
      <Reservador negocio={negocio} reglas={reglas ?? []} excepciones={excepciones ?? []} />
    </main>
  );
}
