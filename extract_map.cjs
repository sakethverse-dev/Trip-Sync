const fs = require('fs');
const mapData = JSON.parse(fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/dist/assets/index-DQh7L6H2.js.map', 'utf-8'));
const index = mapData.sources.findIndex(s => s.includes('firebase.ts'));
if (index !== -1) {
  const sourceCode = mapData.sourcesContent[index];
  fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', sourceCode);
  console.log('Successfully recovered firebase.ts from source map! Length: ' + sourceCode.length);
} else {
  console.log('Not found in source map');
}
