// Biblioteca: ambientes, modelos, produtos (projetos), prompts e predefinições favoritas.
import { newId, now } from '../db.js';
import { BUILTIN_ENVIRONMENTS } from '../prompt/environments.js';

export const ITEM_TYPES = ['ambiente', 'modelo', 'produto', 'prompt', 'predefinicao', 'campanha', 'texto'];

export function createLibrary(db) {
  function list({ type, q, favorite, category } = {}) {
    const where = [];
    const args = [];
    if (type) { where.push('type = ?'); args.push(type); }
    if (category) { where.push('category = ?'); args.push(category); }
    if (favorite === '1' || favorite === true) where.push('favorite = 1');
    if (q) { where.push('(name LIKE ? OR data LIKE ?)'); args.push(`%${q}%`, `%${q}%`); }
    return db.all(`SELECT * FROM items ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY favorite DESC, updated_at DESC`, ...args);
  }
  const get = (id) => db.get('SELECT * FROM items WHERE id = ?', id);
  function create({ type, name, category = null, data = {}, favorite = false, builtin = false }) {
    if (!ITEM_TYPES.includes(type)) throw new Error(`Tipo inválido: ${type}`);
    const t = now();
    return db.insert('items', { id: newId(type.slice(0, 3) + '_'), type, name: name || 'Sem nome', category, data, favorite: favorite ? 1 : 0, builtin: builtin ? 1 : 0, created_at: t, updated_at: t });
  }
  function update(id, patch) {
    const cur = get(id);
    if (!cur) return null;
    const next = {};
    for (const k of ['name', 'category', 'data', 'favorite']) if (k in patch) next[k] = k === 'favorite' ? (patch[k] ? 1 : 0) : patch[k];
    next.updated_at = now();
    db.update('items', id, next);
    return get(id);
  }
  function duplicate(id) {
    const cur = get(id);
    if (!cur) return null;
    return create({ type: cur.type, name: `${cur.name} (cópia)`, category: cur.category, data: cur.data });
  }
  const remove = (id) => db.run('DELETE FROM items WHERE id = ?', id).changes > 0;

  function seed() {
    if (db.get("SELECT value FROM settings WHERE key = 'seeded'")) return;
    db.tx(() => {
      for (const e of BUILTIN_ENVIRONMENTS) {
        create({ type: 'ambiente', name: e.name, category: e.category, data: { description: e.description, custom: e.custom, refs: [], builtinId: e.id }, builtin: true });
      }
      const models = [
        ['Ana · clara, cabelo castanho', { age: '20s', bodyType: 'esguia', height: 'alta', skinTone: 'clara', hairColor: 'castanho', hairLength: 'longo', hairStyle: 'ondulado', makeup: 'imperceptivel' }],
        ['Bia · morena, cacheada', { age: '20s', bodyType: 'media', height: 'media', skinTone: 'morena', hairColor: 'castanho_escuro', hairLength: 'medio', hairStyle: 'cacheado', makeup: 'leve' }],
        ['Carol · negra, curvilínea', { age: '30s', bodyType: 'curvilinea', height: 'media', skinTone: 'negra', hairColor: 'preto', hairLength: 'ombro', hairStyle: 'crespo', makeup: 'leve' }],
        ['Duda · loira, mignon', { age: '20s', bodyType: 'mignon', height: 'baixa', skinTone: 'clara_quente', hairColor: 'loiro', hairLength: 'chanel', hairStyle: 'liso', makeup: 'rosada' }],
        ['Elis · plus size', { age: '30s', bodyType: 'plus', height: 'media', skinTone: 'parda', hairColor: 'mel', hairLength: 'longo', hairStyle: 'ondulado', makeup: 'imperceptivel' }],
      ];
      for (const [name, attrs] of models) create({ type: 'modelo', name, data: { attrs, refs: [] }, builtin: true });
      db.run("INSERT INTO settings (key, value) VALUES ('seeded', '1')");
    });
  }

  return { list, get, create, update, duplicate, remove, seed };
}
