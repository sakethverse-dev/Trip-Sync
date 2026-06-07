const fs = require('fs');
let content = fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', 'utf-8');

// Add global lastPushTimes tracker
content = content.replace('export const cloudSync = {', 'const lastPushTimes: Record<string, number> = {};\nexport const cloudSync = {');

// Track push time for trips
content = content.replace('const docRef = doc(db, "trips", uppercaseCode);', 'const docRef = doc(db, "trips", uppercaseCode);\n        lastPushTimes[	rip_] = Date.now();');
content = content.replace('const response = await fetch(${BASE_URL}/trip_, {\n          method: "PUT",', 'lastPushTimes[	rip_] = Date.now();\n        const response = await fetch(${BASE_URL}/trip_, {\n          method: "PUT",');

// Cache bust and protect polls
content = content.replace(
  'const response = await fetch(${BASE_URL}/trip_, { cache: "no-store" });\n          if (response.status === 404) {\n             onUpdate(null);\n          } else if (response.ok) {\n             const data = await response.json();\n             onUpdate(data);\n          }',
  'const response = await fetch(${BASE_URL}/trip_?t=, { cache: "no-store" });\n          if (response.status === 404) {\n             onUpdate(null);\n          } else if (response.ok) {\n             const data = await response.json();\n             if (Date.now() - (lastPushTimes[	rip_] || 0) > 4000) {\n               onUpdate(data);\n             }\n          }'
);

content = content.replace(
  'const response = await fetch(${BASE_URL}/chat_, { cache: "no-store" });',
  'const response = await fetch(${BASE_URL}/chat_?t=, { cache: "no-store" });'
);

content = content.replace(
  'const response = await fetch(${BASE_URL}/memories_, { cache: "no-store" });',
  'const response = await fetch(${BASE_URL}/memories_?t=, { cache: "no-store" });'
);

content = content.replace(
  'const response = await fetch(${BASE_URL}/memories_folders_, { cache: "no-store" });',
  'const response = await fetch(${BASE_URL}/memories_folders_?t=, { cache: "no-store" });'
);

content = content.replace(
  'const response = await fetch(${BASE_URL}/memories_photos__, { cache: "no-store" });',
  'const response = await fetch(${BASE_URL}/memories_photos__?t=, { cache: "no-store" });'
);

content = content.replace(
  'const response = await fetch(${BASE_URL}/bingo_, { cache: "no-store" });',
  'const response = await fetch(${BASE_URL}/bingo_?t=, { cache: "no-store" });'
);

fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', content);
console.log('Fixed firebase.ts cache busting and eventual consistency');
