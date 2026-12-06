// Nœud « Assembler » — mode : Run Once for Each Item
// Combine la réponse du LLM avec les infos du mail d'origine,
// valide le JSON et applique le repli « À vérifier » si le LLM a échoué.

const STATUTS = ['Postulé', 'Entretien', 'Test technique', 'Refus', 'Offre', 'À vérifier'];
const SEUIL_CONFIANCE = 0.6;

const src = $('Nettoyer le mail').item.json;
const brut = $json.output;
const propre = (s) => String(s ?? '').trim();

let r;
if (brut && typeof brut === 'object' && typeof brut.pertinent === 'boolean') {
  r = {
    pertinent: brut.pertinent,
    entreprise: propre(brut.entreprise) || 'Inconnu',
    poste: propre(brut.poste) || 'Inconnu',
    statut: STATUTS.includes(brut.statut) ? brut.statut : 'À vérifier',
    resume: propre(brut.resume),
    action: propre(brut.action),
    confiance: Math.max(0, Math.min(1, Number(brut.confiance) || 0)),
    erreur: '',
  };
  // Confiance trop basse : on ne fait pas confiance au statut proposé
  if (r.pertinent && r.statut !== 'À vérifier' && r.confiance < SEUIL_CONFIANCE) {
    r.action = ('Statut probable : ' + r.statut + '. ' + r.action).trim();
    r.statut = 'À vérifier';
  }
} else {
  // JSON invalide même après le nouvel essai : on classe à la main
  r = {
    pertinent: true,
    entreprise: 'Inconnu',
    poste: 'Inconnu',
    statut: 'À vérifier',
    resume: 'Analyse automatique impossible : ' + propre(src.subject).slice(0, 80),
    action: 'Lire le mail et le classer à la main',
    confiance: 0,
    erreur: propre($json.error || 'Réponse du LLM invalide'),
  };
}

return {
  json: {
    ...r,
    messageId: src.messageId,
    date: src.date,
    horodatage: src.horodatage || src.date,          // toujours la date du mail, jamais celle déduite par le LLM
    source: src.source,
    lien: src.lien,
    subject: src.subject,
  },
};
