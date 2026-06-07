const fs = require('fs');
let c = fs.readFileSync('src/components/PlanningRoom.tsx', 'utf8');

c = c.replace(
  'const [expPaidBy, setExpPaidBy] = useState(currentUser.email);',
  'const [expPaidBy, setExpPaidBy] = useState(currentUser.email);\n  const [paymentStrategy, setPaymentStrategy] = useState<"single" | "multiple">("single");\n  const [multiplePayerAmounts, setMultiplePayerAmounts] = useState<Record<string, string>>({});'
);

const oldHandleAdd = `    const payerEmail = expPaidBy.trim().toLowerCase();\n    const payerName = members.find(m => m.email.toLowerCase() === payerEmail)?.name || \n                     (payerEmail === currentUser.email.toLowerCase() ? currentUser.name : payerEmail.split("@")[0]);`;
const newHandleAdd = `    let finalPayers: Record<string, number> = {};\n    let payerEmail = "";\n    let payerName = "";\n\n    if (paymentStrategy === "multiple") {\n      let sumPaid = 0;\n      for (const [email, amountStr] of Object.entries(multiplePayerAmounts)) {\n        const val = parseFloat(amountStr);\n        if (!isNaN(val) && val > 0) {\n          finalPayers[email.toLowerCase()] = val;\n          sumPaid += val;\n        }\n      }\n      \n      const sumRounded = Math.round(sumPaid * 100) / 100;\n      const amtRounded = Math.round(amt * 100) / 100;\n      if (Math.abs(sumRounded - amtRounded) > 0.05) {\n         alert(\`The custom payment amounts (₹\${sumRounded.toFixed(2)}) must exactly equal the total expense amount (₹\${amtRounded.toFixed(2)}).\`);\n         return;\n      }\n      if (Object.keys(finalPayers).length === 0) {\n         alert("Please enter payment amounts for at least one person.");\n         return;\n      }\n      payerEmail = "multiple";\n      payerName = "Multiple Members";\n    } else {\n      payerEmail = expPaidBy.trim().toLowerCase();\n      payerName = members.find(m => m.email.toLowerCase() === payerEmail)?.name || \n                     (payerEmail === currentUser.email.toLowerCase() ? currentUser.name : payerEmail.split("@")[0]);\n      finalPayers[payerEmail] = amt;\n    }`;
c = c.replace(oldHandleAdd, newHandleAdd);

const oldDesc = `    const descJson = JSON.stringify({\n      text: expDesc.trim(),\n      splits: finalSplits,\n      splitType: "equally"\n    });`;
const newDesc = `    const descJson = JSON.stringify({\n      text: expDesc.trim(),\n      splits: finalSplits,\n      splitType: "equally",\n      payers: paymentStrategy === "multiple" ? finalPayers : undefined\n    });`;
c = c.replace(oldDesc, newDesc);

const oldReset = `    setExpPaidBy(currentUser.email);\n    setSplitStrategy("all");`;
const newReset = `    setExpPaidBy(currentUser.email);\n    setPaymentStrategy("single");\n    setMultiplePayerAmounts({});\n    setSplitStrategy("all");`;
c = c.replace(oldReset, newReset);

const oldBalances = `    } else {\n      if (memberBalances[payer]) {\n        memberBalances[payer].paid += amt;\n      }\n      \n      // Parse custom splits if present in description JSON\n      let customSplits: Record<string, number> | null = null;\n      if (exp.description && exp.description.trim().startsWith("{")) {\n        try {\n          const parsed = JSON.parse(exp.description);\n          if (parsed && typeof parsed === "object" && parsed.splits) {\n            customSplits = {};\n            for (const k of Object.keys(parsed.splits)) {\n              customSplits[k.toLowerCase()] = parsed.splits[k];\n            }\n          }\n        } catch (e) {\n          // ignore parsing errors\n        }\n      }`;
const newBalances = `    } else {\n      let customSplits: Record<string, number> | null = null;\n      let parsedDesc: any = null;\n      if (exp.description && exp.description.trim().startsWith("{")) {\n        try {\n          parsedDesc = JSON.parse(exp.description);\n          if (parsedDesc && typeof parsedDesc === "object" && parsedDesc.splits) {\n            customSplits = {};\n            for (const k of Object.keys(parsedDesc.splits)) {\n              customSplits[k.toLowerCase()] = parsedDesc.splits[k];\n            }\n          }\n        } catch (e) {}\n      }\n\n      if (payer === "multiple" && parsedDesc && parsedDesc.payers) {\n        Object.entries(parsedDesc.payers).forEach(([pEmail, pAmt]) => {\n          const em = pEmail.toLowerCase();\n          if (memberBalances[em]) {\n             memberBalances[em].paid += parseFloat(pAmt as any);\n          }\n        });\n      } else if (memberBalances[payer]) {\n        memberBalances[payer].paid += amt;\n      }`;
c = c.replace(oldBalances, newBalances);

fs.writeFileSync('src/components/PlanningRoom.tsx', c);
console.log('Script completed.');
