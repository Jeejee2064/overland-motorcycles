import Image from 'next/image';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';

import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import ArticleCard from '@/components/blog/ArticleCard';
import RichText from '@/components/blog/RichText';
import { Link } from '@/navigation';
import {
  BLOG_ARTICLES, BLOG_UI, PUBLISHED, articleBySlug, blogAlternates, blogPath, loadAllArticles, loadArticle, slugFor,
} from '@/lib/blog';
import { BASE_URL, breadcrumbSchema, faqSchema, localizedPath, ogLocale } from '@/lib/tours-seo';
import { routing } from '@/routing';

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    BLOG_ARTICLES.map((a) => ({ locale, slug: slugFor(a.id, locale) }))
  );
}

export async function generateMetadata({ params }) {
  const { locale, slug } = await params;
  const meta = articleBySlug(slug, locale);
  if (!meta) return {};
  const { seo, image, title } = await loadArticle(meta.id, locale);
  const alternates = blogAlternates(locale, (loc) => blogPath(meta.id, loc));
  return {
    title: { absolute: seo.title },
    description: seo.description,
    keywords: seo.keywords,
    alternates,
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: alternates.canonical,
      siteName: BLOG_UI[locale].siteName,
      locale: ogLocale(locale),
      type: 'article',
      publishedTime: PUBLISHED,
      images: [{ url: image, width: 1600, height: 1067, alt: title }],
    },
    twitter: { card: 'summary_large_image', title: seo.title, description: seo.description, images: [image] },
    robots: { index: true, follow: true },
  };
}

function Block({ block }) {
  switch (block.t) {
    case 'h2':
      return <h2 className="text-3xl font-bold text-white mt-14 mb-5"><RichText text={block.x} /></h2>;
    case 'h3':
      return <h3 className="text-2xl font-semibold text-white mt-10 mb-4"><RichText text={block.x} /></h3>;
    case 'ul':
      return (
        <ul className="list-disc pl-6 space-y-2 mb-6 text-gray-300 text-lg marker:text-yellow-400">
          {block.items.map((item, i) => <li key={i}><RichText text={item} /></li>)}
        </ul>
      );
    case 'table':
      return (
        <div className="overflow-x-auto mb-8">
          <table className="w-full text-left text-gray-300 border border-gray-700/50 rounded-xl">
            <thead className="bg-gray-800/60 text-white">
              <tr>{block.head.map((c, i) => <th key={i} className="px-4 py-3 font-semibold">{c}</th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r} className="border-t border-gray-700/50">
                  {row.map((c, i) => <td key={i} className={`px-4 py-3 ${i === 0 ? 'font-semibold text-white' : ''}`}><RichText text={c} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'faq':
      return (
        <div className="space-y-4 mb-8">
          {block.items.map((item, i) => (
            <div key={i} className="bg-gray-800/30 border border-gray-700/50 rounded-2xl p-5">
              <h3 className="text-lg font-semibold text-white mb-2">{item.q}</h3>
              <p className="text-gray-300 leading-relaxed"><RichText text={item.a} /></p>
            </div>
          ))}
        </div>
      );
    default:
      return <p className="text-lg text-gray-300 leading-relaxed mb-6"><RichText text={block.x} /></p>;
  }
}

export default async function BlogArticlePage({ params }) {
  const { locale, slug } = await params;
  if (!routing.locales.includes(locale)) notFound();
  setRequestLocale(locale);
  const meta = articleBySlug(slug, locale);
  if (!meta) notFound();

  const ui = BLOG_UI[locale];
  const article = await loadArticle(meta.id, locale);
  const related = (await loadAllArticles(locale)).filter((a) => a.id !== meta.id).slice(0, 3);
  const path = blogPath(meta.id, locale);
  const url = `${BASE_URL}${localizedPath(locale, path)}`;

  const org = { '@type': 'Organization', name: 'Overland Motorcycles', url: BASE_URL };
  const schemas = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: article.title,
      description: article.seo.description,
      image: `${BASE_URL}${article.image}`,
      inLanguage: locale,
      datePublished: PUBLISHED,
      dateModified: PUBLISHED,
      mainEntityOfPage: url,
      author: org,
      publisher: org,
    },
    breadcrumbSchema([
      { name: ui.home, path: localizedPath(locale, '/') },
      { name: ui.navLabel, path: localizedPath(locale, '/blog') },
      { name: article.title, path: localizedPath(locale, path) },
    ]),
  ];
  if (article.faq.length) schemas.push(faqSchema(article.faq));

  return (
    <div className="min-h-screen overflow-x-hidden bg-background">
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      ))}
      <Navigation />

      <section className="relative min-h-[60vh] flex items-center justify-center overflow-hidden pt-24">
        <Image src={article.image} alt={article.alt} fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-black/60" />
        <div className="relative z-10 text-center px-4 max-w-4xl mx-auto">
          <nav aria-label="Breadcrumb" className="text-sm text-gray-300 mb-6">
            <Link href="/blog" className="hover:text-yellow-400 transition-colors">{ui.navLabel}</Link>
          </nav>
          <h1 className="text-3xl md:text-5xl font-bold bg-gradient-to-br from-yellow-500 to-yellow-400 bg-clip-text text-transparent">
            {article.title}
          </h1>
        </div>
      </section>

      <article className="py-16">
        <div className="max-w-3xl mx-auto px-4">
          <p className="text-xl text-white italic leading-relaxed mb-10"><RichText text={article.intro} /></p>
          {article.blocks.map((block, i) => <Block key={i} block={block} />)}
        </div>
      </article>

      <section className="pb-16">
        <div className="max-w-3xl mx-auto px-4">
          <div className="bg-gray-800/30 border border-yellow-400/40 rounded-2xl p-8 text-center">
            <h2 className="text-2xl font-bold text-white mb-2">{ui.ctaTitle}</h2>
            <p className="text-gray-300 mb-6">{ui.ctaText}</p>
            <Link href="/Booking" className="inline-block px-8 py-3 bg-gradient-to-r from-yellow-400 to-yellow-500 text-gray-900 font-semibold rounded-lg hover:scale-105 transition-transform">
              {ui.ctaBtn}
            </Link>
          </div>
        </div>
      </section>

      <section className="pb-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-white mb-8">{ui.related}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {related.map((a) => <ArticleCard key={a.id} article={a} locale={locale} cta={ui.readMore} />)}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
