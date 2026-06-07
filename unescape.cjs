const fs = require('fs');
let str = fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', 'utf-8');
if (str.startsWith('"') && str.endsWith('"')) {
  str = JSON.parse(str);
  fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', str);
  console.log('Un-escaped firebase.ts, new length: ' + str.length);
} else {
  console.log('Not a JSON string');
}
