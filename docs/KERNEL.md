# Supervisor interface

The trusted bus calls `berk_call(memory, words, op, caller, a, b, c)`. The first two parameters are a slice in the supervisor's own Wasm memory, allocated once. All operands are unsigned 32-bit words. Zero is a failed call or an empty result. The bus supplies caller from its endpoint. A program cannot choose it. The bus reserves PID 1 for the supervisor. Local Blood executables have no bus endpoint of their own. They run inside the CLI worker. Cross-origin frames have no process port.

## Process table

An arena of 784 words has a 16-word header followed by 32 slots of 24 words each. PID 1 is reserved for the supervisor and its index is 1. Other lifetime IDs start at 32. Each new ID is at least the next unused candidate and at most 0x7fffffff. Allocation skips occupied slots and stops permanently at exhaustion. A dead PID never becomes current again in the running instance.

Each boot creates a fresh epoch scoped to one document. The host explicitly terminates a window’s worker on close. Document destruction and the back/forward cache belong to the host browser. Two documents can have the same numeric PID in separate arenas. Session recovery passes only display metadata to new processes.

| Offset | Header | Slot |
| --- | --- | --- |
| 0 | version 0x424b0001 | lifetime PID or zero |
| 1 | next candidate | program kind |
| 2 | live count | permission mask |
| 3 | scheduler cursor | state 1 ready, 2 paused |
| 4 | outstanding page grants | queue head |
| 5 | dispatch count | queue length |
| 6 | | reserved pages |
| 7 | | dispatch count |
| 8–23 | | 16 FIFO message handles |

Page grants account for the working buffers provided through the bus. The quota is 1,024 pages total and 256 per process, in 64 KiB pages. Private Wasm heaps, JavaScript, graphics and embedded documents use additional host memory. The host determines CPU time. The kernel rotates ready queues and the host submits one work item per dispatch. Paused workers retain queued messages. Termination frees the slot, queue, grants and any host handles owned by it.

## Calls and upper bounds

| Op | Function | Parameters |
| --- | --- | --- |
| 0 | Boot | Only on a zero-initialized arena |
| 1 | Spawn | Supervisor only. Program kind, requested mask, initial pages |
| 2 | Exit | PID to close, self or supervisor, except PID 1 |
| 3 | State | PID and new state. Supervisor only, non-root PID |
| 4 | Authorize | Required nonzero bit mask, a subset of caller's grants |
| 5 | Send | Live PID, nonzero handle. Senders require IPC |
| 6 | Dispatch | Supervisor only. Next ready PID with mail, or zero |
| 7 | Receive | Take oldest handle from caller's mailbox if ready |
| 8 | Resize | Non-supervisor caller’s page reservation, 1–256, subject to system quota |
| 9 | Inspect | Target PID and slot field 0–7, self or supervisor |
| 10 | List | Slot index to PID, supervisor only |
| 11 | Meter | Header index 2–5, supervisor only |

Caps are IPC 1, public read 2, personal read 4, personal write 8, window 16, network 32, launch 64, administer 128. Each application is constrained to the intersection of requested and approved masks. Only PID 1 owns administer. Kinds 1–8 are Welcome 83, Library 83, Browser 115, Player 51, Terminal 95, Files 95, Notes 31 and Monitor 19. A request for an unknown program fails. Workers receive only explicit commands. The user-facing terminal and monitor ask the trusted shell to show an inventory or to end an app, so process-control actions are mediated by the shell.

The remaining kinds are child processes. The [host manifest](../public/system/machine.js) records their owners and initial page reservations. Tools 10–16 have mask 19 for IPC, public read and the window port. Their owners supply personal data. Switchblade belongs to the desktop. Its additional personal read grant allows a directory listing. The launcher accepts no request to open file contents, write, launch programs or access the network. The desktop handles the selected action.

| Kind | Program | Initial pages | Mask |
| --- | --- | ---: | ---: |
| 9 | Blood Browser page | 25 | 51 |
| 10 | bsqlite | 129 | 19 |
| 11 | VT | 4 | 19 |
| 12 | bjq | 8 | 19 |
| 13 | bgrep | 4 | 19 |
| 14 | bmd | 16 | 19 |
| 15 | Blood CLI | 8 | 19 |
| 16 | Vim | 8 | 19 |
| 17 | Switchblade | 4 | 23 |

The [compiled checkpoint](checkpoints/compiled-dispatch.md) compares dispatch and effects with a separate specification. The [host contract](ABI.md) covers application routing, file revisions and worker lifetimes outside the proof.
