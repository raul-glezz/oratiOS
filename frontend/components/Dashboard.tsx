"use client";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { usePreferencias } from "./Preferencias";

type Seccion = { presente: boolean; comentario: string };
export type Resultado = {
  duracion_s: number;
  palabras: { texto: string; muletilla: boolean }[];
  muletillas: { total: number; por_palabra: Record<string, number> };
  acustico: {
    ppm: number; ppm_serie: { t: number; ppm: number }[]; tono: string; f0_desv_semitonos: number;
    pausas_mayores_2s: number;
  };
  vision: { contacto_visual_pct: number; mirando_abajo_pct: number; otros_pct: number };
  feedback: {
    estructura: Record<"introduccion" | "desarrollo" | "conclusion", Seccion>;
    concision: { puntuacion: number; comentario: string };
    puntos_fuertes: string[]; areas_mejora: string[];
  };
};

const SECCIONES = ["introduccion", "desarrollo", "conclusion"] as const;
const C = { foco: "#FFB547", acento: "#2DD4BF", violeta: "#8B7CF6", alerta: "#FF6B6B" };
type Tono = "foco" | "acento" | "violeta" | "alerta";
const TEXTO_TONO: Record<Tono, string> = { foco: "text-foco", acento: "text-acento", violeta: "text-violeta", alerta: "text-alerta" };

/** Colores de ejes, rejilla y tooltip según el tema. */
function paleta(oscuro: boolean) {
  return oscuro
    ? { texto: "rgba(233,236,245,.5)", rejilla: "rgba(255,255,255,.06)", pista: "rgba(255,255,255,.08)", tenue: "rgba(233,236,245,.18)",
        fondo: "#111729", borde: "rgba(255,255,255,.12)", tinta: "#E9ECF5", tintaSuave: "rgba(233,236,245,.6)", contorno: "#0A0E1A" }
    : { texto: "rgba(20,26,43,.55)", rejilla: "rgba(20,26,43,.08)", pista: "rgba(20,26,43,.08)", tenue: "rgba(20,26,43,.18)",
        fondo: "#FFFFFF", borde: "rgba(20,26,43,.12)", tinta: "#141A2B", tintaSuave: "rgba(20,26,43,.6)", contorno: "#FFFFFF" };
}
const PPM_MIN = 130, PPM_MAX = 160;

const limitar = (x: number) => Math.max(0, Math.min(100, x));

/** Puntuación orientativa 0–100: media de ritmo, mirada, muletillas/min, estructura y concisión. */
function puntuar(r: Resultado) {
  const { ppm } = r.acustico;
  const desvio = ppm < PPM_MIN ? PPM_MIN - ppm : ppm > PPM_MAX ? ppm - PPM_MAX : 0;
  const muletillasMin = r.muletillas.total / Math.max(r.duracion_s / 60, 0.5);
  const partes = {
    ritmo: limitar(100 - desvio * 2),
    mirada: limitar(r.vision.contacto_visual_pct),
    fluidez: limitar(100 - muletillasMin * 15),
    estructura: (Object.values(r.feedback.estructura).filter((s) => s.presente).length / 3) * 100,
    concision: limitar(r.feedback.concision.puntuacion * 10),
  };
  const vals = Object.values(partes);
  return { total: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length), partes, muletillasMin };
}

/** Índice del veredicto en `t.panel.veredictos`. */
const veredicto = (n: number) => (n >= 85 ? 0 : n >= 70 ? 1 : n >= 50 ? 2 : 3);

function Anillo({ valor, pista, de100 }: { valor: number; pista: string; de100: string }) {
  const r = 70, c = 2 * Math.PI * r;
  return (
    <div className="relative h-44 w-44 shrink-0">
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="g-anillo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={C.foco} /><stop offset="60%" stopColor="#FF8A5B" /><stop offset="100%" stopColor={C.violeta} />
          </linearGradient>
        </defs>
        <circle cx="80" cy="80" r={r} fill="none" stroke={pista} strokeWidth="12" />
        <circle cx="80" cy="80" r={r} fill="none" stroke="url(#g-anillo)" strokeWidth="12" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - valor / 100)}
          className="transition-[stroke-dashoffset] duration-1000" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-display text-5xl font-extrabold leading-none">{valor}</p>
          <p className="mt-1 text-xs text-tinta/50">{de100}</p>
        </div>
      </div>
    </div>
  );
}

function Metrica({ icono, etiqueta, valor, nota, tono, retraso }:
  { icono: string; etiqueta: string; valor: string | number; nota: string; tono: Tono; retraso: number }) {
  return (
    <div className="tarjeta group animate-entrar overflow-hidden transition hover:-translate-y-1 hover:border-capa/20" style={{ animationDelay: `${retraso}s` }}>
      <div aria-hidden className="absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-30 blur-2xl transition group-hover:opacity-50" style={{ background: C[tono] }} />
      <dt className="etiqueta flex items-center gap-2"><span className="text-base">{icono}</span>{etiqueta}</dt>
      <dd className="mt-3 font-display text-4xl font-bold capitalize">{valor}</dd>
      <dd className={`mt-1 text-sm font-medium ${TEXTO_TONO[tono]}`}>{nota}</dd>
    </div>
  );
}

