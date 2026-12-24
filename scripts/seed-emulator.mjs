// Makes a phone number an owner in the LOCAL emulator only. Usage: npm run seed -- +919999999999
const phone = process.argv[2] ?? '+919999999999';
const res = await fetch(
  `http://127.0.0.1:8080/v1/projects/demo-cafeos/databases/(default)/documents/owners/${encodeURIComponent(phone)}`,
  { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: '{"fields":{}}' },
);
if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
console.log(`${phone} is now an owner in the local emulator.`);
