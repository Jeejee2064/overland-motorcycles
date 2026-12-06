import Image from 'next/image';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';

import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import ArticleCard from '@/components/blog/ArticleCard';
import { BLOG_UI, blogAlternates, loadAllArticles } from '@/lib/blog';
import { BASE_URL, breadcrumbSchema, localizedPath, ogLocale } from '@/lib/tours-seo';
import { routing } from '@/routing';

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const ui = BLOG_UI[locale];
  const alternates = blogAlternates(locale, () => '/blog');
  return {
    title: { absolute: ui.hubTitle },
    description: ui.hubDescription,
    keywords: ui.hubKeywords,
    alternates,
    openGraph: {
      title: ui.hubTitle,
      description: ui.hubDescription,
      url: alternates.canonical,
      siteName: ui.siteName,
      locale: ogLocale(locale),
      type: 'website',
      images: [{ url: '/blog/complet.webp', width: 1600, height: 1067 }],
    },
    robots: { index: true, follow: true },
  };
}

export default async function BlogHubPage({ params }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale)) notFound();
  setRequestLocale(locale);

  const ui = BLOG_UI[locale];
  const [featured, ...rest] = await loadAllArticles(locale);
  const schema = breadcrumbSchema([
    { name: ui.home, path: localizedPath(locale, '/') },
    { name: ui.navLabel, path: localizedPath(locale, '/blog') },
  ]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-background">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <Navigation />

      <section className="relative min-h-[50vh] flex items-center justify-center overflow-hidden pt-24">
        <Image src="/blog/complet.webp" alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-black/60" />
        <div className="relative z-10 text-center px-4 max-w-4xl mx-auto">
          <h1 className="text-4xl md:text-6xl font-bold mb-4 bg-gradient-to-br from-yellow-500 to-yellow-400 bg-clip-text text-transparent">
            {ui.heroTitle}
          </h1>
          <p className="text-lg md:text-2xl text-white">{ui.heroText}</p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="mb-10">
            <ArticleCard article={featured} locale={locale} cta={ui.readMore} badge={ui.featured} />
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {rest.map((article) => (
              <ArticleCard key={article.id} article={article} locale={locale} cta={ui.readMore} />
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
