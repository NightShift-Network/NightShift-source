import net from "node:net";
import { Resolver } from "node:dns/promises";

// Onion-only Tor routing for the Wisp server.
//
// NightShift's destination connections are made by the wisp-js server, which
// resolves every hostname with DNS and then opens a direct TCP socket. ".onion"
// names have no DNS and must be dialled through Tor's SOCKS proxy instead. This
// module provides the two pieces wisp-js lets us inject: a dns_method function
// (so .onion names skip resolution) and a TCPSocket class (so .onion streams go
// through SOCKS while every other host stays on the normal direct path).
//
// Only *.onion is routed through Tor. All other traffic is unaffected, and when
// Tor is unreachable an onion connection simply fails — there is no direct
// fallback, so onion requests fail closed.

export function isOnionHost(hostname) {
  if (typeof hostname !== "string") return false;
  return hostname.replace(/\.$/, "").toLowerCase().endsWith(".onion");
}

const TOR_DISABLE = /^(off|false|disabled|no|0)$/i;

// True when TOR_SOCKS asks for onion routing at all (set to a non-empty,
// non-disable value). Lets the server tell a typo apart from "turned off" so a
// malformed value fails loudly instead of silently disabling onion routing.
export function torRoutingRequested(value) {
  const raw = (value ?? "").trim();
  return raw !== "" && !TOR_DISABLE.test(raw);
}

// Parse the TOR_SOCKS setting into { host, port }, or null when onion routing
// should stay disabled. Accepts "host:port", a bare host (default port 9050),
// the keywords on/true/default (127.0.0.1:9050), and off/false/disabled.
export function parseTorSocks(value) {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  if (TOR_DISABLE.test(raw)) return null;
  if (/^(on|true|yes|enabled|default)$/i.test(raw)) return { host: "127.0.0.1", port: 9050 };
  // Host is an IPv6 literal in brackets, or a hostname/IPv4 of DNS-safe
  // characters. Anything else (spaces, junk) is rejected rather than treated
  // as a hostname, so a typo fails loudly instead of silently misrouting.
  const match = raw.match(/^(\[[^\]]+\]|[A-Za-z0-9._-]+)(?::(\d+))?$/);
  if (!match) return null;
  const host = match[1].replace(/^\[|\]$/g, "");
  const port = match[2] ? Number(match[2]) : 9050;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, port };
}

// A resolver that short-circuits .onion names (returning them unchanged so the
// Wisp stream is not killed by a failing lookup) and otherwise resolves over
// the configured DNS servers, preferring IPv4 like the default server setup.
export function createOnionDnsMethod(dnsServers) {
  let resolver = null;
  return async (hostname) => {
    if (isOnionHost(hostname)) return hostname.replace(/\.$/, "");
    if (!resolver) {
      resolver = new Resolver();
      if (dnsServers && dnsServers.length) resolver.setServers(dnsServers);
    }
    try {
      const v4 = await resolver.resolve4(hostname);
      if (v4 && v4[0]) return v4[0];
    } catch {}
    const v6 = await resolver.resolve6(hostname);
    if (v6 && v6[0]) return v6[0];
    throw new Error(`Could not resolve ${hostname}`);
  };
}

// Minimal byte-chunk queue matching the interface wisp-js expects from a socket
// wrapper's data queue: put() from socket events, async get() for recv() (which
// resolves to null once closed), and the size/max_size used for backpressure.
class ByteQueue {
  constructor(maxSize = 128) {
    this.max_size = maxSize;
    this.items = [];
    this.waiters = [];
    this.closed = false;
  }
  get size() { return this.items.length; }
  put(item) {
    if (this.closed) return;
    const waiter = this.waiters.shift();
    if (waiter) waiter(item);
    else this.items.push(item);
  }
  close() {
    this.closed = true;
    while (this.waiters.length) this.waiters.shift()(null);
  }
  get() {
    if (this.items.length) return Promise.resolve(this.items.shift());
    if (this.closed) return Promise.resolve(null);
    return new Promise((resolve) => this.waiters.push(resolve));
  }
}

