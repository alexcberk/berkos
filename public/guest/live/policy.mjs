// SPDX-License-Identifier: MIT
// Copyright (C) 2026 Pooya Parsa <pooya@pi0.io>
import {UDP_QUEUE} from "./queue.mjs";
const DEFAULT_SNIFF = { 443: "tls", 80: "http" };
const MAX_BYTES = 32 * 1024;
const TIMEOUT_MS = 1e4;
const MAX_NAMES = 4096;
const MAX_RECORD = 16384 + 2048;
const latin1 = new TextDecoder("latin1");
const HOSTNAME = /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/;
function normHost(s) {
  const n = s.toLowerCase().replace(/\.$/, "");
  return n.length <= 253 && HOSTNAME.test(n) ? n : undefined;
}
function concat(parts, total) {
  if (parts.length === 1)
    return parts[0];
  const b = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    b.set(p, o);
    o += p.length;
  }
  return b;
}
function clientHelloName(h) {
  const u16 = (i) => h[i] << 8 | h[i + 1];
  let p = 2 + 32;
  if (p + 1 > h.length)
    return;
  p += 1 + h[p];
  if (p + 2 > h.length)
    return;
  p += 2 + u16(p);
  if (p + 1 > h.length)
    return;
  p += 1 + h[p];
  if (p + 2 > h.length)
    return;
  const end = Math.min(h.length, p + 2 + u16(p));
  p += 2;
  while (p + 4 <= end) {
    const type = u16(p), len = u16(p + 2);
    p += 4;
    if (p + len > end)
      return;
    if (type === 0) {
      if (len < 2)
        return;
      const listEnd = Math.min(p + len, p + 2 + u16(p));
      for (let q = p + 2;q + 3 <= listEnd; ) {
        const nameType = h[q], n = u16(q + 1);
        q += 3;
        if (q + n > listEnd)
          return;
        if (nameType === 0)
          return normHost(latin1.decode(h.subarray(q, q + n)));
        q += n;
      }
      return;
    }
    p += len;
  }
  return;
}
export function sniffTls(b) {
  const parts = [];
  let have = 0, off = 0, other = false;
  while (off < b.length) {
    const avail = b.length - off;
    const len = avail >= 5 ? b[off + 3] << 8 | b[off + 4] : -1;
    if (b[off] !== 22 || avail > 1 && b[off + 1] !== 3 || len === 0 || len > MAX_RECORD) {
      if (!off)
        return {};
      other = true;
      break;
    }
    if (len < 0)
      break;
    const body = b.subarray(off + 5, Math.min(off + 5 + len, b.length));
    parts.push(body);
    have += body.length;
    off += 5 + len;
  }
  const more = other ? { protocol: "tls" } : undefined;
  if (have < 4)
    return more;
  const hs = concat(parts, have);
  if (hs[0] !== 1)
    return { protocol: "tls" };
  const msgLen = hs[1] << 16 | hs[2] << 8 | hs[3];
  if (have < 4 + msgLen)
    return more;
  return { protocol: "tls", name: clientHelloName(hs.subarray(4, 4 + msgLen)) };
}
const REQUEST_LINE = /^[A-Z]{1,20} \S+ HTTP\/1\.[01]$/;
const REQUEST_PREFIX = /^[A-Z]{0,20}(?: \S*(?: \S*)?)?\r?$/;
export function sniffHttp(b) {
  const text = latin1.decode(b);
  const lines = text.split(`
`);
  const complete = lines.length - 1;
  if (!complete)
    return REQUEST_PREFIX.test(text) ? undefined : {};
  if (!REQUEST_LINE.test(lines[0].replace(/\r$/, "")))
    return {};
  for (let i = 1;i < complete; i++) {
    const line = lines[i].replace(/\r$/, "");
    if (!line)
      return { protocol: "http" };
    const m = /^host:[ \t]*(.*?)[ \t]*$/i.exec(line);
    if (!m)
      continue;
    const v = m[1];
    const host = v.startsWith("[") ? v.slice(1, v.indexOf("]")) : v.replace(/:\d*$/, "");
    return { protocol: "http", name: normHost(host) };
  }
  return;
}
export function policyBackend(inner, policy, opts = {}) {
  const log = opts.log;
  const sniffPorts = opts.sniff ?? DEFAULT_SNIFF;
  const maxBytes = opts.maxBytes ?? MAX_BYTES;
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  const byName = opts.connectByName ?? false;
  const names = new Map;
  const waiting = new Set;
  const innerUdp = inner.udp?.bind(inner);
  const innerPing = inner.ping?.bind(inner);
  const describe = (i) => `${i.transport} ${i.host}:${i.port}${i.name ? ` (${i.name})` : ""}`;
  function ask(info) {
    return new Promise((res) => res(policy({ ...info }))).catch((e) => {
      log?.(`[net] policy for ${describe(info)} failed: ${e?.message ?? e}`);
      return false;
    });
  }
  function target(info, v) {
    if (v === false)
      return null;
    const host = byName && info.name ? info.name : info.host;
    if (v && typeof v === "object")
      return { host: v.host ?? host, port: v.port ?? info.port };
    return { host, port: info.port };
  }
  const refusedError = () => Object.assign(new Error("connection refused by policy"), { code: "ECONNREFUSED" });
  function gated(addr, ev, proto) {
    const early = proto !== undefined;
    const info = { transport: "tcp", host: addr.host, port: addr.port };
    const dnsName = names.get(addr.host);
    if (dnsName)
      info.dnsName = dnsName;
    let state = early ? "sniff" : "wait";
    let held = [], heldBytes = 0;
    let ended = false, paused = false;
    let conn = null;
    let timer;
    const kill = () => {
      state = "dead";
      clearTimeout(timer);
      waiting.delete(abort);
      held = [];
      heldBytes = 0;
    };
    const abort = () => {
      if (state === "dead")
        return;
      const c = conn;
      kill();
      c?.destroy();
      ev.onClose(new Error("backend closed"));
    };
    waiting.add(abort);
    function sniff(final) {
      const b = concat(held, heldBytes);
      const s = proto === "tls" ? sniffTls(b.subarray(0, maxBytes)) : sniffHttp(b.subarray(0, maxBytes));
      if (s || !(final || heldBytes >= maxBytes))
        return s;
      return heldBytes ? { protocol: proto } : {};
    }
    function decide(s) {
      state = "wait";
      clearTimeout(timer);
      if (s.protocol)
        info.protocol = s.protocol;
      if (s.name)
        info.name = s.name;
      ask(info).then((v) => {
        if (state === "dead")
          return;
        const t = target(info, v);
        if (!t) {
          kill();
          ev.onClose(refusedError());
          return;
        }
        connectInner(t);
      });
    }
    function connectInner(t) {
      let up = false;
      const c = inner.connect(t, {
        onConnect: () => {
          up = true;
          if (conn && state === "wait")
            opened();
        },
        onData: (u8) => {
          if (state === "open")
            ev.onData(u8);
        },
        onEnd: () => {
          if (state === "open")
            ev.onEnd();
        },
        onDrain: () => {
          if (state === "open")
            ev.onDrain();
        },
        onClose: (err) => {
          if (state === "dead")
            return;
          const wasOpen = state === "open";
          kill();
          ev.onClose(!wasOpen && early && !err ? new Error("connection refused") : err);
        }
      });
      if (state === "dead")
        return;
      conn = c;
      if (up)
        opened();
    }
    function opened() {
      state = "open";
      waiting.delete(abort);
      const c = conn;
      if (paused)
        c.pause();
      const replay = held, had = heldBytes;
      held = [];
      heldBytes = 0;
      for (const b of replay) {
        if (state !== "open")
          return;
        c.write(b);
      }
      if (state !== "open")
        return;
      if (ended)
        c.end();
      if (!early)
        ev.onConnect();
      else if (had)
        ev.onDrain();
    }
    if (early) {
      queueMicrotask(() => {
        if (state !== "dead")
          ev.onConnect();
      });
      timer = setTimeout(() => {
        if (state === "sniff")
          decide(sniff(true));
      }, timeoutMs);
    } else
      decide({});
    return {
      write(u8) {
        if (state === "dead")
          return;
        if (state === "open")
          return conn.write(u8);
        held.push(u8.slice());
        heldBytes += u8.length;
        if (state !== "sniff")
          return;
        const s = sniff(false);
        if (s)
          decide(s);
      },
      end() {
        if (state === "dead")
          return;
        if (state === "open")
          return conn.end();
        ended = true;
        if (state === "sniff")
          decide(sniff(true));
      },
      destroy() {
        if (state === "dead")
          return;
        const c = conn;
        kill();
        c?.destroy();
      },
      pause() {
        paused = true;
        if (state === "open")
          conn.pause();
      },
      resume() {
        paused = false;
        if (state === "open")
          conn.resume();
      },
      get buffered() {
        return heldBytes + (state === "open" ? conn.buffered : 0);
      }
    };
  }
  return {
    connect(addr, ev) {
      return gated(addr, ev, sniffPorts[addr.port]);
    },
    ...innerUdp && {
      udp(addr, ev) {
        const info = { transport: "udp", host: addr.host, port: addr.port };
        const dnsName = names.get(addr.host);
        if (dnsName)
          info.dnsName = dnsName;
        let sock = null, dead = false;
        const queue = [];
        const finish = (err) => {
          if (dead)
            return;
          dead = true;
          waiting.delete(abort);
          ev.onClose(err);
        };
        const abort = () => finish(new Error("backend closed"));
        waiting.add(abort);
        ask(info).then((v) => {
          if (dead)
            return;
          const t = target(info, v);
          if (!t)
            return finish(refusedError());
          waiting.delete(abort);
          const s = innerUdp(t, { onMessage: (d) => {
            if (!dead)
              ev.onMessage(d);
          }, onClose: finish });
          if (dead)
            return;
          sock = s;
          for (const d of queue.splice(0))
            s.send(d);
        });
        return {
          send(data) {
            if (dead)
              return;
            if (sock)
              sock.send(data);
            else if (queue.length < UDP_QUEUE)
              queue.push(data);
          },
          close() {
            if (dead)
              return;
            dead = true;
            waiting.delete(abort);
            sock?.close();
          }
        };
      }
    },
    lookup(name) {
      return inner.lookup(name).then((ips) => {
        const n = normHost(name);
        if (n) {
          for (const ip of ips) {
            if (ip === n)
              continue;
            names.delete(ip);
            names.set(ip, n);
            if (names.size > MAX_NAMES)
              names.delete(names.keys().next().value);
          }
        }
        return ips;
      });
    },
    ...innerPing && { ping: innerPing },
    close() {
      for (const abort of [...waiting])
        abort();
      inner.close?.();
    }
  };
}
