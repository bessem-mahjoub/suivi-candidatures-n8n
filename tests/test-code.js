// Simule l'environnement des nœuds Code n8n pour tester la logique hors n8n.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const DIR = process.argv[2];
const src = (f) => fs.readFileSync(path.join(DIR, 'code', f), 'utf8');

function runAll(code, ctx) {
  const fn = new Function('$input', '$', code);
  return fn({ all: () => ctx.input }, (n) => ({ all: () => ctx.nodes[n] }));
}
function runEach(code, input, nodeItems) {
  return input.map((it, i) => {
    const fn = new Function('$json', '$', code);
    return fn(it.json, (n) => ({ item: nodeItems[n][i] }));
  });
}

// ---------- 1. Nettoyer ----------
const gmail = [
  { id: 'm1', threadId: 't1', subject: 'Votre candidature {Data Engineer}', date: '2026-12-01T09:00:00Z',
    from: { text: 'EDF / Dalkia <noreply@dalkia.myworkday.com>', value: [{ address: 'noreply@dalkia.myworkday.com' }] },
    text: 'Bonjour, nous avons bien reçu votre candidature au poste de Data Engineer H/F. https://x.y/z\n' + 'a'.repeat(300) + '\nLe 1 déc. 2026, Bob a écrit :\n> vieux texte' },
  { id: 'm2', threadId: 't2', subject: 'Newsletter', date: '2026-12-02T09:00:00Z',
    from: { text: 'WTTJ <news@welcometothejungle.com>', value: [{ address: 'news@welcometothejungle.com' }] },
    html: '<style>.a{}</style><p>Les offres&nbsp;de la semaine</p>' },
  {},
];
const net = runAll(src('01-nettoyer-le-mail.js'), { input: gmail.map((json) => ({ json })) });
assert.strictEqual(net.length, 2);
assert.strictEqual(net[0].json.source, 'Workday');
assert.strictEqual(net[1].json.source, 'Welcome to the Jungle');
assert.ok(!net[0].json.text.includes('vieux texte'), 'historique coupé');
assert.ok(!/[{}]/.test(net[0].json.text + net[0].json.subject), 'accolades retirées');
assert.ok(net[0].json.text.includes('[lien]'));
assert.strictEqual(net[1].json.text, 'Les offres de la semaine');
assert.strictEqual(net[0].json.date, '2026-12-01');
console.log('✓ Nettoyer');

// ---------- 2. Assembler ----------
const llm = [
  { json: { output: { pertinent: true, entreprise: 'EDF / Dalkia', poste: 'Data Engineer', statut: 'Postulé', date: '2030-01-01', resume: 'AR', action: '', confiance: 0.9 } } },
  { json: { output: { pertinent: true, entreprise: 'X', poste: 'Y', statut: 'Refus', date: '', resume: '', action: '', confiance: 0.3 } } },
  { json: { error: 'Failed to parse' } },
  { json: { text: 'Voici :\n```json\n{"pertinent":"true","entreprise":"Nordalys","poste":"DE","statut":"A verifier","date":"","resume":"x","action":"","confiance":"0.8"}\n```' } },
  { json: { text: 'pas de json' } },
];
const srcItems = [net[0], net[1], net[1], net[0], net[0]];
const asm = runEach(src('02-assembler.js'), llm, { 'Nettoyer le mail': srcItems });
assert.strictEqual(asm[0].json.date, '2026-12-01', 'date du mail, pas celle du LLM');
assert.strictEqual(asm[1].json.statut, 'À vérifier');
assert.ok(asm[1].json.action.startsWith('Statut probable : Refus'));
assert.strictEqual(asm[2].json.statut, 'À vérifier');
assert.strictEqual(asm[2].json.erreur, 'Failed to parse');
assert.strictEqual(asm[3].json.entreprise, 'Nordalys');
assert.strictEqual(asm[3].json.statut, 'À vérifier');
assert.strictEqual(asm[3].json.pertinent, true);
assert.strictEqual(asm[3].json.confiance, 0.8);
assert.ok(asm[4].json.erreur.startsWith('Aucun JSON dans la réponse : pas de json'));
console.log('✓ Assembler');

