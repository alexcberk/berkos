// SPDX-License-Identifier: MIT
// Copyright (C) 2026 Pooya Parsa <pooya@pi0.io>
import net from "node:net";
import dgram from "node:dgram";
import dns from "node:dns";
import {UDP_QUEUE} from "../../public/guest/live/queue.mjs";
const CONNECT_TIMEOUT_MS = 20000;
export function directBackend() {
  const sockets = new Set;
  const udps = new Set;
  return {
    connect({ host, port }, ev) {
      const s = net.connect({ host, port, allowHalfOpen: true, noDelay: true });
      sockets.add(s);
      let closed = false;
      const timer = setTimeout(() => s.destroy(new Error("connect timeout")), CONNECT_TIMEOUT_MS);
      s.on("connect", () => {
        clearTimeout(timer);
        ev.onConnect();
      });
      s.on("data", (b) => ev.onData(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)));
      s.on("end", () => ev.onEnd());
      s.on("drain", () => ev.onDrain());
      s.on("error", () => {});
      s.on("close", () => {
        clearTimeout(timer);
        sockets.delete(s);
        if (closed)
          return;
        closed = true;
        ev.onClose(s.errored ?? null);
      });
      return {
        write: (u8) => {
          s.write(u8);
        },
        end: () => {
          s.end();
        },
        destroy: () => {
          closed = true;
          s.destroy();
        },
        pause: () => {
          s.pause();
        },
        resume: () => {
          s.resume();
        },
        get buffered() {
          return s.writableLength;
        }
      };
    },
    udp({ host, port }, ev) {
      const s = dgram.createSocket("udp4");
      let closed = false, ready = false;
      const queue = [];
      const drop = () => {
        if (closed)
          return;
        closed = true;
        udps.delete(drop);
        try {
          s.close();
        } catch {}
      };
      const fail = (err) => {
        if (closed)
          return;
        drop();
        ev.onClose(err);
      };
      const send = (d) => {
        try {
          s.send(d);
        } catch (e) {
          fail(e);
        }
      };
      udps.add(drop);
      s.on("message", (b) => {
        if (!closed)
          ev.onMessage(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      });
      s.on("error", fail);
      try {
        s.connect(port, host, (err) => {
          if (err)
            return fail(err);
          ready = true;
          for (const d of queue.splice(0))
            if (!closed)
              send(d);
        });
      } catch (e) {
        fail(e);
      }
      return {
        send(data) {
          if (closed)
            return;
          if (ready)
            send(data);
          else if (queue.length < UDP_QUEUE)
            queue.push(data);
        },
        close: drop
      };
    },
    lookup(name) {
      return new Promise((resolve, reject) => {
        dns.lookup(name, { family: 4, all: true }, (err, addrs) => {
          if (err)
            reject(err);
          else
            resolve(addrs.map((a) => a.address));
        });
      });
    },
    close() {
      for (const s of sockets)
        s.destroy();
      sockets.clear();
      for (const drop of [...udps])
        drop();
    }
  };
}
