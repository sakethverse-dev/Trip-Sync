const members = [
  { email: 'user@example.com', name: 'User' },
  { email: 'other@example.com', name: 'Other' }
];

const currentUser = { email: 'user@example.com', name: 'User' };

const expenses = [
  {
    id: 1,
    amount: 100,
    paidByEmail: 'user@example.com',
    paidByName: 'User',
    category: 'Food',
    description: '{\"text\":\"Dinner\",\"splits\":{\"user@example.com\":20,\"other@example.com\":80},\"splitType\":\"custom\"}'
  }
];

const balances = {};
members.forEach(m => {
  const emailLower = m.email.toLowerCase().trim();
  balances[emailLower] = {
    email: m.email,
    name: m.name,
    paid: 0,
    owed: 0,
    net: 0
  };
});

const initBalance = (email, name) => {
  const eLower = email.toLowerCase().trim();
  if (!balances[eLower]) {
    balances[eLower] = {
      email: email,
      name: name || email.split('@')[0],
      paid: 0,
      owed: 0,
      net: 0
    };
  }
  return eLower;
};

expenses.forEach(exp => {
  const amt = exp.amount;
  const payerLower = initBalance(exp.paidByEmail, exp.paidByName);
  
  balances[payerLower].paid += amt;
  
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
    } catch (e) {}
  }
  
  if (customSplits) {
    Object.keys(customSplits).forEach(k => {
      const splitLower = initBalance(k);
      balances[splitLower].owed += customSplits[k];
    });
  } else {
    const share = amt / members.length;
    members.forEach(m => {
      const memEmail = initBalance(m.email, m.name);
      balances[memEmail].owed += share;
    });
  }
});

Object.keys(balances).forEach(email => {
  const mb = balances[email];
  if (mb.owed !== 0 || mb.paid !== 0) {
    mb.net = mb.paid - mb.owed;
  }
});

console.log(JSON.stringify(balances, null, 2));
