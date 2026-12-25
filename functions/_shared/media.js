/**
 * Shared media handler for Cloudflare Pages Functions.
 * Fetches optimized or original image files from GitHub Contents API
 * and returns them with the proper MIME type.
 */

function base64ToUint8Array(base64) {
  const clean = base64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getContentType(filename) {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "application/octet-stream";
}

export async function serveMedia(context, kind) {
  const pathParam = context.params.path;
  const filename = Array.isArray(pathParam) ? pathParam.join("/") : String(pathParam || "");
  if (!filename) {
    return new Response("Not found", { status: 404 });
  }

  const repoPath = `${kind}/${filename}`;
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH } = context.env;

  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO) {
    return new Response("GitHub storage is not configured", { status: 503 });
  }

  const branch = GITHUB_BRANCH || "main";
  const api = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${repoPath}?ref=${encodeURIComponent(branch)}`;
  const response = await fetch(api, {
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "the-archive-cloudflare-pages",
    },
  });

  if (!response.ok) {
    return new Response("Not found", { status: 404 });
  }

  const file = await response.json();
  if (!file?.content) {
    return new Response("Not found", { status: 404 });
  }

  const bytes = base64ToUint8Array(file.content);
  const contentType = getContentType(filename);

  return new Response(bytes, {
    status: 200,
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=86400",
      "content-disposition": kind === "originals" ? "attachment" : "inline",
    },
  });
}
