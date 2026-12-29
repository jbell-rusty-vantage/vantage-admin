import mongoose from "mongoose";
import { connectAdminMongo } from "@/lib/db/adminMongo";
import { getServerEnv } from "@/lib/env/server";
import { AdminUser, OAuthCode, OAuthConnection } from "@/server/models";
import { oauthConfig } from "./config";
import type { OAuthDeps, OAuthStore } from "./service";

const mongoStore: OAuthStore = {
  async saveCode(id, code) {
    await OAuthCode.create({ _id: id, ...code });
  },
  takeCode: (id) => OAuthCode.findOneAndDelete({ _id: id }).lean(),
  async saveConnection(id, connection) {
    await OAuthConnection.create({ _id: id, ...connection });
  },
  getConnection: (id) => OAuthConnection.findById(id).lean(),
  async rotateConnection(id, from, at) {
    const result = await OAuthConnection.updateOne({ _id: id, generation: from }, { $set: { ...at, generation: from + 1 } });
    return result.modifiedCount === 1;
  },
  async deleteConnection(id) {
    await OAuthConnection.deleteOne({ _id: id });
  },
};

/** Live dependencies, or null while ADMIN_PUBLIC_BASE_URL is unset. */
export async function oauthDeps(): Promise<OAuthDeps | null> {
  const config = oauthConfig();
  if (!config) return null;
  await connectAdminMongo();
  return {
    config,
    secret: getServerEnv().ADMIN_REFRESH_TOKEN_SECRET,
    store: mongoStore,
    async owner(userId) {
      if (!mongoose.Types.ObjectId.isValid(userId)) return null;
      const user = await AdminUser.findOne({ _id: userId, active: true, role: "owner" }).select("token_version email").lean();
      return user ? { version: user.token_version, email: user.email } : null;
    },
    now: Date.now,
  };
}
