const https = require('https');

const data = 'email=dev@tripsync.io';

const options = {
  hostname: 'kvdb.io',
  port: 443,
  path: '/',
  method: 'POST',
  headers: {
    'Content-Type': 'application/x-www-form-urlencoded',
    'Content-Length': data.length
  }
};

const req = https.request(options, (res) => {
  console.log(`POST Status: ${res.statusCode}`);
  let body = '';
  res.on('data', (d) => body += d);
  res.on('end', () => {
    console.log('Response body (New Bucket ID):', body.trim());
  });
});

req.on('error', (e) => {
  console.error(e);
});

req.write(data);
req.end();
