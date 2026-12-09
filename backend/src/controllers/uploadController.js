const asyncHandler = require("../utils/asyncHandler");
const apiResponse = require("../utils/apiResponse");
const {
  uploadToCloudinary,
  deleteFromCloudinary,
} = require("../services/cloudinaryService");
const StoredDocument = require("../models/StoredDocument");
const mongoose = require("mongoose");

exports.uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.statusCode = 400;
    throw new Error("No file uploaded");
  }

  const result = await uploadToCloudinary(
    req.file.buffer,
    "toplink-security/images",
    "image"
  );

  return apiResponse(res, 201, "Image uploaded successfully", {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: result.resource_type,
  });
});

exports.uploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.statusCode = 400;
    throw new Error("No file uploaded");
  }

  const rawTypes = [
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ];

  const isPdf = req.file.mimetype === "application/pdf";
  if (isPdf) {
    const document = await StoredDocument.create({
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      data: req.file.buffer,
      size: req.file.buffer.length,
    });

    return apiResponse(res, 201, "Document uploaded successfully", {
      url: `/api/uploads/documents/${document._id}`,
      publicId: document._id.toString(),
      resourceType: "mongodb",
      format: "pdf",
      originalName: document.originalName,
      mimeType: document.mimeType,
    });
  }

  const isRawFile = rawTypes.includes(req.file.mimetype);

  const result = await uploadToCloudinary(
    req.file.buffer,
    "toplink-security/documents",
    isPdf ? "image" : isRawFile ? "raw" : "auto"
  );

  return apiResponse(res, 201, "Document uploaded successfully", {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: result.resource_type,
    format: result.format,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
  });
});

exports.getStoredDocument = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: "Document not found" });
  }

  const document = await StoredDocument.findById(req.params.id);
  if (!document) {
    return res.status(404).json({ success: false, message: "Document not found" });
  }

  const data = Buffer.from(document.data);
  const size = data.length;
  const range = req.headers.range;
  let start = 0;
  let end = size - 1;
  let statusCode = 200;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) {
      res.setHeader("Content-Range", `bytes */${size}`);
      return res.status(416).end();
    }

    if (match[1]) {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    } else {
      const suffixLength = Number(match[2]);
      start = Math.max(size - suffixLength, 0);
    }

    if (start >= size || start > end) {
      res.setHeader("Content-Range", `bytes */${size}`);
      return res.status(416).end();
    }

    statusCode = 206;
    res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  }

  const safeFilename = encodeURIComponent(document.originalName || "document.pdf");
  const disposition = req.query.download === "1" ? "attachment" : "inline";
  const allowedFrameOrigins = (process.env.CLIENT_URL || "")
    .split(",")
    .map((origin) => {
      try {
        return new URL(origin.trim()).origin;
      } catch {
        return "";
      }
    })
    .filter(Boolean);

  res.set({
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=3600",
    "Content-Disposition": `${disposition}; filename="document.pdf"; filename*=UTF-8''${safeFilename}`,
    "Content-Length": String(end - start + 1),
    "Content-Security-Policy": `default-src 'none'; frame-ancestors 'self' ${allowedFrameOrigins.join(" ")}`,
    "Content-Type": "application/pdf",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "X-Content-Type-Options": "nosniff",
  });
  res.removeHeader("X-Frame-Options");

  return res.status(statusCode).end(data.subarray(start, end + 1));
});

exports.deleteUpload = asyncHandler(async (req, res) => {
  const { publicId, resourceType } = req.body;

  if (!publicId) {
    res.statusCode = 400;
    throw new Error("Public ID is required");
  }

  if (resourceType === "mongodb") {
    if (!mongoose.isValidObjectId(publicId)) {
      res.statusCode = 400;
      throw new Error("Invalid document ID");
    }

    await StoredDocument.findByIdAndDelete(publicId);
    return apiResponse(res, 200, "File deleted successfully");
  }

  await deleteFromCloudinary(publicId, resourceType || "image");

  return apiResponse(res, 200, "File deleted successfully");
});
