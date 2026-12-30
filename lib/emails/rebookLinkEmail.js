import { escapeHtml } from './utils';

// Sent when a customer asks for their "book again" link — fr / en / es / pt.
const COPY = {
  en: {
    subject: 'Your booking link — Overland Motorcycles',
    hi: (n) => `Hi ${n}!`,
    body: 'Use the button below to book again with your details already filled in. You just pick your bike and dates.',
    button: 'Book again',
    note: 'This link works for 24 hours. If you did not ask for it, you can ignore this email.',
  },
  fr: {
    subject: 'Ton lien de réservation — Overland Motorcycles',
    hi: (n) => `Salut ${n} !`,
    body: 'Clique sur le bouton pour réserver à nouveau avec tes informations déjà remplies. Il ne te reste qu’à choisir la moto et les dates.',
    button: 'Réserver à nouveau',
    note: 'Ce lien est valable 24 heures. Si tu ne l’as pas demandé, tu peux ignorer cet email.',
  },
  es: {
    subject: 'Tu enlace de reserva — Overland Motorcycles',
    hi: (n) => `¡Hola ${n}!`,
    body: 'Usa el botón para reservar de nuevo con tus datos ya completados. Solo tienes que elegir la moto y las fechas.',
    button: 'Reservar de nuevo',
    note: 'Este enlace es válido durante 24 horas. Si no lo pediste, puedes ignorar este correo.',
  },
  pt: {
    subject: 'Seu link de reserva — Overland Motorcycles',
    hi: (n) => `Olá ${n}!`,
    body: 'Use o botão para reservar novamente com seus dados já preenchidos. É só escolher a moto e as datas.',
    button: 'Reservar novamente',
    note: 'Este link é válido por 24 horas. Se você não o solicitou, pode ignorar este e-mail.',
  },
};

export function rebookLinkEmail({ firstName, url, locale = 'en' }) {
  const lang = COPY[locale] ? locale : 'en';
  const t = COPY[lang];
  const href = escapeHtml(url);

  return {
    subject: t.subject,
    text: `${t.hi(firstName || '')}\n\n${t.body}\n\n${url}\n\n${t.note}\n\nOverland Motorcycles — Panama`,
    html: `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${t.subject}</title>
</head>
<body style="margin:0;padding:20px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;line-height:1.6;color:#374151;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;">
        <tr><td style="padding:32px 30px;">
          <h1 style="margin:0 0 16px;font-size:22px;color:#1F2937;">${t.hi(escapeHtml(firstName || ''))}</h1>
          <p style="margin:0 0 24px;font-size:16px;">${t.body}</p>
          <p style="margin:0 0 24px;"><a href="${href}" style="display:inline-block;background:#FACC15;color:#1F2937;font-weight:700;font-size:16px;text-decoration:none;padding:14px 28px;border-radius:8px;">${t.button} →</a></p>
          <p style="margin:0 0 20px;font-size:13px;color:#6B7280;">${t.note}</p>
          <p style="margin:0;font-size:13px;color:#6B7280;">Overland Motorcycles — Panama</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
