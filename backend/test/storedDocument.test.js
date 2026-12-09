const assert = require("node:assert/strict");
const { mock, test } = require("node:test");
const StoredDocument = require("../src/models/StoredDocument");
const { uploadDocument, getStoredDocument } = require("../src/controllers/uploadController");

const createResponse = () => {
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });

  return {
    statusCode: 200,
    headers: {},
    done,
    status(code) {
      this.statusCode = code;
      return this;
    },
    set(headers) {
      Object.assign(this.headers, headers);
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    removeHeader(name) {
      delete this.headers[name];
    },
    json(body) {
      this.body = body;
      finish();
      return this;
    },
    end(body) {
      this.body = body;
      finish();
      return this;
    },
  };
};

const invoke = async (handler, req, res) => {
  const failed = new Promise((resolve, reject) => {
    handler(req, res, (error) => error ? reject(error) : resolve());
  });
  await Promise.race([res.done, failed]);
};

test("PDF uploads are stored in MongoDB and return a same-origin reader URL", async (t) => {
  const id = "665af8cddcde1e42a6431201";
  const create = mock.method(StoredDocument, "create", async (record) => ({
    ...record,
    _id: id,
  }));
  t.after(() => create.mock.restore());

  const res = createResponse();
  await invoke(uploadDocument, {
    file: {
      buffer: Buffer.from("%PDF-test"),
      mimetype: "application/pdf",
      originalname: "briefing.pdf",
    },
  }, res);

  assert.equal(create.mock.callCount(), 1);
  assert.equal(create.mock.calls[0].arguments[0].data.toString(), "%PDF-test");
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.data.url, `/api/uploads/documents/${id}`);
  assert.equal(res.body.data.resourceType, "mongodb");
});

test("stored PDF route supports byte ranges for browser readers", async (t) => {
  const content = Buffer.from("%PDF-example-content");
  const originalClientUrl = process.env.CLIENT_URL;
  process.env.CLIENT_URL = "http://localhost:5173,https://toplinksecurity.co.ke";
  const find = mock.method(StoredDocument, "findById", async () => ({
    data: content,
    originalName: "briefing.pdf",
  }));
  t.after(() => {
    find.mock.restore();
    if (originalClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = originalClientUrl;
  });

  const res = createResponse();
  await invoke(getStoredDocument, {
    params: { id: "665af8cddcde1e42a6431201" },
    headers: { range: "bytes=0-4" },
    query: {},
  }, res);

  assert.equal(res.statusCode, 206);
  assert.equal(res.headers["Content-Type"], "application/pdf");
  assert.equal(res.headers["Content-Range"], `bytes 0-4/${content.length}`);
  assert.match(res.headers["Content-Security-Policy"], /frame-ancestors 'self' http:\/\/localhost:5173/);
  assert.equal(res.headers["Cross-Origin-Resource-Policy"], "cross-origin");
  assert.equal(res.headers["X-Frame-Options"], undefined);
  assert.match(res.headers["Content-Disposition"], /^inline;/);
  assert.equal(res.body.toString(), "%PDF-");
});

test("stored PDF download query sends an attachment for offline reading", async (t) => {
  const find = mock.method(StoredDocument, "findById", async () => ({
    data: Buffer.from("%PDF-offline"),
    originalName: "briefing.pdf",
  }));
  t.after(() => find.mock.restore());

  const res = createResponse();
  await invoke(getStoredDocument, {
    params: { id: "665af8cddcde1e42a6431201" },
    headers: {},
    query: { download: "1" },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.match(res.headers["Content-Disposition"], /^attachment;/);
});
