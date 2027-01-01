import { workspaceStore } from "./workspace.mjs";

export function privateHandler(verify, workspace = workspaceStore()) {
  return async (method, path, headers) => {
    const token = /^Bearer (\S+)$/.exec(headers.authorization ?? "")?.[1];
    if (!token) return [401, {}];
    let identity;
    try {
      identity = await verify(token, headers["x-workspace"] ?? "");
    } catch {
      return [401, { error: "Session not verified" }];
    }
    if (path === "/session" && method === "GET") return [200, identity.session];
    return workspace(identity, method, path);
  };
}
