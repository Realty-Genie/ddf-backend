import mongoose from "mongoose";

const syncStateSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  lastSync: {
    type: Date,
    required: true
  }
}, {
  timestamps: true
});

export const SyncState = mongoose.model("SyncState", syncStateSchema);
