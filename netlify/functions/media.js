const fs = require("fs");
const path = require("path");

exports.handler = async event => {
  const parts = (event.path || "").split("/").filter(Boolean);
  const marker = parts.findIndex(part => part === "media");
  const relative = marker >= 0 ? parts.slice(marker + 1).join("/") : "";
  const kind = relative.startsWith("optimized/") ? "optimized" : relative.startsWith("originals/") ? "originals" : "";
  if (!kind) return { statusCode: 404, body: "Not found" };

  const repoPath = relative;
  const token = process.env.GITHUB_TOKEN;
  if (token && process.env.GITHUB_OWNER && process.env.GITHUB_REPO) {
    const branch = process.env.GITHUB_BRANCH || "main";
    const api = `https://api.github.com/repos/${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}/contents/${repoPath}?ref=${encodeURIComponent(branch)}`;
    const response = await fetch(api, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28" } });
    if (response.ok) {
      const contentType = response.headers.get("content-type") || (kind === "optimized" ? "image/jpeg" : "application/octet-stream");
      const buffer = Buffer.from(await response.arrayBuffer());
      return { statusCode: 200, headers: { "content-type": contentType, "cache-control": "public, max-age=86400" }, body: buffer.toString("base64"), isBase64Encoded: true };
    }
  }

  const local = path.join(process.env.LAMBDA_TASK_ROOT || process.cwd(), "public", repoPath.replace(/^optimized\//, "optimized/").replace(/^originals\//, "../storage/originals/"));
  if (fs.existsSync(local)) {
    const buffer = fs.readFileSync(local);
    return { statusCode: 200, headers: { "content-type": kind === "originals" ? "application/octet-stream" : "image/jpeg", "cache-control": "public, max-age=86400" }, body: buffer.toString("base64"), isBase64Encoded: true };
  }
  return { statusCode: 404, body: "Not found" };
};
