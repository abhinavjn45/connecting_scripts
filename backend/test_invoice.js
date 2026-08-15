const http = require('http');

const options = {
  hostname: 'localhost',
  port: 5000,
  path: '/api/auth/login', // We need to login first if the route is protected
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  }
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    const cookies = res.headers['set-cookie'];
    console.log('Login response:', data);
    
    // Now create invoice
    const invoiceReq = http.request({
      hostname: 'localhost',
      port: 5000,
      path: '/api/invoices',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookies ? cookies.join(';') : ''
      }
    }, (invRes) => {
      let invData = '';
      invRes.on('data', (chunk) => invData += chunk);
      invRes.on('end', () => {
        console.log('Invoice Create response:', invData);
      });
    });

    invoiceReq.write(JSON.stringify({
      client_id: "test", // We need a real client_id if possible
      issue_date: "2026-08-08",
      due_date: "2026-08-23",
      currency: "USD",
      discount_amount: 0,
      notes: "",
      terms: "",
      items: [{ description: "test", quantity: 1, unit_price: 10, tax_rate: 0 }],
      status: "draft"
    }));
    invoiceReq.end();
  });
});

req.write(JSON.stringify({ email: 'admin@connectingscripts.com', password: 'password' })); // Assuming standard login?
req.end();
