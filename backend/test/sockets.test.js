import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createGameIntents } from '../src/sockets/gameIntents.js';
import { EVENTS, registerSockets } from '../src/sockets/registerSockets.js';
import { makeSampleService, sampleSetup } from './helpers.js';

/** A tiny stand-in for Socket.IO: sockets, rooms and what was sent where. */
function fakeIo() {
  const io = new EventEmitter();
  io.sent = [];
  io.to = (room) => ({ emit: (event, payload) => io.sent.push({ room, event, payload }) });
  io.connect = () => {
    const socket = new EventEmitter();
    socket.data = {};
    socket.rooms = [];
    socket.join = (room) => socket.rooms.push(room);
    // Fires an event and returns what the server passed to the acknowledgement.
    socket.call = (event, payload) => {
      let result;
      socket.emit(event, payload, (ack) => { result = ack; });
      return result;
    };
    io.emit('connection', socket);
    return socket;
  };
  return io;
}

async function setup() {
  const service = await makeSampleService();
  const io = fakeIo();
  const sockets = registerSockets(io, createGameIntents(service), service);
  const { sessionId } = service.create(sampleSetup);
  return { service, io, sockets, sessionId };
}

describe('game intents', () => {
  it('rejects malformed payloads and unknown sessions', async () => {
    const intents = createGameIntents(await makeSampleService());
    assert.equal(intents.join({}).error, 'invalid-request');
    assert.equal(intents.join({ sessionId: 'x', extra: 1 }).error, 'invalid-request');
    assert.equal(intents.join({ sessionId: 'nope' }).error, 'unknown-session');
    assert.equal(intents.start('nope').error, 'unknown-session');
  });

  it('answers a map review only for a solved stop, and only to the one who asked', async () => {
    const { io, service, sessionId } = await setup();
    const socket = io.connect();
    socket.call(EVENTS.JOIN, { sessionId });
    assert.equal(socket.call(EVENTS.REVIEW, { stopId: 'Bad Id' }).error, 'invalid-request');
    service.get(sessionId).start();
    const sentBefore = io.sent.length;
    const refused = socket.call(EVENTS.REVIEW, { stopId: service.stateOf(sessionId).stops[0].id });
    assert.equal(refused.error, 'not-allowed'); // not solved yet
    assert.equal(io.sent.length, sentBefore, 'a review is not pushed to the room');
  });

  it('turns engine refusals into failed results instead of crashing', async () => {
    const service = await makeSampleService();
    const intents = createGameIntents(service);
    const { sessionId } = service.create(sampleSetup);
    const result = intents.advance(sessionId); // still in the lobby
    assert.equal(result.ok, false);
    assert.equal(result.error, 'not-allowed');
  });
});

describe('socket wiring', () => {
  it('needs a join before any other event', async () => {
    const { io } = await setup();
    assert.equal(io.connect().call(EVENTS.START).error, 'not-allowed');
  });

  it('plays a game through the events and pushes every change to the room', async () => {
    const { io, sessionId } = await setup();
    const socket = io.connect();
    assert.equal(socket.call(EVENTS.JOIN, { sessionId }).ok, true);
    assert.deepEqual(socket.rooms, [sessionId]);

    assert.equal(socket.call(EVENTS.START).state.phase, 'intro');
    socket.call(EVENTS.ADVANCE); // arrival
    const puzzle = socket.call(EVENTS.ADVANCE); // first puzzle
    assert.equal(puzzle.state.phase, 'puzzle');
    assert.ok(!JSON.stringify(puzzle).includes('correctOptionId'));

    assert.equal(socket.call(EVENTS.ANSWER, { answer: 'b' }).correct, false);
    assert.equal(socket.call(EVENTS.ANSWER, { answer: 'a' }).correct, true);
    assert.equal(socket.call(EVENTS.HINT).ok, true);

    const pushes = io.sent.filter((message) => message.event === EVENTS.STATE);
    assert.ok(pushes.length >= 5);
    assert.ok(pushes.every((message) => message.room === sessionId));
  });

  it('answers a bad payload with an error and pushes nothing', async () => {
    const { io, sessionId } = await setup();
    const socket = io.connect();
    socket.call(EVENTS.JOIN, { sessionId });
    const before = io.sent.length;
    assert.equal(socket.call(EVENTS.ANSWER, {}).error, 'invalid-request');
    assert.equal(io.sent.length, before);
  });

  it('works without an acknowledgement callback', async () => {
    const { io, sessionId } = await setup();
    const socket = io.connect();
    socket.emit(EVENTS.JOIN, { sessionId });
    socket.emit(EVENTS.START);
    assert.equal(io.sent.at(-1).payload.phase, 'intro');
  });

  it('pushLiveStates() sends the countdown only for games in progress', async () => {
    const { io, sockets, service, sessionId } = await setup();
    sockets.pushLiveStates();
    assert.equal(io.sent.length, 0); // lobby: nothing to push
    service.get(sessionId).start();
    sockets.pushLiveStates();
    assert.equal(io.sent.length, 1);
    assert.equal(io.sent[0].payload.sessionId, sessionId);
  });
});
