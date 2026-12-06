// Génère le workflow n8n importable à partir des fichiers code/ et prompts/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const DIR = process.argv[2];
const read = (...p) => fs.readFileSync(path.join(DIR, ...p), 'utf8');
const id = () => crypto.randomUUID();

const QUERY = [
  'newer_than:2d',
  '-label:candidatures-traite',
  '-category:promotions',
  '-from:jobalerts-noreply@linkedin.com',
  '{from:myworkday.com from:workday.com from:teamtailor.com from:teamtailor-mail.com',
  'from:jobs-noreply@linkedin.com from:welcometothejungle.com from:smartrecruiters.com',
  'from:lever.co from:greenhouse.io',
  'subject:candidature subject:candidater subject:postuler subject:application subject:entretien',
  'subject:interview subject:poste subject:offre',
  'malheureusement regret regrettons "votre candidature" "your application"}',
].join(' ');

const COLONNES = ['Entreprise', 'Poste', 'Statut', 'Date de candidature', 'Dernier échange',
  'Source', 'Résumé', 'Lien du mail', 'Confiance', 'Action à faire', 'Clé'];

const sheetDoc = { __rl: true, value: '', mode: 'list' };
const tab = (name) => ({ __rl: true, value: name, mode: 'name' });
const code = (name, file, pos, mode) => ({
  parameters: Object.assign(mode ? { mode } : {}, { jsCode: read('code', file) }),
  id: id(), name, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos,
});

const nodes = [
  {
    parameters: {
      content: '## Suivi automatique des candidatures\nGmail → Claude (classification) → Google Sheets → libellé Gmail → récap Telegram.\n\nAvant le premier lancement : choisir les identifiants dans chaque nœud Gmail, Google Sheets, Claude et Telegram, choisir le fichier Sheet dans les 3 nœuds Sheets et le libellé dans « Libellé Traité ». Voir INSTALLATION.md.',
      height: 200, width: 480, color: 5,
    },
    id: id(), name: 'Note', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [-120, -260],
  },
  {
    parameters: { rule: { interval: [{ field: 'days', triggerAtHour: 8 }] } },
    id: id(), name: 'Tous les jours à 8h', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0],
  },
  {
    parameters: {},
    id: id(), name: 'Test manuel', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, position: [0, 200],
  },
  {
    parameters: {
      operation: 'getAll', returnAll: false, limit: 100, simple: false,
      filters: { q: QUERY }, options: {},
    },
    id: id(), name: 'Mails recrutement', type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [240, 100],
  },
  code('Nettoyer le mail', '01-nettoyer-le-mail.js', [480, 100]),
  {
    parameters: {
      promptType: 'define',
      text: '=' + read('prompts', 'message-utilisateur.txt').trim(),
      hasOutputParser: true,
      messages: { messageValues: [{ message: read('prompts', 'prompt-systeme.txt').trim() }] },
    },
    id: id(), name: 'Classifier le mail', type: '@n8n/n8n-nodes-langchain.chainLlm', typeVersion: 1.5,
    position: [720, 100], retryOnFail: true, maxTries: 2, waitBetweenTries: 3000, onError: 'continueRegularOutput',
  },
  {
    parameters: {
      model: { __rl: true, value: 'claude-haiku-5-5', mode: 'id' },
      options: { maxTokensToSample: 600, temperature: 0 },
    },
    id: id(), name: 'Claude Haiku', type: '@n8n/n8n-nodes-langchain.lmChatAnthropic', typeVersion: 1.3, position: [660, 320],
  },
  {
    parameters: { schemaType: 'manual', inputSchema: read('prompts', 'schema.json').trim() },
    id: id(), name: 'Format JSON', type: '@n8n/n8n-nodes-langchain.outputParserStructured', typeVersion: 1.2, position: [860, 320],
  },
  code('Assembler', '02-assembler.js', [1060, 100], 'runOnceForEachItem'),
  {
    parameters: { operation: 'read', documentId: sheetDoc, sheetName: tab('Alias'), options: {} },
    id: id(), name: 'Lire les alias', type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5, position: [1280, 100],
    executeOnce: true, alwaysOutputData: true,
  },
  {
    parameters: { operation: 'read', documentId: sheetDoc, sheetName: tab('Suivi'), options: {} },
    id: id(), name: 'Lire le suivi', type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5, position: [1500, 100],
    executeOnce: true, alwaysOutputData: true,
  },
  code('Fusionner les statuts', '03-fusionner-les-statuts.js', [1720, 100]),
  {
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
        conditions: [{
          id: id(), leftValue: "={{ $json['Clé'] }}", rightValue: '',
          operator: { type: 'string', operation: 'notEmpty', singleValue: true },
        }],
        combinator: 'and',
      },
      options: {},
    },
    id: id(), name: 'Lignes à écrire ?', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [1940, 100],
  },
  {
    parameters: {
      operation: 'appendOrUpdate', documentId: sheetDoc, sheetName: tab('Suivi'),
      columns: {
        mappingMode: 'autoMapInputData', value: {}, matchingColumns: ['Clé'],
        schema: COLONNES.map((c) => ({
          id: c, displayName: c, required: false, defaultMatch: false, display: true,
          type: 'string', canBeUsedToMatch: true,
        })),
        attemptToConvertTypes: false, convertFieldsToString: false,
      },
      options: { cellFormat: 'RAW' },
    },
    id: id(), name: 'Écrire le suivi', type: 'n8n-nodes-base.googleSheets', typeVersion: 4.5, position: [2160, 0],
  },
  code('Mails à libeller', '04-mails-a-libeller.js', [2380, 100]),
  {
    parameters: { operation: 'addLabels', messageId: '={{ $json.id }}', labelIds: [] },
    id: id(), name: 'Libellé Traité', type: 'n8n-nodes-base.gmail', typeVersion: 2.1, position: [2600, 100],
  },
  code('Construire le récap', '05-construire-le-recap.js', [2820, 100]),
  {
    parameters: {
      chatId: 'TON_CHAT_ID', text: '={{ $json.message }}',
      additionalFields: { appendAttribution: false },
    },
    id: id(), name: 'Récap Telegram', type: 'n8n-nodes-base.telegram', typeVersion: 1.2, position: [3040, 100],
  },
];

