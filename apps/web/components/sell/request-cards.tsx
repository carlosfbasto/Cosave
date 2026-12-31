"use client";

import Link from "next/link";
import { useState } from "react";
import { SELLER_REQUEST_NOTES_MAX, SELLER_REQUEST_STATUS_LABEL, type SellerRequestKind } from "@cosave/shared";
import { ProfileIcon, type ProfileIconName } from "@/components/user/profile-icons";
import { ErrorNote, RowIcon } from "@/components/user/profile-section";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ApiError } from "@/lib/api";
import { createSellerRequest, sellerRequestErrorMessage, useMySellerRequests, type SellerRequestItem } from "@/lib/seller-requests";

const date = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });

/** Texto de cada solicitud que se puede pedir (la de «publicar por mi cuenta» no es una solicitud: va al formulario). */
const CARDS: { kind: Exclude<SellerRequestKind, "self_publish">; id: string; icon: ProfileIconName; title: string; text: string; placeholder: string; requireNotes: boolean; confirm: string }[] = [
  {
    kind: "find_agent",
    id: "asesor",
    icon: "user",
    title: "Quiero que me atienda un asesor",
    text: "Cuéntanos qué quieres vender o rentar y el equipo de COSAVE te contacta.",
    placeholder: "Ej. Casa de 3 recámaras en Mérida; prefiero que me llamen por la tarde.",
    requireNotes: true,
    confirm: "Un asesor de COSAVE revisará tu solicitud y te contactará. No publica ninguna propiedad ni te compromete a nada.",
  },
  {
    kind: "services",
    id: "servicios",
    icon: "chat",
    title: "Quiero información de servicios",
    text: "Fotografía, video y otros servicios para tu publicación. Solo pides información: no contratas ni pagas nada.",
    placeholder: "Ej. Me interesa fotografía profesional para un departamento.",
    requireNotes: false,
    confirm: "Pedirás información sobre servicios. No contratas ni pagas nada.",
  },
];

const STATUS_TONE = { open: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200", assigned: "bg-emerald-100 text-emerald-800", closed: "bg-slate-200 text-slate-600" } as const;

/** Tarjeta de un tipo: si ya hay una abierta muestra su estado; si no, el formulario con nota opcional. */
function RequestCard({ card, open, loading, onChanged }: { card: (typeof CARDS)[number]; open: SellerRequestItem | undefined; loading: boolean; onChanged: () => void }) {
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<SellerRequestItem | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [tried, setTried] = useState(false);
  const current = open ?? sent;

  const missing = card.requireNotes && notes.trim() === "";

  /** Valida y abre la confirmación; el envío real ocurre al confirmar. */
  function ask(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!missing) setConfirming(true);
  }

  async function submit() {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      setSent(await createSellerRequest(card.kind, notes));
      setNotes("");
      onChanged();
    } catch (err) {
      setError(sellerRequestErrorMessage(err));
      // Un 409 significa que ya existe una: se vuelve a leer para mostrarla. Otros fallos conservan el formulario y la nota.
      if (err instanceof ApiError && err.code === "request_already_open") onChanged();
    } finally {
      setSending(false);
      setConfirming(false);
    }
  }

  return (
    <section id={card.id} className="card-surface scroll-mt-24 rounded-2xl p-6">
      <div className="flex gap-4">
        <RowIcon name={card.icon} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.05rem] font-semibold text-ink">{card.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{card.text}</p>
          {card.kind === "find_agent" && (
            <p className="mt-1 text-sm">
              <Link href="/asesores" className="font-semibold text-azure hover:underline">Ver el directorio de asesores</Link>
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <div aria-busy="true" aria-label="Cargando tu solicitud" className="mt-5 space-y-3">
          <div className="h-[4.5rem] animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 w-40 animate-pulse rounded-lg bg-slate-100" />
        </div>
      ) : current ? (
        <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-ink">{sent?.id === current.id ? "Recibimos tu solicitud" : "Ya tienes una solicitud abierta"}</p>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONE[current.status]}`}>{SELLER_REQUEST_STATUS_LABEL[current.status]}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Enviada el {date(current.createdAt)}. Te avisamos en la campana cuando cambie su estado.</p>
          {current.notes && <p className="mt-2 whitespace-pre-line text-slate-700">{current.notes}</p>}
        </div>
      ) : (
        <form onSubmit={ask} noValidate className="mt-5 space-y-3">
          <div>
            <label htmlFor={`notes-${card.kind}`} className="mb-1 block text-[0.9rem] font-medium text-ink">
              Nota {!card.requireNotes && <span className="font-normal text-slate-500">(opcional)</span>}
            </label>
            <textarea
              id={`notes-${card.kind}`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={SELLER_REQUEST_NOTES_MAX}
              rows={3}
              placeholder={card.placeholder}
              aria-invalid={tried && missing}
              aria-describedby={tried && missing ? `err-notes-${card.kind}` : undefined}
              className={`field resize-y px-3 py-2.5 ${tried && missing ? "border-red-500" : ""}`}
            />
            <div className="mt-1 flex justify-between gap-3 text-xs">
              {tried && missing ? (
                <p id={`err-notes-${card.kind}`} role="alert" className="text-red-600">
                  Cuéntanos brevemente qué necesitas para poder atenderte.
                </p>
              ) : (
                <span />
              )}
              <span className="text-slate-500">
                {notes.length}/{SELLER_REQUEST_NOTES_MAX}
              </span>
            </div>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button type="submit" disabled={sending} className="btn btn-accent px-5 py-2.5 text-sm disabled:opacity-60">
            Enviar solicitud
          </button>
          <ConfirmDialog open={confirming} title="¿Enviar esta solicitud?" confirmLabel="Sí, enviar" busy={sending} onConfirm={submit} onClose={() => setConfirming(false)}>
            <p>{card.confirm}</p>
            {notes.trim() && <p className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2 text-slate-700">{notes.trim()}</p>}
          </ConfirmDialog>
        </form>
      )}
    </section>
  );
}

/** «Quiero vender»: publicar por mi cuenta (al formulario) o pedir asesor / información de servicios. */
export function RequestCards() {
  const mine = useMySellerRequests();

  return (
    <div className="space-y-5">
      <section className="card-surface rounded-2xl p-6">
        <div className="flex gap-4">
          <RowIcon name="home" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[1.05rem] font-semibold text-ink">Quiero publicar por mi cuenta</h2>
            <p className="mt-1 text-sm text-slate-500">Sube los datos y las fotos de tu propiedad. La revisamos antes de mostrarla.</p>
            <Link href="/vender" className="btn btn-primary mt-4 px-5 py-2.5 text-sm">
              Publicar propiedad
              <ProfileIcon name="arrow" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {mine.ready && mine.error ? (
        <div className="space-y-3">
          <ErrorNote>No se pudieron cargar tus solicitudes. Revisa tu conexión e inténtalo de nuevo.</ErrorNote>
          <button type="button" onClick={mine.reload} className="btn btn-outline px-4 py-2 text-sm">
            Reintentar
          </button>
        </div>
      ) : (
        CARDS.map((c) => <RequestCard key={c.kind} card={c} open={mine.openOf(c.kind)} loading={!mine.ready} onChanged={mine.reload} />)
      )}
    </div>
  );
}
