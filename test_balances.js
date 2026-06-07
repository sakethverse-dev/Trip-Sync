const members = [
  { email: "user1@example.com", name: "User 1" },
  { email: "user2@example.com", name: "User 2" }
];

const expenses = [
  {
    amount: 100,
    paidByEmail: "user1@example.com",
    paidByName: "User 1",
    category: "Food",
    description: JSON.stringify({ splits: { "user1@example.com": 50, "user2@example.com": 50 }, splitType: "equally" })
  }
];

const calculateBalancesAndDebts = (expenseList) => {
    const balances = {};
    
    members.forEach(m => {
      const emailLower = m.email.toLowerCase().trim();
      balances[emailLower] = {
        email: m.email,
        name: m.email.split("@")[0],
        paid: 0,
        owed: 0,
        net: 0
      };
    });

    expenseList.forEach(exp => {
      const amt = exp.amount;

      const initBalance = (email, name) => {
        const eLower = email.toLowerCase().trim();
        if (!balances[eLower]) {
          balances[eLower] = {
            email: email,
            name: name || email.split("@")[0],
            paid: 0,
            owed: 0,
            net: 0
          };
        }
        return eLower;
      };

      const payerLower = initBalance(exp.paidByEmail, exp.paidByName);
      
      if (exp.category === "Settlement") {
        // ...
      } else {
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
          const share = amt / (members.length || 1);
          members.forEach(m => {
            const memEmail = initBalance(m.email, m.name);
            balances[memEmail].owed += share;
          });
        }
      }
    });

    console.log("BALANCES:", balances);
};

calculateBalancesAndDebts(expenses);
