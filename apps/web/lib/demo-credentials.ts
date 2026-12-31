/**
 * Credenciales FICTICIAS, solo para diseñar en local. Se validan en el navegador y no dan acceso al api.
 * Desactivadas salvo en desarrollo con `NEXT_PUBLIC_DEMO_ACCOUNTS=true`; en producción la lista queda vacía.
 */
export const DEMO_CREDENTIALS: readonly { email: string; password: string; userId: string }[] =
  process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEMO_ACCOUNTS === "true"
    ? [
      { email: "costumer@cosave.com", password: "password123", userId: "usr-002" },
      { email: "admin@cosave.com", password: "password123", userId: "usr-001" },
      ]
    : [];

export const findDemoCredential = (email: string, password: string) =>
  DEMO_CREDENTIALS.find((c) => c.email === email.trim().toLowerCase() && c.password === password);
