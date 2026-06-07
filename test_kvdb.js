const https = require('https');

const data = JSON.stringify({
  folders: [
    {
      name: "Test Album",
      createdBy: "test@tripsync.io",
      createdByName: "Tester",
      timestamp: Date.now()
    }
  ]
});

const options = {
  hostname: 'kvdb.io',
  port: 443,
  path: '/ca1d468857a44e1383c9/memories_folders_TEST',
  method: 'PUT',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = https.request(options, (res) => {
  console.log(`PUT Status: ${res.statusCode}`);
  
  res.on('data', (d) => {
    process.stdout.write(d);
  });
  
  res.on('end', () => {
    console.log('\nReading back...');
    https.get('https://kvdb.io/ca1d468857a44e1383c9/memories_folders_TEST', (resGet) => {
      console.log(`GET Status: ${resGet.statusCode}`);
      let body = '';
      resGet.on('data', (chunk) => body += chunk);
      resGet.on('end', () => {
        console.log('Response body:', body);
      });
    });
  });
});

req.on('error', (e) => {
  console.error(e);
});

req.write(data);
req.end();
