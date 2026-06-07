const fs = require('fs');
let str = fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', 'utf-8');
console.log('Starts with quote: ' + str.startsWith('"'));
console.log('Ends with quote: ' + str.trim().endsWith('"'));
