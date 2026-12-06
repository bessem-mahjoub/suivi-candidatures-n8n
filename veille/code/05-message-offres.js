// Nœud « Message offres » — mode : Run Once for All Items
// Top 5 par catégorie, triées par score, découpé en messages Telegram de 3 800 caractères maximum.
const PAR_CATEGORIE = 5;
const ORDRE = ['🤖 IA JUNIOR', '🛠️ DATA ENGINEERING', '📊 DATA SCIENCE & ANALYSE', '☁️ CLOUD', '⚙️ DEVOPS', '✨ VIBE CODING', '💻 DÉVELOPPEMENT'];

const offres = $('Classer et noter').all().map((i) => i.json).filter((o) => o['Clé']);
const jour = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });

const lignes = [`🎯 OFFRES DU JOUR — ${jour}`, '🟢 débutant · 🟡 1 an · 🟠 2 ans · ⚪ non précisé'];
if (!offres.length) {
  lignes.push('', 'Aucune nouvelle offre correspondant à tes critères aujourd\'hui.');
} else {
  lignes.push(`${offres.length} nouvelle${offres.length > 1 ? 's' : ''} offre${offres.length > 1 ? 's' : ''} · débutant en priorité, 2 ans max`);
  for (const cat of ORDRE) {
    const liste = offres.filter((o) => o['Catégorie'] === cat).sort((a, b) => b['Score'] - a['Score']);
    const ICONE = { 'Débutant': '🟢', '1 an': '🟡', '2 ans': '🟠', 'Non précisé': '⚪' };
    if (!liste.length) continue;
    lignes.push('', `${cat} (${liste.length})`);
    for (const o of liste.slice(0, PAR_CATEGORIE)) {
      const ent = o['Entreprise'] ? ` — ${o['Entreprise']}` : '';
      const lieu = o['Lieu'] ? ` · 📍 ${o['Lieu']}` : '';
      lignes.push(`• ${ICONE[o['Expérience']] || '⚪'} ⭐${o['Score']} ${o['Poste']}${ent}${lieu}`);
      if (o['Lien']) lignes.push(`   ${o['Lien']}`);
    }
    if (liste.length > PAR_CATEGORIE) lignes.push(`   + ${liste.length - PAR_CATEGORIE} autre(s) dans le Sheet (onglet Offres)`);
  }
}

const messages = [];
let courant = '';
for (const l of lignes) {
  if (courant && (courant + '\n' + l).length > 3800) { messages.push(courant); courant = l; }
  else courant = courant ? courant + '\n' + l : l;
}
if (courant) messages.push(courant);
return messages.map((message, i) => ({ json: { message: messages.length > 1 ? `(${i + 1}/${messages.length})\n${message}` : message } }));