// ---------- 3. Fusion ----------
const fusion = src('03-fusionner-les-statuts.js');
const mail = (o) => ({ json: Object.assign({ pertinent: true, poste: 'Inconnu', action: '', resume: 'r', confiance: 0.9, source: 'Workday', lien: 'L' + o.messageId }, o) });
const existant = [
  { json: { 'Entreprise': 'Dalkia', 'Poste': 'Data Engineer', 'Statut': 'Refus', 'Date de candidature': '10/11/2026', 'Dernier échange': '20/11/2026', 'Clé': 'dalkia|data engineer', row_number: 2 } },
  { json: { 'Entreprise': 'Capgemini', 'Poste': 'Data Engineer', 'Statut': 'Postulé', 'Date de candidature': '2026-11-01', 'Dernier échange': '2026-11-01', 'Clé': 'capgemini|data engineer' } },
  { json: { 'Entreprise': 'Capgemini', 'Poste': 'Data Analyst', 'Statut': 'Postulé', 'Date de candidature': '2026-11-02', 'Dernier échange': '2026-11-02', 'Clé': 'capgemini|data analyst' } },
  { json: { 'Entreprise': 'Société Générale', 'Poste': 'Data Engineer Spark', 'Statut': 'Entretien', 'Date de candidature': '2026-11-03', 'Dernier échange': '2026-11-20', 'Clé': 'societe generale|data engineer spark' } },
];
const assemble = [
  // Alias : Dalkia Froid Solutions -> Dalkia, et « Postulé » ne doit pas écraser le Refus
  mail({ messageId: 'a', entreprise: 'Dalkia Froid Solutions', poste: 'Data Engineer (F/H)', statut: 'Postulé', date: '2026-12-01' }),
  // Refus sans poste chez Capgemini (2 ouvertes) -> ligne à vérifier
  mail({ messageId: 'b', entreprise: 'Capgemini', statut: 'Refus', date: '2026-12-02' }),
  // Inclusion de poste : « Data Engineer » ≈ « Data Engineer Spark », passage en Test technique
  mail({ messageId: 'c', entreprise: 'Societe Generale SA', poste: 'Data Engineer', statut: 'Test technique', action: 'Rendre le test avant le 10/12', date: '2026-12-03' }),
  // Nouvelle entreprise, deux mails le même jour dans le lot : AR puis entretien
  mail({ messageId: 'd', entreprise: 'Doctolib', poste: 'Data Engineer H/F', statut: 'Postulé', date: '2026-12-01' }),
  mail({ messageId: 'e', entreprise: 'Doctolib', statut: 'Entretien', action: 'Répondre pour fixer un créneau', date: '2026-12-04' }),
  // Entreprise inconnue
  mail({ messageId: 'f', entreprise: 'Inconnu', statut: 'Refus', date: '2026-12-04' }),
  // Non pertinent
  mail({ messageId: 'g', pertinent: false, entreprise: 'WTTJ', statut: 'À vérifier', date: '2026-12-04' }),
  // Doute sur une ligne sûre -> statut conservé
  mail({ messageId: 'h', entreprise: 'Societe Generale', poste: 'Data Engineer Spark', statut: 'À vérifier', date: '2026-12-05' }),
];
const out = runAll(fusion, { input: [], nodes: {
  'Lire les alias': [{ json: { 'Variante': 'Dalkia Froid Solutions', 'Entreprise': 'Dalkia' } }],
  'Lire le suivi': existant,
  'Assembler': assemble,
} }).map((i) => i.json);
const par = Object.fromEntries(out.map((l) => [l['Clé'], l]));
console.table(out.map((l) => ({ cle: l['Clé'], ent: l['Entreprise'], poste: l['Poste'], statut: l['Statut'], cand: l['Date de candidature'], dernier: l['Dernier échange'], action: l['Action à faire'] })));

