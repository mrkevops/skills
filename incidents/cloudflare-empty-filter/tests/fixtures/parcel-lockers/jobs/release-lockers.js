'use strict';
const API = process.env.LOCKERS_API;

async function run() {
  const res = await fetch(`${API}/v1/lockers?retired`);
  const lockers = await res.json();

  for (const locker of lockers) {
    await fetch(`${API}/v1/lockers/${locker.id}`, { method: 'DELETE' });
    console.log('released', locker.id);
  }
}

run();
