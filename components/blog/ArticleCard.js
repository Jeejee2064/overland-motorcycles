import Image from 'next/image';
import { Link } from '@/navigation';
import { blogPath } from '@/lib/blog';

export default function ArticleCard({ article, locale, cta, badge }) {
  return (
    <Link
      href={blogPath(article.id, locale)}
      className="group flex flex-col bg-gray-800/30 border border-gray-700/50 rounded-2xl overflow-hidden hover:border-yellow-400/60 transition-colors"
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        <Image
          src={article.image}
          alt={article.alt}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover group-hover:scale-105 transition-transform duration-500"
        />
        {badge && (
          <span className="absolute top-3 left-3 bg-yellow-400 text-gray-900 text-xs font-semibold px-3 py-1 rounded-full">
            {badge}
          </span>
        )}
      </div>
      <div className="flex flex-col flex-1 p-6">
        <h3 className="text-xl font-bold text-white mb-3 group-hover:text-yellow-400 transition-colors">{article.title}</h3>
        <p className="text-gray-400 text-sm leading-relaxed mb-4 line-clamp-4">{article.intro.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')}</p>
        <span className="mt-auto text-yellow-400 font-semibold text-sm">{cta} →</span>
      </div>
    </Link>
  );
}
