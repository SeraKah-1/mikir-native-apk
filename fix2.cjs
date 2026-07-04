const fs = require('fs');
let content = fs.readFileSync('services/geminiService.ts', 'utf8');
content = content.replace(/\\`/g, '`');
fs.writeFileSync('services/geminiService.ts', content);
console.log('Fixed geminiService');