// Build the TCPSocket class to hand to wisp-js via routeRequest's conn_options.
// It implements the same interface as wisp-js's NodeTCPSocket; .onion hosts are
// dialled through the given Tor SOCKS5 proxy, everything else connects directly.
export function createOnionTCPSocketClass(torSocks) {
  return class OnionTCPSocket {
    constructor(hostname, port) {
      this.hostname = hostname;
      this.port = port;
      this.recv_buffer_size = 128;
      this.socket = null;
      this.paused = false;
      this.connected = false;
      this.data_queue = new ByteQueue(this.recv_buffer_size);
    }

    async connect(ip_override = null) {
      if (isOnionHost(this.hostname)) await this.connectViaSocks();
      else await this.connectDirect(ip_override ?? this.hostname);
    }

    // Mirrors wisp-js NodeTCPSocket.connect for a resolved IP.
    connectDirect(ip) {
      return new Promise((resolve, reject) => {
        this.socket = new net.Socket();
        this.socket.setNoDelay(true);
        this.socket.on("connect", () => { this.connected = true; resolve(); });
        this.socket.on("data", (data) => this.data_queue.put(data));
        this.socket.on("close", (error) => {
          if (error && !this.connected) reject(new Error(`connection to ${this.hostname} failed`));
          else this.data_queue.close();
          this.socket = null;
        });
        this.socket.on("error", () => {});
        this.socket.on("end", () => {
          if (!this.socket) return;
          this.socket.destroy();
          this.socket = null;
        });
        this.socket.connect({ host: ip, port: this.port });
      });
    }

    // Open the stream through a SOCKS5 proxy (Tor), using a domain-name request
    // so Tor resolves the .onion address itself. No authentication is used, as
    // Tor's default SOCKS listener accepts the no-auth method.
    connectViaSocks() {
      return new Promise((resolve, reject) => {
        const socket = new net.Socket();
        this.socket = socket;
        socket.setNoDelay(true);
        let stage = "greeting";
        let buffer = Buffer.alloc(0);
        let done = false;

        const fail = (message) => {
          if (done) return;
          done = true;
          socket.destroy();
          this.socket = null;
          reject(new Error(message));
        };

        socket.on("error", (error) => fail(`Tor SOCKS error: ${error.message || error}`));
        socket.on("close", () => { if (!done) fail("Tor SOCKS connection closed during handshake"); });
        socket.on("connect", () => socket.write(Buffer.from([0x05, 0x01, 0x00])));

        const onData = (chunk) => {
          buffer = Buffer.concat([buffer, chunk]);
          if (stage === "greeting") {
            if (buffer.length < 2) return;
            if (buffer[0] !== 0x05 || buffer[1] !== 0x00) return fail("Tor SOCKS did not accept the no-auth method");
            buffer = buffer.subarray(2);
            const host = Buffer.from(this.hostname.replace(/\.$/, ""), "ascii");
            if (host.length > 255) return fail("Onion hostname is too long for SOCKS5");
            const request = Buffer.alloc(5 + host.length + 2);
            request[0] = 0x05; // version
            request[1] = 0x01; // CONNECT
            request[2] = 0x00; // reserved
            request[3] = 0x03; // address type: domain name
            request[4] = host.length;
            host.copy(request, 5);
            request.writeUInt16BE(this.port, 5 + host.length);
            socket.write(request);
            stage = "reply";
          }
          if (stage === "reply") {
            if (buffer.length < 4) return;
            if (buffer[0] !== 0x05) return fail("Invalid SOCKS5 reply from Tor");
            const reply = buffer[1];
            if (reply !== 0x00) return fail(`Tor could not reach ${this.hostname} (SOCKS reply ${reply})`);
            const atyp = buffer[3];
            let addrLen;
            if (atyp === 0x01) addrLen = 4;
            else if (atyp === 0x04) addrLen = 16;
            else if (atyp === 0x03) { if (buffer.length < 5) return; addrLen = 1 + buffer[4]; }
            else return fail("Unknown SOCKS5 address type in Tor reply");
            const headerLen = 4 + addrLen + 2;
            if (buffer.length < headerLen) return;
            const leftover = buffer.subarray(headerLen);

            done = true;
            this.connected = true;
            socket.removeListener("data", onData);
            socket.on("data", (data) => this.data_queue.put(data));
            socket.on("close", () => { this.data_queue.close(); this.socket = null; });
            socket.on("end", () => {
              if (!this.socket) return;
              this.socket.destroy();
              this.socket = null;
            });
            if (leftover.length) this.data_queue.put(leftover);
            resolve();
          }
        };

        socket.on("data", onData);
        socket.connect({ host: torSocks.host, port: torSocks.port });
      });
    }

    async recv() {
      return await this.data_queue.get();
    }

    async send(data) {
      await new Promise((resolve) => this.socket.write(data, resolve));
    }

    async close() {
      if (!this.socket) return;
      this.socket.end();
      this.socket = null;
    }

    pause() {
      if (this.socket && this.data_queue.size >= this.data_queue.max_size) {
        this.socket.pause();
        this.paused = true;
      }
    }

    resume() {
      if (!this.socket) return;
      if (this.paused) {
        this.socket.resume();
        this.paused = false;
      }
    }
  };
}
