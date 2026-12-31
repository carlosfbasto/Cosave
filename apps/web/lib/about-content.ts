/**
 * Contenido de /quienes-somos. `mission` y `vision` son un borrador sin aprobar: la página NO los muestra.
 * Todo lo demás debe describir cosas ciertas hoy. Los datos oficiales de contacto y del equipo
 * se agregarán cuando estén disponibles: no usar datos de ejemplo.
 */

export const mission =
  "Acercar a cada persona a la propiedad que busca, incluso cuando todavía no está publicada: que encontrar casa, terreno o local en México sea claro, seguro y sin pérdida de tiempo, reuniendo en un solo lugar a compradores, propietarios y asesores.";

export const vision =
  "Ser la plataforma inmobiliaria de referencia en el sureste de México, reconocida porque nadie se queda sin la propiedad que busca: COSAVE trabaja por cada persona aunque no esté buscando.";

/** Funciones que ya existen en la plataforma. */
export const services = [
  { icon: "search", title: "Busca con filtros y mapa", text: "Filtra por ubicación, tipo, precio, recámaras y superficie, y ve dónde está cada propiedad en el mapa.", href: "/properties", cta: "Ver propiedades" },
  { icon: "bell", title: "Guarda tu búsqueda", text: "¿No hay lo que buscas? Guarda tus criterios y te avisamos en cuanto se publique una propiedad que coincida.", href: "/properties", cta: "Empezar a buscar" },
  { icon: "heart", title: "Favoritos", text: "Guarda las propiedades que te gustan y vuelve a ellas cuando quieras desde tu cuenta.", href: "/properties", cta: "Explorar" },
  { icon: "chat", title: "Contacto directo", text: "Escribe al anunciante desde la ficha de la propiedad y resuelve tus dudas directamente con quien publica.", href: "/properties", cta: "Encontrar una propiedad" },
  { icon: "home", title: "Publica tu propiedad", text: "Sube fotos y datos en minutos. Revisamos cada publicación antes de mostrarla para mantener el catálogo confiable.", href: "/vender", cta: "Publicar" },
] as const;

export const audiences = [
  { title: "Quiero comprar o rentar", text: "Busca, guarda favoritos y deja que COSAVE te avise cuando aparezca lo que necesitas.", href: "/properties", cta: "Buscar propiedades" },
  { title: "Quiero vender o rentar", text: "Publica tu propiedad y recibe mensajes de personas interesadas.", href: "/vender", cta: "Publicar propiedad" },
  { title: "Soy asesor inmobiliario", text: "Pide tu alta para aparecer en el directorio de asesores y publica las propiedades que representas.", href: "/asesores/alta", cta: "Pedir mi alta" },
] as const;

/** Preguntas frecuentes. Costos, comisiones y plazos se agregarán cuando se definan. */
export const faqs = [
  { q: "¿Qué es COSAVE?", a: "Una plataforma inmobiliaria para buscar casas, departamentos, terrenos y otros inmuebles en venta o renta. Si hoy no encuentras lo que buscas, guardas tu búsqueda y te avisamos cuando aparezca." },
  { q: "¿Necesito una cuenta para buscar propiedades?", a: "No. Puedes buscar y ver fichas sin registrarte. La cuenta solo se necesita para guardar favoritos, guardar búsquedas, contactar a un anunciante o publicar." },
  { q: "¿Cómo funcionan las alertas de búsqueda?", a: "Guardas tus criterios (tipo, ubicación, precio…). Cada vez que se aprueba una propiedad nueva que coincide, recibes un aviso en la campana de notificaciones de tu cuenta." },
  { q: "¿Por qué mi propiedad no aparece de inmediato?", a: "Cada publicación pasa por una revisión antes de mostrarse, para evitar datos incompletos o duplicados." },
  { q: "Soy asesor inmobiliario, ¿puedo usar COSAVE?", a: "Sí. Crea una cuenta, publica las propiedades que representas y pide tu alta para aparecer en el directorio de asesores." },
  { q: "¿En qué zonas hay propiedades?", a: "Comenzamos en Yucatán. En el buscador puedes ver las ciudades que hoy tienen propiedades publicadas." },
];
