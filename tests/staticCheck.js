const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function walk(dir, filterFn, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, filterFn, acc);
    } else if (filterFn(full)) {
      acc.push(full);
    }
  }
  return acc;
}

const jsFiles = walk(ROOT, (f) => f.endsWith('.js'));
const ejsFiles = walk(path.join(ROOT, 'views'), (f) => f.endsWith('.ejs'));

let failures = 0;

console.log('=== 1. JavaScript Syntax Check ===');
for (const file of jsFiles) {
  const rel = path.relative(ROOT, file);
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    console.error(`[FAIL] Syntax error in ${rel}:\n${err.stderr.toString()}`);
    failures += 1;
  }
}
console.log(`[PASS] ${jsFiles.length} JS files checked.`);

console.log('\n=== 2. Local require() Path Resolution ===');
const requireRegex = /require\(\s*['"](\.[^'"]+)['"]\s*\)/g;
let reqCount = 0;
for (const file of jsFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');
  let match;
  while ((match = requireRegex.exec(content)) !== null) {
    reqCount += 1;
    const targetBase = path.resolve(path.dirname(file), match[1]);
    const exists =
      fs.existsSync(targetBase) ||
      fs.existsSync(`${targetBase}.js`) ||
      fs.existsSync(`${targetBase}.json`) ||
      fs.existsSync(path.join(targetBase, 'index.js'));
    if (!exists) {
      console.error(`[FAIL] Missing require("${match[1]}") in ${rel}`);
      failures += 1;
    }
  }
}
console.log(`[PASS] ${reqCount} local require() references resolved.`);

console.log('\n=== 3. EJS Template Balance & CSP Security Audit ===');
for (const file of ejsFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');

  const opens = (content.match(/<%/g) || []).length;
  const closes = (content.match(/%>/g) || []).length;
  if (opens !== closes) {
    console.error(`[FAIL] Unbalanced EJS tags in ${rel}: ${opens} opens vs ${closes} closes`);
    failures += 1;
  }

  if (/\son(?:click|change|submit|error|load)\s*=/i.test(content)) {
    console.error(`[FAIL] Inline event handler detected in ${rel}`);
    failures += 1;
  }

  if (/\sstyle\s*=\s*["']/i.test(content)) {
    console.error(`[FAIL] Inline style attribute detected in ${rel}`);
    failures += 1;
  }

  const inlineScriptRegex = /<script(?![^>]*\bsrc=)(?![^>]*type=['"]application\/json['"])[^>]*>/i;
  if (inlineScriptRegex.test(content)) {
    console.error(`[FAIL] Inline executable <script> detected in ${rel}`);
    failures += 1;
  }
}
console.log(`[PASS] ${ejsFiles.length} EJS templates checked (balanced tags, zero inline JS/CSS).`);

if (failures > 0) {
  console.error(`\nStatic check finished with ${failures} failure(s).`);
  process.exit(1);
}
console.log('\nAll static checks PASSED.');
