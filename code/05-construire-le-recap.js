// Nœud « Construire le récap » — mode : Run Once for All Items
// Un récap Telegram par candidature mise à jour, avec son numéro et les compteurs globaux.
// Découpé en plusieurs messages si le texte dépasse la limite de Telegram.

const isoDate = (v) => {
  const s = String(v ?? '').trim();
  const fr = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return fr ? `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}` : s.slice(0, 10);
};
const inconnu = (s) => !s || /^inconnue?$/i.test(String(s).trim());
const aNumero = (l) => String(l['N°'] ?? '').trim() !== '';

// --- Mails lus aujourd'hui ---
const mails = $('Assembler').all().map((i) => i.json);
const parId = new Map(mails.map((m) => [m.messageId, m]));
const sources = new Map($('Nettoyer le mail').all().map((i) => [i.json.messageId, i.json]));
const ignores = mails.filter((m) => !m.pertinent).length;

// --- Lignes du Sheet : avant ce lancement + lignes écrites maintenant ---
const avant = $('Lire le suivi').all().map((i) => i.json).filter((l) => l['Clé']);
const clesAvant = new Set(avant.map((l) => String(l['Clé'])));
const ecrites = $('Fusionner les statuts').all().map((i) => i.json).filter((l) => l['Clé']);
const toutes = new Map(avant.map((l) => [String(l['Clé']), l]));
for (const l of ecrites) toutes.set(String(l['Clé']), l);

const candidatures = [...toutes.values()].filter(aNumero);
const moisCourant = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 7);
const nomMois = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', month: 'long' });
const ceMois = candidatures.filter((l) => isoDate(l['Date de candidature']).startsWith(moisCourant)).length;
const nouvelles = ecrites.filter((l) => !clesAvant.has(String(l['Clé'])) && aNumero(l)).length;

// --- Construction du texte ---
const jour = new Date().toLocaleDateString('fr-FR', {
  timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long',
});
const lignes = [
  `📬 SUIVI CANDIDATURES — ${jour}`,
  `📊 ${candidatures.length} candidature${candidatures.length > 1 ? 's' : ''} au total · ${ceMois} en ${nomMois}`,
];
if (nouvelles) lignes.push(`🆕 ${nouvelles} nouvelle${nouvelles > 1 ? 's' : ''} aujourd'hui`);

const SECTIONS = [
  { statut: 'Offre', titre: '🎉 OFFRES', detail: true },
  { statut: 'Entretien', titre: '📅 ENTRETIENS', detail: true },
  { statut: 'Test technique', titre: '🧪 TESTS TECHNIQUES', detail: true },
  { statut: 'Refus', titre: '❌ REFUS', detail: false },
  { statut: 'Postulé', titre: '📨 CANDIDATURES CONFIRMÉES', detail: false },
  { statut: 'À vérifier', titre: '🔍 À VÉRIFIER', detail: true },
];

// Seules les vraies candidatures (avec un N°) apparaissent dans le message.
// Les mails non identifiés restent dans le Sheet et sont seulement comptés.
const nonIdentifies = ecrites.filter((l) => !aNumero(l)).length;
const affichees = ecrites.filter(aNumero);

if (!affichees.length) {
  lignes.push('', 'Aucune nouvelle candidature.');
} else {
  // Tri par numéro pour une lecture chronologique
  affichees.sort((a, b) => (parseInt(a['N°'], 10) || 1e9) - (parseInt(b['N°'], 10) || 1e9));
  for (const s of SECTIONS) {
    const liste = affichees.filter((l) => l['Statut'] === s.statut);
    if (!liste.length) continue;
    lignes.push('', `${s.titre} (${liste.length})`);
    for (const l of liste) {
      const num = aNumero(l) ? `#${l['N°']} ` : '';
      const nouveau = !clesAvant.has(String(l['Clé'])) && aNumero(l) ? '🆕 ' : '';
      const ent = inconnu(l['Entreprise']) ? 'Entreprise inconnue' : l['Entreprise'];
      const qui = inconnu(l['Poste']) ? ent : `${ent} — ${l['Poste']}`;
      lignes.push(`• ${nouveau}${num}${qui}`);

      if (s.statut === 'À vérifier') {
        const id = String(l['Lien du mail'] || '').split('#all/')[1];
        const m = parId.get(id) || {};
        const src = sources.get(id) || {};
        if (m.subject) lignes.push(`   Objet : « ${m.subject} »`);
        if (src.from) lignes.push(`   De : ${src.from}`);
        if (m.erreur) lignes.push(`   ⚠️ Analyse impossible : ${String(m.erreur).slice(0, 150)}`);
        else if (l['Action à faire']) lignes.push(`   👉 ${l['Action à faire']}`);
        lignes.push(`   ${l['Lien du mail']}`);
      } else if (s.detail) {
        if (l['Résumé']) lignes.push(`   ${l['Résumé']}`);
        if (l['Action à faire']) lignes.push(`   👉 ${l['Action à faire']}`);
      }
    }
  }
}
if (nonIdentifies) lignes.push('', `🔍 ${nonIdentifies} mail${nonIdentifies > 1 ? 's' : ''} non identifié${nonIdentifies > 1 ? 's' : ''} : voir le Sheet (statut « À vérifier »)`);

// --- Découpage en messages de 3 800 caractères maximum ---
const messages = [];
let courant = '';
for (const ligne of lignes) {
  if (courant && (courant + '\n' + ligne).length > 3800) {
    messages.push(courant);
    courant = ligne;
  } else {
    courant = courant ? courant + '\n' + ligne : ligne;
  }
}
if (courant) messages.push(courant);

return messages.map((message, i) => ({
  json: { message: messages.length > 1 ? `(${i + 1}/${messages.length})\n${message}` : message },
}));
