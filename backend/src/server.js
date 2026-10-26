import http from 'node:http';
import { createApp } from './app.js';
import { createSocketServer } from './sockets/index.js';
import { config } from './config/index.js';

const server = http.createServer(createApp());
createSocketServer(server);
server.listen(config.port, () => console.log(`API on :${config.port}`));
process.on('SIGTERM', () => server.close());
