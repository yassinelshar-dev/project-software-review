// Isolated HTTP tests: no AppModule, environment files, database, worker or live credentials.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { Test } from '@nestjs/testing';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Types } from 'mongoose';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AirlinesController } from '../dist/airlines/airlines.controller.js';
import { AirlinesService } from '../dist/airlines/airlines.service.js';
import { FlightsController } from '../dist/flights/flights.controller.js';
import { FlightsService } from '../dist/flights/flights.service.js';
import { ModeratorAssignmentsService } from '../dist/users/moderator-assignments.service.js';
import { AuthGuard } from '../dist/auth/guards/auth.guard.js';
import { RolesGuard } from '../dist/common/guards/roles.guard.js';
import { createValidationPipe } from '../dist/common/pipes/validation.pipe.js';
import { AllExceptionsFilter } from '../dist/common/filters/all-exceptions.filter.js';
import { ManagedFlightsQueryDto } from '../dist/flights/dto/managed-flight.dto.js';

const id = (n) => new Types.ObjectId(n.toString(16).padStart(24, '0'));
const A = id(1),
  B = id(2),
  M = id(3),
  N = id(4),
  SESSION = id(5);
const future = new Date('2099-12-01T08:00:00Z');
const past = new Date('2000-01-01T08:00:00Z');
const baseAirline = {
  _id: A,
  name: 'Synthetic Air',
  code: 'SA',
  logoUrl: null,
  currency: 'EGP',
  status: 'active',
  seedKey: 'private-fixture',
  __v: 8,
};
const airport = (code, zone) => ({
  _id: code,
  iataCode: code,
  name: `Synthetic ${code}`,
  cityId: code.toLowerCase(),
  countryCode: 'XX',
  timeZone: zone,
  seedKey: 'hidden',
});
let state, app, http, airlines, flights, calls, swagger;

// Small query double implements the database operations the read services depend on.
// Recording queries independently verifies ownership, projection, ordering and bounded reads.
function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some((part) => matches(row, part));
    if (
      value &&
      typeof value === 'object' &&
      !(value instanceof Types.ObjectId) &&
      !(value instanceof Date)
    ) {
      if ('$in' in value)
        return value.$in.some((item) => String(item) === String(row[key]));
      if ('$gt' in value) return row[key] > value.$gt;
      if ('$lte' in value) return row[key] <= value.$lte;
    }
    return String(row[key]) === String(value);
  });
}
function query(result, record = {}) {
  const chain = {
    select(value) {
      record.projection = value;
      return chain;
    },
    sort(value) {
      record.sort = value;
      return chain;
    },
    skip(value) {
      record.skip = value;
      return chain;
    },
    limit(value) {
      record.limit = value;
      return chain;
    },
    lean() {
      return chain;
    },
    async exec() {
      let rows = result();
      if (!Array.isArray(rows)) return rows;
      rows = [...rows];
      if (record.sort)
        rows.sort((a, b) => {
          for (const [key, direction] of Object.entries(record.sort)) {
            const left =
              a[key] instanceof Types.ObjectId ? String(a[key]) : a[key];
            const right =
              b[key] instanceof Types.ObjectId ? String(b[key]) : b[key];
            if (left < right) return -direction;
            if (left > right) return direction;
          }
          return 0;
        });
      return rows.slice(
        record.skip ?? 0,
        record.limit === undefined
          ? undefined
          : (record.skip ?? 0) + record.limit,
      );
    },
  };
  return chain;
}
function model(collection) {
  return {
    find(filter, projection) {
      const record = { collection, operation: 'find', filter, projection };
      calls.push(record);
      return query(
        () => state[collection].filter((row) => matches(row, filter)),
        record,
      );
    },
    findById(value) {
      calls.push({ collection, operation: 'findById', value });
      return query(
        () =>
          state[collection].find((row) => String(row._id) === String(value)) ??
          null,
      );
    },
    findOne(filter) {
      calls.push({ collection, operation: 'findOne', filter });
      return query(
        () => state[collection].find((row) => matches(row, filter)) ?? null,
      );
    },
    exists(filter) {
      calls.push({ collection, operation: 'exists', filter });
      return Promise.resolve(
        state[collection].some((row) => matches(row, filter))
          ? { _id: A }
          : null,
      );
    },
    countDocuments(filter) {
      calls.push({ collection, operation: 'count', filter });
      return query(
        () => state[collection].filter((row) => matches(row, filter)).length,
      );
    },
  };
}
const get = (path, token = 'synthetic') => {
  const req = request(http).get(`/api${path}`);
  return token ? req.set('Cookie', `access_token=${token}`) : req;
};
const flight = (n, changes = {}) => ({
  _id: id(100 + n),
  airlineId: A,
  flightNumber: `SA${n}`,
  departureAirport: 'CAI',
  arrivalAirport: 'DXB',
  departureTime: future,
  arrivalTime: new Date(+future + 7200000),
  departureDate: '2099-12-01',
  status: 'Scheduled',
  bookingCount: 77,
  inventoryRevision: 9,
  passengerNames: ['NEVER RETURN'],
  ...changes,
});

