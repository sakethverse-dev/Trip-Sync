const fs = require('fs');
let c = fs.readFileSync('src/components/PlanningRoom.tsx', 'utf8');

// 1. Revert states
c = c.replace(
  'const [expPaidBy, setExpPaidBy] = useState(currentUser.email);\n  const [paymentStrategy, setPaymentStrategy] = useState<"single" | "multiple">("single");\n  const [multiplePayerAmounts, setMultiplePayerAmounts] = useState<Record<string, string>>({});',
  'const [expPaidBy, setExpPaidBy] = useState(currentUser.email);'
);

// 2. Revert handleAddExpense logic
const newHandleAdd = `    let finalPayers: Record<string, number> = {};\n    let payerEmail = "";\n    let payerName = "";\n\n    if (paymentStrategy === "multiple") {\n      let sumPaid = 0;\n      for (const [email, amountStr] of Object.entries(multiplePayerAmounts)) {\n        const val = parseFloat(amountStr);\n        if (!isNaN(val) && val > 0) {\n          finalPayers[email.toLowerCase()] = val;\n          sumPaid += val;\n        }\n      }\n      \n      const sumRounded = Math.round(sumPaid * 100) / 100;\n      const amtRounded = Math.round(amt * 100) / 100;\n      if (Math.abs(sumRounded - amtRounded) > 0.05) {\n         alert(\`The custom payment amounts (₹\${sumRounded.toFixed(2)}) must exactly equal the total expense amount (₹\${amtRounded.toFixed(2)}).\`);\n         return;\n      }\n      if (Object.keys(finalPayers).length === 0) {\n         alert("Please enter payment amounts for at least one person.");\n         return;\n      }\n      payerEmail = "multiple";\n      payerName = "Multiple Members";\n    } else {\n      payerEmail = expPaidBy.trim().toLowerCase();\n      payerName = members.find(m => m.email.toLowerCase() === payerEmail)?.name || \n                     (payerEmail === currentUser.email.toLowerCase() ? currentUser.name : payerEmail.split("@")[0]);\n      finalPayers[payerEmail] = amt;\n    }`;
const oldHandleAdd = `    const payerEmail = expPaidBy.trim().toLowerCase();\n    const payerName = members.find(m => m.email.toLowerCase() === payerEmail)?.name || \n                     (payerEmail === currentUser.email.toLowerCase() ? currentUser.name : payerEmail.split("@")[0]);`;
c = c.replace(newHandleAdd, oldHandleAdd);

// 3. Revert descJson
const newDesc = `    const descJson = JSON.stringify({\n      text: expDesc.trim(),\n      splits: finalSplits,\n      splitType: "equally",\n      payers: paymentStrategy === "multiple" ? finalPayers : undefined\n    });`;
const oldDesc = `    const descJson = JSON.stringify({\n      text: expDesc.trim(),\n      splits: finalSplits,\n      splitType: "equally"\n    });`;
c = c.replace(newDesc, oldDesc);

// 4. Revert reset state
const newReset = `    setExpPaidBy(currentUser.email);\n    setPaymentStrategy("single");\n    setMultiplePayerAmounts({});\n    setSplitStrategy("all");`;
const oldReset = `    setExpPaidBy(currentUser.email);\n    setSplitStrategy("all");`;
c = c.replace(newReset, oldReset);

// 5. Revert memberBalances logic (note: in apply_changes.cjs I made a typo, but let's see if we need to revert it. Actually, wait! My apply_changes.cjs HAD A TYPO for memberBalances, so it didn't change it! BUT wait, I did replace it via `replace_file_content` previously!)
// Let's check what is currently in PlanningRoom.tsx for memberBalances.
fs.writeFileSync('src/components/PlanningRoom.tsx', c);
console.log('Undo script phase 1 completed.');
