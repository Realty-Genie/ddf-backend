import mongoose from "mongoose";

const tokenSchema = new mongoose.Schema({
    access_token: {
        type: String,
        required: true
    },
    expires_in: {
        type: Date,
        required: true,
        expires: 0
    }
});

export const Token = mongoose.model("Token", tokenSchema);
