const fs = require('fs');
const content = fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/dist/assets/index-DQh7L6H2.js', 'utf-8');
const match = content.match(/const [a-zA-Z0-9_]+=\{isFirebaseEnabled:![a-zA-Z0-9_]+,.*?\};/g);
if (match) {
  fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/extracted_cloudSync.js', match[0]);
  console.log('Extracted ' + match[0].length + ' characters');
} else {
  console.log('Not found');
}
