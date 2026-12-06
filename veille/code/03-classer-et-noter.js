// Nœud « Classer et noter » — mode : Run Once for All Items
// Réunit les offres de tous les mails d'alerte (extraites par Claude),
// les range par catégorie, filtre le niveau junior, note chaque offre sur 10 et retire les doublons.

// ---------- Critères ----------
const CATEGORIES = [
  { nom: '🤖 IA JUNIOR', re: /\b(ia|ai|intelligence artificielle|machine learning|ml|mlops|llm|genai|gen ai|nlp|deep learning|computer vision)\b/ },
  { nom: '✨ VIBE CODING', re: /vibe|ai[- ]native|prompt engineer|no[- ]code|low[- ]code/ },
  { nom: '🛠️ DATA ENGINEERING', re: /data engineer|ingenieur data|data engineering|big data|\betl\b|databricks|\bspark\b|data platform/ },
  { nom: '📊 DATA SCIENCE & ANALYSE', re: /data scien|data analy|analyste|business intelligence|\bbi\b|power bi|statisticien|analytics/ },
  { nom: '☁️ CLOUD', re: /cloud|\baws\b|azure|\bgcp\b/ },
  { nom: '⚙️ DEVOPS', re: /devops|devsecops|\bsre\b|site reliability|platform engineer|kubernetes/ },
  { nom: '💻 DÉVELOPPEMENT', re: /developpeur|developer|software engineer|ingenieur logiciel|full[- ]?stack|back[- ]?end|front[- ]?end|\bpython\b|\bjava\b|\bdev\b/ },
];
const TROP_SENIOR = /\b(senior|sr|lead|principal|staff|head|manager|director|directeur|directrice|chef de projet|expert|experte|confirme|confirmee|experimente|experimentee|architecte|responsable)\b/;
const SIGNE_JUNIOR = /\b(junior|jr|debutant|debutante|graduate|jeune diplome|jeune diplomee|entry|0 ?- ?2 ans|1 an)\b/;
const VILLES_PRIORITAIRES = /\b(marseille|nice|sophia|antibes|cannes|paris|ile de france|la defense|boulogne|issy|courbevoie|puteaux|nanterre|levallois|saint denis|lyon|villeurbanne|monaco)\b/;
const ETRANGER_OK = /\b(bruxelles|brussels|belgique|belgium|suisse|switzerland|geneve|geneva|zurich|lausanne|bale|basel|italie|italy|milan|milano|rome|roma|turin|torino|espagne|spain|madrid|barcelone|barcelona|valence|valencia)\b/;
const PAYS_OK = /^(|france|monaco|belgique|suisse|italie|espagne)$/;
const SCORE_MIN = 5;

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ---------- 1. Offres des mails d'alerte ----------
const alertes = $('Préparer les alertes').all().map((i) => i.json);
const reponses = $('Extraire les offres').all().map((i) => i.json);
const brutes = [];
const erreurs = [];

