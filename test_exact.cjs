const fs = require('fs');
const docData = fs.readFileSync('C:/Users/saket/.gemini/antigravity/brain/7ff3f5f5-1f52-40ff-9f02-7b137ed2f72f/.system_generated/tasks/task-7767.log', 'utf8');

const expensesMatch = docData.match(/\[\s*\{\s*"timestamp": 1779991739818.*?\]/s) || docData.match(/\[\s*\{\s*"timestamp".*?\]/s);

if (expensesMatch) {
  const expenseList = JSON.parse(expensesMatch[0]);
  let totalOwed = 0;
  expenseList.forEach(exp => {
    let customSplits = null;
    if (exp.description && typeof exp.description === "string" && exp.description.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(exp.description);
        if (parsed && typeof parsed === "object" && parsed.splits) {
          customSplits = {};
          for (const k of Object.keys(parsed.splits)) {
            customSplits[k.toLowerCase().trim()] = parsed.splits[k];
          }
        }
      } catch (e) {
      }
    }
    
    if (customSplits) {
       console.log("Custom splits for " + exp.title + ":", JSON.stringify(customSplits));
       if (customSplits['sakethverse@gmail.com']) {
         totalOwed += customSplits['sakethverse@gmail.com'];
       }
    }
  });
  console.log("Total owed by Saketh:", totalOwed);
}
