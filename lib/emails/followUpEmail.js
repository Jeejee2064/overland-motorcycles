import { escapeHtml } from './utils';

/* ─────────────────────────────────────────────
   Post-rental follow-up (sent the day after the
   booking ends) — fr / en / es / pt.
───────────────────────────────────────────── */

const GOOGLE_REVIEW_URL = 'https://maps.app.goo.gl/BKZZPC7ierU2QTq36';
const INSTAGRAM_URL     = 'https://www.instagram.com/overlandmotorcycles';
const FACEBOOK_URL      = 'https://www.facebook.com/share/18k5acT6zZ/';
const CONTACT_EMAIL     = 'overlandmotorcycles@gmail.com';
const WHATSAPP_DISPLAY  = '+507 6805-1100';
const WHATSAPP_URL      = 'https://wa.me/50768051100';
const ASSET_BASE        = 'https://www.overland-motorcycles.com';

const COPY = {
  fr: {
    subject: 'Merci pour ton aventure au Panama 🏍️ — Overland Motorcycles',
    hi: (n) => `Salut ${n} !`,
    thanks: 'Encore merci de nous avoir fait confiance pour ton aventure au Panama ! Nous espérons que tu as pleinement profité de ton séjour et des routes panaméennes.',
    young: 'Nous sommes une jeune entreprise et chaque retour d\'expérience compte pour nous aider à grandir et à faire découvrir le Panama à d\'autres passionnés de moto.',
    intro: 'Un petit coup de main ? Voici comment nous soutenir :',
    s1: 'Laisse-nous un avis sur Google',
    s1d: 'Partage ton expérience avec notre équipe.',
    s1btn: 'Laisser un avis',
    rebook: 'Réserver à nouveau',
    s2: 'Partage tes photos et vidéos',
    s2d: 'Nous serions ravis de découvrir tes souvenirs de voyage !',
    s3: 'Suis-nous sur les réseaux sociaux',
    s3d: 'Retrouvons-nous et partageons ensemble tes aventures !',
    big: 'Un immense merci pour ton soutien ! Chaque avis, photo et partage nous aide à faire grandir l\'aventure.',
    maybe: 'Et qui sait, peut-être à bientôt pour un prochain ride au Panama !',
    ride: 'Ride safe & see you on the road!',
    team: 'L\'équipe Overland Motorcycles',
  },
  en: {
    subject: 'Thank you for riding with us 🏍️ — Overland Motorcycles',
    hi: (n) => `Hi ${n}!`,
    thanks: 'First of all, thank you again for choosing Overland Motorcycles for your Panama adventure! We hope you had an amazing time exploring the country and enjoying the ride.',
    young: 'As a young business, every review, photo and recommendation helps us grow and inspire more riders to discover Panama.',
    intro: 'Here are 3 simple ways you can support us:',
    s1: 'Leave us a Google review',
    s1d: 'Share your experience with our team and help other riders feel confident booking their adventure.',
    s1btn: 'Leave a review',
    rebook: 'Book again',
    s2: 'Share your photos and videos',
    s2d: 'We would love to see your memories from the trip!',
    s3: 'Follow us on social media',
    s3d: 'Stay connected and let us share your adventures with our community!',
    big: 'A huge thank you for your support! Every review, picture and share makes a difference and helps us bring more riders to Panama.',
    maybe: 'And who knows? Maybe we\'ll see you back on the road for another adventure!',
    ride: 'Ride safe & see you on the road!',
    team: 'The Overland Motorcycles Team',
  },
  es: {
    subject: 'Gracias por rodar con nosotros 🏍️ — Overland Motorcycles',
    hi: (n) => `¡Hola ${n}!`,
    thanks: 'Antes que nada, ¡muchas gracias nuevamente por haber elegido Overland Motorcycles para tu aventura en Panamá! Esperamos que hayas disfrutado muchísimo explorando el país y viviendo la experiencia sobre dos ruedas.',
    young: 'Como empresa joven, cada reseña, foto y recomendación nos ayuda a crecer y a inspirar a más motociclistas a descubrir Panamá.',
    intro: 'Aquí tienes 3 maneras sencillas de apoyarnos:',
    s1: 'Déjanos una reseña en Google',
    s1d: 'Comparte tu experiencia con nuestro equipo y ayuda a otros motociclistas a sentirse seguros al reservar su próxima aventura.',
    s1btn: 'Dejar una reseña',
    rebook: 'Reservar de nuevo',
    s2: 'Comparte tus fotos y videos',
    s2d: '¡Nos encantaría ver los recuerdos que te llevaste de este viaje!',
    s3: 'Síguenos en las redes sociales',
    s3d: '¡Mantente en contacto y déjanos compartir tus aventuras con nuestra comunidad!',
    big: '¡Muchísimas gracias por tu apoyo! Cada reseña, foto y publicación cuenta y nos ayuda a traer a más motociclistas a Panamá.',
    maybe: 'Y quién sabe... ¡Quizás volvamos a encontrarnos en la carretera para una próxima aventura!',
    ride: '¡Conduce con cuidado y nos vemos en el camino!',
    team: 'El equipo de Overland Motorcycles',
  },
  pt: {
    subject: 'Obrigado por rodar com a gente 🏍️ — Overland Motorcycles',
    hi: (n) => `Olá ${n}!`,
    thanks: 'Antes de tudo, queremos agradecer mais uma vez por ter escolhido a Overland Motorcycles para a sua aventura no Panamá! Esperamos que tenha aproveitado muito a experiência, explorando o país e curtindo cada momento na estrada.',
    young: 'Como uma empresa jovem, cada avaliação, foto e recomendação nos ajuda a crescer e a inspirar mais motociclistas a descobrir o Panamá.',
    intro: 'Aqui estão 3 maneiras simples de nos apoiar:',
    s1: 'Deixe uma avaliação no Google',
    s1d: 'Compartilhe sua experiência com nossa equipe e ajude outros motociclistas a se sentirem mais confiantes ao reservar sua próxima aventura.',
    s1btn: 'Deixar uma avaliação',
    rebook: 'Reservar novamente',
    s2: 'Compartilhe suas fotos e vídeos',
    s2d: 'Adoraríamos ver as lembranças que você guardou dessa viagem!',
    s3: 'Siga-nos nas redes sociais',
    s3d: 'Continue conectado e deixe-nos compartilhar suas aventuras com a nossa comunidade!',
    big: 'Muito obrigado pelo seu apoio! Cada avaliação, foto e compartilhamento faz a diferença e nos ajuda a trazer mais motociclistas para conhecer o Panamá.',
    maybe: 'E quem sabe? Talvez nos encontremos novamente na estrada para uma próxima aventura!',
    ride: 'Pilote com segurança e até a próxima!',
    team: 'Equipe Overland Motorcycles',
  },
};

