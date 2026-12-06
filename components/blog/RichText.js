import { Link } from '@/navigation';

// Minimal inline markdown: **bold**, *italic*, [text](href). Internal links ("/...") go through next-intl.
const TOKEN = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g;

export default function RichText({ text }) {
  return text.split(TOKEN).map((part, i) => {
    if (!part) return null;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const [, label, href] = link;
      const cls = 'text-yellow-400 underline underline-offset-4 hover:text-yellow-300';
      return href.startsWith('/') ? (
        <Link key={i} href={href} className={cls}>{label}</Link>
      ) : (
        <a key={i} href={href} className={cls} target="_blank" rel="noopener noreferrer">{label}</a>
      );
    }
    if (part.startsWith('**')) return <strong key={i} className="text-white">{part.slice(2, -2)}</strong>;
    if (part.startsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}
