// Nœud « Nettoyer le mail » — mode : Run Once for All Items
// Entrée : messages Gmail (Simplify désactivé). Sortie : un item propre par mail.

const PLATEFORMES = [
  ['myworkday.com', 'Workday'], ['workday.com', 'Workday'],
  ['teamtailor.com', 'Teamtailor'], ['teamtailor-mail.com', 'Teamtailor'],
  ['linkedin.com', 'LinkedIn'],
  ['welcometothejungle.com', 'Welcome to the Jungle'], ['wttj.co', 'Welcome to the Jungle'],
  ['smartrecruiters.com', 'SmartRecruiters'],
  ['lever.co', 'Lever'],
  ['greenhouse.io', 'Greenhouse'],
  ['indeed.com', 'Indeed'], ['hellowork.com', 'HelloWork'],
  ['jobteaser.com', 'JobTeaser'], ['apec.fr', 'Apec'],
];
const MAX_CARACTERES = 4000; // limite le coût LLM : ~1 000 tokens par mail

function htmlVersTexte(html) {
  return String(html || '')
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&#39;|&rsquo;/gi, "'").replace(/&quot;/gi, '"');
}

function nettoyer(texte) {
  let t = String(texte || '').replace(/\r/g, '');
  // Coupe l'historique cité (réponses et transferts), sauf s'il est tout en haut
  const marqueurs = [
    /\n\s*Le .{3,120}a écrit\s*:/i,
    /\n\s*On .{3,120}wrote\s*:/i,
    /\n\s*-{2,}\s*(Original Message|Message d'origine)/i,
    /\n\s*(De|From)\s*:.*\n\s*(Envoyé|Sent|Date)\s*:/i,
  ];
  for (const m of marqueurs) {
    const i = t.search(m);
    if (i > 200) t = t.slice(0, i);
  }
  t = t.split('\n').filter((l) => !/^\s*>/.test(l)).join('\n');
  t = t.replace(/https?:\/\/\S+/g, '[lien]');           // les URL coûtent des tokens pour rien
  t = t.replace(/[{}]/g, ' ');                           // les accolades cassent les templates de prompt
  t = t.replace(/[ \t ]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  return t.length > MAX_CARACTERES ? t.slice(0, MAX_CARACTERES) + ' […]' : t;
}

function dateLocale(d) {
  const date = d ? new Date(d) : new Date();
  if (isNaN(date)) return new Date().toISOString().slice(0, 10);
  try {
    return date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // format AAAA-MM-JJ
  } catch (e) {
    return date.toISOString().slice(0, 10);
  }
}

const sortie = [];
$input.all().forEach((item, index) => {
  const m = item.json;
  if (!m.id) return;
  const exp = (m.from && m.from.value && m.from.value[0]) || {};
  const adresse = String(exp.address || '').toLowerCase();
  const domaine = adresse.split('@')[1] || '';
  const plateforme = PLATEFORMES.find(([d]) => domaine === d || domaine.endsWith('.' + d));

  sortie.push({
    json: {
      messageId: m.id,
      threadId: m.threadId,
      from: String((m.from && m.from.text) || adresse).replace(/[{}]/g, ' '),
      subject: String(m.subject || '').replace(/[{}]/g, ' '),
      date: dateLocale(m.date),
      horodatage: isNaN(new Date(m.date)) ? '' : new Date(m.date).toISOString(),
      text: nettoyer(m.text || htmlVersTexte(m.html || m.textAsHtml)),
      source: plateforme ? plateforme[1] : (domaine ? 'Direct (' + domaine + ')' : 'Inconnue'),
      lien: 'https://mail.google.com/mail/u/0/#all/' + m.id,
    },
    pairedItem: { item: index },
  });
});
return sortie;
