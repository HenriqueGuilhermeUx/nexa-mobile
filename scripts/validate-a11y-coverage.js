// Cobertura de acessibilidade dos alvos tocáveis (24/12/2026).
// Regra: todo arquivo com Pressable/Touchable* tem pelo menos tantos
// accessibilityLabel e accessibilityRole quantos alvos. Componentes
// compartilhados (ActionButton, PrimaryButton, QuickAction, MenuTile,
// BottomNav) rotulam a partir das props, cobrindo os call sites.
// Antes desta leva: 84 alvos, 19 labels, 19 roles. Depois: 84/84/84.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith('.tsx') ? [full] : [];
  });
}

const files = [...walk(path.join(root, 'app')), ...walk(path.join(root, 'src'))];
let press = 0;
let labels = 0;
let roles = 0;
const failures = [];

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const targets = (
    source.match(/<(Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback)\b/g) ||
    []
  ).length;
  if (!targets) continue;
  const fileLabels = (source.match(/accessibilityLabel/g) || []).length;
  const fileRoles = (source.match(/accessibilityRole/g) || []).length;
  press += targets;
  labels += fileLabels;
  roles += fileRoles;
  if (fileLabels < targets || fileRoles < targets) {
    failures.push(
      `${path.relative(root, file)}: ${targets} alvos, ${fileLabels} labels, ${fileRoles} roles`,
    );
  }
}

console.log(`a11y coverage: ${press} alvos, ${labels} labels, ${roles} roles`);
if (failures.length) {
  console.error('Alvos sem label/role:\n' + failures.join('\n'));
  process.exit(1);
}
console.log('All touchable targets carry accessibility label and role.');