before(async () => {
  const assignments = new ModeratorAssignmentsService(model('assignments'));
  airlines = new AirlinesService(
    model('airlines'),
    model('policies'),
    assignments,
    {
      resolve() {
        throw new Error('read must not upload');
      },
    },
  );
  flights = new FlightsService(
    model('flights'),
    model('cabins'),
    model('airlines'),
    {},
    {},
    airlines,
    assignments,
    {},
    {},
    model('airports'),
  );
  // Lifecycle is intentionally disabled only on this instance: never start the global status worker.
  flights.onModuleInit = () => {};
  const sessions = {
    findActive: async () =>
      state.session ? { _id: SESSION, userId: state.sessionOwner ?? M } : null,
    touch: async () => {},
    revokeAllForUser: async () => {},
  };
  const auth = {
    verifyAccessToken: async (token) => {
      if (token !== 'synthetic') throw new Error('invalid synthetic token');
      return {
        sub: String(M),
        sid: String(SESSION),
        role: 'admin',
        airlineId: String(B),
      };
    },
  };
  const module = await Test.createTestingModule({
    controllers: [AirlinesController, FlightsController],
    providers: [
      { provide: AirlinesService, useValue: airlines },
      { provide: FlightsService, useValue: flights },
      {
        provide: APP_GUARD,
        inject: [Reflector],
        useFactory: (reflector) =>
          new AuthGuard(reflector, auth, sessions, model('users')),
      },
      { provide: APP_GUARD, useClass: RolesGuard },
    ],
  }).compile();
  app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  http = app.getHttpServer();
  swagger = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().addCookieAuth().build(),
  );
});
after(async () => {
  await app?.close();
});
beforeEach(() => {
  calls = [];
  state = {
    session: true,
    users: [
      {
        _id: M,
        name: 'Synthetic moderator',
        email: 'moderator@example.invalid',
        role: 'airline_moderator',
        status: 'active',
        mustChangePassword: false,
      },
    ],
    assignments: [{ moderatorId: M, providerType: 'airline', providerId: A }],
    airlines: [
      { ...baseAirline },
      { ...baseAirline, _id: B, name: 'Other airline' },
    ],
    policies: [
      {
        airlineId: A,
        extraBagPrice: 250,
        maxExtraBags: 2,
        cancellationTiers: [
          { daysBefore: 7, refundPercentage: 80, internal: 'hidden' },
        ],
        internal: 'hidden',
      },
    ],
    flights: [flight(1), flight(2, { airlineId: B })],
    cabins: [],
    airports: [airport('CAI', 'Africa/Cairo'), airport('DXB', 'Asia/Dubai')],
  };
});

