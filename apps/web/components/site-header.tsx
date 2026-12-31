"use client";

import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import type { UserRole } from "@cosave/shared";
import { AuthLink } from "./auth-link";
import { SearchBox } from "./search-box";
import { NotificationsMenu } from "./notifications-menu";
import { UserMenu } from "./user-menu";
import { UserAvatar } from "@/components/user/user-avatar";
import { signOutAll, useSession } from "@/lib/auth";
import { useDemoUser } from "@/lib/demo-session";
import { ROLE_LABEL } from "@/lib/mock-users";
import { useProfile } from "@/lib/use-profile";

const base = "rounded-lg px-3 py-2 text-sm font-medium transition-colors";
const idle = "text-slate-600 hover:bg-slate-100 hover:text-ink";
const icon = "grid h-9 w-9 place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink";
const current = "bg-sky-50 text-azure hover:bg-sky-100";

/** Nombre para mostrar de una sesión de Supabase: nombre completo o, si no hay, el correo. */
function sessionName(session: Session | null) {
  const meta = session?.user.user_metadata as { full_name?: unknown } | undefined;
  return (typeof meta?.full_name === "string" && meta.full_name.trim()) || session?.user.email || "Mi cuenta";
}

function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const { session, loading } = useSession();
  const { user: demo, signOut } = useDemoUser();
  const { role } = useProfile();
  const [menu, setMenu] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);

  // Al navegar se cierra el menú móvil.
  if (pathname !== prevPath) {
    setPrevPath(pathname);
    setMenu(false);
  }

  // Cierra todas las sesiones y vuelve a ser visitante (U09).
  async function logout() {
    await signOutAll(signOut);
    router.push("/home");
  }

  // En el perfil la barra se reduce a volver y, solo en el perfil propio, salir.
  if (pathname.startsWith("/profile/")) {
    const ownId = session?.user.id ?? demo?.id;
    const own = !!ownId && (pathname === `/profile/${ownId}` || pathname.startsWith(`/profile/${ownId}/`));
    return (
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
        <Link href="/home" className={`${base} ${idle}`}>
          ← Volver a Cosave
        </Link>
        {own && (
          <button
            type="button"
            onClick={logout}
            className={`${base} ${idle} flex cursor-pointer items-center gap-2`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4" />
              <path d="M16 8l4 4-4 4M20 12H9" />
            </svg>
            Salir
          </button>
        )}
      </nav>
    );
  }

  // «Asesores» también está activo en el perfil de un asesor (/asesores/[id]).
  const isCurrent = (href: string) => pathname === href || (href === "/asesores" && pathname.startsWith("/asesores/"));
  const cls = (active: boolean) => `${base} ${active ? current : idle}`;
  const links = [
    { href: "/home", label: "Inicio" },
    { href: "/properties", label: "Ver propiedades" },
    { href: "/asesores", label: "Asesores" },
    { href: "/quienes-somos", label: "¿Quiénes somos?" },
  ];
  const guest = !demo && !loading && !session;

  // Nombre y rol junto al avatar (escritorio).
  const who = (name: string, userRole: UserRole | null) => (
    <span className="hidden min-w-0 flex-col text-left leading-tight xl:flex">
      <span className="max-w-[10rem] truncate text-sm font-semibold text-ink">{name}</span>
      {userRole && <span className="text-xs text-slate-500">{ROLE_LABEL[userRole]}</span>}
    </span>
  );

  return (
    <>
      <nav className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-4 md:px-8">
        <Link href="/home" className="-my-2 mr-3 shrink-0 py-2 font-display text-xl font-bold tracking-tight text-ink">
          COSA<span className="text-azure">VE</span>
        </Link>

        <div className="hidden items-center gap-1 whitespace-nowrap xl:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined} className={cls(isCurrent(l.href))}>
              {l.label}
            </Link>
          ))}
        </div>

        <div className="ml-auto hidden md:block">
          <SearchBox />
        </div>

        <AuthLink
          href="/quiero-vender"
          aria-current={pathname === "/quiero-vender" ? "page" : undefined}
          className="btn btn-primary ml-auto hidden shrink-0 px-4 py-2 text-sm sm:inline-flex md:ml-2"
        >
          Publicar propiedad
        </AuthLink>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:ml-1">
          {demo ? (
            <>
              <Link href={`/favorites/${demo.id}`} title="Favoritos" aria-label="Favoritos" className={icon}>
                <HeartIcon />
              </Link>
              <NotificationsMenu userId={demo.id} />
              <UserMenu name={demo.fullName} profileHref={`/profile/${demo.id}`} onSignOut={logout}>
                <UserAvatar userId={demo.id} name={demo.fullName} fallbackSrc={demo.avatar} size={36} />
                {who(demo.fullName, demo.role)}
              </UserMenu>
            </>
          ) : (
            session && (
              <>
                <Link href={`/favorites/${session.user.id}`} title="Favoritos" aria-label="Favoritos" className={icon}>
                  <HeartIcon />
                </Link>
                <NotificationsMenu userId={session.user.id} />
                <UserMenu
                  name={sessionName(session)}
                  profileHref={`/profile/${session.user.id}`}
                  extraLinks={[
                    { href: `/profile/${session.user.id}/publicados`, label: "Mis propiedades" },
                    ...(role === "admin" ? [{ href: "/admin", label: "Panel de administración" }] : []),
                  ]}
                  onSignOut={logout}
                >
                  <UserAvatar userId={session.user.id} name={sessionName(session)} size={36} />
                  {who(sessionName(session), role)}
                </UserMenu>
              </>
            )
          )}
          {guest && (
            <span className="hidden items-center gap-1 whitespace-nowrap xl:flex">
              <Link href="/login" aria-current={pathname === "/login" ? "page" : undefined} className={cls(pathname === "/login")}>
                Iniciar sesión
              </Link>
              <Link href="/registro" aria-current={pathname === "/registro" ? "page" : undefined} className="btn btn-outline px-3 py-2 text-sm">
                Registrarme
              </Link>
            </span>
          )}
          <button
            type="button"
            onClick={() => setMenu((o) => !o)}
            aria-expanded={menu}
            aria-controls="mobile-menu"
            aria-label={menu ? "Cerrar menú" : "Abrir menú"}
            className={`${icon} cursor-pointer xl:hidden`}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d={menu ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
          </button>
        </div>
      </nav>

      {/* Menú móvil: navegación, buscador y acceso. */}
      {menu && (
        <div id="mobile-menu" className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 xl:hidden">
          <div className="mb-3 md:hidden [&_form]:ml-0 [&_input]:w-full">
            <SearchBox />
          </div>
          <div className="flex flex-col gap-1">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined} className={cls(isCurrent(l.href))}>
                {l.label}
              </Link>
            ))}
          </div>
          <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3">
            <AuthLink href="/quiero-vender" className="btn btn-primary px-4 py-2.5 text-sm sm:hidden">
              Publicar propiedad
            </AuthLink>
            {guest && (
              <div className="grid grid-cols-2 gap-2">
                <Link href="/login" className="btn btn-outline px-4 py-2.5 text-sm">Iniciar sesión</Link>
                <Link href="/registro" className="btn btn-outline px-4 py-2.5 text-sm">Registrarme</Link>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
      <path d="M12 20.5s-7.5-4.6-9-9.3C2.1 8.2 4 5.5 6.9 5.5c1.9 0 3.5 1 5.1 3 1.6-2 3.2-3 5.1-3 2.9 0 4.8 2.7 3.9 5.7-1.5 4.7-9 9.3-9 9.3z" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    // z-[1000]: por encima de los mapas de Leaflet (z-index 400+) al desplazarse.
    <header className="sticky top-0 z-[1000] border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
      <Suspense>
        <Nav />
      </Suspense>
    </header>
  );
}
