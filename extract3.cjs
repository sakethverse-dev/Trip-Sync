const fs = require('fs');
const content = fs.readFileSync('c:/Users/saket/Downloads/tripsync/web/dist/assets/index-DQh7L6H2.js', 'utf-8');
const index = content.indexOf('subscribeToTrip');
if (index !== -1) {
  const start = Math.max(0, index - 200);
  const end = Math.min(content.length, index + 5000);
  console.log(content.substring(start, end));
}
