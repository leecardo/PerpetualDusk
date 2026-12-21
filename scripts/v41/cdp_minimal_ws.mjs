/**
 * PerpetualDusk V4.3 · Zero-Dependency Loopback RFC-6455 WebSocket Client for CDP
 * Works identically on Node 18, Node 20, and Node 22+ without external `ws` or experimental flags,
 * supporting multi-MB CDP screenshot payloads (`128 MB+`) cleanly.
 */

import crypto from 'node:crypto';
import http from 'node:http';

export class MinimalLoopbackWebSocket {
  static OPEN = 1;
  static CLOSED = 3;

  constructor(wsUrl) {
    this.url = wsUrl;
    this.readyState = 0;
    this._listeners = { open: [], message: [], close: [], error: [] };
    this._socket = null;
    this._buf = Buffer.alloc(0);
    this._frags = [];
    this._connect();
  }

  addEventListener(type, fn, opts = {}) {
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push({ fn, once: Boolean(opts?.once) });
  }

  _emit(type, ev) {
    const list = this._listeners[type] || [];
    this._listeners[type] = list.filter((entry) => !entry.once);
    for (const entry of list) entry.fn(ev);
  }

  _connect() {
    const parsed = new URL(this.url);
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({
      hostname: parsed.hostname,
      port: Number(parsed.port || 80),
      path: parsed.pathname + parsed.search,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': key,
      },
    });
    req.on('error', (err) => this._emit('error', err));
    req.on('upgrade', (_res, socket, head) => {
      this._socket = socket;
      socket.setNoDelay(true);
      this.readyState = MinimalLoopbackWebSocket.OPEN;
      if (head && head.length > 0) {
        this._buf = Buffer.concat([this._buf, head]);
      }
      socket.on('data', (chunk) => {
        this._buf = this._buf.length > 0 ? Buffer.concat([this._buf, chunk]) : chunk;
        this._drainFrames();
      });
      socket.on('error', (err) => this._emit('error', err));
      socket.on('close', () => {
        if (this.readyState !== MinimalLoopbackWebSocket.CLOSED) {
          this.readyState = MinimalLoopbackWebSocket.CLOSED;
          this._emit('close', { code: 1000 });
        }
      });
      this._emit('open', {});
      if (this._buf.length > 0) this._drainFrames();
    });
    req.end();
  }

  _drainFrames() {
    while (this._buf.length >= 2) {
      const b0 = this._buf[0];
      const b1 = this._buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this._buf.length < 4) return;
        len = this._buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this._buf.length < 10) return;
        len = Number(this._buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskBytes = masked ? 4 : 0;
      if (this._buf.length < offset + maskBytes + len) return;
      let payload = this._buf.subarray(offset + maskBytes, offset + maskBytes + len);
      if (masked) {
        const mask = this._buf.subarray(offset, offset + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      this._buf = this._buf.subarray(offset + maskBytes + len);
      this._handleFrame(fin, opcode, Buffer.from(payload));
    }
  }

  _handleFrame(fin, opcode, payload) {
    if (opcode === 0x8) {
      const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
      this.close();
      this._emit('close', { code });
      return;
    }
    if (opcode === 0x9) {
      this._sendFrame(0x0a, payload);
      return;
    }
    if (opcode === 0x0a) return;
    this._frags.push(payload);
    if (fin) {
      const full = this._frags.length === 1 ? this._frags[0] : Buffer.concat(this._frags);
      this._frags = [];
      this._emit('message', { data: full.toString('utf8') });
    }
  }

  _sendFrame(opcode, payloadBuf) {
    if (!this._socket || this.readyState !== MinimalLoopbackWebSocket.OPEN) return;
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let hdr;
    if (len < 126) {
      hdr = Buffer.alloc(6);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | len;
      mask.copy(hdr, 2);
    } else if (len < 65536) {
      hdr = Buffer.alloc(8);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | 126;
      hdr.writeUInt16BE(len, 2);
      mask.copy(hdr, 4);
    } else {
      hdr = Buffer.alloc(14);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | 127;
      hdr.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(hdr, 10);
    }
    const maskedPayload = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) maskedPayload[i] = payloadBuf[i] ^ mask[i & 3];
    this._socket.write(Buffer.concat([hdr, maskedPayload]));
  }

  send(data) {
    const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data);
    this._sendFrame(0x01, buf);
  }

  close() {
    if (this.readyState === MinimalLoopbackWebSocket.CLOSED) return;
    try { this._sendFrame(0x08, Buffer.alloc(0)); } catch { /* ignore */ }
    this.readyState = MinimalLoopbackWebSocket.CLOSED;
    try { this._socket?.destroy(); } catch { /* ignore */ }
  }
}
