// Nœud « Alertes à libeller » — mode : Run Once for All Items
const ids = [...new Set($('Préparer les alertes').all().map((i) => i.json.messageId).filter(Boolean))];
// Sans mail d'alerte, on passe un item vide : le nœud Gmail suivant l'ignore grâce à son filtre
return ids.length ? ids.map((id) => ({ json: { id } })) : [{ json: { id: '' } }];
