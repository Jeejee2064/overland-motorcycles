import slugs from '@/content/blog/slugs.json';
import { BASE_URL, localizedPath, ogLocale } from '@/lib/tours-seo';

// Blog articles live as JSON in content/blog/<id>.<locale>.json (converted from the SEO docx files).
// Hero photos come from the site's own photo bank (public/blog/*.webp).
export const BLOG_ARTICLES = [
  { id: 6, image: '/blog/complet.webp', alt: 'Royal Enfield Himalayan 450 by a lake in Panama' },
  { id: 1, image: '/blog/permis.webp', alt: 'Rider on a Himalayan 450 in Casco Viejo, Panama City' },
  { id: 2, image: '/blog/prix.webp', alt: 'Loaded Himalayan 450 in the green Panamanian countryside' },
  { id: 3, image: '/blog/tour.webp', alt: 'Riders on a Himalayan 450 along the Panama Canal road' },
  { id: 4, image: '/blog/himalayan.webp', alt: 'Royal Enfield Himalayan 450 from the Overland fleet' },
  { id: 5, image: '/blog/guide.webp', alt: 'Motorcycle rider on a jungle road in Panama' },
  { id: 7, image: '/blog/seule.webp', alt: 'Rider on a Himalayan 450 in the streets of Panama City' },
];

export const BLOG_UI = {
  en: { navLabel: 'Blog', hubTitle: 'Panama Motorcycle Blog: Guides, Tips and Rental Advice | Overland Motorcycles', hubDescription: 'Practical guides to ride Panama by motorcycle: license and insurance, prices and seasons, tours, the Himalayan 450 and solo travel.', hubKeywords: 'Panama motorcycle blog, Panama motorcycle guide, motorcycle rental Panama tips', heroTitle: 'The Overland Motorcycles Blog', heroText: 'Everything we have learned renting and riding motorcycles in Panama.', readMore: 'Read the article', featured: 'Start here', home: 'Home', related: 'Keep reading', ctaTitle: 'Ready to ride Panama?', ctaText: 'Get a firm price for your dates, no surprises.', ctaBtn: 'Get your quote', siteName: 'Overland Motorcycles', faq: 'Frequently asked questions' },
  es: { navLabel: 'Blog', hubTitle: 'Blog de motos en Panamá: guías, consejos y alquiler | Overland Motorcycles', hubDescription: 'Guías prácticas para recorrer Panamá en moto: licencia y seguro, precios y temporadas, tours, la Himalayan 450 y viajar sola.', hubKeywords: 'blog motos Panamá, guía moto Panamá, consejos alquiler de motos Panamá', heroTitle: 'El blog de Overland Motorcycles', heroText: 'Todo lo que hemos aprendido alquilando y rodando en moto por Panamá.', readMore: 'Leer el artículo', featured: 'Empiece aquí', home: 'Inicio', related: 'Siga leyendo', ctaTitle: '¿Listo para recorrer Panamá?', ctaText: 'Reciba un precio firme para sus fechas, sin sorpresas.', ctaBtn: 'Pedir cotización', siteName: 'Overland Motorcycles', faq: 'Preguntas frecuentes' },
  pt: { navLabel: 'Blog', hubTitle: 'Blog de moto no Panamá: guias, dicas e aluguel | Overland Motorcycles', hubDescription: 'Guias práticos para rodar o Panamá de moto: habilitação e seguro, preços e estações, tours, a Himalayan 450 e viagem solo.', hubKeywords: 'blog moto Panamá, guia moto Panamá, dicas aluguel de moto Panamá', heroTitle: 'O blog da Overland Motorcycles', heroText: 'Tudo o que aprendemos alugando e rodando de moto pelo Panamá.', readMore: 'Ler o artigo', featured: 'Comece aqui', home: 'Início', related: 'Continue lendo', ctaTitle: 'Pronto para rodar o Panamá?', ctaText: 'Receba um preço firme para as suas datas, sem surpresas.', ctaBtn: 'Pedir orçamento', siteName: 'Overland Motorcycles', faq: 'Perguntas frequentes' },
  fr: { navLabel: 'Blog', hubTitle: 'Blog moto Panama : guides, conseils et location | Overland Motorcycles', hubDescription: 'Guides pratiques pour rouler au Panama à moto : permis et assurance, prix et saisons, tours, Himalayan 450 et voyage en solo.', hubKeywords: 'blog moto Panama, guide moto Panama, conseils location moto Panama', heroTitle: 'Le blog d’Overland Motorcycles', heroText: 'Tout ce qu’on a appris en louant et en roulant à moto au Panama.', readMore: 'Lire l’article', featured: 'Commencez ici', home: 'Accueil', related: 'À lire aussi', ctaTitle: 'Prêt à rouler au Panama ?', ctaText: 'Recevez un prix ferme pour vos dates, sans surprise.', ctaBtn: 'Demander un devis', siteName: 'Overland Motorcycles', faq: 'Questions fréquentes' },
};

export const PUBLISHED = '2026-12-06';

export const slugFor = (id, locale) => slugs[id][locale];
export const blogPath = (id, locale) => `/blog/${slugFor(id, locale)}`;
export const articleById = (id) => BLOG_ARTICLES.find((a) => a.id === Number(id));

export function articleBySlug(slug, locale) {
  const id = Object.keys(slugs).find((key) => slugs[key][locale] === slug);
  return id ? articleById(id) : null;
}

export async function loadArticle(id, locale) {
  const doc = (await import(`@/content/blog/${id}.${locale}.json`)).default;
  return { ...articleById(id), ...doc };
}

export const loadAllArticles = (locale) => Promise.all(BLOG_ARTICLES.map((a) => loadArticle(a.id, locale)));

// Hreflang alternates: each language has its own slug.
export function blogAlternates(locale, pathFor) {
  const hreflang = { en: 'en-US', es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR' };
  const languages = Object.fromEntries(
    Object.entries(hreflang).map(([loc, tag]) => [tag, localizedPath(loc, pathFor(loc))])
  );
  languages['x-default'] = localizedPath('en', pathFor('en'));
  return { canonical: `${BASE_URL}${localizedPath(locale, pathFor(locale))}`, languages };
}

export { ogLocale };