/* ─────────────────────────────────────────────
   Country (free text on the booking form) → language.
   Anything unrecognised or empty falls back to English.
───────────────────────────────────────────── */

const COUNTRIES = {
  fr: ['france', 'francia', 'frankreich', 'belgique', 'belgium', 'belgica', 'suisse', 'switzerland', 'schweiz', 'suiza', 'luxembourg', 'luxemburgo', 'monaco', 'canada quebec', 'quebec', 'québec', 'haiti', 'haïti', 'senegal', 'sénégal', 'cote d\'ivoire', 'côte d\'ivoire', 'ivory coast', 'maroc', 'morocco', 'marruecos', 'tunisie', 'tunisia', 'algerie', 'algérie', 'algeria', 'cameroun', 'cameroon', 'madagascar', 'guadeloupe', 'martinique', 'guyane', 'reunion', 'réunion', 'nouvelle-caledonie', 'nouvelle calédonie', 'polynesie francaise', 'polynésie française', 'fr', 'fra'],
  es: ['spain', 'españa', 'espana', 'espagne', 'mexico', 'méxico', 'mexique', 'colombia', 'colombie', 'argentina', 'argentine', 'chile', 'chili', 'peru', 'perú', 'pérou', 'venezuela', 'ecuador', 'équateur', 'uruguay', 'paraguay', 'bolivia', 'bolivie', 'costa rica', 'nicaragua', 'honduras', 'guatemala', 'el salvador', 'salvador', 'cuba', 'dominican republic', 'republica dominicana', 'república dominicana', 'puerto rico', 'panama', 'panamá', 'es', 'esp'],
  pt: ['brazil', 'brasil', 'brésil', 'bresil', 'portugal', 'angola', 'mozambique', 'moçambique', 'cabo verde', 'cape verde', 'pt', 'bra', 'br'],
};

function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z' -]/g, '')
    .trim();
}

export function detectFollowUpLanguage(country) {
  const c = normalize(country);
  if (!c) return 'en';
  for (const [lang, list] of Object.entries(COUNTRIES)) {
    if (list.some((name) => normalize(name) === c)) return lang;
  }
  return 'en';
}

export function followUpSubject(lang) {
  return (COPY[lang] || COPY.en).subject;
}

