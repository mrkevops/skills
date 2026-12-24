'use strict';
const { ArchiveClient } = require('@parcel-lockers/archive-client');

const client = new ArchiveClient();

async function run() {
  await client.purge({ label: process.env.PHOTO_LABEL });
}

run();