assert.strictEqual(par['dalkia|data engineer']['Statut'], 'Refus');
assert.strictEqual(par['dalkia|data engineer']['Date de candidature'], '2026-11-10');
assert.strictEqual(par['capgemini|?|b']['Statut'], 'À vérifier');
assert.ok(!par['capgemini|data engineer'], 'pas de modification des lignes Capgemini existantes');
const sg = par['societe generale|data engineer spark'];
assert.strictEqual(sg['Statut'], 'Test technique', 'le doute (h, plus récent) ne remplace pas le statut sûr');
assert.strictEqual(sg['Action à faire'], 'Rendre le test avant le 10/12 | À vérifier : r');
assert.strictEqual(par['doctolib|data engineer']['Statut'], 'Entretien');
assert.strictEqual(par['doctolib|data engineer']['Date de candidature'], '2026-12-01');
assert.strictEqual(par['a-verifier|f']['Statut'], 'À vérifier');
assert.ok(!out.some((l) => l['Clé'].includes('|g')));
assert.strictEqual(out.length, 5);
for (const l of out) assert.deepStrictEqual(Object.keys(l).length, 12);
// Numérotation : lignes existantes sans N° numérotées à la volée, nouvelles lignes à la suite, pas de N° pour les lignes à vérifier
assert.strictEqual(par['a-verifier|f']['N°'], '');
assert.strictEqual(par['capgemini|?|b']['N°'], '');
const nums = out.map((l) => l['N°']).filter((n) => n !== '').sort((a, b) => a - b);
assert.deepStrictEqual(nums, [1, 2, 3]);
// Avec des N° déjà présents, on continue la séquence
const existantNum = existant.map((e, i) => ({ json: Object.assign({}, e.json, { 'N°': String(i + 1) }) }));
const out2 = runAll(fusion, { input: [], nodes: { 'Lire les alias': [{ json: {} }], 'Lire le suivi': existantNum,
  'Assembler': [mail({ messageId: 'n1', entreprise: 'Qonto', poste: 'Data Engineer', statut: 'Postulé', date: '2026-12-05' })] } }).map((i) => i.json);
assert.strictEqual(out2[0]['N°'], 5);

// Lot vide -> item factice
const vide = runAll(fusion, { input: [], nodes: { 'Lire les alias': [{ json: {} }], 'Lire le suivi': [{ json: {} }], 'Assembler': [mail({ messageId: 'z', pertinent: false, entreprise: 'X', statut: 'Postulé', date: '2026-12-01' })] } });
assert.deepStrictEqual(vide, [{ json: { 'Clé': '' } }]);
console.log('✓ Fusion');

// ---------- 4/5. Libellés et récap ----------
const ids = runAll(src('04-mails-a-libeller.js'), { input: [], nodes: { 'Assembler': assemble } });
assert.strictEqual(ids.length, 8);
const recapNodes = { 'Assembler': assemble, 'Nettoyer le mail': net, 'Lire le suivi': existantNum,
  'Fusionner les statuts': out.map((json) => ({ json })) };
const recap = runAll(src('05-construire-le-recap.js'), { input: [], nodes: recapNodes });
console.log('\n' + recap[0].json.message + '\n');
assert.ok(recap[0].json.message.includes('au total'));
const recapVide = runAll(src('05-construire-le-recap.js'), { input: [], nodes: { 'Assembler': [], 'Nettoyer le mail': [], 'Lire le suivi': [{ json: {} }], 'Fusionner les statuts': [{ json: { 'Clé': '' } }] } });
assert.ok(recapVide[0].json.message.includes('Aucune nouvelle candidature'));
// Gros lot (reprise d'historique) : découpage en plusieurs messages
const gros = Array.from({ length: 150 }, (_, i) => ({ json: { 'N°': i + 1, 'Entreprise': 'Entreprise ' + i, 'Poste': 'Data Engineer', 'Statut': i % 3 ? 'Postulé' : 'Entretien', 'Date de candidature': '2026-12-01', 'Résumé': 'Un résumé assez long pour remplir le message.', 'Action à faire': 'Répondre', 'Clé': 'k' + i } }));
const recapGros = runAll(src('05-construire-le-recap.js'), { input: [], nodes: { 'Assembler': [], 'Nettoyer le mail': [], 'Lire le suivi': [{ json: {} }], 'Fusionner les statuts': gros } });
assert.ok(recapGros.length > 1);
for (const r of recapGros) assert.ok(r.json.message.length <= 4096);
console.log('Gros lot découpé en ' + recapGros.length + ' messages');
console.log('✓ Libellés et récap\nTous les tests passent.');
