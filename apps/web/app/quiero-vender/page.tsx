"use client";

import { RequestCards } from "@/components/sell/request-cards";
import { SellerGate } from "@/components/publish/seller-gate";

/** Quiero vender: publicar por mi cuenta, pedir un asesor o información de servicios. */
export default function WantToSellPage() {
  return (
    <SellerGate title="Quiero vender" text="Para enviar una solicitud necesitas una cuenta registrada. Las cuentas de demostración solo pueden explorar.">
      {() => (
        <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-8 sm:py-10">
          <header>
            <h1 className="headline-md text-ink">Quiero vender o rentar</h1>
            <p className="mt-1 text-sm text-slate-500">Elige cómo quieres empezar. Solo puedes tener una solicitud abierta de cada tipo.</p>
          </header>
          <RequestCards />
        </main>
      )}
    </SellerGate>
  );
}