reponses.forEach((r, i) => {
  const mail = alertes[i] || {};
  if (mail.vide) return;
  try {
    let t = String(r.text ?? r.output ?? '').replace(/```(?:json)?/gi, '');
    const d = t.indexOf('{');
    const f = t.lastIndexOf('}');
    if (d === -1 || f <= d) throw new Error('réponse sans JSON');
    const offres = JSON.parse(t.slice(d, f + 1)).offres || [];
    const source = /linkedin/i.test(mail.from) ? 'LinkedIn'
      : /welcometothejungle|wttj/i.test(mail.from) ? 'Welcome to the Jungle'
      : /hellowork/i.test(mail.from) ? 'HelloWork'
      : /indeed/i.test(mail.from) ? 'Indeed'
      : /glassdoor/i.test(mail.from) ? 'Glassdoor'
      : /apec/i.test(mail.from) ? 'Apec'
      : /jobteaser/i.test(mail.from) ? 'JobTeaser'
      : /monster/i.test(mail.from) ? 'Monster'
      : /cadremploi/i.test(mail.from) ? 'Cadremploi'
      : /meteojob/i.test(mail.from) ? 'Meteojob'
      : /free-work/i.test(mail.from) ? 'Free-Work'
      : /stepstone/i.test(mail.from) ? 'StepStone'
      : /jobs\.ch|jobup/i.test(mail.from) ? 'jobs.ch'
      : /infojobs/i.test(mail.from) ? 'InfoJobs'
      : /talent\.com/i.test(mail.from) ? 'Talent.com'
      : /jooble/i.test(mail.from) ? 'Jooble'
      : (mail.from || 'Alerte mail').replace(/<.*>/, '').replace(/"/g, '').trim();
    for (const o of offres) brutes.push({ ...o, source });
  } catch (e) {
    erreurs.push(mail.subject);
  }
});

// ---------- 2. Offres déjà envoyées les jours précédents ----------
const dejaVues = new Set($('Lire les offres vues').all().map((i) => String(i.json['Clé'] || '')).filter(Boolean));

// ---------- 3. Classement, filtre, score ----------
const retenues = new Map();
for (const o of brutes) {
  const titre = norm(o.titre);
  if (!titre) continue;
  const cat = CATEGORIES.find((c) => c.re.test(titre));
  if (!cat) continue;                                     // hors de tes catégories
  if (TROP_SENIOR.test(titre)) continue;                  // senior, lead, manager…
  const exp = o.experience_min_ans === null || o.experience_min_ans === undefined || o.experience_min_ans === ''
    ? null : Number(o.experience_min_ans);
  if (exp !== null && exp >= 3) continue;                 // 2 ans d'expérience maximum
  const lieu = norm(o.lieu);
  const pays = norm(o.pays);
  if (!PAYS_OK.test(pays) && !ETRANGER_OK.test(lieu)) continue;  // hors zones demandées
  if (/stage|alternance|apprentissage|intern/.test(norm(o.contrat) + ' ' + titre)) continue;

  // Priorité : débutant > 1 an > 2 ans
  const debutant = exp === 0 || (exp === null && SIGNE_JUNIOR.test(titre));
  const niveau = debutant ? 'Débutant' : exp === 1 ? '1 an' : exp === 2 ? '2 ans' : 'Non précisé';
  let score = 5;
  if (debutant) score += 3;
  else if (exp === 1) score += 2;
  else if (exp === 2) score -= 1;
  if (VILLES_PRIORITAIRES.test(lieu)) score += 2;
  else if (ETRANGER_OK.test(lieu) || /belgique|suisse|italie|espagne/.test(pays)) score += 1;
  if (o.teletravail === true) score += 1;
  score = Math.min(10, score);
  if (score < SCORE_MIN) continue;

  const cle = `${norm(o.entreprise)}|${titre}|${lieu.split(' ')[0] || ''}`;
  if (dejaVues.has(cle)) continue;                        // déjà envoyée un autre jour
  const existante = retenues.get(cle);
  if (existante && existante.score >= score) continue;    // doublon du jour
  retenues.set(cle, {
    'Date': new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }),
    'Catégorie': cat.nom,
    'Score': score,
    'Poste': String(o.titre || '').trim(),
    'Entreprise': String(o.entreprise || '').trim(),
    'Lieu': String(o.lieu || '').trim() + (pays && pays !== 'france' ? ` (${o.pays})` : ''),
    'Expérience': niveau,
    'Contrat': String(o.contrat || '').trim(),
    'Source': o.source,
    'Lien': String(o.lien || '').trim(),
    'Clé': cle,
    score,
  });
}

const sortie = [...retenues.values()].map(({ score, ...ligne }) => ({ json: ligne }));
// Toujours au moins un item (Clé vide) pour que le libellé et le message partent même sans offre
return sortie.length ? sortie : [{ json: { 'Clé': '', _erreurs: erreurs.length } }];
