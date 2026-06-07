async function test() {
  const res = await fetch('https://kvdb.io/ca1d468857a44e1383c9/trip_TESTTRIP', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expenses: [] })
  });
  console.log('Status: ' + res.status);
}
test();
