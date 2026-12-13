// Pure Zero-Dependency RFC 6455 WebSocket Server for Node.js (VPS-ready, no native addons)
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

const MAX_MESSAGE_BYTES = 262144;      // same 256 KB ceiling as a single frame
const MAX_FRAGMENTS = 64;
const MAX_PENDING_WRITE_BYTES = 4 * 1024 * 1024;

export class WSClient extends EventEmitter {
  constructor(socket, req) {
    super();
    this.socket = socket;
    this.req = req;
    this.id = crypto.randomBytes(8).toString('hex');
    this.alive = true;
    this.closed = false;
    this.buffer = Buffer.alloc(0);
    this.fragOpcode = 0;
    this.fragChunks = [];
    this.fragBytes = 0;

    socket.setNoDelay(true);
    socket.on('data', chunk => this.onData(chunk));
    socket.on('close', () => this.handleClose());
    socket.on('error', () => this.handleClose());
  }

  send(obj) {
    if (this.closed || this.socket.destroyed) return;
    // Backpressure: a client that stops reading must not pile up 10 Hz snapshots in server memory.
    if (this.socket.writableLength > MAX_PENDING_WRITE_BYTES) {
      this.socket.destroy();
      this.handleClose();
      return;
    }
    try {
      const str = typeof obj === 'string' ? obj : JSON.stringify(obj);
      this.socket.write(encodeFrame(0x1, Buffer.from(str, 'utf8')));
    } catch {
      this.handleClose();
    }
  }

  ping() {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
    } catch {
      this.handleClose();
    }
  }

  close() {
    if (this.closed) return;
    try { this.socket.write(encodeFrame(0x8, Buffer.alloc(0))); } catch {}
    try { this.socket.end(); } catch {}
    // Don't let a peer that never answers the close keep the socket half-open forever.
    const sock = this.socket;
    setTimeout(() => { try { sock.destroy(); } catch {} }, 2000).unref?.();
    this.handleClose();
  }

  handleClose() {
    if (this.closed) return;
    this.closed = true;
    this.emit('close');
  }

  onData(chunk) {
    if (this.closed) return; // ignore anything a closed client keeps sending
    this.buffer = Buffer.concat([this.buffer, chunk]);
    // Protect against oversized malformed payloads (max 256 KB buffer)
    if (this.buffer.length > 262144) { this.close(); return; }

    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        const big = this.buffer.readBigUInt64BE(2);
        if (big > 262144n) { this.close(); return; }
        payloadLen = Number(big);
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;

      let maskKey = null;
      if (masked) {
        maskKey = this.buffer.subarray(offset, offset + 4);
        offset += 4;
      }

      const payload = Buffer.from(this.buffer.subarray(offset, offset + payloadLen));
      this.buffer = this.buffer.subarray(offset + payloadLen);

      if (masked && maskKey) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3];
      }

      if (opcode === 0x8) { // Close
        this.close();
        return;
      } else if (opcode === 0x9) { // Ping -> Pong
        if (!this.closed && !this.socket.destroyed) {
          try { this.socket.write(encodeFrame(0xa, payload)); } catch {}
        }
      } else if (opcode === 0xa) { // Pong
        this.alive = true;
      } else if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        if (opcode !== 0x0) {
          this.fragOpcode = opcode;
          this.fragChunks = [payload];
          this.fragBytes = payload.length;
        } else {
          this.fragChunks.push(payload);
          this.fragBytes += payload.length;
        }
        // A fragmented message may not grow past the single-frame limit (it used to be unbounded).
        if (this.fragBytes > MAX_MESSAGE_BYTES || this.fragChunks.length > MAX_FRAGMENTS) {
          this.close();
          return;
        }
        if (fin) {
          const full = Buffer.concat(this.fragChunks);
          this.fragChunks = [];
          this.fragBytes = 0;
          if (this.fragOpcode === 0x1) {
            this.alive = true;
            this.emit('message', full.toString('utf8'));
          }
        }
      }
    }
  }
}

export function attachWebSocketServer(httpServer, pathMatch = '/ws') {
  const emitter = new EventEmitter();
  const clients = new Set();

  httpServer.on('upgrade', (req, socket) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (pathMatch && urlPath !== pathMatch) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    const client = new WSClient(socket, req);
    clients.add(client);
    client.on('close', () => clients.delete(client));
    emitter.emit('connection', client, req);
  });

  // Heartbeat keepalive every 25s
  const hb = setInterval(() => {
    for (const c of clients) {
      if (!c.alive) { c.close(); continue; }
      c.alive = false;
      c.ping();
    }
  }, 25000);
  hb.unref?.();

  emitter.clients = clients;
  return emitter;
}