for (const path of ['/airlines/mine', '/flights/mine']) {
  test(`${path}: authentication, live account role/status and session restrictions`, async () => {
    for (const [token, code] of [
      [null, 'AUTH_REQUIRED'],
      ['invalid', 'AUTH_REQUIRED'],
    ]) {
      assert.equal((await get(path, token).expect(401)).body.code, code);
    }
    for (const role of ['user', 'hotel_moderator', 'admin']) {
      state.users[0].role = role;
      assert.equal(
        (await get(path).expect(403)).body.code,
        'INSUFFICIENT_ROLE',
      );
    }
    state.users[0].role = 'airline_moderator';
    for (const [status, code] of [
      ['suspended', 'ACCOUNT_SUSPENDED'],
      ['deactivated', 'ACCOUNT_DEACTIVATED'],
    ]) {
      state.users[0].status = status;
      assert.equal((await get(path).expect(403)).body.code, code);
    }
    state.users[0].status = 'active';
    state.users[0].mustChangePassword = true;
    assert.equal(
      (await get(path).expect(403)).body.code,
      'PASSWORD_CHANGE_REQUIRED',
    );
    state.users[0].mustChangePassword = false;
    state.session = false;
    assert.equal((await get(path).expect(401)).body.code, 'SESSION_EXPIRED');
    state.session = true;
    state.sessionOwner = N;
    assert.equal((await get(path).expect(401)).body.code, 'SESSION_EXPIRED');
    state.sessionOwner = M;
    state.users = [];
    assert.equal(
      (await get(path).expect(403)).body.code,
      'ACCOUNT_DEACTIVATED',
    );
    assert.equal(
      calls.some(
        (c) => c.collection === 'flights' || c.collection === 'airlines',
      ),
      false,
    );
  });
  test(`${path}: missing, wrong-type, invalid and deleted assignments fail closed`, async () => {
    state.assignments = [];
    assert.equal(
      (await get(path).expect(403)).body.code,
      'NOT_ASSIGNED_PROVIDER',
    );
    state.assignments = [
      { moderatorId: M, providerType: 'hotel', providerId: A },
    ];
    assert.equal(
      (await get(path).expect(403)).body.code,
      'NOT_ASSIGNED_PROVIDER',
    );
    state.assignments[0].providerType = 'airline';
    state.assignments[0].providerId = 'invalid';
    assert.equal((await get(path).expect(400)).body.code, 'INVALID_ID');
    state.assignments[0].providerId = A;
    state.airlines = [];
    const response = (await get(path).expect(404)).body;
    assert.equal(response.code, 'NOT_FOUND');
    assert.equal(response.path, `/api${path}`);
    assert.ok(response.timestamp);
  });
  test(`${path}: deactivated provider remains readable by active assigned moderator (ACC-15)`, async () => {
    state.airlines[0].status = 'deactivated';
    await get(path).expect(200);
  });
  test(`${path}: assignment is reread, stale JWT provider claims cannot select an airline`, async () => {
    const first = (await get(path).expect(200)).body;
    assert.equal(
      path.includes('flights') ? first.items[0].airlineId : first._id,
      String(A),
    );
    state.assignments[0].providerId = B;
    const second = (await get(path).expect(200)).body;
    assert.equal(
      path.includes('flights') ? second.items[0].airlineId : second._id,
      String(B),
    );
  });
}

