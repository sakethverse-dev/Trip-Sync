const fs = require('fs');
const lines = fs.readFileSync('C:/Users/saket/.gemini/antigravity/brain/7ff3f5f5-1f52-40ff-9f02-7b137ed2f72f/.system_generated/logs/transcript.jsonl', 'utf-8').split('\n');
for (let i = lines.length - 1; i >= 0; i--) {
  if (lines[i].includes('export const cloudSync = {')) {
    try {
      const data = JSON.parse(lines[i]);
      if (data.type === 'VIEW_FILE' && data.content && data.content.length > 15000) {
        fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', data.content);
        console.log('Recovered from VIEW_FILE length: ' + data.content.length);
        return;
      }
      if (data.tool_calls) {
        for (const tc of data.tool_calls) {
          if (tc.name === 'write_to_file' && tc.args.TargetFile.includes('firebase.ts') && tc.args.CodeContent.length > 15000) {
            fs.writeFileSync('c:/Users/saket/Downloads/tripsync/web/src/firebase.ts', tc.args.CodeContent);
            console.log('Recovered from write_to_file length: ' + tc.args.CodeContent.length);
            return;
          }
        }
      }
    } catch(e) {}
  }
}
