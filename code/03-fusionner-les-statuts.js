// Nœud « Fusionner les statuts » — mode : Run Once for All Items
// Normalise entreprise et poste, rattache chaque mail à la bonne ligne du Sheet,
// applique les règles de priorité des statuts et renvoie uniquement les lignes modifiées.

const FINAUX = new Set(['Refus', 'Offre']);
const COLONNES = ['N°', 'Entreprise', 'Poste', 'Statut', 'Date de candidature', 'Dernier échange',
  'Source', 'Résumé', 'Lien du mail', 'Confiance', 'Action à faire', 'Clé'];

// ---------- Normalisation ----------
const sansAccents = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const estInconnu = (s) => !s || /^(inconnue?|unknown|n\/a|-|\?)$/i.test(String(s).trim());

function cleEntreprise(s) {
  return sansAccents(s).toLowerCase()
    .replace(/&/g, ' et ')
    .replace(/\b(sas|sasu|sa|sarl|se|gmbh|ag|ltd|limited|inc|llc|plc|group|groupe|france|holding)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function clePoste(s) {
  return sansAccents(s).toLowerCase()
    .replace(/\b[hfmwdx]\s*\/\s*[hfmwdx](\s*\/\s*[hfmwdx])?\b/g, ' ')   // H/F, F/H, m/w/d
    .replace(/\b(cdi|cdd|stage|alternance|freelance)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// « EDF / Dalkia » -> ["EDF / Dalkia", "EDF", "Dalkia"]
function morceaux(nom) {
  const parts = String(nom).split(/\s*(?:\/|\||,|\bvia\b|\bpour\b|\s-\s|\s–\s)\s*/i);
  return [nom, ...parts].map((s) => String(s).trim()).filter(Boolean);
}

// Dates : le Sheet peut renvoyer « 05/12/2026 » selon sa locale
function isoDate(v) {
  const s = String(v ?? '').trim();
  const fr = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (fr) return `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}`;
  return s.slice(0, 10);
}

// ---------- Données existantes ----------
const alias = new Map();
for (const it of $('Lire les alias').all()) {
  const v = it.json['Variante'];
  const e = it.json['Entreprise'];
  if (v && e) alias.set(cleEntreprise(v), String(e).trim());
}

const lignes = new Map(); // Clé -> ligne
for (const it of $('Lire le suivi').all()) {
  const l = it.json;
  if (!l['Clé']) continue;
  const ligne = {};
  for (const c of COLONNES) ligne[c] = l[c] ?? '';
  ligne['Date de candidature'] = isoDate(ligne['Date de candidature']);
  ligne['Dernier échange'] = isoDate(ligne['Dernier échange']);
  lignes.set(String(l['Clé']), ligne);
}

// Numérotation : chaque nouvelle candidature reçoit le numéro suivant
let dernierNumero = Math.max(0, ...[...lignes.values()].map((l) => parseInt(l['N°'], 10) || 0));

function nomCanonique(brut) {
  const mx = morceaux(brut);
  // 1. Table d'alias (prioritaire, maintenue à la main)
  for (const m of mx) {
    const a = alias.get(cleEntreprise(m));
    if (a) return a;
  }
  // 2. Entreprise déjà présente dans le suivi (égalité ou inclusion par mots entiers)
  const existantes = [...new Set([...lignes.values()].map((l) => l['Entreprise']).filter((e) => !estInconnu(e)))];
  for (const m of mx) {
    const c = cleEntreprise(m);
    if (!c) continue;
    for (const e of existantes) {
      for (const me of morceaux(e)) {
        const ce = cleEntreprise(me);
        if (!ce) continue;
        if (ce === c) return e;
        const [court, long] = ce.length <= c.length ? [ce, c] : [c, ce];
        if (court.length >= 4 && (' ' + long + ' ').includes(' ' + court + ' ')) return e;
      }
    }
  }
  // 3. Nouvelle entreprise
  return String(brut).trim();
}

function statutFusionne(ancien, nouveau) {
  if (!ancien) return nouveau;
  if (nouveau === 'À vérifier') return ancien;                       // un doute n'écrase pas un statut sûr
  if (FINAUX.has(ancien) && nouveau === 'Postulé') return ancien;     // Refus/Offre ne redescend jamais
  return nouveau;                                                     // sinon le plus récent l'emporte
}

// ---------- Traitement des mails, du plus ancien au plus récent ----------
const mails = $('Assembler').all().map((i) => i.json)
  .filter((m) => m.pertinent)
  .sort((a, b) => String(a.horodatage || a.date).localeCompare(String(b.horodatage || b.date)));

const touchees = new Set();

for (const m of mails) {
  const entreprise = estInconnu(m.entreprise) ? '' : nomCanonique(m.entreprise);
  const poste = estInconnu(m.poste) ? '' : m.poste.trim();
  let statutMail = m.statut;
  let action = m.action || '';
  let cle;

  if (!entreprise) {
    cle = 'a-verifier|' + m.messageId;
    statutMail = 'À vérifier';
    action = action || "Identifier l'entreprise";
  } else {
    const ce = cleEntreprise(entreprise);
    const memes = [...lignes.entries()].filter(([, l]) => cleEntreprise(l['Entreprise']) === ce);

    if (poste) {
      const cp = clePoste(poste);
      cle = ce + '|' + cp;
      if (!lignes.has(cle)) {
        const proche = memes.find(([, l]) => {
          const lp = clePoste(l['Poste']);
          return lp && !estInconnu(l['Poste']) && (lp.includes(cp) || cp.includes(lp));
        });
        const sansPoste = memes.filter(([, l]) => estInconnu(l['Poste']));
        if (proche) cle = proche[0];
        else if (memes.length === 1 && sansPoste.length === 1) cle = sansPoste[0][0];
      }
    } else {
      // Mail sans intitulé de poste (fréquent pour les refus)
      const ouvertes = memes.filter(([, l]) => !FINAUX.has(l['Statut']));
      const candidates = ouvertes.length ? ouvertes : memes;
      if (candidates.length === 1) cle = candidates[0][0];
      else if (candidates.length === 0) cle = ce + '|?';
      else {
        cle = ce + '|?|' + m.messageId;
        statutMail = 'À vérifier';
        action = `Plusieurs candidatures chez ${entreprise} : rattacher ce mail (${m.statut}) à la bonne ligne`;
      }
    }
  }

  const ancienne = lignes.get(cle);
  // Pas de numéro pour les lignes à vérifier sans entreprise ou ambiguës (ce ne sont pas encore des candidatures sûres)
  const numerotable = entreprise && !cle.includes('|?|');
  let ligne;
  if (!ancienne) {
    ligne = {
      'N°': numerotable ? ++dernierNumero : '',
      'Entreprise': entreprise || 'Inconnu',
      'Poste': poste || 'Inconnu',
      'Statut': statutMail,
      'Date de candidature': m.date,
      'Dernier échange': m.date,
      'Source': m.source,
      'Résumé': m.resume,
      'Lien du mail': m.lien,
      'Confiance': m.confiance,
      'Action à faire': action,
      'Clé': cle,
    };
  } else {
    ligne = { ...ancienne };
    if (!String(ligne['N°'] ?? '').trim() && numerotable) ligne['N°'] = ++dernierNumero;
    if (estInconnu(ligne['Poste']) && poste) ligne['Poste'] = poste;
    if (!ligne['Source']) ligne['Source'] = m.source;

    const plusRecent = !ancienne['Dernier échange'] || m.date >= ancienne['Dernier échange'];
    if (plusRecent) {
      ligne['Dernier échange'] = m.date;
      ligne['Résumé'] = m.resume;
      ligne['Lien du mail'] = m.lien;
      ligne['Confiance'] = m.confiance;
      ligne['Statut'] = statutFusionne(ancienne['Statut'], statutMail);
      if (statutMail === 'À vérifier' && ligne['Statut'] !== 'À vérifier') {
        // Le doute ne change pas le statut : on garde l'action en cours et on ajoute la vérification
        const verif = 'À vérifier : ' + (action || m.resume);
        ligne['Action à faire'] = ancienne['Action à faire'] ? ancienne['Action à faire'] + ' | ' + verif : verif;
      } else {
        ligne['Action à faire'] = action;
      }
    }
    // Reprise d'historique : un accusé de réception plus ancien fixe la vraie date de candidature
    if (!ligne['Date de candidature'] || (m.statut === 'Postulé' && m.date < ligne['Date de candidature'])) {
      ligne['Date de candidature'] = m.date;
    }
  }

  lignes.set(cle, ligne);
  touchees.add(cle);
}

const sortie = [...touchees].map((k) => ({
  json: Object.fromEntries(COLONNES.map((c) => [c, lignes.get(k)[c] ?? ''])),
}));

// Toujours au moins un item, pour que la branche « libellés » s'exécute même sans ligne à écrire
return sortie.length ? sortie : [{ json: { 'Clé': '' } }];