// `inline: true` points images to cid: attachments (used for local test
// sends where the public site doesn't serve the assets yet).
export function generateFollowUpEmailHTML(booking, lang = 'en', { inline = false, rebookUrl = null } = {}) {
  const t = COPY[lang] || COPY.en;
  const name = escapeHtml(`${booking.first_name || ''} ${booking.last_name || ''}`.trim());
  const img = (file, cid) => (inline ? `cid:${cid}` : `${ASSET_BASE}/${file}`);

  const logo = img('logo.png', 'logo');
  const icon = (n) => img(`email/icon-${n}.png`, `icon-${n}`);

  const row = (iconName, title, body, extra = '') => `
    <tr>
      <td style="padding:0 0 18px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;">
          <tr>
            <td width="64" valign="top" style="padding:20px 0 20px 20px;">
              <img src="${icon(iconName)}" width="44" height="44" alt="" style="display:block;border-radius:22px;">
            </td>
            <td valign="top" style="padding:20px 20px 20px 14px;">
              <div style="font-size:16px;font-weight:700;color:#1F2937;margin:0 0 4px;">${title}</div>
              <div style="font-size:14px;color:#4B5563;line-height:1.55;">${body}</div>
              ${extra}
            </td>
          </tr>
        </table>
      </td>
    </tr>`;

  const link = (href, label) =>
    `<a href="${href}" style="color:#1F2937;font-weight:600;text-decoration:underline;">${label}</a>`;

  const social = (href, iconName, alt) =>
    `<a href="${href}" style="text-decoration:none;display:inline-block;margin:0 6px;"><img src="${icon(iconName)}" width="40" height="40" alt="${alt}" style="display:block;border-radius:20px;"></a>`;

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t.subject}</title>
</head>
<body style="margin:0;padding:20px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:1.6;color:#333;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.1);">

        <!-- Header -->
        <tr>
          <td align="center" style="background:#FACC15;background-image:linear-gradient(135deg,#FCD34D 0%,#F59E0B 100%);padding:32px 30px;">
            <img src="${logo}" width="110" height="110" alt="Overland Motorcycles Panama" style="display:block;margin:0 auto 12px;">
            <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#1F2937;">Overland Motorcycles · Panama</div>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:36px 30px 10px;">
            <h1 style="margin:0 0 18px;font-size:24px;font-weight:700;color:#1F2937;">${t.hi(name)}</h1>
            <p style="margin:0 0 14px;font-size:15px;color:#374151;">${t.thanks}</p>
            <p style="margin:0 0 24px;font-size:15px;color:#374151;">${t.young}</p>
            <p style="margin:0 0 18px;font-size:16px;font-weight:700;color:#1F2937;border-bottom:2px solid #FCD34D;padding-bottom:8px;">${t.intro}</p>
          </td>
        </tr>

        <tr>
          <td style="padding:0 30px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${row('google', `1. ${t.s1}`, t.s1d, `
                <a href="${GOOGLE_REVIEW_URL}" style="display:inline-block;margin-top:12px;background:#FACC15;color:#1F2937;font-weight:700;font-size:14px;text-decoration:none;padding:10px 20px;border-radius:8px;">★ ${t.s1btn} →</a>`)}
              ${row('mail', `2. ${t.s2}`, t.s2d, `
                <div style="margin-top:10px;font-size:14px;color:#1F2937;">
                  📧 ${link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)}<br>
                  📱 WhatsApp: ${link(WHATSAPP_URL, WHATSAPP_DISPLAY)}
                </div>`)}
              ${row('instagram', `3. ${t.s3}`, t.s3d, `
                <div style="margin-top:10px;font-size:14px;color:#1F2937;">
                  Instagram: ${link(INSTAGRAM_URL, '@overlandmotorcycles')}<br>
                  Facebook: ${link(FACEBOOK_URL, 'Overland Motorcycles')}
                </div>`)}
            </table>
          </td>
        </tr>

        <!-- Closing -->
        <tr>
          <td style="padding:6px 30px 32px;">
            <p style="margin:0 0 14px;font-size:15px;color:#374151;">${t.big}</p>
            <p style="margin:0 0 20px;font-size:15px;color:#374151;">${t.maybe}</p>
            ${rebookUrl ? `<p style="margin:0 0 24px;"><a href="${escapeHtml(rebookUrl)}" style="display:inline-block;background:#FACC15;color:#1F2937;font-weight:700;font-size:14px;text-decoration:none;padding:12px 24px;border-radius:8px;">${t.rebook} →</a></p>` : ''}
            <p style="margin:0 0 4px;font-size:15px;font-weight:700;color:#1F2937;">${t.ride}</p>
            <p style="margin:0;font-size:15px;color:#6B7280;">${t.team}</p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td align="center" style="background:#1F2937;padding:28px 30px;">
            <div style="margin-bottom:16px;">
              ${social(WHATSAPP_URL, 'whatsapp', 'WhatsApp')}${social(INSTAGRAM_URL, 'instagram', 'Instagram')}${social(FACEBOOK_URL, 'facebook', 'Facebook')}${social(`mailto:${CONTACT_EMAIL}`, 'mail', 'Email')}
            </div>
            <div style="font-size:12px;color:#9CA3AF;">© ${new Date().getFullYear()} Overland Motorcycles — Panama</div>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
