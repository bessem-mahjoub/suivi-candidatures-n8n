// Nœud « Assembler » — mode : Run Once for Each Item
// Lit la réponse brute de Claude de façon tolérante (bloc ```json, texte autour),
// valide chaque champ et applique le repli « À vérifier » si la réponse est inexploitable.

const STATUTS = ['Postulé', 'Entretien', 'Test technique', 'Refus', 'Offre', 'À vérifier'];
const SEUIL_CONFIANCE = 0.6;

const src = $('Nettoyer le mail').item.json;
const propre = (s) => String(s ?? '').trim();
const sansAccents = (s) => propre(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function lireJson(reponse) {
  if (reponse && typeof reponse === 'object') return reponse;          // déjà un objet
  let t = propre(reponse).replace(/```(?:json)?/gi, '');               // retire les blocs de code
  const debut = t.indexOf('{');
  const fin = t.lastIndexOf('}');
  if (debut === -1 || fin <= debut) throw new Error('Aucun JSON dans la réponse : ' + (t.slice(0, 150) || '(réponse vide)'));
  return JSON.parse(t.slice(debut, fin + 1));
}

function statutValide(s) {
  const n = sansAccents(s);
  return STATUTS.find((x) => sansAccents(x) === n) || 'À vérifier';     // « A verifier » -> « À vérifier »
}

const brutTexte = $json.output ?? $json.text;
let r;
try {
  const b = lireJson(brutTexte);
  const pertinent = typeof b.pertinent === 'boolean' ? b.pertinent : String(b.pertinent).toLowerCase() === 'true';
  r = {
    pertinent,
    entreprise: propre(b.entreprise) || 'Inconnu',
    poste: propre(b.poste) || 'Inconnu',
    statut: statutValide(b.statut),
    resume: propre(b.resume),
    action: propre(b.action),
    confiance: Math.max(0, Math.min(1, Number(b.confiance) || 0)),
    erreur: '',
  };
  // Confiance trop basse : on ne fait pas confiance au statut proposé
  if (r.pertinent && r.statut !== 'À vérifier' && r.confiance < SEUIL_CONFIANCE) {
    r.action = ('Statut probable : ' + r.statut + '. ' + r.action).trim();
    r.statut = 'À vérifier';
  }
} catch (e) {
  // Réponse inexploitable (ou appel en échec après le nouvel essai) : on classe à la main
  r = {
    pertinent: true,
    entreprise: 'Inconnu',
    poste: 'Inconnu',
    statut: 'À vérifier',
    resume: 'Analyse automatique impossible : ' + propre(src.subject).slice(0, 80),
    action: 'Lire le mail et le classer à la main',
    confiance: 0,
    erreur: propre($json.error || e.message || 'Réponse du LLM invalide'),
  };
}

return {
  json: {
    ...r,
    messageId: src.messageId,
    date: src.date,          // toujours la date du mail, jamais celle déduite par le LLM
    horodatage: src.horodatage || src.date,
    source: src.source,
    lien: src.lien,
    subject: src.subject,
  },
};
