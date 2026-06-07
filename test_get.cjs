async function test() {
  const res = await fetch('https://kvdb.io/ca1d468857a44e1383c9/trips_index');
  console.log('GET Status: ' + res.status);
  if (res.ok) {
    console.log(await res.text());
  } else {
    console.log(await res.text());
  }
}
test();
