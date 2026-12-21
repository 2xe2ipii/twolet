function createFakeIo() {
  const roomMembers = new Map(); // code -> Set<socketId>
  const eventsBySocket = new Map(); // socketId -> Array<{ event, payload }>
  const sockets = new Map(); // socketId -> fakeSocket

  const record = (socketId, event, payload) => {
    if (!eventsBySocket.has(socketId)) eventsBySocket.set(socketId, []);
    eventsBySocket.get(socketId).push({ event, payload });
  };

  const makeSocket = (id) => {
    const sock = {
      id,
      join(code) {
        if (!roomMembers.has(code)) roomMembers.set(code, new Set());
        roomMembers.get(code).add(id);
      },
      leave(code) {
        roomMembers.get(code)?.delete(id);
      },
      emit(event, payload) {
        record(id, event, payload);
      },
    };
    sockets.set(id, sock);
    eventsBySocket.set(id, []);
    return sock;
  };

  const io = {
    sockets: { sockets },
    to(target) {
      return {
        emit(event, payload) {
          if (sockets.has(target)) {
            record(target, event, payload);
            return;
          }
          const members = roomMembers.get(target);
          if (!members) return;
          for (const sid of [...members]) {
            record(sid, event, payload);
          }
        },
      };
    },
  };

  return { io, makeSocket, eventsBySocket, roomMembers };
}

module.exports = { createFakeIo };
