// Génère le workflow « Veille offres » à partir de veille/code et veille/prompts.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DIR = process.argv[2];
const read = (...p) => fs.readFileSync(path.join(DIR, 'veille', ...p), 'utf8');
const id = () => crypto.randomUUID();

const QUERY = 'newer_than:2d -label:offres-analysees -subject:candidature {from:jobalerts-noreply@linkedin.com from:jobs-listings@linkedin.com '
  + 'from:jobteaser.com from:hellowork.com from:indeed.com from:indeedemail.com from:welcometothejungle.com '
  + 'from:glassdoor.com from:glassdoor.fr from:apec.fr from:talent.com from:jooble.org from:monster.fr from:cadremploi.fr '
  + 'from:meteojob.com from:free-work.com from:stepstone.be from:stepstone.fr from:jobs.ch from:jobup.ch '
  + 'from:infojobs.net from:infojobs.it from:jobijoba.com}';
const COLS = ['Date', 'Catégorie', 'Score', 'Poste', 'Entreprise', 'Lieu', 'Expérience', 'Contrat', 'Source', 'Lien', 'Clé'];
const doc = { __rl: true, value: '', mode: 'list' };
const tab = { __rl: true, value: 'Offres', mode: 'name' };
const code = (name, file, pos) => ({ parameters: { jsCode: read('code', file) }, id: id(), name, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos });

const nodes = [
  { parameters: { content: '## Veille offres d\'emploi\nAlertes mail de tous les sites (LinkedIn, JobTeaser, HelloWork, Indeed, Welcome to the Jungle, Glassdoor, Apec, StepStone, jobs.ch, InfoJobs…) → Claude extrait les offres → tri par catégorie, filtre junior / 1 an, score sur 10 → onglet Offres du Sheet → Telegram.\n\nPour ajouter un site : créer une alerte e-mail sur ce site, puis ajouter son domaine dans la recherche du nœud « Alertes emploi ».', height: 200, width: 460, color: 4 }, id: id(), name: 'Note', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [-140, -280] },
  { parameters: { rule: { interval: [{ field: 'days', triggerAtHour: 11 }] } }, id: id(), name: 'Tous les jours à 11h', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0] },
  { parameters: {}, id: id(), name: 'Test manuel', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [0, 200] },
  { parameters: { operation: 'getAll', returnAll: false, limit: 30, simple: false, filters: { q: QUERY }, options: {} },
    id: id(), name: 'Alertes emploi', type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [680, 100], executeOnce: true, alwaysOutputData: true },
  code('Préparer les alertes', '02-preparer-les-alertes.js', [900, 100]),
  { parameters: { promptType: 'define', text: '=Mail d\'alerte à analyser, entre les balises <mail> et </mail> :\n<mail>\nExpéditeur : {{ $json.from }}\nObjet : {{ $json.subject }}\nContenu :\n{{ $json.text }}\n</mail>',
      hasOutputParser: false, messages: { messageValues: [{ message: read('prompts', 'prompt-extraction.txt').trim() }] } },
    id: id(), name: 'Extraire les offres', type: '@n8n/n8n-nodes-langchain.chainLlm', typeVersion: 1.5, position: [1120, 100],
    retryOnFail: true, maxTries: 2, waitBetweenTries: 3000, onError: 'continueRegularOutput' },
  { parameters: { model: { __rl: true, value: 'claude-haiku-5-5', mode: 'id' }, options: { maxTokensToSample: 6000, temperature: 0 } },
    id: id(), name: 'Claude Haiku', type: '@n8n/n8n-nodes-langchain.lmChatAnthropic', typeVersion: 1.3, position: [1120, 320] },
  { parameters: { operation: 'read', documentId: doc, sheetName: tab, options: {} },
    id: id(), name: 'Lire les offres vues', type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5, position: [1340, 100], executeOnce: true, alwaysOutputData: true },
  code('Classer et noter', '03-classer-et-noter.js', [1560, 100]),
  { parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{ id: id(), leftValue: "={{ $json['Clé'] }}", rightValue: '', operator: { type: 'string', operation: 'notEmpty', singleValue: true } }], combinator: 'and' }, options: {} },
    id: id(), name: 'Nouvelles offres ?', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [1780, 100] },
  { parameters: { operation: 'append', documentId: doc, sheetName: tab,
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [], schema: COLS.map((c) => ({ id: c, displayName: c, required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true })), attemptToConvertTypes: false, convertFieldsToString: false },
      options: { cellFormat: 'RAW' } },
    id: id(), name: 'Enregistrer les offres', type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5, position: [2000, 0] },
  code('Alertes à libeller', '04-alertes-a-libeller.js', [2220, 100]),
  { parameters: { operation: 'addLabels', messageId: '={{ $json.id }}', labelIds: [] },
    id: id(), name: 'Libellé Analysées', type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [2440, 100], onError: 'continueRegularOutput', alwaysOutputData: true },
  code('Message offres', '05-message-offres.js', [2660, 100]),
  { parameters: { chatId: 'TON_CHAT_ID', text: '={{ $json.message }}', additionalFields: { appendAttribution: false, disable_web_page_preview: true } },
    id: id(), name: 'Telegram offres', type: 'n8n-nodes-base.telegram', typeVersion: 1.2, position: [2880, 100] },
];
const main = (...t) => ({ main: t.map((x) => (x ? [{ node: x, type: 'main', index: 0 }] : [])) });
const connections = {
  'Tous les jours à 11h': main('Alertes emploi'),
  'Test manuel': main('Alertes emploi'),
  'Alertes emploi': main('Préparer les alertes'),
  'Préparer les alertes': main('Extraire les offres'),
  'Claude Haiku': { ai_languageModel: [[{ node: 'Extraire les offres', type: 'ai_languageModel', index: 0 }]] },
  'Extraire les offres': main('Lire les offres vues'),
  'Lire les offres vues': main('Classer et noter'),
  'Classer et noter': main('Nouvelles offres ?'),
  'Nouvelles offres ?': main('Enregistrer les offres', 'Alertes à libeller'),
  'Enregistrer les offres': main('Alertes à libeller'),
  'Alertes à libeller': main('Libellé Analysées'),
  'Libellé Analysées': main('Message offres'),
  'Message offres': main('Telegram offres'),
};
const noms = new Set(nodes.map((n) => n.name));
for (const [s, t] of Object.entries(connections)) { if (!noms.has(s)) throw new Error(s); for (const o of Object.values(t)) for (const a of o) for (const c of a) if (!noms.has(c.node)) throw new Error(c.node); }
for (const n of nodes) for (const m of JSON.stringify(n.parameters).matchAll(/\$\('([^']+)'\)/g)) if (!noms.has(m[1])) throw new Error(n.name + ' -> ' + m[1]);
fs.writeFileSync(path.join(DIR, 'workflow-veille-offres.json'), JSON.stringify({ name: 'Veille offres (alertes emploi → Claude → Telegram)', nodes, connections, pinData: {}, settings: { executionOrder: 'v1', timezone: 'Europe/Paris' }, tags: [] }, null, 2));
console.log('OK', nodes.length, 'nœuds');
