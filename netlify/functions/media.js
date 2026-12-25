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
    const response = await fetch(api, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28" } });
    if (response.ok) {
      const responseType = response.headers.get("content-type") || "";
      let buffer;
      if (responseType.includes("json")) {
        const file = await response.json();
        buffer = Buffer.from((file.content || "").replace(/\n/g, ""), "base64");
      } else {
        buffer = Buffer.from(await response.arrayBuffer());
      }
      const contentType = responseType.includes("json") ? (kind === "optimized" ? "image/png" : "application/octet-stream") : responseType.split(";")[0] || (kind === "optimized" ? "image/jpeg" : "application/octet-stream");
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
