const mongoose = require("mongoose");

const storedDocumentSchema = new mongoose.Schema(
  {
    originalName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      enum: ["application/pdf"],
      required: true,
    },
    data: {
      type: Buffer,
      required: true,
    },
    size: {
      type: Number,
      required: true,
      max: 10 * 1024 * 1024,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("StoredDocument", storedDocumentSchema);
