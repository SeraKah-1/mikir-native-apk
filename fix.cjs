const fs = require('fs');
let content = fs.readFileSync('components/MaterialOverview.tsx', 'utf8');

// Replace all \` with `
content = content.replace(/\\`/g, '`');

fs.writeFileSync('components/MaterialOverview.tsx', content);
console.log('Done!');
