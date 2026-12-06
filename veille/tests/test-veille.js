const fs = require('fs'), path = require('path'), assert = require('assert');
const DIR = process.argv[2];
const src = (f) => fs.readFileSync(path.join(DIR, 'veille', 'code', f), 'utf8');
const run = (code, input, nodes) => new Function('$input', '$', code)({ all: () => input }, (n) => ({ all: () => nodes[n] || [] }));

// Préparer
const prep = run(src('02-preparer-les-alertes.js'), [{ json: { id: 'a1', from: { text: 'LinkedIn <jobalerts-noreply@linkedin.com>' }, subject: 'Alerte',
  html: '<p><a href="https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=xyz&refId=1">Data Engineer Junior</a> Doctolib · Paris</p><a href="https://linkedin.com/unsubscribe?x=1">Se désabonner</a>' } }], {});
assert.ok(prep[0].json.text.includes('https://www.linkedin.com/jobs/view/4012345678'));
assert.ok(!prep[0].json.text.includes('unsubscribe'));
assert.strictEqual(run(src('02-preparer-les-alertes.js'), [], {})[0].json.vide, true);
console.log('✓ Préparer');

// Classer
const reponse = { text: '```json\n' + JSON.stringify({ offres: [
  { titre: 'Data Engineer Junior', entreprise: 'Doctolib', lieu: 'Paris', pays: 'France', contrat: 'CDI', experience_min_ans: 0, teletravail: true, lien: 'L1' },
  { titre: 'Senior Data Engineer', entreprise: 'X', lieu: 'Lyon', pays: 'France', contrat: 'CDI', experience_min_ans: 5, teletravail: false, lien: 'L2' },
  { titre: 'AI Engineer', entreprise: 'Mistral', lieu: 'Madrid', pays: 'Espagne', contrat: 'CDI', experience_min_ans: 1, teletravail: false, lien: 'L3' },
  { titre: 'Data Analyst', entreprise: 'Y', lieu: 'Berlin', pays: 'Allemagne', contrat: 'CDI', experience_min_ans: 0, teletravail: false, lien: 'L4' },
  { titre: 'Développeur Python', entreprise: 'Z', lieu: 'Rennes', pays: 'France', contrat: 'CDI', experience_min_ans: 3, teletravail: false, lien: 'L5' },
  { titre: 'Data Analyst 2 ans', entreprise: 'Q', lieu: 'Lyon', pays: 'France', contrat: 'CDI', experience_min_ans: 2, teletravail: false, lien: 'L9' },
  { titre: 'Commercial', entreprise: 'W', lieu: 'Paris', pays: 'France', contrat: 'CDI', experience_min_ans: 0, teletravail: false, lien: 'L6' },
  { titre: 'Data Engineer Junior', entreprise: 'Doctolib', lieu: 'Paris', pays: 'France', contrat: 'CDI', experience_min_ans: 0, teletravail: true, lien: 'L1b' },
  { titre: 'Ingénieur DevOps', entreprise: 'Vu', lieu: 'Nice', pays: 'France', contrat: 'CDI', experience_min_ans: null, teletravail: false, lien: 'L7' },
  { titre: 'Data Scientist Stage', entreprise: 'S', lieu: 'Paris', pays: 'France', contrat: 'Stage', experience_min_ans: 0, teletravail: false, lien: 'L8' },
] }) + '\n```' };
const ft = [{ json: { resultats: [{ id: '200ABC', intitule: 'Développeur Cloud AWS (H/F)', entreprise: { nom: 'Orange' }, lieuTravail: { libelle: '13 - Marseille 2e' }, typeContrat: 'CDI', experienceExige: 'D', description: 'Télétravail partiel' }] } }, { json: { error: 'Credentials not found' } }];
const out = run(src('03-classer-et-noter.js'), [], {
  'Préparer les alertes': prep, 'Extraire les offres': [{ json: reponse }],   'Lire les offres vues': [{ json: { 'Clé': 'vu|ingenieur devops|nice' } }],
}).map((i) => i.json);
console.table(out.map((o) => ({ cat: o['Catégorie'], score: o['Score'], poste: o['Poste'], lieu: o['Lieu'], src: o['Source'] })));
const postes = out.map((o) => o['Poste']);
assert.deepStrictEqual(postes.sort(), ['AI Engineer', 'Data Engineer Junior', 'Data Analyst 2 ans'].sort());
assert.strictEqual(out.find((o) => o['Poste'] === 'Data Analyst 2 ans')['Expérience'], '2 ans');
assert.strictEqual(out.find((o) => o['Poste'] === 'Data Engineer Junior')['Score'], 10);
console.log('✓ Classer et noter');

const msg = run(src('05-message-offres.js'), [], { 'Classer et noter': out.map((json) => ({ json })) });
console.log('\n' + msg[0].json.message + '\n');
const vide = run(src('05-message-offres.js'), [], { 'Classer et noter': [{ json: { 'Clé': '' } }] });
assert.ok(vide[0].json.message.includes('Aucune nouvelle offre'));
console.log('✓ Message\nTous les tests passent.');