test('airline profile and policies are explicit, scoped and read-only', async () => {
  const before = structuredClone(state);
  const body = (await get('/airlines/mine').expect(200)).body;
  assert.deepEqual(Object.keys(body).sort(), [
    '_id',
    'code',
    'currency',
    'logoUrl',
    'name',
    'policy',
    'status',
  ]);
  assert.equal(body._id, String(A));
  assert.deepEqual(body.policy, {
    airlineId: String(A),
    extraBagPrice: 250,
    maxExtraBags: 2,
    cancellationTiers: [{ daysBefore: 7, refundPercentage: 80 }],
  });
  assert.deepEqual(structuredClone(state), before);
  assert.equal(
    calls.find((c) => c.collection === 'policies').filter.airlineId,
    String(A),
  );
  const spoof = (await get(`/airlines/mine?airlineId=${B}`).expect(200)).body;
  assert.equal(spoof._id, String(A)); // No query contract on this endpoint; unknown input has no effect.
});
test('missing policies are null; existing partial/empty policy values are preserved', async () => {
  state.policies = [];
  assert.equal((await get('/airlines/mine').expect(200)).body.policy, null);
  state.policies = [
    {
      airlineId: A,
      extraBagPrice: null,
      maxExtraBags: 0,
      cancellationTiers: [],
    },
  ];
  assert.deepEqual((await get('/airlines/mine').expect(200)).body.policy, {
    airlineId: String(A),
    extraBagPrice: null,
    maxExtraBags: 0,
    cancellationTiers: [],
  });
});
test('flights: database pagination, stable tie-breaker, scoped totals and subsequent/empty pages', async () => {
  state.flights = Array.from({ length: 23 }, (_, i) => flight(23 - i));
  state.flights.push(flight(99, { airlineId: B }));
  const first = (await get('/flights/mine').expect(200)).body;
  assert.equal(first.items.length, 10);
  assert.deepEqual(first.meta, {
    page: 1,
    pageSize: 10,
    totalItems: 23,
    totalPages: 3,
  });
  assert.deepEqual(
    first.items.map((f) => f._id),
    Array.from({ length: 10 }, (_, i) => String(id(101 + i))),
  );
  const find = calls.find(
    (c) => c.collection === 'flights' && c.operation === 'find',
  );
  const count = calls.find(
    (c) => c.collection === 'flights' && c.operation === 'count',
  );
  assert.equal(String(find.filter.airlineId), String(A));
  assert.deepEqual(count.filter, find.filter);
  assert.deepEqual(find.sort, { departureTime: -1, _id: 1 });
  assert.equal(find.skip, 0);
  assert.equal(find.limit, 10);
  assert.ok(find.projection); // Explicit database projection in addition to response serialization.
  const second = (await get('/flights/mine?page=2').expect(200)).body;
  assert.equal(second.items.length, 10);
  assert.equal(second.items[0]._id, String(id(111)));
  assert.equal(second.meta.page, 2);
  const third = (await get('/flights/mine?page=3').expect(200)).body;
  assert.equal(third.items.length, 3);
  const empty = (await get('/flights/mine?page=4').expect(200)).body;
  assert.deepEqual(empty.items, []);
  assert.equal(empty.meta.totalItems, 23);
  state.flights = [flight(99, { airlineId: B })];
  calls = [];
  assert.deepEqual((await get('/flights/mine').expect(200)).body, {
    items: [],
    meta: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 },
  });
  assert.equal(
    calls.some((c) => ['cabins', 'airports'].includes(c.collection)),
    false,
  );
});
test('all statuses include expired Scheduled as effective Departed without writes; filters and totals agree', async () => {
  state.flights = [
    flight(1),
    flight(2, { status: 'Cancelled', departureTime: past }),
    flight(3, { status: 'Departed', departureTime: past }),
    flight(4, { departureTime: past }),
    flight(5, { airlineId: B, status: 'Departed' }),
  ];
  const snapshot = structuredClone(state);
  const body = (await get('/flights/mine').expect(200)).body;
  assert.deepEqual(
    body.items.map((f) => f.status),
    ['Scheduled', 'Cancelled', 'Departed', 'Departed'],
  );
  for (const [status, count] of [
    ['Scheduled', 1],
    ['Cancelled', 1],
    ['Departed', 2],
  ]) {
    const result = (await get(`/flights/mine?status=${status}`).expect(200))
      .body;
    assert.equal(result.meta.totalItems, count);
    assert.ok(
      result.items.every(
        (f) => f.status === status && f.airlineId === String(A),
      ),
    );
  }
  assert.deepEqual(structuredClone(state), snapshot);
});
test('flights: status/page validation and spoofed ownership filters are rejected', async () => {
  for (const query of [
    'status=scheduled',
    'status=Unknown',
    'status=',
    'page=0',
    'page=-1',
    'page=1.5',
    'page=abc',
    'page=',
    'page=Infinity',
    'page=9007199254740991',
    'page=1&page=2',
    `airlineId=${B}`,
    'pageSize=100',
  ]) {
    assert.equal(
      (await get(`/flights/mine?${query}`).expect(400)).body.code,
      'VALIDATION_FAILED',
      query,
    );
  }
  assert.equal(
    calls.some((c) => c.collection === 'flights'),
    false,
  );
});
test('flights: batched cabins/airports, exact fare and inventory, local times, missing relations and safe payload', async () => {
  state.flights.push(flight(3, { departureAirport: 'XXX' }));
  state.cabins = [
    {
      _id: id(201),
      flightId: id(101),
      cabinClass: 'Economy',
      seatCount: 10,
      bookedSeats: 3,
      heldSeats: 2,
      price: 1234.56,
      freeBaggage: 1,
      maxBagWeightKg: 23,
      paymentDetails: 'NEVER RETURN',
    },
    {
      _id: id(202),
      flightId: id(101),
      cabinClass: 'Business',
      seatCount: 2,
      bookedSeats: 2,
      heldSeats: 1,
      price: 2000,
      freeBaggage: 2,
      maxBagWeightKg: 32,
    },
    {
      _id: id(203),
      flightId: id(102),
      cabinClass: 'First',
      seatCount: 99,
      bookedSeats: 0,
      heldSeats: 0,
      price: 1,
    },
  ];
  const body = (await get('/flights/mine').expect(200)).body;
  assert.equal(body.items.length, 2);
  const first = body.items[0],
    missing = body.items[1];
  assert.equal(first.departureLocal, '2099-12-01T10:00:00');
  assert.equal(first.arrivalLocal, '2099-12-01T14:00:00');
  assert.equal(first.departureTime, future.toISOString());
  assert.equal(first.origin.timeZone, 'Africa/Cairo');
  assert.equal(first.destination.iataCode, 'DXB');
  assert.equal(first.currency, 'EGP');
  assert.equal(first.cabins[0].price, 1234.56);
  assert.equal(first.cabins[0].bookedSeats, 3);
  assert.equal(first.cabins[0].heldSeats, 2);
  assert.deepEqual(
    first.cabins.map((c) => c.seatsRemaining),
    [5, 0],
  );
  assert.equal(missing.departureAirport, 'XXX');
  assert.equal(missing.origin, null);
  assert.equal(missing.departureLocal, null);
  assert.deepEqual(missing.cabins, []);
  assert.equal(
    calls.filter((c) => c.collection === 'cabins' && c.operation === 'find')
      .length,
    1,
  );
  assert.equal(
    calls.filter((c) => c.collection === 'airports' && c.operation === 'find')
      .length,
    1,
  );
  assert.deepEqual(
    calls
      .find((c) => c.collection === 'cabins')
      .filter.flightId.$in.map(String),
    [String(id(101)), String(id(103))],
  );
  const payload = JSON.stringify(body);
  for (const secret of [
    'NEVER RETURN',
    'bookingCount',
    'inventoryRevision',
    'seedKey',
    'paymentDetails',
    'passengerNames',
    'Other airline',
  ])
    assert.equal(payload.includes(secret), false, secret);
});
test('FLT-30 boundary: departure equal to captured now is Departed, Cancelled is preserved', async () => {
  const RealDate = globalThis.Date;
  const fixed = +new RealDate('2026-12-05T12:00:00Z');
  try {
    globalThis.Date = class extends RealDate {
      constructor(...args) {
        super(...(args.length ? args : [fixed]));
      }
      static now() {
        return fixed;
      }
    };
    state.flights = [
      flight(1, { departureTime: new Date(fixed) }),
      flight(2, { departureTime: new Date(fixed), status: 'Cancelled' }),
    ];
    const result = await flights.mine(new ManagedFlightsQueryDto(), {
      id: String(M),
      role: 'airline_moderator',
    });
    assert.deepEqual(
      result.items.map((f) => f.status),
      ['Departed', 'Cancelled'],
    );
  } finally {
    globalThis.Date = RealDate;
  }
});
test('static route regressions: mine, public search, and public :id handlers remain distinct', async () => {
  // Stub only public service methods; real mine, controllers, routing and guards remain active.
  const original = {
    get: airlines.get,
    search: flights.search,
    details: flights.details,
  };
  try {
    flights.search = async (query) => ({
      publicSearch: query.departureAirport,
    });
    flights.details = async (value) => ({ publicFlight: value });
    airlines.get = async (value) =>
      String(value) === String(A)
        ? state.airlines[0]
        : { publicAirline: value };
    await get('/airlines/mine', null).expect(401);
    await get('/flights/mine', null).expect(401);
    await get('/airlines/mine').expect(200);
    await get('/flights/mine').expect(200);
    assert.deepEqual(
      (
        await get(
          '/flights/search?departureAirport=CAI&arrivalAirport=DXB&departureDate=2099-12-01',
          null,
        ).expect(200)
      ).body,
      { publicSearch: 'CAI' },
    );
    assert.deepEqual((await get(`/flights/${B}`, null).expect(200)).body, {
      publicFlight: String(B),
    });
    assert.deepEqual((await get(`/airlines/${B}`, null).expect(200)).body, {
      publicAirline: String(B),
    });
    await get('/flights/invalid', null).expect(400);
    await get('/airlines/invalid', null).expect(400);
  } finally {
    Object.assign(airlines, { get: original.get });
    Object.assign(flights, {
      search: original.search,
      details: original.details,
    });
  }
});
test('Swagger documents protected static routes and the paginated management contract', () => {
  for (const path of ['/api/airlines/mine', '/api/flights/mine']) {
    assert.ok(swagger.paths[path].get.security);
    assert.ok(swagger.paths[path].get.responses['403']);
  }
  const list = swagger.paths['/api/flights/mine'].get;
  assert.deepEqual(list.parameters.map((p) => p.name).sort(), [
    'page',
    'status',
  ]);
  assert.ok(
    list.responses['200'].content['application/json'].schema.properties.meta,
  );
  assert.ok(
    swagger.components.schemas.ManagedFlightResponseDto.properties.cabins,
  );
});
