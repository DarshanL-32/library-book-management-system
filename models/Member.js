const mongoose = require("mongoose");

const memberSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    department: { type: String, default: "General" }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Member", memberSchema);