const fs = require("fs");
const path = require("path");

exports.handler = async event => {
  const requestPath = event.path || "";
  const optimizedIndex = requestPath.indexOf("optimized/");
  const originalsIndex = requestPath.indexOf("originals/");
  const start = optimizedIndex >= 0 ? optimizedIndex : originalsIndex;
  const relative = start >= 0 ? requestPath.slice(start) : "";
  const kind = relative.startsWith("optimized/") ? "optimized" : relative.startsWith("originals/") ? "originals" : "";
  if (!kind) return { statusCode: 404, body: "Not found" };

  const repoPath = relative;
  const token = process.env.GITHUB_TOKEN;
  if (token && process.env.GITHUB_OWNER && process.env.GITHUB_REPO) {
    const branch = process.env.GITHUB_BRANCH || "main";
    const api = `https://api.github.com/repos/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/contents/${repoPath}?ref=${encodeURIComponent(branch)}`;
    const response = await fetch(api, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } });
    if (response.ok) {
      const file = await response.json();
      const buffer = Buffer.from((file.content || "").replace(/\n/g, ""), "base64");
      const ext = relative.split(".").pop()?.toLowerCase();
      const contentType = ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : "application/octet-stream";
      return { statusCode: 200, headers: { "content-type": contentType, "cache-control": "public, max-age=86400", "content-disposition": kind === "originals" ? "attachment" : "inline" }, body: buffer.toString("base64"), isBase64Encoded: true };
    }
  }

  const local = path.join(process.env.LAMBDA_TASK_ROOT || process.cwd(), "public", repoPath.replace(/^optimized\//, "optimized/").replace(/^originals\//, "../storage/originals/"));
  if (fs.existsSync(local)) {
    const buffer = fs.readFileSync(local);
    return { statusCode: 200, headers: { "content-type": kind === "originals" ? "application/octet-stream" : "image/jpeg", "cache-control": "public, max-age=86400" }, body: buffer.toString("base64"), isBase64Encoded: true };
  }
  return { statusCode: 404, body: "Not found" };
};