function Titulo({ id, children, sub }: { id?: string; children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-4">
      <h2 id={id} className="font-display text-2xl font-bold">{children}</h2>
      {sub && <p className="mt-1 text-sm text-tinta/55">{sub}</p>}
    </div>
  );
}

export default function Dashboard({ r, onNueva }: { r: Resultado; onNueva: () => void }) {
  const { t: m, oscuro } = usePreferencias();
  const t = m.panel;
  const P = paleta(oscuro);
  const estiloTooltip = {
    contentStyle: { background: P.fondo, border: `1px solid ${P.borde}`, borderRadius: 12, color: P.tinta },
    itemStyle: { color: P.tinta }, labelStyle: { color: P.tintaSuave },
  };
  const { acustico: a, vision: v, feedback: f } = r;
  const { total, partes, muletillasMin } = puntuar(r);
  const [titulo, frase] = t.veredictos[veredicto(total)];
  const donut = [
    { nombre: t.aCamara, valor: v.contacto_visual_pct, color: C.acento },
    { nombre: t.abajo, valor: v.mirando_abajo_pct, color: C.violeta },
    { nombre: t.otros, valor: v.otros_pct, color: P.tenue },
  ];
  const ppmNota: [string, Tono] = a.ppm < PPM_MIN ? [t.lento, "foco"] : a.ppm > PPM_MAX ? [t.rapido, "foco"] : [t.ideal, "acento"];
  const muletillasTono: Tono = muletillasMin <= 2 ? "acento" : muletillasMin <= 5 ? "foco" : "alerta";
  const mm = Math.floor(r.duracion_s / 60), ss = Math.round(r.duracion_s % 60);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Hero con puntuación */}
      <section className="tarjeta animate-entrar overflow-hidden p-8">
        <div className="relative flex flex-col items-center gap-8 md:flex-row">
          <Anillo valor={total} pista={P.pista} de100={t.de100} />
          <div className="flex-1 text-center md:text-left">
            <p className="etiqueta text-foco/80">{t.puntuacion}</p>
            <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">{titulo}</h1>
            <p className="mt-2 text-lg text-tinta/65">{frase}</p>
            <p className="mt-1 text-sm text-tinta/45">{t.duracion(mm, ss)}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2 md:justify-start">
              {(Object.keys(partes) as (keyof typeof partes)[]).map((k) => { const val = partes[k]; return (
                <span key={k} className="flex items-center gap-2 rounded-full border border-capa/10 bg-capa/5 px-3 py-1 text-xs">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: val >= 70 ? C.acento : val >= 45 ? C.foco : C.alerta }} />
                  {t.partes[k]} <b className="font-semibold">{Math.round(val)}</b>
                </span>
              ); })}
            </div>
          </div>
          <button onClick={onNueva} className="btn-primario self-center md:self-start">{t.otra}</button>
        </div>
      </section>

      {/* Métricas clave */}
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metrica icono="⚡" etiqueta={t.ppm} valor={a.ppm} nota={ppmNota[0]} tono={ppmNota[1]} retraso={0.05} />
        <Metrica icono="🎵" etiqueta={t.tono} valor={t.tonos[a.tono] ?? a.tono} nota={t.semitonos(a.f0_desv_semitonos.toFixed(1))} tono="violeta" retraso={0.1} />
        <Metrica icono="⏸️" etiqueta={t.pausas} valor={a.pausas_mayores_2s}
          nota={a.pausas_mayores_2s <= 3 ? t.pausasBien : t.pausasMal} tono={a.pausas_mayores_2s <= 3 ? "acento" : "foco"} retraso={0.15} />
        <Metrica icono="💬" etiqueta={t.muletillas} valor={r.muletillas.total}
          nota={t.porMinuto(muletillasMin.toFixed(1))} tono={muletillasTono} retraso={0.2} />
      </dl>

      {/* Gráficas */}
      <section className="grid gap-4 md:grid-cols-5">
        <div className="tarjeta md:col-span-3">
          <Titulo sub={t.ritmoSub(PPM_MIN, PPM_MAX)}>{t.ritmo}</Titulo>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={a.ppm_serie} margin={{ left: -16, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="g-ppm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C.foco} stopOpacity={0.45} /><stop offset="100%" stopColor={C.foco} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={P.rejilla} vertical={false} />
                <ReferenceArea y1={PPM_MIN} y2={PPM_MAX} fill={C.acento} fillOpacity={0.1} stroke={C.acento} strokeOpacity={0.25} strokeDasharray="4 4" />
                <XAxis dataKey="t" unit=" s" tick={{ fill: P.texto, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, "dataMax + 30"]} tick={{ fill: P.texto, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip {...estiloTooltip} cursor={{ stroke: P.borde }} />
                <Area dataKey="ppm" name={t.ppmCorto} type="monotone" stroke={C.foco} strokeWidth={3} fill="url(#g-ppm)"
                  activeDot={{ r: 5, fill: C.foco, stroke: P.contorno, strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="tarjeta md:col-span-2">
          <Titulo sub={t.contactoSub}>{t.contacto}</Titulo>
          <div className="relative h-52">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={donut} dataKey="valor" nameKey="nombre" innerRadius={62} outerRadius={86} paddingAngle={3}
                  cornerRadius={6} stroke="none" startAngle={90} endAngle={-270}>
                  {donut.map((d) => <Cell key={d.nombre} fill={d.color} />)}
                </Pie>
                <Tooltip {...estiloTooltip} formatter={(x) => `${x}%`} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="font-display text-3xl font-bold text-acento">{v.contacto_visual_pct}%</p>
                <p className="text-xs text-tinta/50">{t.aCamaraCorto}</p>
              </div>
            </div>
          </div>
          <ul className="mt-2 flex flex-wrap justify-center gap-4 text-sm text-tinta/70">
            {donut.map((d) => (
              <li key={d.nombre} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} /> {d.nombre} <b className="text-tinta">{d.valor}%</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Transcripción */}
      <section aria-labelledby="t-trans" className="tarjeta">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Titulo id="t-trans" sub={t.transcripcionSub}>{t.transcripcion}</Titulo>
          {r.muletillas.total > 0 && (
            <div className="flex flex-wrap gap-2">
              {Object.entries(r.muletillas.por_palabra).sort((x, y) => y[1] - x[1]).map(([k, n]) => (
                <span key={k} className="rounded-full border border-alerta/30 bg-alerta/10 px-3 py-1 text-xs text-alerta">
                  “{k}” <b>×{n}</b>
                </span>
              ))}
            </div>
          )}
        </div>
        <p className="max-h-72 max-w-prose overflow-y-auto pr-2 text-[1.05rem] leading-loose text-tinta/85">
          {r.palabras.map((p, i) => (
            <span key={i} className={p.muletilla ? "rounded-md bg-alerta/15 px-1 font-semibold text-alerta ring-1 ring-alerta/30" : ""}>
              {p.texto}{" "}
            </span>
          ))}
        </p>
      </section>

      {/* Feedback del LLM */}
      <section aria-labelledby="t-fb" className="space-y-4">
        <Titulo id="t-fb" sub={t.discursoSub}>{t.discurso}</Titulo>

        <ol className="grid gap-4 md:grid-cols-3">
          {SECCIONES.map((k, i) => {
            const ok = f.estructura[k].presente;
            return (
              <li key={k} className="tarjeta">
                <div className="flex items-center justify-between">
                  <span className="font-display text-4xl font-extrabold text-capa/10">0{i + 1}</span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ok ? "bg-acento/15 text-acento" : "bg-alerta/15 text-alerta"}`}>
                    {ok ? t.presente : t.falta}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold">{t.secciones[k]}</h3>
                <p className="mt-1 text-sm text-tinta/65">{f.estructura[k].comentario}</p>
              </li>
            );
          })}
        </ol>

        <div className="tarjeta flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="shrink-0">
            <p className="etiqueta">{t.concision}</p>
            <p className="font-display text-4xl font-extrabold">{f.concision.puntuacion}<span className="text-xl text-tinta/40">/10</span></p>
          </div>
          <div className="flex-1">
            <div className="mb-3 flex gap-1" aria-hidden>
              {Array.from({ length: 10 }).map((_, i) => (
                <span key={i} className={`h-2 flex-1 rounded-full ${i < f.concision.puntuacion ? "bg-gradient-to-r from-foco to-[#FF8A5B]" : "bg-capa/10"}`} />
              ))}
            </div>
            <p className="text-sm text-tinta/70">{f.concision.comentario}</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="tarjeta border-acento/20 bg-gradient-to-br from-acento/10 to-transparent">
            <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-acento">{t.fuertes}</h3>
            <ul className="space-y-3">
              {f.puntos_fuertes.map((t, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-acento/20 text-[10px] text-acento">✓</span>{t}
                </li>
              ))}
            </ul>
          </div>
          <div className="tarjeta border-foco/20 bg-gradient-to-br from-foco/10 to-transparent">
            <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-foco">{t.mejora}</h3>
            <ul className="space-y-3">
              {f.areas_mejora.map((t, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-foco/20 text-[10px] font-bold text-foco">{i + 1}</span>{t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
