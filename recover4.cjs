const fs = require('fs');
const lines = fs.readFileSync('C:/Users/saket/.gemini/antigravity/brain/7ff3f5f5-1f52-40ff-9f02-7b137ed2f72f/.system_generated/logs/transcript.jsonl', 'utf-8').split('\n');
let bestContent = '';
for (let i = lines.length - 1; i >= 0; i--) {
  if (lines[i].includes('firebase.ts')) {
    try {
      const data = JSON.parse(lines[i]);
      if (data.type === 'VIEW_FILE' && data.content && data.content.length > bestContent.length) {
        bestContent = data.content;
      }
      if (data.tool_calls) {
        for (const tc of data.tool_calls) {
          if (tc.name === 'write_to_file' && tc.args.TargetFile && tc.args.TargetFile.includes('firebase.ts') && tc.args.CodeContent.length > bestContent.length) {
            bestContent = tc.args.CodeContent;
          }
        }
      }
    } catch(e) {}
  }
}
if (bestContent.length > 5000) {
  fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', bestContent);
  console.log('Recovered firebase.ts, length: ' + bestContent.length);
} else {
  console.log('Could not find full firebase.ts, max length found: ' + bestContent.length);
}
