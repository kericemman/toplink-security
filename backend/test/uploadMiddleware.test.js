const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const test = require("node:test");
const { documentUpload } = require("../src/middlewares/uploadMiddleware");

const parseForm = async (form) => {
  const request = new Request("http://localhost/upload", {
    method: "POST",
    body: form,
  });
  const req = Readable.fromWeb(request.body);
  req.headers = Object.fromEntries(request.headers.entries());
  const res = { statusCode: 200 };

  const error = await new Promise((resolve) => {
    documentUpload(req, res, resolve);
  });

  return { error, file: req.file, statusCode: res.statusCode };
};

test("document upload accepts a single PDF multipart part", async () => {
  const form = new FormData();
  form.append(
    "file",
    new Blob(["sample PDF contents"], { type: "application/pdf" }),
    "sample.pdf"
  );

  const result = await parseForm(form);

  assert.equal(result.statusCode, 200);
  assert.equal(result.error, undefined);
  assert.deepEqual({
    name: result.file.originalname,
    type: result.file.mimetype,
    size: result.file.buffer.length,
  }, {
    name: "sample.pdf",
    type: "application/pdf",
    size: 19,
  });
});

test("document upload rejects unexpected multipart fields", async () => {
  const form = new FormData();
  form.append(
    "file",
    new Blob(["sample PDF contents"], { type: "application/pdf" }),
    "sample.pdf"
  );
  form.append("unexpected", "value");

  const result = await parseForm(form);

  assert.equal(result.statusCode, 400);
  assert.equal(result.error.message, "Unexpected multipart fields");
});
