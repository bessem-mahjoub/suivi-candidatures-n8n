// Nœud « Construire le récap » — mode : Run Once for All Items
// Produit un seul message Telegram.

const mails = $('Assembler').all().map((i) => i.json);
const pertinents = mails.filter((m) => m.pertinent);
const ignores = mails.length - pertinents.length;

const LIBELLES = {
  'Offre': ['offre reçue', 'offres reçues'],
  'Entretien': ['entretien proposé', 'entretiens proposés'],
  'Test technique': ['test technique', 'tests techniques'],
  'Refus': ['refus', 'refus'],
  'Postulé': ['accusé de réception', 'accusés de réception'],
  'À vérifier': ['mail à vérifier', 'mails à vérifier'],
};
const ICONES = { 'Offre': '🎉', 'Entretien': '📅', 'Test technique': '🧪', 'Refus': '❌', 'Postulé': '📨', 'À vérifier': '🔍' };

const jour = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' });
let msg = `📬 Suivi candidatures du ${jour}\n\n`;

if (!pertinents.length) {
  msg += 'Aucun nouveau mail de candidature.';
} else {
  const compte = {};
  for (const m of pertinents) compte[m.statut] = (compte[m.statut] || 0) + 1;
  msg += Object.keys(LIBELLES)
    .filter((s) => compte[s])
    .map((s) => `${ICONES[s]} ${compte[s]} ${LIBELLES[s][compte[s] > 1 ? 1 : 0]}`)
    .join('\n');

  const aFaire = pertinents.filter((m) => ['Offre', 'Entretien', 'Test technique', 'À vérifier'].includes(m.statut));
  if (aFaire.length) {
    msg += '\n\nÀ faire :\n' + aFaire.map((m) => {
      const qui = m.entreprise + (m.poste && m.poste !== 'Inconnu' ? ` (${m.poste})` : '');
      return `• ${m.statut} : ${qui}${m.action ? ' → ' + m.action : ''}`;
    }).join('\n');
  }
}
if (ignores) msg += `\n\n(${ignores} mail${ignores > 1 ? 's' : ''} hors sujet ignoré${ignores > 1 ? 's' : ''})`;

return [{ json: { message: msg.slice(0, 4000) } }];  // limite Telegram : 4 096 caractères
