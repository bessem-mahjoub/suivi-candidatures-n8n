// Nœud « Mails à libeller » — mode : Run Once for All Items
// S'exécute seulement après l'écriture dans le Sheet : on libelle alors TOUS les mails lus,
// pertinents ou non, pour qu'ils ne repassent jamais dans le LLM.

const ids = [...new Set($('Assembler').all().map((i) => i.json.messageId))];
return ids.map((id) => ({ json: { id } }));