const main = (...targets) => ({ main: targets.map((t) => (t ? [{ node: t, type: 'main', index: 0 }] : [])) });
const connections = {
  'Tous les jours à 8h': main('Mails recrutement'),
  'Test manuel': main('Mails recrutement'),
  'Mails recrutement': main('Nettoyer le mail'),
  'Nettoyer le mail': main('Classifier le mail'),
  'Classifier le mail': main('Assembler'),
  'Claude Haiku': { ai_languageModel: [[{ node: 'Classifier le mail', type: 'ai_languageModel', index: 0 }]] },
  'Format JSON': { ai_outputParser: [[{ node: 'Classifier le mail', type: 'ai_outputParser', index: 0 }]] },
  'Assembler': main('Lire les alias'),
  'Lire les alias': main('Lire le suivi'),
  'Lire le suivi': main('Fusionner les statuts'),
  'Fusionner les statuts': main('Lignes à écrire ?'),
  'Lignes à écrire ?': main('Écrire le suivi', 'Mails à libeller'),
  'Écrire le suivi': main('Mails à libeller'),
  'Mails à libeller': main('Libellé Traité'),
  'Libellé Traité': main('Construire le récap'),
  'Construire le récap': main('Récap Telegram'),
};

// Contrôles : chaque connexion pointe vers un nœud existant, chaque $('Nœud') aussi
const noms = new Set(nodes.map((n) => n.name));
for (const [src, types] of Object.entries(connections)) {
  if (!noms.has(src)) throw new Error('Source inconnue : ' + src);
  for (const outs of Object.values(types)) for (const out of outs) for (const c of out) {
    if (!noms.has(c.node)) throw new Error('Cible inconnue : ' + c.node);
  }
}
for (const n of nodes) {
  const refs = [...JSON.stringify(n.parameters).matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
  for (const r of refs) if (!noms.has(r)) throw new Error(`${n.name} référence un nœud inconnu : ${r}`);
}

const workflow = {
  name: 'Suivi candidatures (Gmail → Claude → Sheets → Telegram)',
  nodes, connections, pinData: {},
  settings: { executionOrder: 'v1', timezone: 'Europe/Paris', saveManualExecutions: true },
  tags: [],
};
fs.writeFileSync(path.join(DIR, 'workflow-suivi-candidatures.json'), JSON.stringify(workflow, null, 2));
fs.writeFileSync(path.join(DIR, 'prompts', 'requete-gmail.txt'), QUERY + '\n');
console.log(`OK : ${nodes.length} nœuds, ${Object.keys(connections).length} sources de connexion`);
console.log(QUERY);
