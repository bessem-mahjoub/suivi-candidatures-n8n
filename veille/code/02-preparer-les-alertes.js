// Nœud « Préparer les alertes » — mode : Run Once for All Items
// Nettoie les mails d'alerte en GARDANT les liens des offres (raccourcis quand c'est possible).
const MAX_CARACTERES = 15000;

function htmlVersTexte(html) {
  return String(html || '')
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, ' $2 ($1) ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d|table)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&#39;|&rsquo;/gi, "'").replace(/&quot;/gi, '"');
}

function raccourcirLien(url) {
  const li = url.match(/linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/i);
  if (li) return 'https://www.linkedin.com/jobs/view/' + li[1];
  if (/unsubscribe|desinscri|désinscri|preferences|settings|privacy|aide|help/i.test(url)) return '';
  return url.length > 300 ? url.slice(0, 300) : url;
}

const sortie = [];
$input.all().forEach((item, index) => {
  const m = item.json;
  if (!m.id) return;
  let t = m.html ? htmlVersTexte(m.html) : String(m.text || '');
  t = t.replace(/https?:\/\/[^\s)"'<>]+/g, (u) => raccourcirLien(u));
  t = t.replace(/[{}]/g, ' ').replace(/\(\s*\)/g, ' ');
  t = t.replace(/[ \t ]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  sortie.push({
    json: {
      messageId: m.id,
      from: String((m.from && m.from.text) || '').replace(/[{}]/g, ' '),
      subject: String(m.subject || '').replace(/[{}]/g, ' '),
      text: t.length > MAX_CARACTERES ? t.slice(0, MAX_CARACTERES) : t,
      vide: false,
    },
    pairedItem: { item: index },
  });
});

// Aucun mail d'alerte : un item vide pour que le message parte quand même
return sortie.length ? sortie : [{ json: { messageId: '', from: '', subject: '', text: '(aucun mail)', vide: true } }];
