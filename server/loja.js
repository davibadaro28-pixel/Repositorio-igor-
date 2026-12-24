// Loja (cliente) atendida por esta instalação. Cada cliente tem uma pasta em lojas/<nome>/ com
// loja.json (dados da loja, tema, bairros, insumos…), catalogo.json (cardápio) e public/ (logo e fotos).
// Escolha com a variável LOJA (ex.: LOJA=vs-burger); sem ela, lacos-de-mae.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const LOJA = String(process.env.LOJA || 'lacos-de-mae').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'lacos-de-mae';
export const LOJA_DIR = join(root, 'lojas', LOJA);
export const LOJA_PUBLIC = join(LOJA_DIR, 'public');

let config;
let catalog;
// arquivo da loja que falta ou com JSON quebrado: erro dizendo qual arquivo, em vez de um erro genérico ao subir
function readJson(file) {
  try {
    return JSON.parse(readFileSync(join(LOJA_DIR, file), 'utf8'));
  } catch (e) {
    throw new Error(`Loja "${LOJA}": não foi possível ler lojas/${LOJA}/${file} (${e.code === 'ENOENT' ? 'arquivo não existe; confira a variável LOJA' : e.message})`);
  }
}
/** loja.json da loja escolhida */
export function lojaConfig() {
  config ??= readJson('loja.json');
  return config;
}
/** Cardápio inicial (categorias, produtos, preços, adicionais) */
export function lojaCatalog() {
  catalog ??= readJson('catalogo.json');
  return catalog;
}
