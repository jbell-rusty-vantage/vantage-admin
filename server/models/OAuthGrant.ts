import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Sign-in for the Vantage MCP (`server/oauth`). A code lives ten minutes and is deleted when it is used; only its
 * SHA-256 is stored. A connection is one approved app (ChatGPT, Codex or Claude): its refresh token is derived from `_id` and
 * `generation`, so no token is stored. Mongo removes expired documents of both kinds.
 */
const OAuthCodeSchema = new Schema(
  {
    _id: { type: String, required: true },
    user_id: { type: String, required: true },
    token_version: { type: Number, required: true },
    client_id: { type: String, required: true },
    can_write: { type: Boolean, required: true, default: false },
    redirect_uri: { type: String, required: true },
    code_challenge: { type: String, required: true },
    expires_at: { type: Date, required: true },
  },
  { collection: "oauth_codes", versionKey: false },
);
OAuthCodeSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0, name: "oauth_code_ttl" });

const OAuthConnectionSchema = new Schema(
  {
    _id: { type: String, required: true },
    user_id: { type: String, required: true },
    token_version: { type: Number, required: true },
    client_id: { type: String, required: true },
    can_write: { type: Boolean, required: true, default: false },
    generation: { type: Number, required: true },
    created_at: { type: Date, required: true },
    rotated_at: { type: Date, required: true },
    expires_at: { type: Date, required: true },
  },
  { collection: "oauth_connections", versionKey: false },
);
OAuthConnectionSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0, name: "oauth_connection_ttl" });

export type OAuthCodeDocument = InferSchemaType<typeof OAuthCodeSchema> & { _id: string };
export type OAuthConnectionDocument = InferSchemaType<typeof OAuthConnectionSchema> & { _id: string };

export const OAuthCode: Model<OAuthCodeDocument> =
  mongoose.models.OAuthCode ?? mongoose.model<OAuthCodeDocument>("OAuthCode", OAuthCodeSchema);
export const OAuthConnection: Model<OAuthConnectionDocument> =
  mongoose.models.OAuthConnection ?? mongoose.model<OAuthConnectionDocument>("OAuthConnection", OAuthConnectionSchema);
