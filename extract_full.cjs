const fs = require('fs');
const content = fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/dist/assets/index-DQh7L6H2.js', 'utf-8');

// Find the start of cloudSync
const startIndex = content.indexOf('var cloudSync = {');
if (startIndex === -1) {
  console.log('Not found');
  process.exit(1);
}

let openBraces = 0;
let endIndex = -1;
let started = false;

// We start parsing from the '{' after 'var cloudSync ='
const startBrace = content.indexOf('{', startIndex);
for (let i = startBrace; i < content.length; i++) {
  if (content[i] === '{') {
    openBraces++;
    started = true;
  } else if (content[i] === '}') {
    openBraces--;
  }
  
  if (started && openBraces === 0) {
    endIndex = i;
    break;
  }
}

if (endIndex !== -1) {
  const cloudSyncCode = content.substring(startIndex, endIndex + 1);
  console.log('Successfully extracted ' + cloudSyncCode.length + ' chars');
  
  // Now we need the top of the file (imports, firebase init)
  // Since we already have the corrupted firebase.ts, we can just use the top part of it!
  const corrupted = fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', 'utf-8');
  const topPart = corrupted.split('export const cloudSync = {')[0];
  
  // Convert 'var cloudSync =' to 'export const cloudSync ='
  const finalCloudSync = cloudSyncCode.replace('var cloudSync = {', 'export const cloudSync = {');
  
  const finalCode = "// @ts-nocheck\n" + topPart + finalCloudSync + "\n";
  
  fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', finalCode);
  console.log('Successfully wrote to firebase.ts');
} else {
  console.log('Failed to parse braces');
}
